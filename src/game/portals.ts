import { random } from "../utils/random";
import type { Maze } from "./Maze";
import { Position } from "./Position";

export const PICKUPS_PER_PORTAL_LAYOUT = 5;
const MAX_PORTAL_PAIRS = 10;

export type PortalWall = {
  // The negative side is west of a vertical wall or north of a horizontal wall.
  negative: Position;
  positive: Position;
};

export type PortalPair = {
  id: number;
  walls: readonly [PortalWall, PortalWall];
};

export type PortalTraversal = { id: number; entry: PortalWall; exit: PortalWall };

export type PortalLayout = {
  pairs: readonly PortalPair[];
  byWall: ReadonlyMap<string, PortalTraversal>;
};

export function wallKey(first: Position, second: Position) {
  const [negative, positive] = first.x < second.x || first.y < second.y
    ? [first, second]
    : [second, first];
  return `${negative.hashCode()}|${positive.hashCode()}`;
}

export function createPortalLayout(pairs: readonly PortalPair[]): PortalLayout {
  const byWall = new Map<string, PortalTraversal>();
  for (const { id, walls: [first, second] } of pairs) {
    byWall.set(wallKey(first.negative, first.positive), { id, entry: first, exit: second });
    byWall.set(wallKey(second.negative, second.positive), { id, entry: second, exit: first });
  }
  return { pairs, byWall };
}

export const EMPTY_PORTALS = createPortalLayout([]);

export function generatePortals(maze: Maze, previous = EMPTY_PORTALS): PortalLayout {
  const available: PortalWall[] = [];
  function addWall(negative: Position, positive: Position) {
    if (!previous.byWall.has(wallKey(negative, positive))) available.push({ negative, positive });
  }

  for (const { position, walls } of maze.getCells()) {
    const { x, y } = position;
    if (walls.right && x + 1 < maze.dimensionX) addWall(position, new Position(x + 1, y));
    if (walls.bottom && y + 1 < maze.dimensionY) addWall(position, new Position(x, y + 1));
  }

  const count = 1 + random(MAX_PORTAL_PAIRS);
  for (let i = available.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [available[i], available[j]] = [available[j], available[i]];
  }

  const pairs: PortalPair[] = [];
  while (pairs.length < count && available.length >= 2) {
    const first = available.pop()!;
    const partner = available.findIndex(({ negative, positive }) =>
      !negative.equals(first.negative) && !negative.equals(first.positive) &&
      !positive.equals(first.negative) && !positive.equals(first.positive),
    );
    if (partner === -1) continue;
    const [second] = available.splice(partner, 1);
    pairs.push({ id: pairs.length + 1, walls: [first, second] });
  }
  return createPortalLayout(pairs);
}
