import { initGame } from "./game";
import { registerKeyLoggers } from "./game/keyLoggers";

const intro = document.querySelector<HTMLElement>("#intro")!;
const arena = document.querySelector<HTMLElement>("#arena")!;
const canvas = document.querySelector<HTMLCanvasElement>("#canvas")!;
const startButton = document.querySelector<HTMLButtonElement>("#start")!;
const restartButton = document.querySelector<HTMLButtonElement>("#restart")!;
const restartDialog = document.querySelector<HTMLDialogElement>("#restart-dialog")!;
const score1 = document.querySelector<HTMLElement>("#score-1")!;
const score2 = document.querySelector<HTMLElement>("#score-2")!;
const passes1 = document.querySelector<HTMLElement>("#passes-1")!;
const passes2 = document.querySelector<HTMLElement>("#passes-2")!;

const setNumber = (element: HTMLElement, value: number) => {
  const text = String(value);
  if (element.textContent !== text) element.textContent = text;
};

const game = initGame(canvas, ({ player1Properties, player2Properties }) => {
  setNumber(score1, player1Properties.score);
  setNumber(score2, player2Properties.score);
  setNumber(passes1, player1Properties.wallsCanJump);
  setNumber(passes2, player2Properties.wallsCanJump);
});
registerKeyLoggers(game, restartDialog);

function start() {
  if (game.isGameStarted) return;
  intro.hidden = true;
  arena.hidden = false;
  game.start();
  window.scrollTo(0, 0);
  canvas.focus({ preventScroll: true });
}

startButton.addEventListener("click", start);
document.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || event.defaultPrevented || event.repeat ||
      event.altKey || event.ctrlKey || event.metaKey ||
      game.isGameStarted || event.target === startButton) return;

  event.preventDefault();
  start();
});

restartButton.addEventListener("click", () => {
  restartDialog.returnValue = "";
  game.pause();
  restartDialog.showModal();
});
restartDialog.addEventListener("close", () => {
  if (restartDialog.returnValue === "restart") {
    game.start();
    canvas.focus({ preventScroll: true });
  } else {
    game.resume();
    restartButton.focus({ preventScroll: true });
  }
});
