# DnD Machine

A Dungeon Master companion for in-person tabletop sessions. It runs as a small Windows desktop app.

## Download

Get the latest `.exe` or installer from the [Releases page](../../releases/latest) (Windows only). No install of Node or Rust needed.

## What it does

- **Your own adventures**: set up a title, premise, number of players and starting level, then write the story scene by scene. Every adventure stays in the Continue list.
- **Combat**: initiative order, round counter, hit points (with temporary HP), conditions that count down, concentration reminders, death saves, and undo. A battle grid of 5 ft squares counts each creature's movement against its speed (with Dash and Disengage; outside combat a token still moves at most its speed at a time) and offers opportunity attacks when someone leaves an enemy's reach. Select a creature to see everything it can do: weapon and monster attacks roll against the target's AC and apply the damage (crits double the dice), save effects such as a dragon's breath roll each target's save, spells use the caster's DC or attack bonus with damage scaled by level and slot, and every creature can roll its own saves. Advantage and disadvantage apply to every roll, and a short rest spends hit dice. Paint walls (they block movement) and difficult terrain (10 ft a square) on the grid, give targets half or three-quarters cover, and aim cones, spheres, cubes and lines to pick everyone inside. Damage types follow resistances, immunities and vulnerabilities. The panel lists actions, spells, bonus actions and reactions separately, and each creature tracks its action, bonus action and reaction, recharge abilities (rolled at the start of its turn), legendary actions and legendary resistance, and lair actions are flagged each round. Ending a fight offers the defeated monsters' XP to the party. **Player screen** opens a second window for a TV or second monitor with the grid and turn order: monsters show Unhurt, Hurt or Bloodied instead of hit points, and hidden creatures stay hidden.
- **Party**: your players' characters with class presets, ability scores, saving throws, skills, weapons, spells and spell slots, hit dice, XP and level-up, inspiration and exhaustion. Saves, skills and attacks roll with one click (normal, advantage or disadvantage). Levelling up sets the class's spell slots and opens that class's spells (a druid gets the druid list) from the 319 SRD spells, up to the highest level the character can cast, with the newly unlocked level marked. Picks stop at the number of cantrips and spells the class allows (a wizard's spellbook grows by two a level), and clicking a picked spell removes it. HP stays in sync with combat. The **Checks** panel rolls any ability check, skill or save for the whole party or one character, each with their own bonus, against an optional DC, and shows the group check result.
- **Encounters**: prepare monster groups ahead of time and send them to combat with one click. Type a monster's name to pick from 48 presets (CR 1/8 to 17), which fill in HP, AC, initiative, scores, attacks and abilities. Each encounter is rated easy to deadly for your party with the XP it is worth. Give a preset monster class levels (a goblin ranger) for extra hit points and, for casters, spellcasting with a starting spell list.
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

The SRD spell list and class spell slot tables were converted from the [5e-bits/5e-database](https://github.com/5e-bits/5e-database) project (MIT License, Copyright (c) 2018-2020 Adrian Padua, Christopher Ward).
