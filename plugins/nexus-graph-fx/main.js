/*
 * Nexus Graph FX - visual add-on for the "New 3D Graph" plugin (id: new-3d-graph)
 *  - glassy holographic nodes with fresnel rim light, specular and moving energy bands
 *  - pulsing additive halo around every node
 *  - signals (glowing comets) travelling along links in the link direction (source -> target)
 *
 * No three.js import: all classes are borrowed from objects the 3D graph already created,
 * so it always matches the three.js build inside New 3D Graph.
 */
const { Plugin, PluginSettingTab, Setting } = require("obsidian");

const VIEW_TYPE = "3d-graph-view";
const ADDITIVE = 2;          // THREE.AdditiveBlending
const DYNAMIC = 35048;       // THREE.DynamicDrawUsage
const TRAIL = 4;             // sprites per signal (head + 3 tail ghosts)

const DEFAULTS = {
  signalColor: "#ff2a3d",
  signalDensity: 0.35,       // share of links carrying signals
  signalSpeed: 1.0,
  signalSize: 2.4,
  nodeStyle: true,
  nodeHalo: true,
  neonLinks: true,
};

/* ---------------------------------------------------------------- shaders */
const NODE_VS = `
  attribute vec3 instanceTranslation;
  attribute vec3 instanceColor;
  attribute float instanceScale;
  varying vec3 vColor;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec3 vLocal;
  varying float vSeed;
  void main() {
    vColor = instanceColor;
    vLocal = position;
    vSeed = fract(sin(dot(instanceTranslation.xy, vec2(12.9898, 78.233))) * 43758.5453);
    vNormal = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position * instanceScale + instanceTranslation, 1.0);
    vViewPos = mv.xyz;
    gl_Position = projectionMatrix * mv;
  }`;

const NODE_FS = `
  precision mediump float;
  uniform float uTime;
  varying vec3 vColor;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec3 vLocal;
  varying float vSeed;
  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(-vViewPos);
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float rim = pow(1.0 - ndv, 2.2);
    vec3 L = normalize(vec3(0.4, 0.9, 0.6));
    float diff = max(dot(N, L), 0.0) * 0.45 + 0.18;
    float spec = pow(max(dot(reflect(-L, N), V), 0.0), 48.0);
    float band = smoothstep(0.86, 1.0, sin(vLocal.y * 9.0 - uTime * 2.2 + vSeed * 6.283));
    float pulse = 0.85 + 0.15 * sin(uTime * 2.0 + vSeed * 6.283);
    vec3 col = vColor * diff * 0.75
             + vColor * rim * 1.9 * pulse
             + mix(vColor, vec3(1.0), 0.6) * band * 0.45
             + vec3(1.0) * spec * 0.9;
    gl_FragColor = vec4(col, 0.97);
  }`;

const HALO_VS = `
  attribute vec3 instanceTranslation;
  attribute vec3 instanceColor;
  attribute float instanceScale;
  uniform float uTime;
  varying vec3 vColor;
  varying float vNdv;
  varying float vPulse;
  void main() {
    vColor = instanceColor;
    float seed = fract(sin(dot(instanceTranslation.xz, vec2(39.346, 11.135))) * 43758.5453);
    vPulse = 0.75 + 0.25 * sin(uTime * 1.6 + seed * 6.283);
    vec4 mv = modelViewMatrix * vec4(position * instanceScale * 2.3 + instanceTranslation, 1.0);
    vec3 n = normalize(normalMatrix * normal);
    vNdv = clamp(dot(n, normalize(-mv.xyz)), 0.0, 1.0);
    gl_Position = projectionMatrix * mv;
  }`;

const HALO_FS = `
  precision mediump float;
  varying vec3 vColor;
  varying float vNdv;
  varying float vPulse;
  void main() {
    float a = pow(vNdv, 2.6) * 0.32 * vPulse;
    gl_FragColor = vec4(vColor * a, a);
  }`;

