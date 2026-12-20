import { ROOM_BOUNDS } from './layout'

export interface NavPoint {
  x: number
  z: number
}

export interface NavRect {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

/** Clearance kept between a character's center and the walls or furniture, in meters. */
export const NAV_CHARACTER_RADIUS = 0.3

/** Grid resolution in meters. Fine enough for the room, coarse enough to keep A* cheap. */
export const NAV_CELL_SIZE = 0.25

const SQRT2 = Math.SQRT2
const COLS = Math.max(1, Math.round((ROOM_BOUNDS.maxX - ROOM_BOUNDS.minX) / NAV_CELL_SIZE))
const ROWS = Math.max(1, Math.round((ROOM_BOUNDS.maxZ - ROOM_BOUNDS.minZ) / NAV_CELL_SIZE))
const CELL_W = (ROOM_BOUNDS.maxX - ROOM_BOUNDS.minX) / COLS
const CELL_D = (ROOM_BOUNDS.maxZ - ROOM_BOUNDS.minZ) / ROWS
const CELL_COUNT = COLS * ROWS
const HEAP_CAPACITY = CELL_COUNT * 8 + 1
const WALK_MIN_X = ROOM_BOUNDS.minX + NAV_CHARACTER_RADIUS
const WALK_MAX_X = ROOM_BOUNDS.maxX - NAV_CHARACTER_RADIUS
const WALK_MIN_Z = ROOM_BOUNDS.minZ + NAV_CHARACTER_RADIUS
const WALK_MAX_Z = ROOM_BOUNDS.maxZ - NAV_CHARACTER_RADIUS
const ROOM_CENTER_X = (ROOM_BOUNDS.minX + ROOM_BOUNDS.maxX) / 2
const ROOM_CENTER_Z = (ROOM_BOUNDS.minZ + ROOM_BOUNDS.maxZ) / 2

const SYNC_PATH_SCRATCH = {
  inflated: new Float64Array(0),
  walkable: new Uint8Array(CELL_COUNT),
  g: new Float64Array(CELL_COUNT),
  cameFrom: new Int32Array(CELL_COUNT),
  closed: new Uint8Array(CELL_COUNT),
  path: new Int32Array(CELL_COUNT),
  heapNode: new Int32Array(HEAP_CAPACITY),
  heapF: new Float64Array(HEAP_CAPACITY),
  heapH: new Float64Array(HEAP_CAPACITY),
  heapSize: 0
}

const DIRECTIONS_IN_TIE_BREAK_ORDER: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1]
]

function isBlocked(x: number, z: number, rectCount: number): boolean {
  const rects = SYNC_PATH_SCRATCH.inflated
  for (let i = 0; i < rectCount; i++) {
    const o = i * 4
    if (x >= rects[o] && x <= rects[o + 1] && z >= rects[o + 2] && z <= rects[o + 3]) return true
  }
  return false
}

function cellCenterX(ix: number): number {
  return ROOM_BOUNDS.minX + (ix + 0.5) * CELL_W
}

function cellCenterZ(iz: number): number {
  return ROOM_BOUNDS.minZ + (iz + 0.5) * CELL_D
}

function cellCenter(index: number): NavPoint {
  const ix = index % COLS
  const iz = (index - ix) / COLS
  return { x: cellCenterX(ix), z: cellCenterZ(iz) }
}

function cellIndexAt(x: number, z: number): number {
  const ix = Math.min(COLS - 1, Math.max(0, Math.floor((x - ROOM_BOUNDS.minX) / CELL_W)))
  const iz = Math.min(ROWS - 1, Math.max(0, Math.floor((z - ROOM_BOUNDS.minZ) / CELL_D)))
  return iz * COLS + ix
}

function prepareGrid(obstacles: readonly NavRect[]): number {
  const count = obstacles.length
  const needed = count * 4
  if (SYNC_PATH_SCRATCH.inflated.length < needed)
    SYNC_PATH_SCRATCH.inflated = new Float64Array(needed)
  const rects = SYNC_PATH_SCRATCH.inflated
  for (let i = 0; i < count; i++) {
    const rect = obstacles[i]
    const o = i * 4
    rects[o] = Math.min(rect.minX, rect.maxX) - NAV_CHARACTER_RADIUS
    rects[o + 1] = Math.max(rect.minX, rect.maxX) + NAV_CHARACTER_RADIUS
    rects[o + 2] = Math.min(rect.minZ, rect.maxZ) - NAV_CHARACTER_RADIUS
    rects[o + 3] = Math.max(rect.minZ, rect.maxZ) + NAV_CHARACTER_RADIUS
  }

  const walkable = SYNC_PATH_SCRATCH.walkable
  const insideFloor = WALK_MIN_X <= WALK_MAX_X && WALK_MIN_Z <= WALK_MAX_Z
  for (let iz = 0; iz < ROWS; iz++) {
    const cz = cellCenterZ(iz)
    for (let ix = 0; ix < COLS; ix++) {
      const cx = cellCenterX(ix)
      let ok =
        insideFloor && cx >= WALK_MIN_X && cx <= WALK_MAX_X && cz >= WALK_MIN_Z && cz <= WALK_MAX_Z
      if (ok) ok = !isBlocked(cx, cz, count)
      walkable[iz * COLS + ix] = ok ? 1 : 0
    }
  }
  return count
}

