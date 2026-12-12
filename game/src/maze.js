// Labyrinth generation and pathfinding. A maze is a grid of tiles: 1 is wall, 0 is open floor.
// The recursive backtracker carves a perfect maze on the odd-coordinate cell lattice, then a few
// extra walls are knocked through so the keeper has loops to escape a sentinel by.

export const WALL = 1;
export const FLOOR = 0;

const DIRECTIONS = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

/** Grow a maze of columns x rows tiles (both odd) with the seeded generator. */
export function generateMaze(columns, rows, loopCount, random) {
  const tiles = new Uint8Array(columns * rows).fill(WALL);
  const at = (x, y) => y * columns + x;
  const stack = [{ x: 1, y: 1 }];
  tiles[at(1, 1)] = FLOOR;
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRECTIONS) {
      const nx = cell.x + dir.x * 2;
      const ny = cell.y + dir.y * 2;
      if (nx > 0 && ny > 0 && nx < columns - 1 && ny < rows - 1 && tiles[at(nx, ny)] === WALL) {
        options.push({ nx, ny, wx: cell.x + dir.x, wy: cell.y + dir.y });
      }
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const chosen = options[random.int(options.length)];
    tiles[at(chosen.wx, chosen.wy)] = FLOOR;
    tiles[at(chosen.nx, chosen.ny)] = FLOOR;
    stack.push({ x: chosen.nx, y: chosen.ny });
  }
  knockThroughLoops(tiles, columns, rows, loopCount, random);
  return { columns, rows, tiles };
}

/** Open a few interior walls that join two corridors, making escape loops. */
function knockThroughLoops(tiles, columns, rows, loopCount, random) {
  const candidates = [];
  for (let y = 1; y < rows - 1; y += 1) {
    for (let x = 1; x < columns - 1; x += 1) {
      if (tiles[y * columns + x] !== WALL) continue;
      const horizontal = tiles[y * columns + x - 1] === FLOOR && tiles[y * columns + x + 1] === FLOOR;
      const vertical = tiles[(y - 1) * columns + x] === FLOOR && tiles[(y + 1) * columns + x] === FLOOR;
      if (horizontal !== vertical) candidates.push(y * columns + x);
    }
  }
  random.shuffle(candidates);
  for (let i = 0; i < Math.min(loopCount, candidates.length); i += 1) {
    tiles[candidates[i]] = FLOOR;
  }
}

export function isWall(maze, x, y) {
  if (x < 0 || y < 0 || x >= maze.columns || y >= maze.rows) return true;
  return maze.tiles[y * maze.columns + x] === WALL;
}

export function countFloorTiles(maze) {
  let total = 0;
  for (const tile of maze.tiles) if (tile === FLOOR) total += 1;
  return total;
}

/** Breadth-first distances over floor tiles from a start tile; -1 where unreachable. */
export function bfsDistances(maze, startX, startY) {
  const distances = new Int32Array(maze.columns * maze.rows).fill(-1);
  const queue = [startY * maze.columns + startX];
  distances[queue[0]] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const index = queue[head];
    const x = index % maze.columns;
    const y = Math.floor(index / maze.columns);
    for (const dir of DIRECTIONS) {
      const nx = x + dir.x;
      const ny = y + dir.y;
      if (isWall(maze, nx, ny)) continue;
      const next = ny * maze.columns + nx;
      if (distances[next] !== -1) continue;
      distances[next] = distances[index] + 1;
      queue.push(next);
    }
  }
  return distances;
}

/** Shortest floor path from one tile to another as a list of tiles, start first; [] if none. */
export function findPath(maze, fromX, fromY, toX, toY) {
  if (isWall(maze, toX, toY)) return [];
  const cameFrom = new Int32Array(maze.columns * maze.rows).fill(-2);
  const start = fromY * maze.columns + fromX;
  const goal = toY * maze.columns + toX;
  cameFrom[start] = -1;
  const queue = [start];
  for (let head = 0; head < queue.length; head += 1) {
    const index = queue[head];
    if (index === goal) break;
    const x = index % maze.columns;
    const y = Math.floor(index / maze.columns);
    for (const dir of DIRECTIONS) {
      const nx = x + dir.x;
      const ny = y + dir.y;
      if (isWall(maze, nx, ny)) continue;
      const next = ny * maze.columns + nx;
      if (cameFrom[next] !== -2) continue;
      cameFrom[next] = index;
      queue.push(next);
    }
  }
  if (cameFrom[goal] === -2) return [];
  const path = [];
  for (let index = goal; index !== -1; index = cameFrom[index]) {
    path.push({ x: index % maze.columns, y: Math.floor(index / maze.columns) });
  }
  return path.reverse();
}

/** The floor tile farthest (by corridor distance) from a start tile: where the exit gate stands. */
export function farthestFloorTile(maze, startX, startY) {
  const distances = bfsDistances(maze, startX, startY);
  let best = { x: startX, y: startY, distance: 0 };
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.columns; x += 1) {
      const distance = distances[y * maze.columns + x];
      if (distance > best.distance) best = { x, y, distance };
    }
  }
  return best;
}

/** Dead-end floor tiles (one open neighbour), farthest first: hiding places for the wisps. */
export function deadEndsByDistance(maze, distances) {
  const ends = [];
  for (let y = 1; y < maze.rows - 1; y += 1) {
    for (let x = 1; x < maze.columns - 1; x += 1) {
      if (isWall(maze, x, y)) continue;
      let open = 0;
      for (const dir of DIRECTIONS) if (!isWall(maze, x + dir.x, y + dir.y)) open += 1;
      if (open === 1) ends.push({ x, y, distance: distances[y * maze.columns + x] });
    }
  }
  return ends.sort((a, b) => b.distance - a.distance);
}

/** True when the straight line between two points (tile units) crosses no wall tile. */
export function hasLineOfSight(maze, fromX, fromY, toX, toY) {
  const steps = Math.max(2, Math.ceil(Math.hypot(toX - fromX, toY - fromY) * 4));
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const x = Math.floor(fromX + (toX - fromX) * t);
    const y = Math.floor(fromY + (toY - fromY) * t);
    if (isWall(maze, x, y)) return false;
  }
  return true;
}
