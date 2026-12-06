import { CELL_SIZE, MARGIN_LEFT, MARGIN_TOP } from "../constants/constants";
import type { Game } from "./Game";
import { chooseAiMove } from "./hamsterAI";
import { isAiControlled, type Movement } from "./models";
import { legalStep } from "./movement";
import { Position } from "./Position";

export const MOBILE_TOUCH_QUERY = "(hover: none) and (pointer: coarse)";
export const MOBILE_PORTRAIT_QUERY = "(hover: none) and (pointer: coarse) and (orientation: portrait)";
export const SWIPE_THRESHOLD_PX = 22;
export const SWIPE_HOLD_DELAY_MS = 190;
export const SWIPE_HOLD_INTERVAL_MS = 135;
export const TAP_STEP_INTERVAL_MS = 145;

export function swipeDirection(dx: number, dy: number, threshold = SWIPE_THRESHOLD_PX): Movement | undefined {
  if (Math.hypot(dx, dy) < threshold) return;
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? "RIGHT" : "LEFT";
  return dy > 0 ? "BOTTOM" : "TOP";
}

export function svgPointToCell(
  svgX: number,
  svgY: number,
  dimensionX: number,
  dimensionY: number,
): Position | undefined {
  const tolerance = CELL_SIZE * 0.5;
  const maxX = MARGIN_LEFT + dimensionX * CELL_SIZE;
  const maxY = MARGIN_TOP + dimensionY * CELL_SIZE;
  if (
    svgX < MARGIN_LEFT - tolerance || svgX > maxX + tolerance ||
    svgY < MARGIN_TOP - tolerance || svgY > maxY + tolerance
  ) return;

  const col = Math.min(dimensionX - 1, Math.max(0, Math.floor((svgX - MARGIN_LEFT) / CELL_SIZE)));
  const row = Math.min(dimensionY - 1, Math.max(0, Math.floor((svgY - MARGIN_TOP) / CELL_SIZE)));
  return new Position(col, row);
}

export function adjacentDirection(from: Position, to: Position): Movement | undefined {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) + Math.abs(dy) !== 1) return;
  if (dx === 1) return "RIGHT";
  if (dx === -1) return "LEFT";
  return dy === 1 ? "BOTTOM" : "TOP";
}

function clientToCell(board: SVGSVGElement, clientX: number, clientY: number, game: Game): Position | undefined {
  const ctm = board.getScreenCTM?.();
  if (ctm && typeof board.createSVGPoint === "function") {
    const point = board.createSVGPoint();
    point.x = clientX;
    point.y = clientY;
    const svgPoint = point.matrixTransform(ctm.inverse());
    return svgPointToCell(svgPoint.x, svgPoint.y, game.maze.dimensionX, game.maze.dimensionY);
  }

  const rect = board.getBoundingClientRect?.();
  if (!rect || rect.width <= 0 || rect.height <= 0) return;
  const viewBox = board.viewBox?.baseVal;
  const vbWidth = viewBox?.width || 850;
  const vbHeight = viewBox?.height || 450;
  const svgX = ((clientX - rect.left) / rect.width) * vbWidth;
  const svgY = ((clientY - rect.top) / rect.height) * vbHeight;
  return svgPointToCell(svgX, svgY, game.maze.dimensionX, game.maze.dimensionY);
}

export type TouchControlsHandle = {
  cancel: () => void;
};

