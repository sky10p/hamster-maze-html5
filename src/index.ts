import { Game } from "./game/Game";
import { registerKeyLoggers } from "./game/keyLoggers";
import { MazeView } from "./game/view/MazeView";

const intro = document.querySelector<HTMLElement>("#intro")!;
const arena = document.querySelector<HTMLElement>("#arena")!;
const board = document.querySelector<SVGSVGElement>("#maze-board")!;
const startButton = document.querySelector<HTMLButtonElement>("#start")!;
const restartButton = document.querySelector<HTMLButtonElement>("#restart")!;
const restartDialog = document.querySelector<HTMLDialogElement>("#restart-dialog")!;
const score1 = document.querySelector<HTMLElement>("#score-1")!;
const score2 = document.querySelector<HTMLElement>("#score-2")!;
const passes1 = document.querySelector<HTMLElement>("#passes-1")!;
const passes2 = document.querySelector<HTMLElement>("#passes-2")!;
const powerStatus = document.querySelector<HTMLElement>("#power-status")!;

const setNumber = (element: HTMLElement, value: number) => {
  const text = String(value);
  if (element.textContent !== text) element.textContent = text;
};

const view = new MazeView(board);
const game = new Game((event) => {
  view.update(game, event);
  const { player1Properties, player2Properties } = game.gameProperties;
  setNumber(score1, player1Properties.score);
  setNumber(score2, player2Properties.score);
  setNumber(passes1, player1Properties.wallsCanJump);
  setNumber(passes2, player2Properties.wallsCanJump);
  passes1.parentElement?.classList.toggle("has-passes", player1Properties.wallsCanJump > 0);
  passes2.parentElement?.classList.toggle("has-passes", player2Properties.wallsCanJump > 0);

  if (event.type === "start") powerStatus.textContent = "";
  if (event.type === "move" && event.collected?.kind === "wheel") {
    const player = event.player === 1 ? player1Properties : player2Properties;
    const name = event.player === 1 ? "marrón" : "blanco";
    const gained = event.collected.wallsJumpPowerup;
    powerStatus.textContent = `El hámster ${name} gana ${gained} ${gained === 1 ? "pase" : "pases"}. Total: ${player.wallsCanJump}.`;
  }
});
registerKeyLoggers(game, restartDialog);

function start() {
  if (game.isGameStarted) return;
  intro.hidden = true;
  arena.hidden = false;
  game.start();
  window.scrollTo(0, 0);
  board.focus({ preventScroll: true });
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
    board.focus({ preventScroll: true });
  } else {
    game.resume();
    restartButton.focus({ preventScroll: true });
  }
});