function nearestWalkableCellIndex(x: number, z: number): number {
  const walkable = SYNC_PATH_SCRATCH.walkable
  let best = -1
  let bestDistance = Infinity
  for (let iz = 0; iz < ROWS; iz++) {
    const cz = cellCenterZ(iz)
    const dz = cz - z
    for (let ix = 0; ix < COLS; ix++) {
      const index = iz * COLS + ix
      if (!walkable[index]) continue
      const dx = cellCenterX(ix) - x
      const distance = dx * dx + dz * dz
      if (distance < bestDistance) {
        bestDistance = distance
        best = index
      }
    }
  }
  return best
}

function nearestWalkablePrepared(point: NavPoint, rectCount: number): NavPoint {
  if (WALK_MIN_X > WALK_MAX_X || WALK_MIN_Z > WALK_MAX_Z) {
    return { x: ROOM_CENTER_X, z: ROOM_CENTER_Z }
  }
  const px = Number.isFinite(point.x) ? point.x : ROOM_CENTER_X
  const pz = Number.isFinite(point.z) ? point.z : ROOM_CENTER_Z
  const x = Math.min(WALK_MAX_X, Math.max(WALK_MIN_X, px))
  const z = Math.min(WALK_MAX_Z, Math.max(WALK_MIN_Z, pz))
  if (!isBlocked(x, z, rectCount)) return { x, z }
  const index = nearestWalkableCellIndex(x, z)
  return index >= 0 ? cellCenter(index) : { x: ROOM_CENTER_X, z: ROOM_CENTER_Z }
}

function heuristic(index: number, goal: number): number {
  const ix = index % COLS
  const iz = (index - ix) / COLS
  const gx = goal % COLS
  const gz = (goal - gx) / COLS
  const dx = Math.abs(ix - gx)
  const dz = Math.abs(iz - gz)
  return dx + dz + (SQRT2 - 2) * Math.min(dx, dz)
}

function heapLess(fA: number, hA: number, nodeA: number, fB: number, hB: number, nodeB: number) {
  if (fA !== fB) return fA < fB
  if (hA !== hB) return hA < hB
  return nodeA < nodeB
}

function heapPush(node: number, f: number, h: number): void {
  let i = SYNC_PATH_SCRATCH.heapSize
  SYNC_PATH_SCRATCH.heapNode[i] = node
  SYNC_PATH_SCRATCH.heapF[i] = f
  SYNC_PATH_SCRATCH.heapH[i] = h
  SYNC_PATH_SCRATCH.heapSize = i + 1
  while (i > 0) {
    const parent = (i - 1) >> 1
    if (
      !heapLess(
        SYNC_PATH_SCRATCH.heapF[i],
        SYNC_PATH_SCRATCH.heapH[i],
        SYNC_PATH_SCRATCH.heapNode[i],
        SYNC_PATH_SCRATCH.heapF[parent],
        SYNC_PATH_SCRATCH.heapH[parent],
        SYNC_PATH_SCRATCH.heapNode[parent]
      )
    ) {
      break
    }
    const nodeTmp = SYNC_PATH_SCRATCH.heapNode[i]
    const fTmp = SYNC_PATH_SCRATCH.heapF[i]
    const hTmp = SYNC_PATH_SCRATCH.heapH[i]
    SYNC_PATH_SCRATCH.heapNode[i] = SYNC_PATH_SCRATCH.heapNode[parent]
    SYNC_PATH_SCRATCH.heapF[i] = SYNC_PATH_SCRATCH.heapF[parent]
    SYNC_PATH_SCRATCH.heapH[i] = SYNC_PATH_SCRATCH.heapH[parent]
    SYNC_PATH_SCRATCH.heapNode[parent] = nodeTmp
    SYNC_PATH_SCRATCH.heapF[parent] = fTmp
    SYNC_PATH_SCRATCH.heapH[parent] = hTmp
    i = parent
  }
}

