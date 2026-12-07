// Map layout: constants, places and the geometric helpers that decide where
// the visitor may stand. Pure maths, no rendering, so it can be unit-tested.
//
// Knobs for the ground. Each note says what raising that number does.

// Sand plateau and how far you can walk, in metres.
export const REACH = 1000

// Desert mesh. Lower step = more segments (heavier, smoother dunes).
export const desert = {
  step: 28, // plateau: metres along one quad
  basinStep: 36, // lower desert west of the cliff
  cliffAlong: 24, // divisions along the cliff face
  cliffDown: 4, // divisions from the lip down to the basin
  duneSkip: 4, // keep every Nth baked dune sample (1 = full shape, heavier)
  // Most divisions along the long side of the sand and the dune field.
  segments: 149,
  // Dune tiles farther than this from the camera are not drawn. The fog hides
  // them anyway (FogExp2 0.006 leaves under 1% at 420 m). 0 draws every tile.
  cullDistance: 420,
}

// Mountain textures by distance from the camera, in metres.
// Close until GROUND_DETAIL, mid until GROUND_DETAIL_MID,
// then fade to far over GROUND_DETAIL_FADE. Sizes: textureCap.
export const GROUND_DETAIL = 12
export const GROUND_DETAIL_MID = 100
export const GROUND_DETAIL_FADE = 40

// Height of the two summit pads, in metres. Also lifts the tent and the ornithopter.
export const TOP = 9.2

// How far each model stays detailed, in metres from the camera.
// mid: thinned mesh. far: hidden. Other props still use wrapLod defaults.
export const tentLod = { mid: 150, far: 200 }
export const ornithopterLod = { mid: 150, far: 200 }

// Longest edge of each object's maps, in pixels, after load. The files are
// 2048; 2048 keeps them as-is. 1024 is 4× less VRAM, 512 is 16× less.
export const textureCap = {
  kiosk: 256,
  citadel: 2048,
  lantern: 123,
  tent: 512,
  ornithopter: 256,
  mountainClose: 4096,
  mountainMid: 1024,
  mountainFar: 256,
}

// Wing pose, in degrees, around each socket. Applied in craft axes:
// x pitches, y sweeps, z lifts. y and z are mirrored on the left side.
export const wingRotation = { x: -20, y: 76, z: 0 }

// Rear ramp, in the craft's own space. x y z move it, in file units.
// rx ry rz turn it, in degrees, around the hinge. rx -16 is the seated ramp.
export const ramp = { x: 0, y: 0, z: 80, rx: -16, ry: 0, rz: 0 }

// Building. The mountain range has its own centre in mountainGrid.
// y lifts the flat pad and the building, in metres. 0 keeps the sunk rock height.
// yaw turns it, in degrees. 0 keeps the door facing the path.
export const court = { x: 20, z: -58, y: -2, yaw: -20 }

// Wall lanterns inside the citadel, in the building's own frame, in metres.
// x right, z toward the door, y up from the floor. yaw turns it, in degrees.
// 0 faces the courtyard. Leave yaw out to face the courtyard from that wall.
export const lanterns = [
  { x: 5.57, y: 4.3, z: -0.39 },
  { x: -5.57, y: 4.3, z: -0.39 },
  { x: 0, y: 4.3, z: -7.5 },
]

// Wall panels in the building frame, four corners each, in click order.
export const wallPanels = {
  portrait: [
    [-5.73, 3.62, 0.12],
    [-5.28, 3.62, 1.76],
    [-5.29, 1.73, 1.78],
    [-5.73, 1.73, 0.09],
  ],
  quote: [
    [-5.75, 3.77, -0.45],
    [-5.37, 3.73, -2.85],
    [-5.35, 1.47, -2.87],
    [-5.75, 1.42, -0.46],
  ],
  studies: [
    [5.29, 3.90, -3.02],
    [5.73, 3.94, -0.86],
    [5.73, 1.50, -0.90],
    [5.27, 1.44, -3.03],
  ],
  skills: [
    [5.73, 3.86, -0.21],
    [5.27, 3.79, 1.78],
    [5.26, 1.46, 1.79],
    [5.73, 1.50, -0.21],
  ],
}

// y lifts that flat pad, in metres. 0 keeps the rock height under it.
export const places = {
  hub: { x: 0, z: 0, r: 7.4 },
  data: { x: 7, z: -135, r: 48, y: 2 },
  make: { x: 10, z: -90, r: 2, y: 0 },
  intl: { x: court.x, z: court.z, r: 6 },
}

