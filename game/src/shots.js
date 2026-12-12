// Deterministic screenshot scenes behind ?shot=cover|title|depth|victory. Each scene stages the
// real world (same seeded mazes a player gets) at a representative moment: the cover is a
// mid-run Depth II with the gate open, the map half filled and the clock and steps counting.

import { findPath, isWall } from './maze.js';
import { MODE_PLAYING, MODE_TITLE, MODE_VICTORY } from './world.js';

/** Reveal the map along a corridor path, as if the keeper had walked it with the lantern. */
function revealAlongPath(world, path, spacing = 1) {
  for (let i = 0; i < path.length; i += spacing) {
    world.revealAroundPoint(path[i].x + 0.5, path[i].y + 0.5);
  }
  const last = path[path.length - 1];
  if (last) world.revealAroundPoint(last.x + 0.5, last.y + 0.5);
}

/** Park a sentinel on an explored floor tile a few tiles from the keeper, inside the frame. */
function placeSentinelInView(world) {
  const state = world.state;
  if (state.sentinels.length === 0) return;
  let best = null;
  for (let y = 1; y < state.maze.rows - 1; y += 1) {
    for (let x = 1; x < state.maze.columns - 1; x += 1) {
      if (isWall(state.maze, x, y)) continue;
      if (!state.explored.has(y * state.maze.columns + x)) continue;
      const dx = Math.abs(x + 0.5 - state.player.x);
      const dy = Math.abs(y + 0.5 - state.player.y);
      const distance = Math.hypot(dx, dy);
      if (distance < 4.5 || distance > 8.5 || dx > 11 || dy > 5.5) continue;
      if (!best || distance < best.distance) best = { x, y, distance };
    }
  }
  if (!best) return;
  const sentinel = state.sentinels[0];
  sentinel.x = best.x + 0.5;
  sentinel.y = best.y + 0.5;
  sentinel.path = [];
  sentinel.pathIndex = 0;
}

function faceToward(state, tileX, tileY) {
  const dx = tileX + 0.5 - state.player.x;
  const dy = tileY + 0.5 - state.player.y;
  const length = Math.hypot(dx, dy) || 1;
  state.player.facingX = dx / length;
  state.player.facingY = dy / length;
}

/** Cover: Depth II, all wisps found, golden gate open ahead, map half filled, clock running. */
function stageCover(world) {
  const state = world.state;
  // A later run's Depth II: its gate sits mid-maze, so keeper, gate and map share one frame.
  state.runNumber = 3;
  world.stageDepth(1);
  for (const wisp of state.wisps) wisp.taken = true;
  state.wispsCollected = 3;
  state.gateOpen = true;
  state.exitSeen = true;
  const route = findPath(state.maze, state.entrance.x, state.entrance.y, state.exit.x, state.exit.y);
  const standIndex = Math.max(0, route.length - 6);
  const stand = route[standIndex];
  // The keeper has hunted the wisps across this depth, so the map shows those journeys too,
  // and has already seen the gate: reveal the wisp routes and the whole way to the exit.
  for (const wisp of state.wisps) {
    revealAlongPath(world, findPath(state.maze, state.entrance.x, state.entrance.y, wisp.tileX, wisp.tileY), 3);
  }
  revealAlongPath(world, route, 1);
  world.teleportToTile(stand.x, stand.y);
  faceToward(state, state.exit.x, state.exit.y);
  placeSentinelInView(world);
  state.clock = 83.4;
  state.runTime = 83.4;
  state.depthTime = 83.4;
  state.steps = 214;
  state.depthSteps = 214;
  state.score = 950;
  state.message = 'The golden gate is open. Follow the light to the EXIT.';
  state.messageUntil = state.clock + 30;
  state.mode = MODE_PLAYING;
}

/** Depth III mid-hunt: one wisp found, the next glowing ahead, a sentinel on patrol. */
function stageDeepDepth(world) {
  const state = world.state;
  world.stageDepth(2);
  state.wisps[0].taken = true;
  state.wispsCollected = 1;
  const target = state.wisps[1];
  const route = findPath(state.maze, state.entrance.x, state.entrance.y, target.tileX, target.tileY);
  const standIndex = Math.max(0, route.length - 5);
  const stand = route[standIndex];
  revealAlongPath(world, route, 1);
  revealAlongPath(
    world,
    findPath(state.maze, state.entrance.x, state.entrance.y, state.wisps[0].tileX, state.wisps[0].tileY),
    2,
  );
  world.teleportToTile(stand.x, stand.y);
  faceToward(state, target.tileX, target.tileY);
  placeSentinelInView(world);
  state.clock = 154.7;
  state.runTime = 154.7;
  state.depthTime = 61.2;
  state.steps = 386;
  state.depthSteps = 158;
  state.score = 1240;
  state.message = 'A firefly wisp glows ahead. Mind the stone sentinels.';
  state.messageUntil = state.clock + 30;
  state.mode = MODE_PLAYING;
}

function stageVictory(world) {
  const state = world.state;
  world.stageDepth(2);
  for (const wisp of state.wisps) wisp.taken = true;
  state.wispsCollected = 3;
  state.gateOpen = true;
  state.exitSeen = true;
  state.clock = 287.6;
  state.runTime = 287.6;
  state.depthTime = 96.4;
  state.steps = 842;
  state.depthSteps = 301;
  state.score = 3980;
  state.depthResults = [
    { depthIndex: 0, time: 82.1, steps: 238, explored: 64, bonus: 664 },
    { depthIndex: 1, time: 109.1, steps: 303, explored: 58, bonus: 598 },
    { depthIndex: 2, time: 96.4, steps: 301, explored: 71, bonus: 650 },
  ];
  state.lastDepthResult = state.depthResults[2];
  state.mode = MODE_VICTORY;
}

/** Set the world to the named screenshot scene. Unknown names stage the title. */
export function stageShot(name, world) {
  if (name === 'cover') stageCover(world);
  else if (name === 'depth') stageDeepDepth(world);
  else if (name === 'victory') stageVictory(world);
  else {
    world.stageDepth(0);
    world.state.clock = 4;
    world.state.mode = MODE_TITLE;
  }
}
