# Obsidian 3D Graph View — тема Nexus

> A 3D graph view design from the future: тъмна „стъклена“ тема с дълбочина, анимации и въртящ се 3D граф на бележките.

Репото съдържа **само стила и настройките** – никакви бележки или лични данни.

## Какво има вътре

| Част | Какво прави |
|---|---|
| **Тема `Nexus`** (`themes/Nexus`) | Полупрозрачни „плаващи“ стъклени панели, сияние (aurora) и мрежа в перспектива на фона, светещи градиентни заглавия, callouts като 3D карти, които се накланят при посочване, неонови табове, линкове и таблици. |
| **Snippet `nexus-motion`** (`snippets/`) | Анимациите: бележките изплуват от дълбочината, левият панел влиза отляво, десният отдясно, файловете се спускат каскадно, командната палитра се отваря като портал, сиянието бавно се движи. Спазва настройката на Windows за намалени анимации. |
| **3D граф** (`plugins/new-3d-graph/data.json`) | Готови настройки за плъгина [New 3D Graph](https://github.com/Apoo711/obsidian-3d-graph) (MIT) в цветовете на темата: надписи само при посочване, приглушени връзки, бавно самовъртене, тагове като пирамидки, файлове като кубчета. |
| **`install.ps1`** | Инсталира всичко във vault по избор с една команда. |

## Инсталация (Windows)

1. Затвори Obsidian.
2. Свали репото:

```powershell
git clone https://github.com/Daniel8Valkanov8/Obsidian3dGraphView.git
cd Obsidian3dGraphView
```

   (или **Code → Download ZIP** и разархивирай)

3. Пусни инсталатора с пътя до своя vault:

```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1 -VaultPath "C:\път\до\твоя\vault"
```

4. Отвори Obsidian. Ако пита за community plugins – включи ги.
5. 3D графът: иконката в лявата лента или **Ctrl+P → „Open 3D Graph“**.

Скриптът сваля плъгина от официалния GitHub release (версия 2.8.3) и не пипа бележките. Ако вече имаш настройки за New 3D Graph, ги запазва; с `-Force` ги заменя с тези от репото.

### Ръчно (macOS / Linux)

1. Копирай `themes/Nexus` → `<vault>/.obsidian/themes/Nexus`
2. Копирай `snippets/nexus-motion.css` → `<vault>/.obsidian/snippets/`
3. В Obsidian: **Settings → Appearance** → тема **Nexus**, тъмен режим, включи snippet-а **nexus-motion**.
4. **Settings → Community plugins → Browse** → инсталирай **New 3D Graph**.
5. Копирай `plugins/new-3d-graph/data.json` в `<vault>/.obsidian/plugins/new-3d-graph/` и рестартирай Obsidian.

## Управление на 3D графа

| Действие | Как |
|---|---|
| Въртене | ляв бутон на мишката |
| Приближаване | колелце / среден бутон |
| Местене | десен бутон |
| Полет между бележките | W A S D |
| Отиди до бележка | клик върху точката |
| Настройки | зъбчатото колелце горе вдясно в графа |

## Настройка

- **Анимациите тежат?** Settings → Appearance → CSS snippets → изключи `nexus-motion`. Визията остава, без движенията.
- **Цветове по папки в 3D графа:** в графа → зъбчатото колелце → *Color Groups* → *Add group*, напр. `path:Проекти` с цвят `#f472b6`. Работят и `tag:#проект` и `file:*.pdf`.

  Палитра на темата:

  | Цвят | Hex |
  |---|---|
  | Циан | `#22d3ee` |
  | Виолетово | `#a78bfa` |
  | Розово | `#f472b6` |
  | Лайм | `#a3e635` |
  | Кехлибар | `#fbbf24` |
  | Смарагд | `#34d399` |
  | Червено | `#f87171` |
  | Сиво | `#94a3b8` |

- **Ширина на текста, шрифтове, цветове:** променливите са в началото на `themes/Nexus/theme.css` (`--file-line-width`, `--font-text-theme`, `--nx-cyan` и т.н.).

## Изисквания

- Obsidian 1.5+ (тестван на 1.15), само тъмен режим
- Windows за `install.ps1`; на macOS/Linux – ръчна инсталация

## Лиценз

MIT – виж [LICENSE](LICENSE). Плъгинът New 3D Graph е на автора си ([Apoo711](https://github.com/Apoo711/obsidian-3d-graph)), MIT.
