import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  CLIFF_X,
  REACH,
  OUTER_D,
  OUTER_W,
  TOP,
  court,
  floorsAt,
  gate,
  groundHere,
  inCourt,
  inWall,
  onChain,
  places,
  spawn,
  localFromWorld,
  worldFromLocal,
  zoneAt,
} from '../src/layout.js'

test('the spawn is open ground that reads as the entrance', () => {
  assert.ok(groundHere(0, 6.8))
  assert.deepEqual(floorsAt(0, 6.8), [0])
  assert.equal(zoneAt(0, 6.8), 'hub')
})

test('open ground reads as the entrance, not as the nearest place', () => {
  for (const [x, z] of [[40, 30], [-4, -60], [90, -20], [10, 14]]) {
    assert.equal(zoneAt(x, z), 'hub', `${x}, ${z}`)
  }
})

test('the front door faces the spawn, and the ground between them is open', () => {
  const local = localFromWorld(gate.x, gate.z)
  assert.ok(Math.abs(local.x) < 1e-6)
  assert.ok(local.z > OUTER_D)
  const midX = (spawn.x + gate.x) / 2
  const midZ = (spawn.z + gate.z) / 2
  assert.equal(zoneAt(midX, midZ), 'hub')
  assert.ok(groundHere(midX, midZ))
})

test('the building has a door and solid walls', () => {
  const door = worldFromLocal(0, OUTER_D)
  assert.equal(inWall(door.x, door.z), false)
  const wall = worldFromLocal(OUTER_W - 0.3, 0)
  assert.equal(inWall(wall.x, wall.z), true)
  const back = worldFromLocal(0, -(OUTER_D - 0.3))
  assert.equal(inWall(back.x, back.z), true)
  assert.ok(inCourt(court.x, court.z))
  assert.equal(zoneAt(court.x, court.z), 'intl')
})

test('the walkable ground continues past the cliff', () => {
  assert.equal(groundHere(CLIFF_X + 1.3, 0), true)
  assert.equal(groundHere(CLIFF_X - 5, 0), true)
  assert.equal(groundHere(court.x - REACH - 1, 0), false)
})

test('both summits sit on the chain at the same height', () => {
  for (const place of [places.make, places.data]) {
    assert.ok(onChain(place.x, place.z), 'summit is on the chain')
    assert.ok(floorsAt(place.x, place.z).includes(TOP))
  }
  assert.equal(zoneAt(places.make.x, places.make.z), 'make')
  assert.equal(zoneAt(places.data.x, places.data.z), 'data')
})

test('the chain runs right behind the back wall of the building', () => {
  const wall = worldFromLocal(0, -OUTER_D)
  let closest = Infinity
  for (let x = wall.x - 14; x <= wall.x + 14; x += 0.5) {
    for (let z = wall.z - 14; z <= wall.z + 14; z += 0.5) {
      if (onChain(x, z)) closest = Math.min(closest, Math.hypot(x - wall.x, z - wall.z))
    }
  }
  assert.ok(closest < 9, `walkable chain ${closest.toFixed(1)} m from the back wall`)
})

test('the spawn and the building approach are not on the chain', () => {
  assert.equal(onChain(0, 6.8), false)
  assert.equal(onChain(gate.x, gate.z), false)
})

test('the two summits are joined by walkable chain', () => {
  const step = 0.5
  const key = (x, z) => `${Math.round(x / step)},${Math.round(z / step)}`
  const start = [places.make.x, places.make.z]
  const seen = new Set([key(...start)])
  const queue = [start]
  let reached = false
  while (queue.length) {
    const [x, z] = queue.pop()
    if (Math.hypot(x - places.data.x, z - places.data.z) < 1) {
      reached = true
      break
    }
    for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
      const nx = x + dx
      const nz = z + dz
      const id = key(nx, nz)
      if (seen.has(id) || !onChain(nx, nz)) continue
      seen.add(id)
      queue.push([nx, nz])
    }
  }
  assert.ok(reached, 'a walkable route links the projects summit and the VIE summit')
})