function heapPop(): number {
  const size = SYNC_PATH_SCRATCH.heapSize - 1
  const top = SYNC_PATH_SCRATCH.heapNode[0]
  SYNC_PATH_SCRATCH.heapSize = size
  if (size === 0) return top
  SYNC_PATH_SCRATCH.heapNode[0] = SYNC_PATH_SCRATCH.heapNode[size]
  SYNC_PATH_SCRATCH.heapF[0] = SYNC_PATH_SCRATCH.heapF[size]
  SYNC_PATH_SCRATCH.heapH[0] = SYNC_PATH_SCRATCH.heapH[size]
  let i = 0
  for (;;) {
    const left = i * 2 + 1
    if (left >= size) break
    const right = left + 1
    let smallest = left
    if (
      right < size &&
      heapLess(
        SYNC_PATH_SCRATCH.heapF[right],
        SYNC_PATH_SCRATCH.heapH[right],
        SYNC_PATH_SCRATCH.heapNode[right],
        SYNC_PATH_SCRATCH.heapF[left],
        SYNC_PATH_SCRATCH.heapH[left],
        SYNC_PATH_SCRATCH.heapNode[left]
      )
    ) {
      smallest = right
    }
    if (
      !heapLess(
        SYNC_PATH_SCRATCH.heapF[smallest],
        SYNC_PATH_SCRATCH.heapH[smallest],
        SYNC_PATH_SCRATCH.heapNode[smallest],
        SYNC_PATH_SCRATCH.heapF[i],
        SYNC_PATH_SCRATCH.heapH[i],
        SYNC_PATH_SCRATCH.heapNode[i]
      )
    ) {
      break
    }
    const nodeTmp = SYNC_PATH_SCRATCH.heapNode[i]
    const fTmp = SYNC_PATH_SCRATCH.heapF[i]
    const hTmp = SYNC_PATH_SCRATCH.heapH[i]
    SYNC_PATH_SCRATCH.heapNode[i] = SYNC_PATH_SCRATCH.heapNode[smallest]
    SYNC_PATH_SCRATCH.heapF[i] = SYNC_PATH_SCRATCH.heapF[smallest]
    SYNC_PATH_SCRATCH.heapH[i] = SYNC_PATH_SCRATCH.heapH[smallest]
    SYNC_PATH_SCRATCH.heapNode[smallest] = nodeTmp
    SYNC_PATH_SCRATCH.heapF[smallest] = fTmp
    SYNC_PATH_SCRATCH.heapH[smallest] = hTmp
    i = smallest
  }
  return top
}

function search(startCell: number, goalCell: number): number {
  const { walkable, g, cameFrom, closed } = SYNC_PATH_SCRATCH
  g.fill(Infinity)
  cameFrom.fill(-1)
  closed.fill(0)
  SYNC_PATH_SCRATCH.heapSize = 0

  g[startCell] = 0
  const startH = heuristic(startCell, goalCell)
  heapPush(startCell, startH, startH)
  let best = startCell
  let bestH = startH

  while (SYNC_PATH_SCRATCH.heapSize > 0) {
    const node = heapPop()
    if (closed[node]) continue
    closed[node] = 1
    const h = heuristic(node, goalCell)
    if (h < bestH || (h === bestH && node < best)) {
      bestH = h
      best = node
    }
    if (node === goalCell) {
      best = goalCell
      break
    }

    const ix = node % COLS
    const iz = (node - ix) / COLS
    for (let d = 0; d < DIRECTIONS_IN_TIE_BREAK_ORDER.length; d++) {
      const dx = DIRECTIONS_IN_TIE_BREAK_ORDER[d][0]
      const dz = DIRECTIONS_IN_TIE_BREAK_ORDER[d][1]
      const nx = ix + dx
      const nz = iz + dz
      if (nx < 0 || nx >= COLS || nz < 0 || nz >= ROWS) continue
      const next = nz * COLS + nx
      if (!walkable[next] || closed[next]) continue
      if (dx !== 0 && dz !== 0) {
        if (!walkable[iz * COLS + nx] || !walkable[nz * COLS + ix]) continue
      }
      const step = dx !== 0 && dz !== 0 ? SQRT2 : 1
      const tentative = g[node] + step
      if (tentative < g[next]) {
        g[next] = tentative
        cameFrom[next] = node
        const nextH = heuristic(next, goalCell)
        heapPush(next, tentative + nextH, nextH)
      }
    }
  }

  let length = 0
  let cursor = best
  while (cursor !== -1 && length < CELL_COUNT) {
    SYNC_PATH_SCRATCH.path[length++] = cursor
    cursor = cameFrom[cursor]
  }
  for (let i = 0, j = length - 1; i < j; i++, j--) {
    const tmp = SYNC_PATH_SCRATCH.path[i]
    SYNC_PATH_SCRATCH.path[i] = SYNC_PATH_SCRATCH.path[j]
    SYNC_PATH_SCRATCH.path[j] = tmp
  }
  return length
}

