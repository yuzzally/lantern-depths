// The whole game state and its rules, with no drawing and no DOM: three depths of labyrinth,
// a lantern keeper, three firefly wisps to unlock each golden exit gate, stone sentinels on
// patrol, a map that fills as tiles are seen, and a run that is timed and counted in steps.

import {
  DEPTHS,
  PLAYER_RADIUS_TILES,
  PLAYER_SPEED_TILES,
  REVEAL_RADIUS_TILES,
  SENTINEL_CATCH_TILES,
  SENTINEL_PENALTY_SECONDS,
  SENTINEL_SPEED_TILES,
  WISP_PICKUP_TILES,
  WISP_SCORE,
  WISPS_PER_DEPTH,
} from './config.js';
import {
  bfsDistances,
  countFloorTiles,
  deadEndsByDistance,
  farthestFloorTile,
  findPath,
  generateMaze,
  hasLineOfSight,
  isWall,
} from './maze.js';
import { createRandom } from './random.js';

export const MODE_TITLE = 'title';
export const MODE_PLAYING = 'playing';
export const MODE_PAUSED = 'paused';
export const MODE_DEPTH_COMPLETE = 'depth-complete';
export const MODE_VICTORY = 'victory';

export function createWorld(baseSeed) {
  const state = {
    mode: MODE_TITLE,
    baseSeed,
    runNumber: 0,
    depthIndex: 0,
    maze: null,
    entrance: { x: 1, y: 1 },
    exit: { x: 1, y: 1 },
    exitSeen: false,
    gateOpen: false,
    wisps: [],
    wispsCollected: 0,
    sentinels: [],
    player: { x: 1.5, y: 1.5, facingX: 1, facingY: 0, moving: false, invulnerableUntil: 0 },
    explored: new Set(),
    floorTotal: 1,
    floorExplored: 0,
    runTime: 0,
    depthTime: 0,
    steps: 0,
    depthSteps: 0,
    score: 0,
    clock: 0,
    message: '',
    messageUntil: 0,
    penaltyFlashUntil: 0,
    autoWalkPath: [],
    particles: [],
    depthResults: [],
    lastDepthResult: null,
    events: [],
  };
  let depthRandom = createRandom(baseSeed);
  let lastTileKey = '';
  let lockedMessageAt = -10;

  function emit(event) {
    state.events.push(event);
  }

  function say(text, seconds = 3.2) {
    state.message = text;
    state.messageUntil = state.clock + seconds;
  }

  /** Lay out one depth: maze, entrance, far exit gate, wisps in dead ends, sentinel patrols. */
  function buildDepth(depthIndex) {
    const depth = DEPTHS[depthIndex];
    depthRandom = createRandom(state.baseSeed + state.runNumber * 7919 + depthIndex * 104729);
    state.depthIndex = depthIndex;
    state.maze = generateMaze(depth.columns, depth.rows, depth.loops, depthRandom);
    state.entrance = { x: 1, y: 1 };
    const far = farthestFloorTile(state.maze, 1, 1);
    state.exit = { x: far.x, y: far.y };
    state.exitSeen = false;
    state.gateOpen = false;
    state.wispsCollected = 0;
    state.wisps = chooseWispHidingPlaces(far);
    state.sentinels = [];
    for (let i = 0; i < depth.sentinels; i += 1) state.sentinels.push(spawnSentinel(i));
    state.explored = new Set();
    state.floorTotal = countFloorTiles(state.maze);
    state.floorExplored = 0;
    state.depthTime = 0;
    state.depthSteps = 0;
    state.autoWalkPath = [];
    state.particles = [];
    placePlayerAtEntrance();
    revealAroundPlayer();
  }

  /** Three wisps in spread-out dead ends, away from both the entrance and the exit gate. */
  function chooseWispHidingPlaces(far) {
    const distances = bfsDistances(state.maze, 1, 1);
    const ends = deadEndsByDistance(state.maze, distances).filter(
      (end) => end.distance > far.distance * 0.25 && !(end.x === far.x && end.y === far.y),
    );
    const chosen = [];
    const shuffled = depthRandom.shuffle([...ends]);
    for (const candidate of shuffled) {
      if (chosen.length >= WISPS_PER_DEPTH) break;
      const spread = chosen.every((other) => Math.hypot(other.x - candidate.x, other.y - candidate.y) >= 7);
      if (spread) chosen.push(candidate);
    }
    for (const candidate of ends) {
      if (chosen.length >= WISPS_PER_DEPTH) break;
      if (!chosen.includes(candidate)) chosen.push(candidate);
    }
    return chosen.map((end, index) => ({
      x: end.x + 0.5,
      y: end.y + 0.5,
      tileX: end.x,
      tileY: end.y,
      taken: false,
      phase: index * 2.1,
    }));
  }

  function spawnSentinel(index) {
    const distances = bfsDistances(state.maze, 1, 1);
    const farTiles = [];
    for (let y = 1; y < state.maze.rows - 1; y += 1) {
      for (let x = 1; x < state.maze.columns - 1; x += 1) {
        if (!isWall(state.maze, x, y) && distances[y * state.maze.columns + x] > 14) farTiles.push({ x, y });
      }
    }
    const home = farTiles.length > 0 ? farTiles[depthRandom.int(farTiles.length)] : { x: state.exit.x, y: state.exit.y };
    const sentinel = {
      x: home.x + 0.5,
      y: home.y + 0.5,
      home,
      path: [],
      pathIndex: 0,
      seedOffset: index * 37,
    };
    giveSentinelNewPatrol(sentinel);
    return sentinel;
  }

  /** A sentinel patrols the corridor path to a distant tile, then picks another. */
  function giveSentinelNewPatrol(sentinel) {
    const fromX = Math.floor(sentinel.x);
    const fromY = Math.floor(sentinel.y);
    const distances = bfsDistances(state.maze, fromX, fromY);
    const targets = [];
    for (let y = 1; y < state.maze.rows - 1; y += 1) {
      for (let x = 1; x < state.maze.columns - 1; x += 1) {
        const distance = distances[y * state.maze.columns + x];
        if (!isWall(state.maze, x, y) && distance >= 10 && distance <= 22) targets.push({ x, y });
      }
    }
    if (targets.length === 0) {
      sentinel.path = [];
      return;
    }
    const target = targets[depthRandom.int(targets.length)];
    sentinel.path = findPath(state.maze, fromX, fromY, target.x, target.y);
    sentinel.pathIndex = 1;
  }

  function placePlayerAtEntrance() {
    state.player.x = state.entrance.x + 0.5;
    state.player.y = state.entrance.y + 0.5;
    state.player.facingX = 1;
    state.player.facingY = 0;
    lastTileKey = `${state.entrance.x},${state.entrance.y}`;
  }

  /** Mark every tile the lantern light reaches (with line of sight) as explored on the map. */
  function revealAroundPlayer() {
    revealAroundPoint(state.player.x, state.player.y);
  }

  function revealAroundPoint(px, py) {
    const radius = REVEAL_RADIUS_TILES;
    const minX = Math.max(0, Math.floor(px - radius));
    const maxX = Math.min(state.maze.columns - 1, Math.ceil(px + radius));
    const minY = Math.max(0, Math.floor(py - radius));
    const maxY = Math.min(state.maze.rows - 1, Math.ceil(py + radius));
    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        const key = y * state.maze.columns + x;
        if (state.explored.has(key)) continue;
        const dx = x + 0.5 - px;
        const dy = y + 0.5 - py;
        if (dx * dx + dy * dy > radius * radius) continue;
        if (!hasLineOfSight(state.maze, px, py, x + 0.5, y + 0.5)) continue;
        state.explored.add(key);
        if (!isWall(state.maze, x, y)) state.floorExplored += 1;
        if (x === state.exit.x && y === state.exit.y) state.exitSeen = true;
      }
    }
  }

  function exploredPercent() {
    return Math.min(100, Math.round((state.floorExplored / state.floorTotal) * 100));
  }

  /** Circle-versus-grid collision, one axis at a time so the keeper slides along walls. */
  function movePlayer(dx, dy) {
    const player = state.player;
    const radius = PLAYER_RADIUS_TILES;
    const blocked = (cx, cy) => {
      const minX = Math.floor(cx - radius);
      const maxX = Math.floor(cx + radius);
      const minY = Math.floor(cy - radius);
      const maxY = Math.floor(cy + radius);
      for (let ty = minY; ty <= maxY; ty += 1) {
        for (let tx = minX; tx <= maxX; tx += 1) {
          if (!isWall(state.maze, tx, ty)) continue;
          const nearestX = Math.max(tx, Math.min(cx, tx + 1));
          const nearestY = Math.max(ty, Math.min(cy, ty + 1));
          if (Math.hypot(cx - nearestX, cy - nearestY) < radius) return true;
        }
      }
      return false;
    };
    if (dx !== 0 && !blocked(player.x + dx, player.y)) player.x += dx;
    if (dy !== 0 && !blocked(player.x, player.y + dy)) player.y += dy;
  }

  function countStepIfNewTile() {
    const key = `${Math.floor(state.player.x)},${Math.floor(state.player.y)}`;
    if (key === lastTileKey) return;
    lastTileKey = key;
    state.steps += 1;
    state.depthSteps += 1;
    if (state.steps % 2 === 0) emit('step');
  }

  function burstParticles(x, y, colour, count) {
    for (let i = 0; i < count; i += 1) {
      const angle = depthRandom.range(0, Math.PI * 2);
      const speed = depthRandom.range(0.6, 2.2);
      state.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.7,
        life: depthRandom.range(0.5, 1.1),
        age: 0,
        colour,
      });
    }
  }

  function collectWispsInReach() {
    for (const wisp of state.wisps) {
      if (wisp.taken) continue;
      if (Math.hypot(state.player.x - wisp.x, state.player.y - wisp.y) > WISP_PICKUP_TILES) continue;
      wisp.taken = true;
      state.wispsCollected += 1;
      state.score += WISP_SCORE;
      burstParticles(wisp.x, wisp.y, '#ffe08a', 22);
      emit(`wisp:${state.wispsCollected}`);
      if (state.wispsCollected >= WISPS_PER_DEPTH) {
        state.gateOpen = true;
        state.exitSeen = true;
        say('The golden gate is open. Follow the light to the EXIT.', 4.5);
        emit('gate-open');
      } else {
        say(`Firefly wisp found: ${state.wispsCollected} of ${WISPS_PER_DEPTH}. The gate needs them all.`);
      }
    }
  }

  function checkExitGate() {
    const onExit = Math.floor(state.player.x) === state.exit.x && Math.floor(state.player.y) === state.exit.y;
    if (!onExit) return;
    if (!state.gateOpen) {
      if (state.clock - lockedMessageAt > 2.5) {
        lockedMessageAt = state.clock;
        say(`The gate is sealed. Bring ${WISPS_PER_DEPTH} firefly wisps (${state.wispsCollected}/${WISPS_PER_DEPTH} found).`);
        emit('locked');
      }
      return;
    }
    completeDepth();
  }

  function completeDepth() {
    const timeBonus = Math.max(0, Math.round(700 - state.depthTime * 2));
    const mapBonus = exploredPercent() * 2;
    const depthScore = timeBonus + mapBonus;
    state.score += depthScore;
    const result = {
      depthIndex: state.depthIndex,
      time: state.depthTime,
      steps: state.depthSteps,
      explored: exploredPercent(),
      bonus: depthScore,
    };
    state.depthResults.push(result);
    state.lastDepthResult = result;
    burstParticles(state.exit.x + 0.5, state.exit.y + 0.5, '#ffd166', 40);
    if (state.depthIndex >= DEPTHS.length - 1) {
      state.mode = MODE_VICTORY;
      emit('victory');
    } else {
      state.mode = MODE_DEPTH_COMPLETE;
      emit('depth-complete');
    }
  }

  function moveSentinels(dt) {
    for (const sentinel of state.sentinels) {
      if (sentinel.pathIndex >= sentinel.path.length) giveSentinelNewPatrol(sentinel);
      const waypoint = sentinel.path[sentinel.pathIndex];
      if (!waypoint) continue;
      const targetX = waypoint.x + 0.5;
      const targetY = waypoint.y + 0.5;
      const dx = targetX - sentinel.x;
      const dy = targetY - sentinel.y;
      const distance = Math.hypot(dx, dy);
      const stride = SENTINEL_SPEED_TILES * dt;
      if (distance <= stride) {
        sentinel.x = targetX;
        sentinel.y = targetY;
        sentinel.pathIndex += 1;
      } else {
        sentinel.x += (dx / distance) * stride;
        sentinel.y += (dy / distance) * stride;
      }
      const caught =
        state.clock >= state.player.invulnerableUntil &&
        Math.hypot(state.player.x - sentinel.x, state.player.y - sentinel.y) < SENTINEL_CATCH_TILES;
      if (caught) sentinelCatchesKeeper();
    }
  }

  function sentinelCatchesKeeper() {
    state.runTime += SENTINEL_PENALTY_SECONDS;
    state.depthTime += SENTINEL_PENALTY_SECONDS;
    state.penaltyFlashUntil = state.clock + 1.6;
    burstParticles(state.player.x, state.player.y, '#9fb7ff', 26);
    placePlayerAtEntrance();
    state.autoWalkPath = [];
    state.player.invulnerableUntil = state.clock + 2.5;
    revealAroundPlayer();
    say(`A stone sentinel caught you. Back to the entrance, +${SENTINEL_PENALTY_SECONDS}s.`, 4);
    emit('sentinel');
  }

  function followAutoWalk(dt) {
    const waypoint = state.autoWalkPath[0];
    if (!waypoint) return false;
    const targetX = waypoint.x + 0.5;
    const targetY = waypoint.y + 0.5;
    const dx = targetX - state.player.x;
    const dy = targetY - state.player.y;
    const distance = Math.hypot(dx, dy);
    const stride = PLAYER_SPEED_TILES * dt;
    if (distance <= Math.max(stride, 0.04)) {
      state.autoWalkPath.shift();
      return true;
    }
    state.player.facingX = dx / distance;
    state.player.facingY = dy / distance;
    movePlayer((dx / distance) * stride, (dy / distance) * stride);
    return true;
  }

  function updateParticles(dt) {
    for (const particle of state.particles) {
      particle.age += dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy -= 0.8 * dt;
    }
    state.particles = state.particles.filter((particle) => particle.age < particle.life);
  }

  return {
    state,
    exploredPercent,
    revealAroundPoint,

    /** Fresh run from Depth I. Later runs grow different mazes (run number feeds the seed). */
    startRun() {
      state.runTime = 0;
      state.steps = 0;
      state.score = 0;
      state.depthResults = [];
      state.lastDepthResult = null;
      buildDepth(0);
      state.mode = MODE_PLAYING;
      say('Find 3 firefly wisps to open the golden gate.', 4.5);
    },

    /** Advance from the depth-complete panel into the next depth. */
    nextDepth() {
      if (state.mode !== MODE_DEPTH_COMPLETE) return;
      buildDepth(state.depthIndex + 1);
      state.mode = MODE_PLAYING;
      say(`${DEPTHS[state.depthIndex].name}. Wisps first, then the gate.`, 4.5);
    },

    /** Restart the current depth; the run clock keeps its time, the depth clock resets. */
    restartDepth() {
      if (state.mode !== MODE_PLAYING && state.mode !== MODE_PAUSED) return;
      const keptScore = state.score - state.wispsCollected * WISP_SCORE;
      buildDepth(state.depthIndex);
      state.score = keptScore;
      state.mode = MODE_PLAYING;
      say('Depth restarted. The run clock kept counting.', 3);
    },

    togglePause() {
      if (state.mode === MODE_PLAYING) state.mode = MODE_PAUSED;
      else if (state.mode === MODE_PAUSED) state.mode = MODE_PLAYING;
    },

    backToTitle() {
      state.runNumber += 1;
      buildDepth(0);
      state.mode = MODE_TITLE;
    },

    /** Click-to-walk: pathfind over floor to an explored tile; any movement key cancels it. */
    walkToTile(tileX, tileY) {
      if (state.mode !== MODE_PLAYING) return false;
      const key = tileY * state.maze.columns + tileX;
      if (isWall(state.maze, tileX, tileY) || !state.explored.has(key)) return false;
      const path = findPath(
        state.maze,
        Math.floor(state.player.x),
        Math.floor(state.player.y),
        tileX,
        tileY,
      );
      if (path.length < 2) return false;
      state.autoWalkPath = path.slice(1);
      return true;
    },

    cancelAutoWalk() {
      state.autoWalkPath = [];
    },

    /** One fixed step. input is {x, y} in -1..1 from the keyboard. */
    step(dt, input) {
      state.clock += dt;
      updateParticles(dt);
      if (state.mode !== MODE_PLAYING) return;
      state.runTime += dt;
      state.depthTime += dt;
      const manual = input.x !== 0 || input.y !== 0;
      if (manual) state.autoWalkPath = [];
      state.player.moving = false;
      if (manual) {
        const length = Math.hypot(input.x, input.y);
        const vx = (input.x / length) * PLAYER_SPEED_TILES * dt;
        const vy = (input.y / length) * PLAYER_SPEED_TILES * dt;
        state.player.facingX = input.x / length;
        state.player.facingY = input.y / length;
        movePlayer(vx, vy);
        state.player.moving = true;
      } else if (followAutoWalk(dt)) {
        state.player.moving = true;
      }
      countStepIfNewTile();
      revealAroundPlayer();
      collectWispsInReach();
      moveSentinels(dt);
      if (state.mode === MODE_PLAYING) checkExitGate();
    },

    /** Test/staging helper: put the keeper on a tile centre and refresh the map around them. */
    teleportToTile(tileX, tileY) {
      state.player.x = tileX + 0.5;
      state.player.y = tileY + 0.5;
      lastTileKey = `${tileX},${tileY}`;
      revealAroundPlayer();
    },

    /** Staging helper for screenshots: jump straight into a depth mid-run. */
    stageDepth(depthIndex) {
      buildDepth(depthIndex);
      state.mode = MODE_PLAYING;
    },
  };
}
