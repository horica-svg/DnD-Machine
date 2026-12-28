/**
 * Monster presets (5e 2014 rules). Numbers come from the System Reference Document 5.1
 * by Wizards of the Coast LLC, licensed under CC-BY-4.0 (attribution in README.md).
 * Attacks and abilities are short summaries, not the full stat-block text.
 */
import { modifier, profBonus } from './characters'
import { findClassPreset } from './classes'
import { availableSpells, classSlots, type SrdSpell } from './spells'

export interface MonsterPreset {
  name: string
  cr: string
  ac: number
  hp: number
  /** STR, DEX, CON, INT, WIS, CHA. */
  scores: [number, number, number, number, number, number]
  attacks: string
  special: string
}

const XP: Record<string, string> = {
  '0': '10', '1/8': '25', '1/4': '50', '1/2': '100', '1': '200', '2': '450', '3': '700', '4': '1,100',
  '5': '1,800', '6': '2,300', '7': '2,900', '8': '3,900', '9': '5,000', '10': '5,900', '17': '18,000',
}

const m = (name: string, cr: string, ac: number, hp: number, scores: MonsterPreset['scores'], attacks: string, special = ''): MonsterPreset =>
  ({ name, cr, ac, hp, scores, attacks, special })

export const MONSTER_PRESETS: MonsterPreset[] = [
  m('Bandit', '1/8', 12, 11, [11, 12, 12, 10, 10, 10], 'Scimitar +3, 4 (1d6+1); light crossbow +3, 5 (1d8+1)'),
  m('Cultist', '1/8', 12, 9, [11, 12, 10, 10, 11, 10], 'Scimitar +3, 4 (1d6+1)', 'Advantage on saves against being charmed or frightened.'),
  m('Giant Rat', '1/8', 12, 7, [7, 15, 11, 2, 10, 4], 'Bite +4, 4 (1d4+2)', 'Pack tactics: advantage if an ally is within 5 ft. of the target.'),
  m('Kobold', '1/8', 12, 5, [7, 15, 9, 8, 7, 8], 'Dagger +4, 4 (1d4+2); sling +4, 4 (1d4+2)', 'Pack tactics. Disadvantage on attacks in sunlight.'),
  m('Stirge', '1/8', 14, 2, [4, 16, 11, 2, 8, 6], 'Blood drain +5, 5 (1d4+3)', 'Flies 40 ft. Attaches and drains 5 (1d4+3) HP at the start of each of its turns until it has drained 10. An action pulls it off.'),
  m('Flying Sword', '1/4', 17, 17, [12, 15, 11, 1, 5, 1], 'Longsword +3, 5 (1d8+1)', 'Flies 50 ft. Looks like a normal sword while still. Immune to poison and psychic damage.'),
  m('Giant Centipede', '1/4', 13, 4, [5, 14, 12, 1, 7, 3], 'Bite +4, 4 (1d4+2)', 'Bite: DC 11 CON or 10 (3d6) poison. Dropped to 0 by it: stable but paralysed for 1 hour.'),
  m('Goblin', '1/4', 15, 7, [8, 14, 10, 10, 8, 8], 'Scimitar +4, 5 (1d6+2); shortbow +4, 5 (1d6+2)', 'Disengage or Hide as a bonus action. Darkvision 60 ft.'),
  m('Skeleton', '1/4', 13, 13, [10, 14, 15, 6, 8, 5], 'Shortsword +4, 5 (1d6+2); shortbow +4, 5 (1d6+2)', 'Double damage from bludgeoning. Immune to poison.'),
  m('Swarm of Rats', '1/4', 10, 24, [9, 11, 9, 2, 10, 3], 'Bites +2, 7 (2d6), or 3 (1d6) at half HP or less', 'Half damage from bludgeoning, piercing and slashing. Can share spaces with others.'),
  m('Wolf', '1/4', 13, 11, [12, 15, 12, 3, 12, 6], 'Bite +4, 7 (2d4+2)', 'Bite: DC 11 STR or knocked prone. Pack tactics. Speed 40 ft.'),
  m('Zombie', '1/4', 8, 22, [13, 6, 16, 3, 6, 5], 'Slam +3, 4 (1d6+1)', 'At 0 HP: CON save, DC 5 + the damage, to stay at 1 HP (not against radiant damage or critical hits). Immune to poison.'),
  m('Cockatrice', '1/2', 11, 27, [6, 12, 12, 2, 13, 5], 'Bite +3, 3 (1d4+1)', 'Bite: DC 11 CON or restrained, then a second fail turns it to stone for 24 hours. Flies 40 ft.'),
  m('Gnoll', '1/2', 15, 22, [14, 12, 11, 6, 10, 7], 'Spear +4, 5 (1d6+2); bite +4, 4 (1d4+2); longbow +3, 5 (1d8+1)', 'After dropping a creature to 0 in melee: moves half its speed and bites as a bonus action.'),
  m('Hobgoblin', '1/2', 18, 11, [13, 12, 12, 10, 10, 9], 'Longsword +3, 5 (1d8+1); longbow +3, 5 (1d8+1)', 'Once per turn, +7 (2d6) damage if an ally is within 5 ft. of the target.'),
  m('Orc', '1/2', 13, 15, [16, 12, 16, 7, 11, 10], 'Greataxe +5, 9 (1d12+3); javelin +5, 6 (1d6+3)', 'Bonus action: moves up to its speed towards an enemy.'),
  m('Thug', '1/2', 11, 32, [15, 11, 14, 10, 10, 11], 'Two attacks: mace +4, 5 (1d6+2); heavy crossbow +2, 5 (1d10)', 'Pack tactics.'),
  m('Worg', '1/2', 13, 26, [16, 13, 13, 7, 11, 8], 'Bite +5, 10 (2d6+3)', 'Bite: DC 13 STR or knocked prone. Speed 50 ft.'),
  m('Animated Armor', '1', 18, 33, [14, 11, 13, 1, 3, 1], 'Two attacks: slam +4, 5 (1d6+2)', 'Looks like normal armour while still. Immune to poison and psychic damage.'),
  m('Bugbear', '1', 16, 27, [15, 14, 13, 8, 11, 9], 'Morningstar +4, 11 (2d8+2); javelin +4, 9 (2d6+2), or 5 (1d6+2) thrown', 'Hitting a surprised creature in the first round: +7 (2d6) damage.'),
  m('Dire Wolf', '1', 14, 37, [17, 15, 15, 3, 12, 7], 'Bite +5, 10 (2d6+3)', 'Bite: DC 13 STR or knocked prone. Pack tactics. Speed 50 ft.'),
  m('Ghoul', '1', 12, 22, [13, 15, 10, 7, 10, 6], 'Claws +4, 7 (2d4+2); bite +2, 9 (2d6+2)', 'Claws: DC 10 CON or paralysed for 1 minute, saving again each turn. Elves and undead are immune. Immune to poison.'),
  m('Giant Spider', '1', 14, 26, [14, 16, 12, 2, 11, 4], 'Bite +5, 7 (1d8+3); web +5, range 30/60 (recharge 5–6)', 'Bite: DC 11 CON, 9 (2d8) poison or half. Web: restrained, DC 12 STR check to break free. Climbs walls and ceilings.'),
  m('Harpy', '1', 11, 38, [12, 13, 12, 7, 10, 13], 'Two attacks: claws +3, 6 (2d4+1) and club +3, 3 (1d4+1)', 'Luring song, 300 ft.: DC 11 WIS or charmed, incapacitated and drawn towards it. Flies 40 ft.'),
  m('Berserker', '2', 13, 67, [16, 12, 17, 9, 11, 9], 'Greataxe +5, 9 (1d12+3)', 'Reckless: may take advantage on its melee attacks; attacks against it then have advantage until its next turn.'),
  m('Gargoyle', '2', 15, 52, [15, 11, 16, 6, 11, 7], 'Two attacks: bite +4, 5 (1d6+2) and claws +4, 5 (1d6+2)', 'Flies 60 ft. Looks like a statue while still. Resists nonmagical weapons (except adamantine). Immune to poison.'),
  m('Ochre Jelly', '2', 8, 45, [15, 6, 14, 2, 6, 1], 'Pseudopod +4, 9 (2d6+2) plus 3 (1d6) acid', 'Slashing and lightning deal no damage and split it in two (if it has 10+ HP). Climbs walls. Resists acid. Immune to lightning and slashing.'),
  m('Ogre', '2', 11, 59, [19, 8, 16, 5, 7, 7], 'Greatclub +6, 13 (2d8+4); javelin +6, 11 (2d6+4)'),
  m('Basilisk', '3', 15, 52, [16, 8, 15, 2, 8, 7], 'Bite +5, 10 (2d6+3) plus 7 (2d6) poison', 'Gaze: a creature starting its turn within 30 ft. makes a DC 12 CON save or is restrained; a second fail turns it to stone. Averting the eyes avoids it.'),
  m('Doppelganger', '3', 14, 52, [11, 18, 14, 11, 12, 14], 'Two attacks: slam +6, 7 (1d6+4)', 'Changes shape and reads surface thoughts. Advantage against surprised creatures, +10 (3d6) damage in the first round.'),
  m('Hell Hound', '3', 15, 45, [17, 12, 14, 6, 13, 6], 'Bite +5, 7 (1d8+3) plus 7 (2d6) fire', 'Fire breath (recharge 5–6), 15-ft. cone: DC 12 DEX, 21 (6d6) fire or half. Pack tactics. Immune to fire.'),
  m('Manticore', '3', 14, 68, [17, 16, 17, 7, 12, 8], 'Bite +5, 7 (1d8+3) and two claws +5, 6 (1d6+3); or three tail spikes +5, 7 (1d8+3), range 100/200', 'Flies 50 ft. Has 24 tail spikes.'),
  m('Minotaur', '3', 14, 76, [18, 11, 16, 6, 16, 9], 'Greataxe +6, 17 (2d12+4); gore +6, 13 (2d8+4)', 'Charge: after 10 ft. straight, a gore hit adds 9 (2d8) and DC 14 STR or pushed 10 ft. and prone. Reckless.'),
  m('Mummy', '3', 11, 58, [16, 8, 15, 6, 10, 12], 'Dreadful glare, then rotting fist +5, 10 (2d6+3) plus 10 (3d6) necrotic', 'Fist: DC 12 CON or mummy rot (can’t heal, max HP drops daily). Glare, 60 ft.: DC 11 WIS or frightened; fails by 5+ also paralysed. Double damage from fire. Resists nonmagical weapons. Immune to necrotic and poison.'),
  m('Owlbear', '3', 13, 59, [20, 12, 17, 3, 12, 7], 'Two attacks: beak +7, 10 (1d10+5) and claws +7, 14 (2d8+5)', 'Keen sight and smell.'),
  m('Wight', '3', 14, 45, [15, 14, 16, 10, 13, 15], 'Two attacks: longsword +4, 6 (1d8+2) or longbow +4, 6 (1d8+2); life drain +4, 5 (1d6+2) necrotic can replace one', 'Life drain: DC 13 CON or max HP drops by the damage until a long rest. Resists nonmagical weapons (except silvered). Disadvantage in sunlight. Resists necrotic. Immune to poison.'),
  m('Ghost', '4', 11, 45, [7, 13, 10, 10, 12, 17], 'Withering touch +5, 17 (4d6+3) necrotic', 'Horrifying visage, 60 ft.: DC 13 WIS or frightened. Possession (recharge 6): DC 13 CHA. Moves through walls. Resists nonmagical weapons. Resists acid, fire, lightning and thunder. Immune to cold, necrotic and poison.'),
  m('Fire Elemental', '5', 13, 102, [10, 17, 16, 6, 10, 7], 'Two attacks: touch +6, 10 (2d6+3) fire', 'Touch sets the target on fire: 5 (1d10) each turn until doused. Hitting it in melee deals 5 (1d10) fire. Immune to fire and poison. Resists nonmagical weapons. Hurt by water.'),
  m('Flesh Golem', '5', 9, 93, [19, 9, 18, 6, 10, 5], 'Two attacks: slam +7, 13 (2d8+4)', 'Lightning heals it; fire gives it disadvantage. May go berserk at 40 HP or less. Immune to nonmagical weapons (except adamantine). Advantage on saves against magic. Immune to lightning and poison.'),
  m('Hill Giant', '5', 13, 105, [21, 8, 19, 5, 9, 6], 'Two attacks: greatclub +8, 18 (3d8+5), reach 10 ft.; or rock +8, 21 (3d10+5), range 60/240'),
  m('Troll', '5', 15, 84, [18, 13, 20, 7, 9, 7], 'Three attacks: bite +7, 7 (1d6+4) and two claws +7, 11 (2d6+4)', 'Regains 10 HP at the start of its turn unless it took fire or acid damage. Dies only if it starts its turn at 0 HP without regenerating.'),
  m('Chimera', '6', 14, 114, [19, 11, 19, 3, 14, 10], 'Three attacks: bite +7, 11 (2d6+4), horns +7, 10 (1d12+4) and claws +7, 11 (2d6+4)', 'Fire breath (recharge 5–6), 15-ft. cone: DC 15 DEX, 31 (7d8) fire or half. Flies 60 ft.'),
  m('Medusa', '6', 15, 127, [10, 15, 16, 12, 13, 15], 'Snake hair +5, 4 (1d4+2) plus 14 (4d6) poison and two shortswords +5, 5 (1d6+2); or two longbow +5, 6 (1d8+2) plus 7 (2d6) poison', 'Gaze within 30 ft.: DC 14 CON; fail by 5+ turns to stone at once, otherwise restrained and saves again. Averting the eyes avoids it.'),
  m('Wyvern', '6', 13, 110, [19, 10, 16, 5, 12, 6], 'Two attacks: bite +7, 11 (2d6+4) and stinger +7, 11 (2d6+4); claws +7, 13 (2d8+4) while flying', 'Stinger: DC 15 CON, 24 (7d6) poison or half. Flies 80 ft.'),
  m('Hydra', '8', 15, 172, [20, 12, 20, 2, 10, 7], 'One bite per head (starts with five): bite +8, 10 (1d10+5), reach 10 ft.', 'Loses a head for every 25 damage in one turn, then grows two back unless it took fire damage (+10 HP each). Extra reactions for opportunity attacks.'),
  m('Young Green Dragon', '8', 18, 136, [19, 12, 17, 16, 13, 15], 'Three attacks: bite +7, 15 (2d10+4) plus 7 (2d6) poison and two claws +7, 11 (2d6+4)', 'Poison breath (recharge 5–6), 30-ft. cone: DC 14 CON, 42 (12d6) or half. Flies 80 ft., swims 40 ft. Immune to poison.'),
  m('Stone Golem', '10', 17, 178, [22, 9, 20, 3, 11, 1], 'Two attacks: slam +10, 19 (3d8+6)', 'Slow (recharge 5–6), 10 ft.: DC 17 WIS or slowed for 1 minute. Immune to nonmagical weapons (except adamantine). Advantage on saves against magic. Immune to poison and psychic damage.'),
  m('Adult Red Dragon', '17', 19, 256, [27, 10, 25, 16, 13, 21], 'Frightful presence, then bite +14, 19 (2d10+8) plus 7 (2d6) fire and two claws +14, 15 (2d6+8)', 'Fire breath (recharge 5–6), 60-ft. cone: DC 21 DEX, 63 (18d6) or half. Frightful presence, 120 ft.: DC 19 WIS or frightened. Legendary resistance 3/day. 3 legendary actions: tail +14, 17 (2d8+8); wings DC 22 DEX. Immune to fire.'),
]

