import { useState, type ReactNode } from 'react'
import { newId } from '../domain/combat'
import { PIECE_KINDS, connectStairs, deleteQuestion, dependentsOf, endsElsewhere, findSpot, mergePieces, mergeable, newFloor, normalizeBuilding, otherEnd, removePieces, roomsAtDoor, splitPiece, type Direction, type Side } from '../domain/map'
import type { Building, Floor, Id, MapItem, MapPiece, PieceKind, Scene } from '../domain/types'
import { useStore } from '../store'
import { MapCanvas } from './MapCanvas'
import { SceneCard } from './StoryTab'

/** Where the DM is on the map. Kept by the app, so leaving the tab for a fight does not lose the place. */
export interface MapView {
  editing: boolean
  /** The open building, '' for the town. */
  openId: Id
  floorId: Id
  selectedId: Id
}

interface ViewProps {
  view: MapView
  setView: (view: MapView) => void
  onFight: () => void
}

const TOOL_NAMES: Record<PieceKind, string> = { room: 'Room', door: 'Door', stairs: 'Stairs', feature: 'Feature' }
const DEFAULT_SIZE: Record<PieceKind, { w: number; h: number }> = {
  room: { w: 8, h: 6 },
  door: { w: 1, h: 1 },
  stairs: { w: 2, h: 3 },
  feature: { w: 2, h: 2 },
}

const remove = (building: Building) => {
  const inside = building.floors.reduce((n, f) => n + f.pieces.length, 0)
  const question = deleteQuestion(building.name || 'Unnamed building', [
    [building.floors.length, 'floor'],
    [inside, 'item inside'],
  ])
  if (confirm(question)) useStore.getState().removeBuilding(building.id)
}

const SIDES: Record<Side, string> = { left: 'on the left', right: 'on the right', above: 'above', below: 'below' }

const noSpace = () => alert('There is no free space left for that. Move or shrink something first.')

/** The map workspace: tools on the left, the map in the middle, the selected item on the right. */
function Studio({ title, onBack, editing, modeButtons, rail, panel, scene, children }: {
  title: string
  onBack?: () => void
  editing: boolean
  modeButtons: ReactNode
  rail: ReactNode
  /** Edit mode: the selected item. */
  panel: ReactNode
  /** Play mode: the scene that happens here. */
  scene?: ReactNode
  children: ReactNode
}) {
  return (
    <div className={`studio ${editing ? 'editing' : scene ? 'with-scene' : ''}`}>
      <div className="studio-head">
        {onBack && (
          <button className="btn" onClick={onBack}>
            Back to town
          </button>
        )}
        <h2>{title}</h2>
        <span className="spacer" />
        {modeButtons}
      </div>
      {rail && <div className="studio-rail">{rail}</div>}
      {children}
      {editing && <div className="studio-panel">{panel}</div>}
      {!editing && scene && <div className="studio-panel">{scene}</div>}
    </div>
  )
}

function Inspector({ item, noun, onChange, onDelete, children }: {
  item: MapItem
  noun: string
  onChange: (patch: Partial<Pick<MapItem, 'name' | 'hidden' | 'sceneId'>>) => void
  onDelete: () => void
  children?: ReactNode
}) {
  return (
    <>
      <h3>{noun}</h3>
      <input placeholder={`${noun} name`} aria-label={`${noun} name`} value={item.name} onChange={(e) => onChange({ name: e.target.value })} />
      <label>
        <input type="checkbox" checked={item.hidden} onChange={(e) => onChange({ hidden: e.target.checked })} /> Hidden from players
      </label>
      {children}
      <button className="btn" onClick={onDelete}>
        Delete {noun.toLowerCase()}
      </button>
    </>
  )
}

function ScenePicker({ item, onChange }: { item: MapItem; onChange: (patch: { sceneId: Id }) => void }) {
  const scenes = useStore((s) => s.scenes)
  return (
    <label className="stacked">
      Scene that happens here
      <select value={scenes.some((s) => s.id === item.sceneId) ? item.sceneId : ''} onChange={(e) => onChange({ sceneId: e.target.value })}>
        <option value="">No scene</option>
        {scenes.map((s) => (
          <option key={s.id} value={s.id}>
            {s.title || 'Untitled scene'}
          </option>
        ))}
      </select>
      {scenes.length === 0 && <span className="muted">Write scenes on the Story tab first.</span>}
    </label>
  )
}

