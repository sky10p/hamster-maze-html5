import type { Maze } from "./Maze";
import type { Movement } from "./models";
import { EMPTY_PORTALS, wallKey, type PortalLayout, type PortalTraversal } from "./portals";
import { Position } from "./Position";

const steps = {
  TOP: { x: 0, y: -1, wall: "top" },
  RIGHT: { x: 1, y: 0, wall: "right" },
  BOTTOM: { x: 0, y: 1, wall: "bottom" },
  LEFT: { x: -1, y: 0, wall: "left" },
} as const;

export const directionOrder: readonly Movement[] = ["TOP", "RIGHT", "BOTTOM", "LEFT"];

type Step = { to: Position; direction: Movement; crossedWall: boolean; portal?: PortalTraversal };

export function legalStep(
  maze: Maze,
  from: Position,
  direction: Movement,
  passes: number,
  portals: PortalLayout = EMPTY_PORTALS,
): Step | undefined {
  const step = steps[direction];
  const to = new Position(from.x + step.x, from.y + step.y);
  if (to.x < 0 || to.x >= maze.dimensionX || to.y < 0 || to.y >= maze.dimensionY) return;

  const crossedWall = maze.getCell(from).walls[step.wall];
  if (crossedWall && portals.byWall.size) {
    const portal = portals.byWall.get(wallKey(from, to));
    if (portal) {
      const { negative, positive } = portal.exit;
      const exitsPositive = from.equals(portal.entry.negative);
      const horizontalTravel = negative.x !== positive.x;
      return {
        to: exitsPositive ? positive : negative,
        direction: horizontalTravel
          ? (exitsPositive ? "RIGHT" : "LEFT")
          : (exitsPositive ? "BOTTOM" : "TOP"),
        crossedWall: false,
        portal,
      };
    }
  }
  if (crossedWall && passes <= 0) return;
  return { to, direction, crossedWall };
}