const SIG_VS = `
  attribute vec3 aStart;
  attribute vec3 aEnd;
  attribute float aSeed;
  attribute float aTrail;
  uniform float uTime;
  uniform float uDensity;
  uniform float uSpeed;
  uniform float uSize;
  varying vec2 vUv;
  varying float vAlpha;
  void main() {
    float enabled = step(aSeed, uDensity);
    float len = length(aEnd - aStart);
    float cycle = (1.6 + fract(aSeed * 91.7) * 2.8) / uSpeed;
    float t = fract(uTime / cycle + aSeed * 13.37);
    float travel = 0.55;
    float p = t / travel - aTrail * (6.0 / max(len, 6.0)) * 0.55;
    float inside = step(0.0, p) * step(p, 1.0) * step(t, travel + 0.2);
    p = clamp(p, 0.0, 1.0);
    vec3 pos = mix(aStart, aEnd, p);
    float fade = sin(p * 3.14159) * (1.0 - aTrail * 0.24);
    vAlpha = fade * inside * enabled;
    float size = uSize * (1.15 - aTrail * 0.2);
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    mv.xy += position.xy * size * step(0.001, vAlpha);
    vUv = position.xy;
    gl_Position = projectionMatrix * mv;
  }`;

const SIG_FS = `
  precision mediump float;
  uniform vec3 uColor;
  varying vec2 vUv;
  varying float vAlpha;
  void main() {
    float d = length(vUv);
    if (d > 1.0) discard;
    float core = smoothstep(0.38, 0.0, d);
    float glow = exp(-d * d * 5.0);
    vec3 col = mix(uColor, vec3(1.0, 0.92, 0.9), core * 0.8);
    float a = (core * 1.3 + glow * 0.9) * vAlpha;
    gl_FragColor = vec4(col * a, a);
  }`;

function hexToRgb(hex) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map(c => c + c).join("") : h, 16);
  return { x: ((n >> 16) & 255) / 255, y: ((n >> 8) & 255) / 255, z: (n & 255) / 255 };
}