const Keys = () => <p className="muted">Arrow keys move the selected item, Shift+arrows resize it, Backspace deletes it.</p>

export function MapTab({ view, setView, onFight }: ViewProps) {
  const buildings = useStore((s) => s.buildings)
  const scenes = useStore((s) => s.scenes)
  const act = useStore.getState()
  const { editing, openId, selectedId } = view
  const setSelectedId = (id: Id) => setView({ ...view, selectedId: id })
  const setEditing = (on: boolean) => setView({ ...view, editing: on, selectedId: '' })
  const [blank] = useState(() => normalizeBuilding({ w: 5, h: 4 }))
  const open = buildings.find((b) => b.id === openId)
  const selected = buildings.find((b) => b.id === selectedId)

  const enter = (id: Id) => {
    setView({ ...view, openId: id, floorId: '', selectedId: '' })
    const scene = scenes.find((s) => s.id === buildings.find((b) => b.id === id)?.sceneId)
    if (scene && !editing) act.setActiveScene(scene.id)
  }

  const modeButtons = (
    <div role="group" aria-label="Map mode">
      <button className={`btn ${editing ? 'primary' : ''}`} aria-pressed={editing} onClick={() => setEditing(true)}>
        Edit
      </button>{' '}
      <button
        className={`btn ${editing ? '' : 'primary'}`}
        aria-pressed={!editing}
        onClick={() => setEditing(false)}
      >
        Play
      </button>
    </div>
  )

  if (open) return <Interior key={open.id} building={open} view={view} setView={setView} onFight={onFight} modeButtons={modeButtons} onBack={() => enter('')} />

  const add = ({ x, y, w, h }: MapItem) => setSelectedId(act.addBuilding({ x, y, w, h }))

  return (
    <Studio
      title="Town map"
      editing={editing}
      modeButtons={modeButtons}
      rail={
        editing && (
          <button
            className="btn"
            onClick={() => {
              const spot = findSpot(buildings, blank)
              if (spot) add(spot)
              else noSpace()
            }}
          >
            Add building
          </button>
        )
      }
      panel={
        selected ? (
          <Inspector item={selected} noun="Building" onChange={(patch) => act.updateBuilding(selected.id, patch)} onDelete={() => remove(selected)}>
            <ScenePicker item={selected} onChange={(patch) => act.updateBuilding(selected.id, patch)} />
            <button className="btn primary" onClick={() => enter(selected.id)}>
              Open interior
            </button>
          </Inspector>
        ) : (
          <>
            <h3>Drawing the town</h3>
            <p className="muted">Drag on open ground to draw a building. Click a building to select it, then drag it to move it or drag its corner to resize.</p>
            <Keys />
          </>
        )
      }
    >
      <MapCanvas
        label="Town map"
        look="town"
        noun={() => 'Building'}
        caption={(b) => b.name}
        items={buildings}
        editing={editing}
        draw="empty"
        blank={blank}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onAdd={add}
        onPlace={(moved) => moved.forEach(({ id, x, y, w, h }) => act.updateBuilding(id, { x, y, w, h }))}
        onDelete={remove}
        onOpen={(b) => enter(b.id)}
        sceneOf={(b) => scenes.find((s) => s.id === b.sceneId)}
      />
    </Studio>
  )
}

