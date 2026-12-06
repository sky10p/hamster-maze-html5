import type { Game } from "./Game";
import { isAiControlled, type Movement } from "./models";

export const MOBILE_TOUCH_QUERY = "(hover: none) and (pointer: coarse)";
export const SWIPE_THRESHOLD_PX = 24;
export const HOLD_INITIAL_DELAY_MS = 180;
export const HOLD_REPEAT_INTERVAL_MS = 125;

const validMovements = new Set<Movement>(["TOP", "RIGHT", "BOTTOM", "LEFT"]);

export function parseMovement(value: string | undefined): Movement | undefined {
  return value && validMovements.has(value as Movement) ? (value as Movement) : undefined;
}

export function swipeDirection(dx: number, dy: number, threshold = SWIPE_THRESHOLD_PX): Movement | undefined {
  if (Math.hypot(dx, dy) < threshold) return;
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? "RIGHT" : "LEFT";
  return dy > 0 ? "BOTTOM" : "TOP";
}

export function isTouchMobileDevice(): boolean {
  return typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia(MOBILE_TOUCH_QUERY).matches;
}

export function registerTouchControls(
  game: Game,
  matchDialog: HTMLDialogElement,
  pad: HTMLElement,
  board: SVGSVGElement,
) {
  let holdDelayTimer: ReturnType<typeof setTimeout> | undefined;
  let holdRepeatTimer: ReturnType<typeof setInterval> | undefined;
  let activeButton: HTMLButtonElement | undefined;
  let activePadPointerId: number | undefined;

  const canControlPlayer1 = () =>
    game.isGameStarted && !matchDialog.open && !isAiControlled(game.mode, 1);

  const stopHold = () => {
    clearTimeout(holdDelayTimer);
    clearInterval(holdRepeatTimer);
    holdDelayTimer = undefined;
    holdRepeatTimer = undefined;
    activeButton?.classList.remove("is-pressed");
    activeButton = undefined;
    activePadPointerId = undefined;
  };

  pad.addEventListener("contextmenu", (event) => event.preventDefault());

  pad.addEventListener("pointerdown", (event) => {
    const target = event.target instanceof Element
      ? event.target.closest<HTMLButtonElement>("button[data-move]")
      : null;
    if (!target || !canControlPlayer1()) return;

    const direction = parseMovement(target.dataset.move);
    if (!direction) return;

    event.preventDefault();
    stopHold();
    activeButton = target;
    activePadPointerId = event.pointerId;
    target.classList.add("is-pressed");
    target.setPointerCapture?.(event.pointerId);

    game.move(1, direction);
    holdDelayTimer = setTimeout(() => {
      holdDelayTimer = undefined;
      if (!canControlPlayer1() || activeButton !== target) {
        stopHold();
        return;
      }
      game.move(1, direction);
      holdRepeatTimer = setInterval(() => {
        if (!canControlPlayer1() || activeButton !== target) {
          stopHold();
          return;
        }
        game.move(1, direction);
      }, HOLD_REPEAT_INTERVAL_MS);
    }, HOLD_INITIAL_DELAY_MS);
  });

  const endPadPointer = (event: PointerEvent) => {
    if (activePadPointerId !== undefined && event.pointerId === activePadPointerId) stopHold();
  };
  pad.addEventListener("pointerup", endPadPointer);
  pad.addEventListener("pointercancel", endPadPointer);
  pad.addEventListener("lostpointercapture", endPadPointer);
  window.addEventListener("blur", stopHold);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopHold();
  });

  // Keyboard activation fallback on D-pad buttons (pointer clicks already moved on pointerdown).
  pad.addEventListener("click", (event) => {
    if (event.detail !== 0 || !canControlPlayer1()) return;
    const target = event.target instanceof Element
      ? event.target.closest<HTMLButtonElement>("button[data-move]")
      : null;
    const direction = parseMovement(target?.dataset.move);
    if (direction) game.move(1, direction);
  });

  // Continuous touch swipe on the maze board.
  let swipePointerId: number | undefined;
  let anchorX = 0;
  let anchorY = 0;

  board.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "touch" || !canControlPlayer1()) return;
    swipePointerId = event.pointerId;
    anchorX = event.clientX;
    anchorY = event.clientY;
  });

  board.addEventListener("pointermove", (event) => {
    if (swipePointerId === undefined || event.pointerId !== swipePointerId) return;
    if (!canControlPlayer1()) {
      swipePointerId = undefined;
      return;
    }

    const direction = swipeDirection(event.clientX - anchorX, event.clientY - anchorY);
    if (!direction) return;

    event.preventDefault();
    game.move(1, direction);
    anchorX = event.clientX;
    anchorY = event.clientY;
  });

  const endSwipe = (event: PointerEvent) => {
    if (swipePointerId !== undefined && event.pointerId === swipePointerId) {
      swipePointerId = undefined;
    }
  };
  board.addEventListener("pointerup", endSwipe);
  board.addEventListener("pointercancel", endSwipe);
}