/* ---------------------------------------------------------------- plugin */
module.exports = class NexusGraphFx extends Plugin {
  async onload() {
    this.settings = Object.assign({}, DEFAULTS, await this.loadData());
    this.states = new Map();           // view -> state
    this.startTime = performance.now();
    this.addSettingTab(new NexusFxSettings(this.app, this));
    this.addCommand({
      id: "toggle-signals",
      name: "Toggle link signals",
      callback: async () => {
        this.settings.signalDensity = this.settings.signalDensity > 0 ? 0 : DEFAULTS.signalDensity;
        await this.saveSettings();
      },
    });
    const loop = () => { this.raf = requestAnimationFrame(loop); try { this.tick(); } catch (e) { console.error("Nexus Graph FX:", e); } };
    this.raf = requestAnimationFrame(loop);
  }

  onunload() {
    cancelAnimationFrame(this.raf);
    for (const [view, st] of this.states) this.teardown(view, st);
    this.states.clear();
  }

  async saveSettings() {
    await this.saveData(this.settings);
    for (const st of this.states.values()) this.applyUniforms(st);
    // structural options (style / halo / neon) -> rebuild
    for (const [view, st] of this.states) { this.teardown(view, st); }
    this.states.clear();
  }

  tick() {
    const live = new Set();
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
      const view = leaf.view;
      const r = view && view.instancedRenderer;
      if (!r || !r.scene || r.shapeBuckets.size === 0) continue;
      live.add(view);
      let st = this.states.get(view);
      if (!st) { st = this.createState(r); if (!st) continue; this.states.set(view, st); }
      this.sync(r, st);
      this.update(r, st);
    }
    for (const [view, st] of this.states) if (!live.has(view)) { this.teardown(view, st); this.states.delete(view); }
  }

  /* borrow three.js classes from the graph's own objects */
  createState(r) {
    const bucket = r.shapeBuckets.values().next().value;
    if (!bucket || !bucket.mesh) return null;
    const C = {
      Mesh: bucket.mesh.constructor,
      ShaderMaterial: bucket.mesh.material.constructor,
      InstancedGeometry: bucket.geometry.constructor,
      InstancedAttr: bucket.translationAttr.constructor,
      Attr: r.linePositionsAttr ? r.linePositionsAttr.constructor : null,
    };
    const time = { value: 0 };
    const st = { C, time, halos: new Map(), styled: new WeakSet(), signals: null, edgesRef: null };
    st.nodeMat = new C.ShaderMaterial({ vertexShader: NODE_VS, fragmentShader: NODE_FS, uniforms: { uTime: time }, transparent: true });
    st.haloMat = new C.ShaderMaterial({ vertexShader: HALO_VS, fragmentShader: HALO_FS, uniforms: { uTime: time },
      transparent: true, depthWrite: false, blending: ADDITIVE });
    st.sigMat = new C.ShaderMaterial({ vertexShader: SIG_VS, fragmentShader: SIG_FS,
      uniforms: { uTime: time, uColor: { value: hexToRgb(this.settings.signalColor) }, uDensity: { value: 0 },
                  uSpeed: { value: 1 }, uSize: { value: 1 } },
      transparent: true, depthWrite: false, blending: ADDITIVE });
    this.applyUniforms(st);
    return st;
  }

  applyUniforms(st) {
    const s = this.settings, u = st.sigMat.uniforms;
    u.uColor.value = hexToRgb(s.signalColor);
    u.uDensity.value = Math.max(0, Math.min(1, s.signalDensity));
    u.uSpeed.value = Math.max(0.1, s.signalSpeed);
    u.uSize.value = Math.max(0.2, s.signalSize);
  }

  sync(r, st) {
    const s = this.settings, buckets = new Set(r.shapeBuckets.values());

    // nodes: holographic material + halo (renderer rebuilds buckets on every data update)
    for (const b of buckets) {
      if (!b.mesh) continue;
      if (s.nodeStyle && !st.styled.has(b.mesh)) {
        b.mesh.userData.nexusOrigMat = b.mesh.material;
        b.mesh.material = st.nodeMat;
        st.styled.add(b.mesh);
      }
      if (s.nodeHalo && !st.halos.has(b)) {
        const halo = new st.C.Mesh(b.geometry, st.haloMat);
        halo.frustumCulled = false;
        halo.renderOrder = 2;
        r.scene.add(halo);
        st.halos.set(b, halo);
      }
    }
    for (const [b, halo] of st.halos) if (!buckets.has(b)) { r.scene.remove(halo); st.halos.delete(b); }

    // neon links
    if (s.neonLinks && r.lineMat && r.lineMat.blending !== ADDITIVE) {
      r.lineMat.blending = ADDITIVE;
      r.lineMat.needsUpdate = true;
    }

    // signals: rebuild when the edge list changes
    if (r.edges !== st.edgesRef) {
      this.removeSignals(r, st);
      st.edgesRef = r.edges;
      const E = r.edges ? r.edges.length : 0;
      if (E > 0 && st.C.Attr) {
        const C = st.C, n = E * TRAIL;
        const g = new C.InstancedGeometry();
        g.setAttribute("position", new C.Attr(new Float32Array([-1,-1,0, 1,-1,0, 1,1,0, -1,-1,0, 1,1,0, -1,1,0]), 3));
        const start = new C.InstancedAttr(new Float32Array(n * 3), 3); start.setUsage(DYNAMIC);
        const end = new C.InstancedAttr(new Float32Array(n * 3), 3); end.setUsage(DYNAMIC);
        const seed = new Float32Array(n), trail = new Float32Array(n);
        for (let e = 0; e < E; e++) {
          const rnd = Math.random();
          for (let k = 0; k < TRAIL; k++) { seed[e * TRAIL + k] = rnd; trail[e * TRAIL + k] = k; }
        }
        g.setAttribute("aStart", start);
        g.setAttribute("aEnd", end);
        g.setAttribute("aSeed", new C.InstancedAttr(seed, 1));
        g.setAttribute("aTrail", new C.InstancedAttr(trail, 1));
        g.instanceCount = n;
        const mesh = new C.Mesh(g, st.sigMat);
        mesh.frustumCulled = false;
        mesh.renderOrder = 3;
        r.scene.add(mesh);
        st.signals = { mesh, geometry: g, start, end, E };
      }
    }
  }

  update(r, st) {
    st.time.value = (performance.now() - this.startTime) / 1000;
    const sg = st.signals;
    if (!sg || !r.linePositions || r.linePositions.length < sg.E * 6) return;
    const lp = r.linePositions, a = sg.start.array, b = sg.end.array;
    for (let e = 0; e < sg.E; e++) {
      const o = e * 6;
      const sx = lp[o], sy = lp[o + 1], sz = lp[o + 2], ex = lp[o + 3], ey = lp[o + 4], ez = lp[o + 5];
      let j = e * TRAIL * 3;
      for (let k = 0; k < TRAIL; k++, j += 3) {
        a[j] = sx; a[j + 1] = sy; a[j + 2] = sz;
        b[j] = ex; b[j + 1] = ey; b[j + 2] = ez;
      }
    }
    sg.start.needsUpdate = true;
    sg.end.needsUpdate = true;
  }

  removeSignals(r, st) {
    if (!st.signals) return;
    r.scene.remove(st.signals.mesh);
    st.signals.geometry.dispose();
    st.signals = null;
  }

  teardown(view, st) {
    const r = view.instancedRenderer;
    if (r) {
      for (const b of r.shapeBuckets.values()) {
        if (b.mesh && b.mesh.userData.nexusOrigMat) { b.mesh.material = b.mesh.userData.nexusOrigMat; delete b.mesh.userData.nexusOrigMat; }
      }
      for (const halo of st.halos.values()) r.scene.remove(halo);
      this.removeSignals(r, st);
      if (r.lineMat && r.lineMat.blending === ADDITIVE) { r.lineMat.blending = 1; r.lineMat.needsUpdate = true; }
    }
    st.halos.clear();
    st.edgesRef = null;
  }
};

