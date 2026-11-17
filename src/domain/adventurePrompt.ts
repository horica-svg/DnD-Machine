/** Text a DM pastes into an AI assistant, followed by their adventure, to get a file the app can import. */
export const ADVENTURE_PROMPT = `Turn the adventure I paste below into ONE JSON file for the app "DnD Machine". Reply with the JSON only, no explanation, no code fences. Write your own short DM summary of the adventure (it is for my private use); do not copy long passages of the book.

Format:
{
  "app": "dndmachine-adventure",
  "version": 1,
  "name": "Adventure title",
  "scenes": [
    {
      "id": "scene-1",
      "title": "Scene title",
      "pdfRef": "p.2",
      "dmNotes": "What the DM needs to run this scene: read-aloud, what happens, how it can end.",
      "checks": [
        { "id": "c1", "label": "Spot the ambush", "dc": 12, "roll": { "kind": "skill", "skill": "perception" }, "damage": "", "note": "" }
      ],
      "encounterId": "enc-1",
      "npcIds": ["npc-1"],
      "lootIds": ["loot-1"],
      "done": false
    }
  ],
  "encounters": [
    { "id": "enc-1", "name": "Goblin ambush", "notes": "", "monsters": [
      { "id": "m1", "name": "Goblin", "count": 3, "maxHp": 7, "ac": 15, "initBonus": 2 }
    ] }
  ],
  "npcs": [ { "id": "npc-1", "name": "Glowkindle", "role": "Brewery owner", "notes": "" } ],
  "loot": [ { "id": "loot-1", "name": "Healing potion", "qty": 1, "holder": "" } ]
}

Rules:
- Scenes are in running order. Every id is a short unique text. encounterId, npcIds and lootIds must match ids in the lists below, or be "" / [].
- "roll" is one of: { "kind": "skill", "skill": <skill> }, { "kind": "save", "ability": <ability> }, { "kind": "ability", "ability": <ability> }, or null when the DM decides without a roll.
- <ability> is one of: str, dex, con, int, wis, cha.
- <skill> is one of: acrobatics, animalHandling, arcana, athletics, deception, history, insight, intimidation, investigation, medicine, nature, perception, performance, persuasion, religion, sleightOfHand, stealth, survival.
- "damage" is dice like "1d10" for a check that hurts on a failure, otherwise "".
- Use "encounters" for fights only. Leave a list empty ([]) if the adventure has none.

The adventure:
`
