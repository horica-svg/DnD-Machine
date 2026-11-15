# Roadmap

Where DnD Machine stands and what could come next. Versions are a suggested order, not a commitment.

## Done in v0.2 (character rules)

- Class presets for the twelve Basic Rules classes (hit die, saves, armour, 1st-level slots, spellcasting ability).
- Ability scores with modifiers; saving throws and all 18 skills with proficiency and expertise.
- Roll buttons for saves, skills and weapon attacks, with normal / advantage / disadvantage.
- Weapons with attack and damage rolls.
- Spells with levels, prepared flag, save DC and attack bonus; casting spends a slot.
- Hit dice, short rest healing, long rest recovery.
- Inspiration, exhaustion (-2 per level to d20 tests), XP and level-up (average hit points).
- Passive Perception is calculated from the Perception bonus.

## Done: Story scenes

- Story tab: scenes with DM notes, party-wide checks, start-fight button, linked NPCs and loot, progress ticks.
- Adventure files (`*.adventure.json`) that merge into a session; *A Most Potent Brew* is included in `adventures/`.

## Later: Maps (postponed)

- A map for each adventure, created in the app: rooms on a 5 ft grid, doors, features.
- Room pins that open their scene; movable tokens for the party and monsters.
- Fog of war and a player window come after that (see v0.7).

## v0.3: Rules data

- Bundle the SRD spell list: search by name, auto-fill level, range, duration and concentration.
- Bundle SRD monster stat blocks and let encounters pull from them (HP, AC, attacks).
- Spell slot tables per class and level, applied on level-up (including Warlock pact magic).
- Multiclass characters.
- Ship the SRD content under its CC-BY licence with attribution.

## v0.4: Combat depth

- Attack-vs-AC helper: pick a target, roll, and apply damage on a hit.
- Resistance, vulnerability and immunity when applying damage.
- Prompt for a concentration save when a concentrating creature takes damage.
- Conditions that change rolls automatically (e.g. Prone, Restrained, Poisoned).
- Track action, bonus action and reaction per turn.
- Surprise round, rolled PC initiative, legendary and lair actions.

## v0.5: Equipment and features

- Armour and shields that set AC.
- Inventory, currency and encumbrance.
- Magic items and attunement (three-item limit).
- Class, subclass and race features listed per level.

## v0.6: Campaigns

- Several saved campaigns, with automatic backups.
- Printable character sheets.
- Optional sync between PCs.

## v0.7: Players

- A second-screen player view that shows initiative order and public information only.
- Phone-friendly layout. The top tabs and toolbar currently overflow at phone width.

## Housekeeping (any version)

- Check every class and rule value against the official rulebook. The class tables were written from memory.
- Replace the load-time normaliser with a versioned `migrate` in the persist config the next time the save format changes.
- Component tests for the Party tab; CI that runs tests and builds the installer.
- Commit the project to git. Nothing is committed yet.