// One copy of the height map, plus a mirror on the -z side of that tile.
// columns and rows above 1 add mirrored copies, with a seam between them.
export const mountainGrid = {
  // Centre of the range. Shifted east with the extra column so the original tiles stay put.
  x: 110,
  z: -124, // centre of both tiles; the original tile stays on the +z half
  rotation: 0, // turns the whole range counterclockwise, in radians
  // Yaw of the mirrored tile only, in radians, around the west end of the
  // shared edge. Positive swings that copy east. The join is the yellow line
  // on the sketch: halfway between the two overlapping edges.
  copyYaw: 0.4,
  columns: 2, // the original column, plus one more on the east, away from the desert
  rows: 2, // another mirrored copy along z, so the range gets longer
  tileWidth: 200, // stretches each copy east–west; hills look broader and coarser
  tileDepth: 200, // stretches each copy along z; same, unless segments rises too
  height: 40, // peaks rise; this is the metres from the foot to the highest point
  base: 0, // lifts the whole range off the sand
  segments: 2600, // finer mesh and heavier; past ~512 it only subdivides the same height grid
  edge: 0, // wider fade, so more of the outer rim sinks into the sand
  // Metres of slope. The peaks fall to the lower desert over this distance
  // on every side, and meet that ground at the end of the slope.
  cliffFade: 90,
  cutAtCliff: false, // true slices every peak off west of the cliff
  // Patch size in metres. A patch is smaller than a tile, so the detailed area
  // follows the camera and crosses tile edges instead of switching a whole tile.
  chunk: 50,
  // How far a patch stays detailed, in metres from the camera.
  lodMid: 250, // beyond this, the patch uses the medium mesh
  lodFar: 300, // beyond this, the coarsest mesh; raise it to keep ridges sharp longer
  // Flat pads. Raising r widens one, y lifts it, inner keeps more of it flat.
  clearings: [
    { x: court.x, z: court.z  , r: 20, match: true, sink: 6, lift: court.y, inner: 0.15},
    { x: places.make.x, z: places.make.z, r: 14, match: true, lift: places.make.y , inner: 0.6 },
    { x: places.data.x, z: places.data.z, r: 0, match: true, lift: places.data.y - 3, inner: 0 },
  ],
  // Hole in the sand so the mountain shows. Raising rx or rz widens that hole.
  // x and z place its centre. y shifts it further east, along the side.
  openGround: [
    { x: 6, y: 0, z: -24, rx: 20, rz: 20 },
    { x: 6, y: 0, z: -224, rx: 20, rz: 20 },
  ],
}

export const OUTER_W = 4.7
export const OUTER_D = 3.6
export const THICK = 0.5
export const INNER_W = OUTER_W - THICK
export const INNER_D = OUTER_D - THICK
export const DOOR = 0.95
export const WALL_H = 3.1

export const CLIFF_X = -8
export const CLIFF_DROP = 16
export const CHAIN_TOP = 11
export const CHAIN_SKIRT = 7.5

// Centre line of the walkable chain. Filled in once the building maths exist.

export function courtYaw() {
  return Math.atan2(-court.x, -court.z) + (court.yaw || 0) * Math.PI / 180
}

export function worldFromLocal(lx, lz) {
  const yaw = courtYaw()
  const cos = Math.cos(yaw)
  const sin = Math.sin(yaw)
  return {
    x: court.x + lx * cos + lz * sin,
    z: court.z - lx * sin + lz * cos,
  }
}

// Joins the tent, the back of the building, and the ornithopter.
export const spine = [
  { x: places.make.x, z: places.make.z },
  worldFromLocal(0, -(OUTER_D + 1)),
  { x: places.data.x, z: places.data.z },
]

export function localFromWorld(x, z) {
  const yaw = courtYaw()
  const cos = Math.cos(yaw)
  const sin = Math.sin(yaw)
  const dx = x - court.x
  const dz = z - court.z
  return { x: dx * cos - dz * sin, z: dx * sin + dz * cos }
}

// The spawn looks straight at the front door. Nothing is laid between them.
export const spawn = { x: -8.12, y: 16.45, z: -29.53 }
export const gate = worldFromLocal(0, OUTER_D + 1.7)
// The citadel door, in the building's own frame. The mountain is flattened here.
export const entrance = worldFromLocal(0, 16)
mountainGrid.clearings.push({
  x: entrance.x,
  z: entrance.z,
  r: 3,
  match: { x: court.x, z: court.z },
  sink: 6,
  lift: court.y,
  inner: 0.1,
})

