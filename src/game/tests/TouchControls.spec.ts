import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CELL_SIZE, MARGIN_LEFT, MARGIN_TOP } from "../../constants/constants";
import { Game } from "../Game";
import { EMPTY_PORTALS } from "../portals";
import { Position } from "../Position";
import {
  adjacentDirection,
  registerTouchControls,
  SWIPE_HOLD_DELAY_MS,
  SWIPE_HOLD_INTERVAL_MS,
  swipeDirection,
  svgPointToCell,
  TAP_STEP_INTERVAL_MS,
} from "../touchControls";

class FakeTarget {
  private readonly listeners = new Map<string, Set<(event: any) => void>>();
  setPointerCapture = vi.fn();

  addEventListener(type: string, listener: (event: any) => void) {
    const bucket = this.listeners.get(type) ?? new Set();
    bucket.add(listener);
    this.listeners.set(type, bucket);
  }

  dispatch(type: string, event: Record<string, unknown> = {}) {
    const payload = { preventDefault: vi.fn(), ...event };
    for (const listener of this.listeners.get(type) ?? []) listener(payload);
    return payload;
  }
}

function cellClientCenter(x: number, y: number) {
  return {
    clientX: MARGIN_LEFT + (x + 0.5) * CELL_SIZE,
    clientY: MARGIN_TOP + (y + 0.5) * CELL_SIZE,
  };
}

function createFakeBoard() {
  return {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 850, height: 450 }),
    viewBox: { baseVal: { width: 850, height: 450 } },
  } as unknown as SVGSVGElement;
}

function setupSoloCorridorGame() {
  const game = new Game();
  game.start("solo");
  game.pause();
  game.maze.initialize();
  for (let x = 0; x < 5; x++) {
    game.maze.breakWall(game.maze.getCell(new Position(x, 0)), game.maze.getCell(new Position(x + 1, 0)));
  }
  game.maze.breakWall(game.maze.getCell(new Position(0, 0)), game.maze.getCell(new Position(0, 1)));
  game.maze.breakWall(game.maze.getCell(new Position(0, 1)), game.maze.getCell(new Position(1, 1)));
  game.maze.breakWall(game.maze.getCell(new Position(1, 1)), game.maze.getCell(new Position(2, 1)));
  // Resume without advancing AI timer during synchronous unit steps.
  game.resume();
  const { player1Properties: brown, player2Properties: white } = game.gameProperties;
  brown.position = new Position(0, 0);
  white.position = new Position(29, 14);
  game.collectibles = [{ kind: "fruit", fruit: "apple", position: new Position(28, 14), wallsJumpPowerup: 0 }];
  // Clear portals for deterministic corridor movement.
  Object.defineProperty(game, "portals", { value: EMPTY_PORTALS });
  return game;
}

