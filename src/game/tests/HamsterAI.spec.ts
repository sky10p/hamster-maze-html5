import { describe, expect, it } from "vitest";
import type { Collectible } from "../Collectible";
import { Maze } from "../Maze";
import { legalStep } from "../movement";
import { createPortalLayout } from "../portals";
import { Position } from "../Position";
import { chooseAiMove } from "../hamsterAI";

type Coordinates = [number, number];

function openRoute(maze: Maze, ...coordinates: Coordinates[]) {
  const cells = coordinates.map((point) => maze.getCell(new Position(...point)));
  for (let i = 1; i < cells.length; i++) maze.breakWall(cells[i - 1], cells[i]);
}

function fruit(x: number, y: number): Collectible {
  return { kind: "fruit", fruit: "apple", position: new Position(x, y), wallsJumpPowerup: 0 };
}

describe("hamster pathfinding", () => {
  const start = new Position(0, 0);

  it("uses a pass when a shortcut costs less than the open route", () => {
    const maze = new Maze(3, 2);
    openRoute(maze, [0, 0], [0, 1], [1, 1], [2, 1], [2, 0], [1, 0]);

    expect(chooseAiMove(maze, start, 0, [fruit(1, 0)])).toBe("BOTTOM");
    expect(chooseAiMove(maze, start, 1, [fruit(1, 0)])).toBe("RIGHT");
  });

  it("prefers an equally cheap open route and uses direction order for equal targets", () => {
    const maze = new Maze(2, 2);
    openRoute(maze, [0, 0], [0, 1], [1, 1], [1, 0]);
    expect(chooseAiMove(maze, start, 1, [fruit(1, 0)])).toBe("BOTTOM");

    openRoute(maze, [0, 0], [1, 0]);
    expect(chooseAiMove(maze, start, 0, [fruit(0, 1), fruit(1, 0)])).toBe("RIGHT");
  });

  it("saves its only pass for the second wall when the first one has a way around", () => {
    const maze = new Maze(3, 3);
    openRoute(maze, [0, 0], [0, 1], [0, 2], [1, 2], [1, 1], [1, 0]);

    expect(chooseAiMove(maze, start, 0, [fruit(2, 0)])).toBeUndefined();
    expect(chooseAiMove(maze, start, 1, [fruit(2, 0)])).toBe("BOTTOM");
    expect(chooseAiMove(maze, start, 2, [fruit(2, 0)])).toBe("RIGHT");
  });

  it("uses the first direction to break equal routes that spend their passes at different steps", () => {
    const maze = new Maze(2, 2);
    openRoute(maze, [0, 0], [0, 1]);
    openRoute(maze, [1, 0], [1, 1]);

    expect(chooseAiMove(maze, start, 1, [fruit(1, 1)])).toBe("RIGHT");
  });

  it("waits without collectibles and refuses targets outside the maze even with passes", () => {
    const maze = new Maze(2, 2);
    expect(chooseAiMove(maze, start, 10, [])).toBeUndefined();
    expect(chooseAiMove(maze, start, 10, [fruit(-1, 0), fruit(0, -1)])).toBeUndefined();
    expect(legalStep(maze, start, "LEFT", 10)).toBeUndefined();
  });

  it("uses a portal ahead of a similarly directed detour and budgets passes after the exit", () => {
    const maze = new Maze(4, 3);
    const portals = createPortalLayout([{ id: 1, walls: [
      { negative: start, positive: new Position(1, 0) },
      { negative: new Position(2, 1), positive: new Position(2, 2) },
    ] }]);
    openRoute(maze, [0, 0], [0, 1], [1, 1], [1, 2], [2, 2]);

    expect(chooseAiMove(maze, start, 0, [fruit(2, 2)], portals)).toBe("RIGHT");
    expect(chooseAiMove(maze, start, 0, [fruit(3, 2)], portals)).toBeUndefined();
    expect(chooseAiMove(maze, start, 1, [fruit(3, 2)], portals)).toBe("RIGHT");
  });

  it("prefers an equal-cost wheel to fruit even when the fruit direction comes first", () => {
    const maze = new Maze(3, 2);
    openRoute(maze, [1, 0], [0, 0], [0, 1]);
    const wheel: Collectible = { kind: "wheel", position: new Position(0, 1), wallsJumpPowerup: 3 };
    expect(chooseAiMove(maze, start, 0, [fruit(1, 0), wheel])).toBe("BOTTOM");
  });
});