export const findMonsterPreset = (name: string) =>
  MONSTER_PRESETS.find((p) => p.name.toLowerCase() === name.trim().toLowerCase())

export const monsterInitBonus = (p: MonsterPreset) => modifier(p.scores[1])

/** The text kept with a monster in encounters and on its combat card. */
export function monsterStats(p: MonsterPreset): string {
  const scores = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'].map((k, i) => `${k} ${p.scores[i]}`).join(' · ')
  return [`CR ${p.cr} (${XP[p.cr]} XP) · ${scores}`, `Attacks: ${p.attacks}`, p.special && `Special: ${p.special}`]
    .filter(Boolean)
    .join('\n')
}

/** Combat spells first (damage, attack or save), then the rest, alphabetically. */
const combatFirst = (a: SrdSpell, b: SrdSpell) =>
  Number(!(a.damage || a.attack || a.save)) - Number(!(b.damage || b.attack || b.save)) || a.name.localeCompare(b.name)

/**
 * A monster with class levels, such as a goblin ranger: extra hit points for each level
 * (average hit die + CON modifier), and for casters a spellcasting line with DC, attack bonus,
 * slots and a starting spell list the DM can edit.
 * shortcut: class features other than hit points and spells (Sneak Attack, Rage, Extra Attack) are not added.
 */