function segmentBlocked(a: NavPoint, b: NavPoint, rectCount: number): boolean {
  const rects = SYNC_PATH_SCRATCH.inflated
  const dx = b.x - a.x
  const dz = b.z - a.z
  for (let i = 0; i < rectCount; i++) {
    const o = i * 4
    let tMin = 0
    let tMax = 1
    if (dx === 0) {
      if (a.x < rects[o] || a.x > rects[o + 1]) continue
    } else {
      let t1 = (rects[o] - a.x) / dx
      let t2 = (rects[o + 1] - a.x) / dx
      if (t1 > t2) {
        const tmp = t1
        t1 = t2
        t2 = tmp
      }
      if (t1 > tMin) tMin = t1
      if (t2 < tMax) tMax = t2
      if (tMin > tMax) continue
    }
    if (dz === 0) {
      if (a.z < rects[o + 2] || a.z > rects[o + 3]) continue
    } else {
      let t1 = (rects[o + 2] - a.z) / dz
      let t2 = (rects[o + 3] - a.z) / dz
      if (t1 > t2) {
        const tmp = t1
        t1 = t2
        t2 = tmp
      }
      if (t1 > tMin) tMin = t1
      if (t2 < tMax) tMax = t2
      if (tMin > tMax) continue
    }
    return true
  }
  return false
}

function smooth(points: readonly NavPoint[], rectCount: number): NavPoint[] {
  const count = points.length
  if (count <= 2) return points.slice()
  const result: NavPoint[] = [points[0]]
  let i = 0
  while (i < count - 1) {
    let next = i + 1
    for (let j = count - 1; j > i + 1; j--) {
      if (!segmentBlocked(points[i], points[j], rectCount)) {
        next = j
        break
      }
    }
    result.push(points[next])
    i = next
  }
  return result
}

function pushUnique(points: NavPoint[], point: NavPoint): void {
  const last = points[points.length - 1]
  if (last && Math.abs(last.x - point.x) < 1e-6 && Math.abs(last.z - point.z) < 1e-6) return
  points.push(point)
}

/**
 * Returns the nearest point a character may stand on. A point already inside the walkable
 * floor is kept as-is; otherwise it is clamped to the floor and snapped to the nearest
 * walkable grid cell center.
 */
export function nearestWalkable(point: NavPoint, obstacles: readonly NavRect[]): NavPoint {
  const rectCount = prepareGrid(obstacles)
  return nearestWalkablePrepared(point, rectCount)
}

/**
 * Plans a path from start to goal around the given axis-aligned obstacles.
 * The grid covers the room floor and obstacles are inflated by the character radius.
 * Goals are clamped to the nearest walkable cell. The result starts at the clamped start
 * and ends at the clamped goal, with intermediate waypoints smoothed by line of sight.
 * If the goal is unreachable, the path ends at the reachable cell closest to the goal.
 */
export function findRoomPath(
  start: NavPoint,
  goal: NavPoint,
  obstacles: readonly NavRect[]
): NavPoint[] {
  const rectCount = prepareGrid(obstacles)
  let startPoint = nearestWalkablePrepared(start, rectCount)
  let endPoint = nearestWalkablePrepared(goal, rectCount)

  let startCell = cellIndexAt(startPoint.x, startPoint.z)
  if (!SYNC_PATH_SCRATCH.walkable[startCell]) {
    const index = nearestWalkableCellIndex(startPoint.x, startPoint.z)
    if (index < 0) return [startPoint]
    startCell = index
    startPoint = cellCenter(startCell)
  }
  let goalCell = cellIndexAt(endPoint.x, endPoint.z)
  if (!SYNC_PATH_SCRATCH.walkable[goalCell]) {
    const index = nearestWalkableCellIndex(endPoint.x, endPoint.z)
    if (index < 0) return [startPoint]
    goalCell = index
    endPoint = cellCenter(goalCell)
  }

  if (Math.abs(startPoint.x - endPoint.x) < 1e-6 && Math.abs(startPoint.z - endPoint.z) < 1e-6) {
    return [startPoint]
  }

  const raw: NavPoint[] = []
  pushUnique(raw, startPoint)
  if (startCell === goalCell) {
    pushUnique(raw, cellCenter(startCell))
  } else {
    const length = search(startCell, goalCell)
    for (let i = 0; i < length; i++) pushUnique(raw, cellCenter(SYNC_PATH_SCRATCH.path[i]))
  }
  pushUnique(raw, endPoint)

  return smooth(raw, rectCount)
}
