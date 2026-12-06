import { afterEach, describe, expect, it, vi } from "vitest";
import { Maze } from "../Maze";
import type { Movement } from "../models";
import { legalStep } from "../movement";
import { createPortalLayout, generatePortals, wallKey, type PortalWall } from "../portals";
import { Position } from "../Position";

const wall = (x1: number, y1: number, x2: number, y2: number): PortalWall => ({
  negative: new Position(x1, y1),
  positive: new Position(x2, y2),
});

describe("portals", () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([[0, 1], [.999, 10]])("generates unique interior walls for %i random roll (%i pairs)", (roll, count) => {
    const maze = new Maze(30, 15);
    maze.generate();
    vi.spyOn(Math, "random").mockReturnValue(roll);

    const first = generatePortals(maze);
    const refreshed = generatePortals(maze, first);
    for (const layout of [first, refreshed]) {
      expect(layout.pairs).toHaveLength(count);
      expect(layout.byWall.size).toBe(count * 2);
      for (const { id, walls } of layout.pairs) {
        expect(id).toBeGreaterThan(0);
        const cells = new Set(walls.flatMap(({ negative, positive }) => [negative.hashCode(), positive.hashCode()]));
        expect(cells.size).toBe(4);
        for (const { negative, positive } of walls) {
          const vertical = negative.x !== positive.x;
          expect(maze.getCell(negative).walls[vertical ? "right" : "bottom"]).toBe(true);
          expect(maze.getCell(positive).walls[vertical ? "left" : "top"]).toBe(true);
        }
      }
    }
    for (const key of refreshed.byWall.keys()) expect(first.byWall.has(key)).toBe(false);
  });

  it.each<[number, boolean, Movement, Movement, Movement]>([
    [0, true, "RIGHT", "BOTTOM", "TOP"],
    [3, false, "LEFT", "TOP", "BOTTOM"],
  ])("returns to the original cell from either side with %i passes", (passes, entersFromNegative, enter, face, back) => {
    const maze = new Maze(4, 3);
    const first = wall(0, 0, 1, 0);
    const second = wall(3, 1, 3, 2);
    const portals = createPortalLayout([{ id: 1, walls: [first, second] }]);
    const start = entersFromNegative ? first.negative : first.positive;
    const destination = entersFromNegative ? second.positive : second.negative;

    expect(legalStep(maze, start, enter, passes, portals)).toEqual({
      to: destination, direction: face, crossedWall: false, portal: { id: 1, entry: first, exit: second },
    });
    expect(legalStep(maze, destination, back, passes, portals)).toMatchObject({
      to: start, crossedWall: false, portal: { id: 1, entry: second, exit: first },
    });
  });

  it("checks the outer boundary before looking up a portal or spending a pass", () => {
    const maze = new Maze(4, 3);
    const exteriorWall = wall(-1, 0, 0, 0);
    const layout = createPortalLayout([{ id: 1, walls: [exteriorWall, wall(3, 1, 3, 2)] }]);
    expect(layout.byWall.has(wallKey(new Position(0, 0), new Position(-1, 0)))).toBe(true);
    expect(legalStep(maze, new Position(0, 0), "LEFT", 10, layout)).toBeUndefined();
  });
});