function Interior({ building, view, setView, onFight, modeButtons, onBack }: ViewProps & { building: Building; modeButtons: ReactNode; onBack: () => void }) {
  const scenes = useStore((s) => s.scenes)
  const { editing, floorId, selectedId } = view
  const setSelectedId = (id: Id) => setView({ ...view, selectedId: id })
  const openFloor = (id: Id) => setView({ ...view, floorId: id, selectedId: '' })
  const [sceneShown, setSceneShown] = useState(true)
  const [tool, setTool] = useState<PieceKind | 'select'>('room')
  const [stairsGo, setStairsGo] = useState<Direction>('up')
  /** The piece a merge button is about, pointed out on the map. */
  const [hintId, setHintId] = useState<Id>('')
  const floors = building.floors
  const floor = floors.find((f) => f.id === floorId) ?? floors.find((f) => f.name === 'Ground floor') ?? floors[0]
  const selected = floor?.pieces.find((p) => p.id === selectedId)

  const setFloors = (next: Floor[]) => useStore.getState().updateBuilding(building.id, { floors: next })
  const setPieces = (pieces: MapPiece[]) => setFloors(floors.map((f) => (f.id === floor.id ? { ...f, pieces } : f)))

  const blank: MapPiece = { id: '', name: '', x: 0, y: 0, w: 1, h: 1, hidden: false, sceneId: '', kind: tool === 'select' ? 'room' : tool }
  const addPiece = (piece: MapPiece) => {
    const added = { ...piece, id: newId() }
    if (added.kind === 'stairs') return connect(added, stairsGo)
    setPieces([...floor.pieces, added])
    setSelectedId(added.id)
  }

  const connect = (stairs: MapPiece, go: Direction) => {
    const next = connectStairs(floors, floor.id, stairs, go)
    if (!next) return alert('The floor these stairs lead to has no free space for them.')
    setStairsGo(go)
    setFloors(next)
    setView({ ...view, floorId: floor.id, selectedId: stairs.id })
  }

  const removePiece = (piece: MapPiece) => {
    const dependents = dependentsOf(floor.pieces, piece)
    const gone = [piece, ...dependents]
    const question = deleteQuestion(piece.name || (piece.kind === 'stairs' ? 'these stairs' : `this ${piece.kind}`), [
      [dependents.filter((d) => d.kind === 'door').length, 'door'],
      [dependents.filter((d) => d.kind !== 'door').length, 'item inside'],
      [endsElsewhere(floors, gone), 'staircase on another floor'],
    ])
    if (confirm(question)) setFloors(removePieces(floors, gone))
  }

  const merge = (piece: MapPiece, other: MapPiece) => {
    const merged = mergePieces(floor.pieces, piece, other)
    if (!merged) return
    const doors = merged.lostDoors
    if (doors && !confirm(`Merge these rooms? The wall between them goes, and ${doors === 1 ? 'the door' : `the ${doors} doors`} on it will be deleted.`)) return
    setHintId('')
    setPieces(merged.pieces)
  }

  const split = (piece: MapPiece) => {
    const pieces = splitPiece(floor.pieces, piece)
    if (pieces) setPieces(pieces)
    else alert('Something stands where a wall would come back. Move it first.')
  }

  const shapeControls = (piece: MapPiece) => {
    const noun = piece.kind
    const others = mergeable(floor.pieces, piece)
    return (
      <>
        {others.map(({ piece: other, side }) => (
          <button
            key={other.id}
            className="btn"
            onClick={() => merge(piece, other)}
            onPointerEnter={() => setHintId(other.id)}
            onPointerLeave={() => setHintId('')}
            onFocus={() => setHintId(other.id)}
            onBlur={() => setHintId('')}
          >
            Merge with {other.name ? `“${other.name}”` : `the ${noun} ${SIDES[side]}`}
          </button>
        ))}
        {piece.parts && (
          <button className="btn" onClick={() => split(piece)}>
            Split into {piece.parts.length} pieces
          </button>
        )}
        <p className="muted">
          {others.length > 0
            ? `Merging makes one ${noun} that keeps this one's name${noun === 'room' ? ' and scene' : ''}.`
            : piece.parts
              ? 'Split it to change its size.'
              : `For an L or C shape, put another ${noun} right against this one, then merge them.`}
        </p>
      </>
    )
  }

  const addFloor = (where: 'above' | 'below') => {
    const added = newFloor(where === 'above' ? (floors.length ? 'Upper floor' : 'Ground floor') : 'Cellar')
    setFloors(where === 'above' ? [...floors, added] : [added, ...floors])
    openFloor(added.id)
  }

  const removeFloor = () => {
    const question = deleteQuestion(floor.name || 'this floor', [
      [floor.pieces.length, 'item inside'],
      [endsElsewhere(floors, floor.pieces), 'staircase on another floor'],
    ])
    if (confirm(question)) {
      setFloors(removePieces(floors, floor.pieces).filter((f) => f.id !== floor.id))
      openFloor('')
    }
  }

  // Rooms at the bottom, doors on top.
  const layer = (p: MapPiece) => (p.kind === 'room' ? 0 : p.kind === 'door' ? 2 : 1)
  const pieces = floor ? [...floor.pieces].sort((a, b) => layer(a) - layer(b)) : []

  const sceneOf = (item: MapItem): Scene | undefined => scenes.find((s) => s.id === item.sceneId)
  /** The scene of the chosen room, or else of the building itself. */
  const scene = (selected && sceneOf(selected)) ?? sceneOf(building)

  const roomOf = (piece: MapPiece) => floor.pieces.find((r) => dependentsOf(floor.pieces, r).includes(piece))

  /** Play mode: clicking a room, or something in it, chooses that room. Clicking stairs takes them. */
  const chooseRoom = (piece: MapPiece) => {
    const end = otherEnd(floors, piece)
    const room = end ? end.room : piece.kind === 'room' ? piece : roomOf(piece)
    if (!room && !end) return
    setView({ ...view, floorId: end?.floor.id ?? floor.id, selectedId: room?.id ?? '' })
    if (!room) return
    setSceneShown(true)
    const here = sceneOf(room)
    if (here) useStore.getState().setActiveScene(here.id)
  }

  const doorNote = (door: MapPiece) => {
    const names = roomsAtDoor(floor.pieces, door).map((r) => r.name || 'an unnamed room')
    return names.length > 1 ? `Links ${names.join(' and ')}.` : `Leads out of ${names[0] ?? 'nowhere'}. Put another room against this wall to link them.`
  }

  const stairsNote = (stairs: MapPiece) => {
    const end = otherEnd(floors, stairs)
    if (!end) return 'These stairs do not lead anywhere yet. Choose up or down.'
    const there = end.floor.name || 'an unnamed floor'
    if (!end.room) return `Leads ${end.go} to ${there}, but the other end is not in a room yet. Draw a room around it.`
    const here = roomOf(stairs)
    return `Links ${here ? here.name || 'an unnamed room' : 'the space outside the rooms'} to ${end.room.name || 'an unnamed room'} (${there}).`
  }

  const directions = (chosen: Direction | undefined, onChoose: (go: Direction) => void) => (
    <div className="card-line" role="group" aria-label="Where the stairs lead">
      {(['up', 'down'] as const).map((go) => (
        <button key={go} className={`btn grow ${chosen === go ? 'primary' : ''}`} aria-pressed={chosen === go} onClick={() => chosen !== go && onChoose(go)}>
          {go === 'up' ? '↑ Up' : '↓ Down'}
        </button>
      ))}
    </div>
  )

  const selectedEnd = selected && otherEnd(floors, selected)

  const rail = (
    <>
      {editing && floor && (
        <div className="studio-group" role="group" aria-label="Tools">
          <h3>Tools</h3>
          {(['select', ...PIECE_KINDS] as const).map((t) => (
            <button key={t} className={`btn ${tool === t ? 'primary' : ''}`} aria-pressed={tool === t} onClick={() => setTool(t)}>
              {t === 'select' ? 'Select / move' : TOOL_NAMES[t]}
            </button>
          ))}
        </div>
      )}
      <div className="studio-group" role="group" aria-label="Floors">
        <h3>Floors</h3>
        {editing && (
          <button className="btn" onClick={() => addFloor('above')}>
            + Above
          </button>
        )}
        {/* Stacked like the building itself: highest floor on top. */}
        {[...floors].reverse().map((f) => (
          <button
            key={f.id}
            className={`btn ${f.id === floor?.id ? 'primary' : ''}`}
            aria-pressed={f.id === floor?.id}
            onClick={() => openFloor(f.id)}
          >
            {f.name || 'Unnamed floor'}
          </button>
        ))}
        {editing && (
          <button className="btn" onClick={() => addFloor('below')}>
            + Below
          </button>
        )}
      </div>
    </>
  )

  const panel = !floor ? null : selected ? (
    <Inspector
      item={selected}
      noun={TOOL_NAMES[selected.kind]}
      onChange={(patch) => setPieces(floor.pieces.map((p) => (p.id === selected.id ? { ...p, ...patch } : p)))}
      onDelete={() => removePiece(selected)}
    >
      {(selected.kind === 'room' || selected.kind === 'feature') && shapeControls(selected)}
      {selected.kind === 'door' && <p className="muted">{doorNote(selected)}</p>}
      {selected.kind === 'stairs' && (
        <>
          {directions(selectedEnd?.go, (go) => connect(selected, go))}
          <p className="muted">{stairsNote(selected)}</p>
          {selectedEnd && (
            <button className="btn" onClick={() => setView({ ...view, floorId: selectedEnd.floor.id, selectedId: selectedEnd.piece.id })}>
              Go to the other end
            </button>
          )}
        </>
      )}
      {selected.kind === 'room' && (
        <ScenePicker item={selected} onChange={(patch) => setPieces(floor.pieces.map((p) => (p.id === selected.id ? { ...p, ...patch } : p)))} />
      )}
    </Inspector>
  ) : (
    <>
      <h3>Floor</h3>
      <input
        aria-label="Floor name"
        placeholder="Floor name"
        value={floor.name}
        onChange={(e) => setFloors(floors.map((f) => (f.id === floor.id ? { ...f, name: e.target.value } : f)))}
      />
      <button className="btn" onClick={removeFloor}>
        Delete floor
      </button>
      {tool === 'select' ? (
        <p className="muted">Click an item to select it, then drag it to move it or drag its corner to resize. A room takes everything inside along.</p>
      ) : (
        <>
          <p className="muted">
            {tool === 'room'
              ? 'Drag to draw a room. Rooms can share a wall but not overlap.'
              : tool === 'door'
                ? 'Click near a wall to put a door on it, or drag along the wall for a wider one. On a wall two rooms share, it links them.'
                : tool === 'stairs'
                  ? 'Click or drag to place stairs. They get a matching end on the next floor, which is added if there is none.'
                  : `Click or drag to place a ${tool}. It has to fit inside a room's walls, or stand clear of them.`}
          </p>
          {tool === 'stairs' && directions(stairsGo, setStairsGo)}
          <button
            className="btn"
            onClick={() => {
              const spot = findSpot(floor.pieces, { ...blank, ...DEFAULT_SIZE[tool] })
              if (spot) addPiece(spot)
              else noSpace()
            }}
          >
            Add {TOOL_NAMES[tool].toLowerCase()}
          </button>
        </>
      )}
      <Keys />
    </>
  )

  return (
    <Studio
      title={building.name || 'Unnamed building'}
      onBack={onBack}
      editing={editing}
      modeButtons={
        <>
          {!editing && scene && (
            <button className="btn" aria-pressed={sceneShown} onClick={() => setSceneShown(!sceneShown)}>
              {sceneShown ? 'Hide scene' : 'Show scene'}
            </button>
          )}
          {modeButtons}
        </>
      }
      rail={rail}
      panel={panel}
      scene={scene && sceneShown && <SceneCard key={scene.id} scene={scene} onFight={onFight} />}
    >
      {!floor ? (
        <p className="empty">This building has no floors.</p>
      ) : (
        <MapCanvas
          key={floor.id}
          label={`${floor.name || 'Floor'} plan`}
          look="interior"
          noun={(p) => TOOL_NAMES[p.kind]}
          caption={(p) => [{ up: '↑', down: '↓', none: '' }[otherEnd(floors, p)?.go ?? 'none'], p.name].filter(Boolean).join(' ')}
          items={pieces}
          editing={editing}
          draw={tool === 'select' ? 'never' : 'anywhere'}
          blank={blank}
          selectedId={selectedId}
          hintId={hintId}
          onSelect={setSelectedId}
          onAdd={addPiece}
          onPlace={(moved) => setPieces(floor.pieces.map((p) => moved.find((m) => m.id === p.id) ?? p))}
          onDelete={removePiece}
          onOpen={chooseRoom}
          sceneOf={sceneOf}
        />
      )}
    </Studio>
  )
}
