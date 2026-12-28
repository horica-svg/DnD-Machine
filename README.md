# DnD Machine

A Dungeon Master companion for in-person tabletop sessions. It runs as a small Windows desktop app.

## Download

Get the latest `.exe` or installer from the [Releases page](../../releases/latest) (Windows only). No install of Node or Rust needed.

## What it does

- **Your own adventures**: set up a title, premise, number of players and starting level, then write the story scene by scene. Every adventure stays in the Continue list.
- **Combat**: initiative order, round counter, hit points (with temporary HP), conditions that count down, concentration reminders, death saves, and undo.
- **Party**: your players' characters with class presets, ability scores, saving throws, skills, weapons, spells and spell slots, hit dice, XP and level-up, inspiration and exhaustion. Saves, skills and attacks roll with one click (normal, advantage or disadvantage). HP stays in sync with combat. The **Checks** panel rolls any ability check, skill or save for the whole party or one character, each with their own bonus, against an optional DC, and shows the group check result.
- **Encounters**: prepare monster groups ahead of time and send them to combat with one click. Type a monster's name to pick from 48 presets (CR 1/8 to 17), which fill in HP, AC, initiative, scores, attacks and abilities.
- **Story**: an adventure laid out as scenes. Each scene has DM notes, checks that roll for the whole party (skills, saves, ability checks, trap damage), a button to start its fight, and its NPCs and loot. Scenes can be edited, reordered and ticked off.
- **Map**: draw your town on a grid. Open a building to add floors with rooms, doors, stairs and features. Items never overlap or cross a wall, and moving a room takes its contents along. For L, C and other shapes, draw rooms or features that touch and merge them. Doors sit on walls, and one on a shared wall links both rooms. Stairs lead to a room on the floor above or below; click them in Play mode to go there. Link a building or room to a scene, then click it in Play mode to run the scene. Mark anything players should not see. `Backspace` or `Delete` removes the selection after telling you what goes with it.
- **Session**: free-form notes, an NPC list and a loot list.
- **Sidebar**: dice roller (`2d6+3`, `4d6kh3`, advantage/disadvantage), countdown timers and a session log.
- **Appearance**: themes (Tavern Night, Parchment, Daylight, Underdark, High contrast), body and heading fonts (three fantasy fonts are built in, or use any font installed on the PC), interface size, corner roundness and every color. It warns when a color combination is hard to read. Themes can be exported and shared.

Everything saves automatically. Use **Export** / **Import** to back up a session or move it to another PC.

Shortcuts on the Combat tab: `N` = next turn, `Ctrl+Z` = undo. In a damage box, `Enter` = damage and `Shift+Enter` = heal.

## Develop

| Command | What it does |
|---|---|
| `npm run dev` | Run in the browser at http://localhost:5173 |
| `npm run tauri dev` | Run as a desktop window with live reload |
| `npm test` | Run the unit tests |
| `npm run tauri build` | Build the `.exe` and installer into `src-tauri/target/release` |

Requires Node.js and the Rust toolchain (`rustup`).

## Layout

- `src/domain/`: game rules with no UI (turn order, damage, dice) and their tests.
- `src/store.ts`: app state, autosave, export/import.
- `src/components/`: the screens.
- `src-tauri/`: the desktop shell.

## Credits

This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.