describe("touchControls", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    (globalThis as Record<string, unknown>).window = new FakeTarget();
    (globalThis as Record<string, unknown>).document = Object.assign(new FakeTarget(), { hidden: false });
  });

  afterEach(() => {
    vi.useRealTimers();
    delete (globalThis as Record<string, unknown>).window;
    delete (globalThis as Record<string, unknown>).document;
  });

  it("maps SVG coordinates to maze cells with slight edge tolerance", () => {
    expect(svgPointToCell(MARGIN_LEFT + 1, MARGIN_TOP + 1, 30, 15)).toEqual(new Position(0, 0));
    expect(svgPointToCell(MARGIN_LEFT - 5, MARGIN_TOP - 5, 30, 15)).toEqual(new Position(0, 0));
    expect(svgPointToCell(MARGIN_LEFT + 29 * CELL_SIZE + 10, MARGIN_TOP + 14 * CELL_SIZE + 10, 30, 15))
      .toEqual(new Position(29, 14));
    expect(svgPointToCell(0, 0, 30, 15)).toBeUndefined();
    expect(svgPointToCell(850, 450, 30, 15)).toBeUndefined();
  });

  it("detects adjacent cell directions and swipe directions past threshold", () => {
    expect(adjacentDirection(new Position(2, 2), new Position(3, 2))).toBe("RIGHT");
    expect(adjacentDirection(new Position(2, 2), new Position(1, 2))).toBe("LEFT");
    expect(adjacentDirection(new Position(2, 2), new Position(2, 3))).toBe("BOTTOM");
    expect(adjacentDirection(new Position(2, 2), new Position(2, 1))).toBe("TOP");
    expect(adjacentDirection(new Position(2, 2), new Position(3, 3))).toBeUndefined();

    expect(swipeDirection(10, 10)).toBeUndefined();
    expect(swipeDirection(24, 0)).toBe("RIGHT");
    expect(swipeDirection(-30, 8)).toBe("LEFT");
    expect(swipeDirection(6, 28)).toBe("BOTTOM");
    expect(swipeDirection(-5, -25)).toBe("TOP");
  });

  it("walks along the shortest path when tapping a distant cell and clears target on arrival", () => {
    const game = setupSoloCorridorGame();
    const dialog = { open: false } as HTMLDialogElement;
    const surface = new FakeTarget();
    const board = createFakeBoard();
    const targets: (Position | undefined)[] = [];

    registerTouchControls(game, dialog, surface as unknown as HTMLElement, board, {
      onTargetChange: (target) => targets.push(target),
    });

    const tap = cellClientCenter(3, 0);
    surface.dispatch("pointerdown", { pointerType: "touch", pointerId: 1, ...tap });
    surface.dispatch("pointerup", { pointerType: "touch", pointerId: 1, ...tap });

    expect(game.gameProperties.player1Properties.position).toEqual(new Position(1, 0));
    expect(targets).toEqual([new Position(3, 0)]);

    vi.advanceTimersByTime(TAP_STEP_INTERVAL_MS);
    expect(game.gameProperties.player1Properties.position).toEqual(new Position(2, 0));

    vi.advanceTimersByTime(TAP_STEP_INTERVAL_MS);
    expect(game.gameProperties.player1Properties.position).toEqual(new Position(3, 0));
    expect(targets).toEqual([new Position(3, 0), undefined]);
  });

  it("crosses an adjacent wall directly on tap when holding a pass", () => {
    const game = setupSoloCorridorGame();
    game.gameProperties.player1Properties.position = new Position(1, 0);
    game.gameProperties.player1Properties.wallsCanJump = 1;
    const dialog = { open: false } as HTMLDialogElement;
    const surface = new FakeTarget();
    const board = createFakeBoard();

    registerTouchControls(game, dialog, surface as unknown as HTMLElement, board);

    // (1,0) -> (1,1) has a wall between them; tapping (1,1) spends the pass directly.
    const tap = cellClientCenter(1, 1);
    surface.dispatch("pointerdown", { pointerType: "touch", pointerId: 1, ...tap });
    surface.dispatch("pointerup", { pointerType: "touch", pointerId: 1, ...tap });

    expect(game.gameProperties.player1Properties.position).toEqual(new Position(1, 1));
    expect(game.gameProperties.player1Properties.wallsCanJump).toBe(0);
  });

  it("supports swipe-and-hold gliding, cancels active tap-to-go on swipe, and respects portrait block", () => {
    const game = setupSoloCorridorGame();
    const dialog = { open: false } as HTMLDialogElement;
    const surface = new FakeTarget();
    const board = createFakeBoard();
    let blocked = false;
    const onTargetChange = vi.fn();

    registerTouchControls(game, dialog, surface as unknown as HTMLElement, board, {
      isBlocked: () => blocked,
      onTargetChange,
    });

    // Start a tap-to-go toward (4,0), then override it by swiping down.
    const tap = cellClientCenter(4, 0);
    surface.dispatch("pointerdown", { pointerType: "touch", pointerId: 1, ...tap });
    surface.dispatch("pointerup", { pointerType: "touch", pointerId: 1, ...tap });
    expect(game.gameProperties.player1Properties.position).toEqual(new Position(1, 0));

    // Swipe left back to (0,0), then hold to try gliding, then turn down to (0,1).
    surface.dispatch("pointerdown", { pointerType: "touch", pointerId: 2, clientX: 200, clientY: 100 });
    surface.dispatch("pointermove", { pointerType: "touch", pointerId: 2, clientX: 170, clientY: 100 });
    expect(game.gameProperties.player1Properties.position).toEqual(new Position(0, 0));
    expect(onTargetChange).toHaveBeenLastCalledWith(undefined);

    // Swipe right and hold to glide multiple cells.
    surface.dispatch("pointermove", { pointerType: "touch", pointerId: 2, clientX: 200, clientY: 100 });
    expect(game.gameProperties.player1Properties.position).toEqual(new Position(1, 0));
    vi.advanceTimersByTime(SWIPE_HOLD_DELAY_MS);
    expect(game.gameProperties.player1Properties.position).toEqual(new Position(2, 0));
    vi.advanceTimersByTime(SWIPE_HOLD_INTERVAL_MS);
    expect(game.gameProperties.player1Properties.position).toEqual(new Position(3, 0));

    surface.dispatch("pointerup", { pointerType: "touch", pointerId: 2, clientX: 200, clientY: 100 });
    vi.advanceTimersByTime(SWIPE_HOLD_INTERVAL_MS * 2);
    expect(game.gameProperties.player1Properties.position).toEqual(new Position(3, 0));

    // Portrait block prevents any movement.
    blocked = true;
    const tapRight = cellClientCenter(4, 0);
    surface.dispatch("pointerdown", { pointerType: "touch", pointerId: 3, ...tapRight });
    surface.dispatch("pointerup", { pointerType: "touch", pointerId: 3, ...tapRight });
    expect(game.gameProperties.player1Properties.position).toEqual(new Position(3, 0));
  });
});