export function registerTouchControls(
  game: Game,
  matchDialog: HTMLDialogElement,
  surface: HTMLElement,
  board: SVGSVGElement,
  options: {
    isBlocked?: () => boolean;
    onTargetChange?: (target?: Position) => void;
  } = {},
): TouchControlsHandle {
  let swipePointerId: number | undefined;
  let anchorX = 0;
  let anchorY = 0;
  let swiped = false;
  let swipeHoldDelay: ReturnType<typeof setTimeout> | undefined;
  let swipeHoldInterval: ReturnType<typeof setInterval> | undefined;

  let tapTarget: Position | undefined;
  let tapTimer: ReturnType<typeof setInterval> | undefined;

  const canControlPlayer1 = () =>
    game.isGameStarted &&
    !matchDialog.open &&
    !isAiControlled(game.mode, 1) &&
    !options.isBlocked?.();

  const stopSwipeHold = () => {
    clearTimeout(swipeHoldDelay);
    clearInterval(swipeHoldInterval);
    swipeHoldDelay = undefined;
    swipeHoldInterval = undefined;
  };

  const clearTapTarget = () => {
    clearInterval(tapTimer);
    tapTimer = undefined;
    if (tapTarget) {
      tapTarget = undefined;
      options.onTargetChange?.(undefined);
    }
  };

  const cancel = () => {
    swipePointerId = undefined;
    swiped = false;
    stopSwipeHold();
    clearTapTarget();
  };

  const startSwipeHold = (direction: Movement) => {
    stopSwipeHold();
    swipeHoldDelay = setTimeout(() => {
      swipeHoldDelay = undefined;
      if (swipePointerId === undefined || !canControlPlayer1()) {
        stopSwipeHold();
        return;
      }
      game.move(1, direction);
      swipeHoldInterval = setInterval(() => {
        if (swipePointerId === undefined || !canControlPlayer1()) {
          stopSwipeHold();
          return;
        }
        game.move(1, direction);
      }, SWIPE_HOLD_INTERVAL_MS);
    }, SWIPE_HOLD_DELAY_MS);
  };

  const stepTowardTarget = () => {
    if (!tapTarget || !canControlPlayer1()) {
      clearTapTarget();
      return;
    }

    const player = game.gameProperties.player1Properties;
    if (player.position.equals(tapTarget)) {
      clearTapTarget();
      return;
    }

    const next = chooseAiMove(
      game.maze,
      player.position,
      player.wallsCanJump,
      [{ kind: "fruit", fruit: "apple", position: tapTarget, wallsJumpPowerup: 0 }],
      game.portals,
    );
    if (!next) {
      clearTapTarget();
      return;
    }

    game.move(1, next);
    if (game.gameProperties.player1Properties.position.equals(tapTarget)) {
      clearTapTarget();
    }
  };

  const handleTap = (clientX: number, clientY: number) => {
    if (!canControlPlayer1()) return;
    const cell = clientToCell(board, clientX, clientY, game);
    if (!cell) return;

    clearTapTarget();
    const player = game.gameProperties.player1Properties;
    if (player.position.equals(cell)) return;

    // Tapping an adjacent cell moves directly into it (handling wall passes or portals directly).
    const direct = adjacentDirection(player.position, cell);
    if (direct) {
      const step = legalStep(game.maze, player.position, direct, player.wallsCanJump, game.portals);
      if (step) {
        game.move(1, direct);
        return;
      }
    }

    // For distant cells (or behind a wall with 0 passes), walk along the shortest route.
    tapTarget = cell;
    options.onTargetChange?.(cell);
    stepTowardTarget();
    if (tapTarget) {
      tapTimer = setInterval(stepTowardTarget, TAP_STEP_INTERVAL_MS);
    }
  };

  surface.addEventListener("contextmenu", (event) => {
    if (canControlPlayer1()) event.preventDefault();
  });

  surface.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "touch" || !canControlPlayer1()) return;
    swipePointerId = event.pointerId;
    anchorX = event.clientX;
    anchorY = event.clientY;
    swiped = false;
    stopSwipeHold();
    surface.setPointerCapture?.(event.pointerId);
  });

  surface.addEventListener("pointermove", (event) => {
    if (swipePointerId === undefined || event.pointerId !== swipePointerId) return;
    if (!canControlPlayer1()) {
      cancel();
      return;
    }

    const direction = swipeDirection(event.clientX - anchorX, event.clientY - anchorY);
    if (!direction) return;

    event.preventDefault();
    swiped = true;
    clearTapTarget();
    game.move(1, direction);
    anchorX = event.clientX;
    anchorY = event.clientY;
    startSwipeHold(direction);
  });

  surface.addEventListener("pointerup", (event) => {
    if (swipePointerId === undefined || event.pointerId !== swipePointerId) return;
    const wasSwipe = swiped;
    swipePointerId = undefined;
    swiped = false;
    stopSwipeHold();
    if (!wasSwipe) handleTap(event.clientX, event.clientY);
  });

  const abortPointer = (event: PointerEvent) => {
    if (swipePointerId !== undefined && event.pointerId === swipePointerId) {
      swipePointerId = undefined;
      swiped = false;
      stopSwipeHold();
    }
  };
  surface.addEventListener("pointercancel", abortPointer);
  surface.addEventListener("lostpointercapture", abortPointer);
  window.addEventListener("blur", cancel);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancel();
  });

  return { cancel };
}