/* ---------------------------------------------------------------- settings */
class NexusFxSettings extends PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }
  display() {
    const { containerEl } = this, p = this.plugin, s = p.settings;
    containerEl.empty();
    new Setting(containerEl).setName("Signals").setHeading();
    new Setting(containerEl).setName("Signal color").setDesc("Color of the pulses that travel along links (source -> target).")
      .addColorPicker(c => c.setValue(s.signalColor).onChange(async v => { s.signalColor = v; await p.saveSettings(); }));
    new Setting(containerEl).setName("Density").setDesc("Share of links that carry signals. 0 turns them off.")
      .addSlider(sl => sl.setLimits(0, 1, 0.05).setValue(s.signalDensity).setDynamicTooltip()
        .onChange(async v => { s.signalDensity = v; await p.saveSettings(); }));
    new Setting(containerEl).setName("Speed")
      .addSlider(sl => sl.setLimits(0.2, 3, 0.1).setValue(s.signalSpeed).setDynamicTooltip()
        .onChange(async v => { s.signalSpeed = v; await p.saveSettings(); }));
    new Setting(containerEl).setName("Size")
      .addSlider(sl => sl.setLimits(0.3, 3, 0.1).setValue(s.signalSize).setDynamicTooltip()
        .onChange(async v => { s.signalSize = v; await p.saveSettings(); }));
    new Setting(containerEl).setName("Nodes").setHeading();
    new Setting(containerEl).setName("Holographic nodes").setDesc("Glass look with rim light, highlights and moving energy bands.")
      .addToggle(t => t.setValue(s.nodeStyle).onChange(async v => { s.nodeStyle = v; await p.saveSettings(); }));
    new Setting(containerEl).setName("Glow halo").setDesc("Soft pulsing glow around every node.")
      .addToggle(t => t.setValue(s.nodeHalo).onChange(async v => { s.nodeHalo = v; await p.saveSettings(); }));
    new Setting(containerEl).setName("Neon links").setDesc("Additive blending: overlapping links glow brighter.")
      .addToggle(t => t.setValue(s.neonLinks).onChange(async v => { s.neonLinks = v; await p.saveSettings(); }));
  }
}