export function inCourt(x, z) {
  const p = localFromWorld(x, z)
  return Math.abs(p.x) < INNER_W - 0.25 && Math.abs(p.z) < INNER_D - 0.25
}

export function inDoor(x, z) {
  const p = localFromWorld(x, z)
  return Math.abs(p.x) < DOOR - 0.2 && p.z >= INNER_D - 0.35 && p.z <= OUTER_D + 0.2
}

export function inApron(x, z) {
  const p = localFromWorld(x, z)
  return Math.abs(p.x) < 2.2 && p.z > OUTER_D - 0.05 && p.z < OUTER_D + 2.7
}

// The building is an oval dome. Its wall is the ring between two ellipses.
export function inWall(x, z) {
  const p = localFromWorld(x, z)
  const outer = Math.hypot(p.x / (OUTER_W + 0.05), p.z / (OUTER_D + 0.05))
  const inner = Math.hypot(p.x / INNER_W, p.z / INNER_D)
  if (outer > 1 || inner < 1) return false
  return !(Math.abs(p.x) <= DOOR + 0.05 && p.z > 0)
}

function distanceToSegment(x, z, a, b) {
  const dx = b.x - a.x
  const dz = b.z - a.z
  const len = dx * dx + dz * dz || 1
  const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / len))
  return Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t))
}

export function chainDistance(x, z) {
  let best = Infinity
  for (let i = 0; i < spine.length - 1; i += 1) {
    best = Math.min(best, distanceToSegment(x, z, spine[i], spine[i + 1]))
  }
  return best
}

// Ground around the citadel where the chain must not rise.
export function nearCourt(x, z) {
  const p = localFromWorld(x, z)
  const behind = p.z < -(OUTER_D - 0.3)
  if (!behind) return Math.abs(p.x) < OUTER_W + 10 && p.z < OUTER_D + 10
  if (Math.abs(p.x) < OUTER_W + 1.3 && p.z > -(OUTER_D + 1.5)) return true
  return Math.hypot(p.x, p.z + OUTER_D + 0.4) < 3.2
}

export function onChain(x, z) {
  if (nearCourt(x, z)) return false
  return chainDistance(x, z) <= CHAIN_TOP - 0.45
}

export function inChain(x, z) {
  if (nearCourt(x, z)) return false
  return chainDistance(x, z) <= CHAIN_TOP + CHAIN_SKIRT
}

export function sandNorth() {
  return court.z + REACH
}

export function sandSouth() {
  return Math.min(
    court.z - REACH,
    mountainGrid.z - mountainGrid.rows * mountainGrid.tileDepth / 2,
  )
}

// Walkable ground. The cliff is not a wall: the mountains keep going past it.
export function groundHere(x, z) {
  return x < court.x + REACH - 8 && z < sandNorth() - 8 && z > sandSouth() + 8 && x > court.x - REACH
}

export function floorsAt(x, z) {
  const floors = []
  if (groundHere(x, z)) floors.push(0)
  if (onChain(x, z)) floors.push(TOP)
  return floors
}

// Moves the tent model only, in metres. The flat pad stays on places.make.
export const tentNudge = { x: 2, z: 0 }

// The projects tent faces the building.
export function tentYaw() {
  const turn = 200
  return Math.atan2(court.x - places.make.x, court.z - places.make.z) + Math.PI + turn * Math.PI / 180
}

export function tentPoint(lx, lz) {
  const yaw = tentYaw()
  const cos = Math.cos(yaw)
  const sin = Math.sin(yaw)
  return {
    x: places.make.x + lx * cos + lz * sin,
    z: places.make.z - lx * sin + lz * cos,
  }
}

/** Which of the four places the visitor is at. Open ground reads as the hub. */
export function zoneAt(x, z) {
  if (inCourt(x, z) || inDoor(x, z) || inApron(x, z)) return 'intl'
  if (onChain(x, z)) {
    const dataDist = Math.hypot(x - places.data.x, z - places.data.z)
    const makeDist = Math.hypot(x - places.make.x, z - places.make.z)
    return dataDist < makeDist ? 'data' : 'make'
  }
  let best = 'hub'
  let bestDist = Infinity
  for (const [name, place] of Object.entries(places)) {
    const dist = Math.hypot(place.x - x, place.z - z)
    if (dist <= place.r && dist < bestDist) {
      best = name
      bestDist = dist
    }
  }
  return best
}
