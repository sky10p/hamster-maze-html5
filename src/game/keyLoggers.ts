import type { Game } from "./Game";
import { isAiControlled, type Movement } from "./models";

const playerKeys = new Map<string, [1 | 2, Movement]>([
  ["arrowup", [1, "TOP"]],
  ["arrowright", [1, "RIGHT"]],
  ["arrowdown", [1, "BOTTOM"]],
  ["arrowleft", [1, "LEFT"]],
  ["w", [2, "TOP"]],
  ["d", [2, "RIGHT"]],
  ["s", [2, "BOTTOM"]],
  ["a", [2, "LEFT"]],
]);

export function registerKeyLoggers(game: Game, matchDialog: HTMLDialogElement) {
  document.addEventListener("keydown", (event) => {
    if (!game.isGameStarted || matchDialog.open || event.altKey || event.ctrlKey || event.metaKey) return;

    const key = event.key.toLowerCase();
    const move = playerKeys.get(key);
    if (move) {
      if (isAiControlled(game.mode, move[0])) return;
      event.preventDefault();
      game.move(...move);
    } else if (key === "z") {
      game.grantWallPasses(2);
    } else if (event.code === "NumpadAdd") {
      game.grantWallPasses(1);
    }
  });
}