export function withClassLevels(p: MonsterPreset, className: string, levels: number): { maxHp: number; stats: string } | null {
  const cls = findClassPreset(className)
  if (!cls || levels < 1) return null
  const con = modifier(p.scores[2])
  const maxHp = p.hp + levels * Math.max(1, Math.floor(cls.hitDie / 2) + 1 + con)
  const lines = [monsterStats(p), `Class: ${cls.name} ${levels} (+${levels} hit dice d${cls.hitDie}, proficiency +${profBonus(levels)})`]
  const slots = classSlots(cls.name, levels)
  if (cls.spellAbility && slots) {
    const mod = modifier(p.scores[['str', 'dex', 'con', 'int', 'wis', 'cha'].indexOf(cls.spellAbility)])
    const prof = profBonus(levels)
    const spells = availableSpells(cls.name, levels)
    const pick = [
      ...spells.filter((s) => s.level === 0).sort(combatFirst).slice(0, 2),
      ...slots.flatMap((n, i) => (n > 0 ? spells.filter((s) => s.level === i + 1).sort(combatFirst).slice(0, 2) : [])),
    ]
    const slotText = slots.map((n, i) => (n ? `${n}×${i + 1}` : '')).filter(Boolean).join(', ')
    if (pick.length) {
      lines.push(`Spellcasting (${cls.name}): DC ${8 + prof + mod}, +${prof + mod} to hit. Slots ${slotText || 'none'}`)
      lines.push(`Spells: ${pick.map((s) => s.name).join(', ')}`)
    }
  }
  return { maxHp, stats: lines.join('\n') }
}
