import { describe, expect, it } from 'vitest'
import { mergeSaved, useStore } from './store'

const setup = (title: string) => ({ title, premise: '', players: 3, level: 4, firstScene: '' })
const state = () => useStore.getState()

describe('saved adventures', () => {
  it('creates players and a first scene, and keeps the previous adventure', () => {
    state().newAdventure(setup('First'))
    expect(state().party.map((p) => p.level)).toEqual([4, 4, 4])
    expect(state().scenes[0].title).toBe('Opening scene')
    expect(state().saved).toEqual([])

    state().newAdventure(setup('Second'))
    expect(state().saved.map((a) => a.data.title)).toEqual(['First'])
  })

  it('swaps adventures without losing or duplicating any', () => {
    state().openAdventure(state().saved[0].id)
    expect(state().title).toBe('First')
    expect(state().saved.map((a) => a.data.title)).toEqual(['Second'])
  })

  it('keeps the open adventure when a session file is loaded, and ignores bad files', () => {
    expect(state().importData('nope')).toBeTruthy()
    expect(state().title).toBe('First')

    // Exports from before adventures had a title must still load.
    expect(state().importData('{"app":"dndmachine","version":1,"notes":"old"}')).toBeNull()
    expect(state()).toMatchObject({ title: '', notes: 'old' })
    expect(state().saved.map((a) => a.data.title)).toEqual(['First', 'Second'])
  })
})

describe('town map', () => {
  it('keeps each adventure its own buildings, and loads exports that have none', () => {
    state().newAdventure(setup('Town'))
    const id = state().addBuilding({ x: 38, y: 0, w: 5, h: 2 })
    expect(state().buildings[0]).toMatchObject({ x: 35, w: 5, hidden: false })
    state().updateBuilding(id, { name: 'Inn', hidden: true })

    state().newAdventure(setup('Elsewhere'))
    expect(state().buildings).toEqual([])
    state().openAdventure(state().saved[0].id)
    expect(state().buildings[0]).toMatchObject({ name: 'Inn', hidden: true })

    expect(state().importData('{"app":"dndmachine","version":1}')).toBeNull()
    expect(state().buildings).toEqual([])
  })
})

describe('autosave from before interiors', () => {
  it('loads buildings that have no floors', () => {
    const loaded = mergeSaved({ buildings: [{ id: 'b', name: 'Inn', x: 1, y: 1, w: 3, h: 3 }] }, state())
    expect(loaded.buildings[0].floors).toHaveLength(1)
  })
})
