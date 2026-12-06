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

  it("pivots to a strategic counter-position when trailing on the only fruit", () => {
    const maze = new Maze(8, 1);
    openRoute(maze, [0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0]);
    const trailing = new Position(3, 0);
    const opponent = new Position(2, 0);
    const target = [fruit(0, 0)];

    expect(chooseAiMove(maze, trailing, 0, target)).toBe("LEFT");
    expect(chooseAiMove(maze, trailing, 0, target, undefined, {
      position: opponent, passes: 0, movedThisTick: false, pickupsUntilPortalRefresh: 5,
    })).toBe("RIGHT");
  });

  it("resolves equal-distance ties with alternating turn priority so only the loser pivots", () => {
    const maze = new Maze(7, 4);
    openRoute(maze, [0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0]);
    openRoute(maze, [0, 0], [0, 1], [0, 2], [0, 3]);
    openRoute(maze, [6, 0], [6, 1], [6, 2], [6, 3]);

    // Distance 2 from both (0,0) and (4,0) to (2,0): arrival is on tick 1 (odd),
    // when the second mover goes first, so the tick-0 first mover concedes and pivots.
    expect(chooseAiMove(maze, new Position(0, 0), 0, [fruit(2, 0)], undefined, {
      position: new Position(4, 0), passes: 0, movedThisTick: false,
    })).toBe("BOTTOM");

    // Distance 3 from both (0,0) and (6,0) to (3,0): arrival is on tick 2 (even),
    // so the tick-0 first mover wins and commits, while the second mover concedes after seeing it advance.
    expect(chooseAiMove(maze, new Position(0, 0), 0, [fruit(3, 0)], undefined, {
      position: new Position(6, 0), passes: 0, movedThisTick: false,
    })).toBe("RIGHT");
    expect(chooseAiMove(maze, new Position(6, 0), 0, [fruit(3, 0)], undefined, {
      position: new Position(1, 0), passes: 0, movedThisTick: true,
    })).toBe("BOTTOM");
  });

  it("spends a pass to steal a close race and saves passes when the race is still lost", () => {
    const maze = new Maze(4, 2);
    openRoute(maze, [0, 0], [0, 1], [1, 1], [1, 0], [2, 0], [3, 0]);
    const target = [fruit(1, 0)];

    // Without an opponent, the equal-cost open detour preserves the wall pass.
    expect(chooseAiMove(maze, start, 1, target)).toBe("BOTTOM");
    // Against an opponent 1 step away, spending the pass ties on tick 0 and wins as first mover.
    expect(chooseAiMove(maze, start, 1, target, undefined, {
      position: new Position(2, 0), passes: 0, movedThisTick: false,
    })).toBe("RIGHT");

    // If even the wall-pass shortcut loses, save the pass and pivot away instead of crossing the wall.
    const deeperMaze = new Maze(5, 3);
    openRoute(deeperMaze, [0, 0], [0, 1], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2]);
    openRoute(deeperMaze, [1, 0], [2, 0], [3, 0]);
    expect(chooseAiMove(deeperMaze, start, 1, [fruit(2, 0)], undefined, {
      position: new Position(3, 0), passes: 0, movedThisTick: false,
    })).toBe("BOTTOM");
  });

  it("peels off to a secondary collectible even when the opponent is directly closer to both", () => {
    const maze = new Maze(9, 2);
    openRoute(maze, [0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0], [8, 0]);
    openRoute(maze, [2, 0], [2, 1], [3, 1], [4, 1], [4, 0]);
    const items = [fruit(0, 0), fruit(8, 0)];

    // Without opponent awareness, (0,0) is closer (4 steps) than (8,0) (6 steps).
    expect(chooseAiMove(maze, new Position(3, 1), 0, items)).toBe("LEFT");
    // Opponent at (2,0) beats us to (0,0) (2 vs 4) and wins the direct 6-step tie to (8,0) on tick 5,
    // but after taking (0,0) it needs 10 total steps to reach (8,0), so we peel off RIGHT.
    expect(chooseAiMove(maze, new Position(3, 1), 0, items, undefined, {
      position: new Position(2, 0), passes: 0, movedThisTick: false, pickupsUntilPortalRefresh: 5,
    })).toBe("RIGHT");
  });

  it("uses active portal hubs for counter-positioning unless the next pickup refreshes portals", () => {
    const maze = new Maze(7, 3);
    // Opponent finishes at (0,1). Trailing AI is at (2,1) with two branches:
    // - UP to (2,0), which has a portal jumping into the far-right region (6,1).
    // - DOWN to (2,2)-(3,2)-(4,2)-(5,2)-(6,2)-(6,1), a longer walk into the same far region.
    openRoute(maze, [0, 1], [1, 1], [2, 1], [2, 0]);
    openRoute(maze, [2, 1], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [6, 1], [6, 0]);
    const portals = createPortalLayout([{ id: 1, walls: [
      { negative: new Position(2, 0), positive: new Position(3, 0) },
      { negative: new Position(5, 1), positive: new Position(6, 1) },
    ] }]);
    const trailing = new Position(2, 1);
    const target = [fruit(0, 1)];

    // When portals persist, stepping UP to (2,0) puts the trailing AI 1 step from the far wing via portal.
    expect(chooseAiMove(maze, trailing, 0, target, portals, {
      position: new Position(1, 1), passes: 0, movedThisTick: false, pickupsUntilPortalRefresh: 2,
    })).toBe("TOP");

    // When this pickup refreshes portals, the portal will vanish, so step DOWN along the real corridor.
    expect(chooseAiMove(maze, trailing, 0, target, portals, {
      position: new Position(1, 1), passes: 0, movedThisTick: false, pickupsUntilPortalRefresh: 1,
    })).toBe("BOTTOM");
  });
});
