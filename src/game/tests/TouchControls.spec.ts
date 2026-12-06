import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Game } from "../Game";
import type { GameMode, Movement } from "../models";
import {
  HOLD_INITIAL_DELAY_MS,
  HOLD_REPEAT_INTERVAL_MS,
  parseMovement,
  registerTouchControls,
  swipeDirection,
} from "../touchControls";

class FakeTarget {
  private readonly listeners = new Map<string, Set<(event: any) => void>>();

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

class FakeButton {
  readonly dataset: Record<string, string>;
  readonly classes = new Set<string>();
  readonly classList = {
    add: (name: string) => this.classes.add(name),
    remove: (name: string) => this.classes.delete(name),
  };
  setPointerCapture = vi.fn();

  constructor(move?: string) {
    this.dataset = move ? { move } : {};
  }

  closest(selector: string) {
    return selector === "button[data-move]" && "move" in this.dataset ? this : null;
  }
}

describe("touchControls", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    (globalThis as Record<string, unknown>).Element = FakeButton;
    (globalThis as Record<string, unknown>).window = new FakeTarget();
    (globalThis as Record<string, unknown>).document = Object.assign(new FakeTarget(), { hidden: false });
  });

  afterEach(() => {
    vi.useRealTimers();
    delete (globalThis as Record<string, unknown>).Element;
    delete (globalThis as Record<string, unknown>).window;
    delete (globalThis as Record<string, unknown>).document;
  });

  it("parses valid movement directions and rejects unknown values", () => {
    expect(parseMovement("TOP")).toBe("TOP");
    expect(parseMovement("RIGHT")).toBe("RIGHT");
    expect(parseMovement("BOTTOM")).toBe("BOTTOM");
    expect(parseMovement("LEFT")).toBe("LEFT");
    expect(parseMovement("UP")).toBeUndefined();
    expect(parseMovement(undefined)).toBeUndefined();
  });

  it("detects swipe directions past threshold on the dominant axis", () => {
    expect(swipeDirection(10, 10)).toBeUndefined();
    expect(swipeDirection(24, 0)).toBe("RIGHT");
    expect(swipeDirection(-30, 8)).toBe("LEFT");
    expect(swipeDirection(6, 28)).toBe("BOTTOM");
    expect(swipeDirection(-5, -25)).toBe("TOP");
  });

  it("moves immediately on D-pad press, repeats while held, and stops on release or dialog", () => {
    const moves: [1 | 2, Movement][] = [];
    const game = {
      isGameStarted: true,
      mode: "solo" as GameMode,
      move: vi.fn((player: 1 | 2, direction: Movement) => moves.push([player, direction])),
    } as unknown as Game;
    const dialog = { open: false } as HTMLDialogElement;
    const pad = new FakeTarget();
    const board = new FakeTarget();

    registerTouchControls(game, dialog, pad as unknown as HTMLElement, board as unknown as SVGSVGElement);

    const rightButton = new FakeButton("RIGHT");
    pad.dispatch("pointerdown", { target: rightButton, pointerId: 1 });
    expect(moves).toEqual([[1, "RIGHT"]]);
    expect(rightButton.classes.has("is-pressed")).toBe(true);

    vi.advanceTimersByTime(HOLD_INITIAL_DELAY_MS - 1);
    expect(moves).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(moves).toHaveLength(2);

    vi.advanceTimersByTime(HOLD_REPEAT_INTERVAL_MS * 2);
    expect(moves).toHaveLength(4);

    pad.dispatch("pointerup", { pointerId: 1 });
    expect(rightButton.classes.has("is-pressed")).toBe(false);
    vi.advanceTimersByTime(HOLD_REPEAT_INTERVAL_MS * 3);
    expect(moves).toHaveLength(4);

    // Stops repeating if a dialog opens mid-hold.
    pad.dispatch("pointerdown", { target: rightButton, pointerId: 2 });
    expect(moves).toHaveLength(5);
    dialog.open = true;
    vi.advanceTimersByTime(HOLD_INITIAL_DELAY_MS + HOLD_REPEAT_INTERVAL_MS);
    expect(moves).toHaveLength(5);
    expect(rightButton.classes.has("is-pressed")).toBe(false);

    // Ignores touch input in AI vs AI mode.
    dialog.open = false;
    (game as { mode: GameMode }).mode = "ai-vs-ai";
    pad.dispatch("pointerdown", { target: rightButton, pointerId: 3 });
    expect(moves).toHaveLength(5);
  });

  it("supports continuous touch swipes on the board and ignores mouse drags", () => {
    const moves: Movement[] = [];
    const game = {
      isGameStarted: true,
      mode: "solo" as GameMode,
      move: vi.fn((_player: 1 | 2, direction: Movement) => moves.push(direction)),
    } as unknown as Game;
    const dialog = { open: false } as HTMLDialogElement;
    const pad = new FakeTarget();
    const board = new FakeTarget();

    registerTouchControls(game, dialog, pad as unknown as HTMLElement, board as unknown as SVGSVGElement);

    // Mouse drag should be ignored.
    board.dispatch("pointerdown", { pointerType: "mouse", pointerId: 1, clientX: 0, clientY: 0 });
    board.dispatch("pointermove", { pointerType: "mouse", pointerId: 1, clientX: 50, clientY: 0 });
    expect(moves).toEqual([]);

    // Continuous touch drag: right, then turn down without lifting.
    board.dispatch("pointerdown", { pointerType: "touch", pointerId: 2, clientX: 100, clientY: 100 });
    board.dispatch("pointermove", { pointerType: "touch", pointerId: 2, clientX: 112, clientY: 100 });
    expect(moves).toEqual([]);
    board.dispatch("pointermove", { pointerType: "touch", pointerId: 2, clientX: 130, clientY: 102 });
    expect(moves).toEqual(["RIGHT"]);
    board.dispatch("pointermove", { pointerType: "touch", pointerId: 2, clientX: 132, clientY: 132 });
    expect(moves).toEqual(["RIGHT", "BOTTOM"]);

    board.dispatch("pointerup", { pointerType: "touch", pointerId: 2 });
    board.dispatch("pointermove", { pointerType: "touch", pointerId: 2, clientX: 100, clientY: 132 });
    expect(moves).toEqual(["RIGHT", "BOTTOM"]);
  });
});
