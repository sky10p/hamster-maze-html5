import spriteArt from "./images/maze-sprites.svg?raw";
import { Game } from "./game/Game";
import { registerKeyLoggers } from "./game/keyLoggers";
import { isAiControlled, type GameMode } from "./game/models";
import { MazeView } from "./game/view/MazeView";

const intro = document.querySelector<HTMLElement>("#intro")!;
const arena = document.querySelector<HTMLElement>("#arena")!;
const board = document.querySelector<SVGSVGElement>("#maze-board")!;
const startButton = document.querySelector<HTMLButtonElement>("#start")!;
const startLabel = document.querySelector<HTMLElement>("#start-label")!;
const homeButton = document.querySelector<HTMLButtonElement>("#home")!;
const restartButton = document.querySelector<HTMLButtonElement>("#restart")!;
const matchDialog = document.querySelector<HTMLDialogElement>("#match-dialog")!;
const matchDialogTitle = document.querySelector<HTMLElement>("#match-dialog-title")!;
const matchDialogDescription = document.querySelector<HTMLElement>("#match-dialog-description")!;
const confirmMatchAction = document.querySelector<HTMLButtonElement>("#confirm-match-action")!;
const score1 = document.querySelector<HTMLElement>("#score-1")!;
const score2 = document.querySelector<HTMLElement>("#score-2")!;
const passes1 = document.querySelector<HTMLElement>("#passes-1")!;
const passes2 = document.querySelector<HTMLElement>("#passes-2")!;
const powerStatus = document.querySelector<HTMLElement>("#power-status")!;
const portalCounter = document.querySelector<HTMLElement>("#portal-counter")!;
const portalRefresh = document.querySelector<HTMLElement>("#portal-refresh")!;
const startMode = document.querySelector<HTMLFieldSetElement>("#start-mode")!;
const restartMode = document.querySelector<HTMLFieldSetElement>("#restart-mode")!;
const modeDescription = document.querySelector<HTMLElement>("#mode-description")!;
const introBrownRole = document.querySelector<HTMLElement>("#intro-brown-role")!;
const introBrownKeys = document.querySelector<HTMLElement>("#intro-brown-keys")!;
const arenaBrownRole = document.querySelector<HTMLElement>("#arena-brown-role")!;
const introWhiteRole = document.querySelector<HTMLElement>("#intro-white-role")!;
const introWhiteKeys = document.querySelector<HTMLElement>("#intro-white-keys")!;
const arenaWhiteRole = document.querySelector<HTMLElement>("#arena-white-role")!;
const spriteLibrary = document.querySelector<SVGSVGElement>("#maze-sprite-library")!;
const spriteDefinitions = new DOMParser().parseFromString(spriteArt, "image/svg+xml").querySelector("defs")!;
spriteLibrary.append(spriteDefinitions);

const modeDescriptions: Record<GameMode, string> = {
  "ai-vs-ai": "0 jugadores · IA contra IA",
  solo: "1 jugador · Contra la IA",
  "two-player": "2 jugadores · Mismo teclado",
};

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

  if (event.type === "start" || event.type === "stop") {
    powerStatus.textContent = "";
    portalRefresh.textContent = "";
  }
  if (event.type === "stop") portalCounter.textContent = "";
  if (event.type === "start" || (event.type === "move" && event.collected)) {
    const remaining = game.pickupsUntilPortalRefresh;
    portalCounter.textContent = `Cambian al recoger ${remaining} ${remaining === 1 ? "objeto más" : "objetos más"}.`;
  }
  if (event.type === "move" && event.collected) {
    portalRefresh.textContent = event.portalsChanged ? "Los portales se han renovado." : "";
  }
  if (event.type === "start") {
    selectMode(startMode, game.mode);
    updateModeLabels(game.mode);
  }
  if (event.type === "move" && event.collected?.kind === "wheel") {
    const player = event.player === 1 ? player1Properties : player2Properties;
    const name = event.player === 1 ? "marrón" : "blanco";
    const gained = event.collected.wallsJumpPowerup;
    powerStatus.textContent = `El hámster ${name} gana ${gained} ${gained === 1 ? "pase" : "pases"}. Total: ${player.wallsCanJump}.`;
  }
});
registerKeyLoggers(game, matchDialog);

function selectedMode(picker: HTMLFieldSetElement): GameMode {
  const mode = picker.querySelector<HTMLInputElement>("input:checked")?.value;
  return mode === "solo" || mode === "ai-vs-ai" ? mode : "two-player";
}

function selectMode(picker: HTMLFieldSetElement, mode: GameMode): HTMLInputElement {
  const option = picker.querySelector<HTMLInputElement>(`input[value="${mode}"]`)!;
  option.checked = true;
  return option;
}

function updateModeLabels(mode: GameMode) {
  const brownIsAi = isAiControlled(mode, 1);
  const whiteIsAi = isAiControlled(mode, 2);
  const whiteAiRole = mode === "solo" ? "Rival IA" : "IA";
  modeDescription.textContent = modeDescriptions[mode];
  startLabel.textContent = mode === "ai-vs-ai" ? "Ver partida" : "Jugar";
  introBrownRole.textContent = brownIsAi ? "IA" : "Jugador 1";
  introBrownKeys.hidden = brownIsAi;
  arenaBrownRole.textContent = brownIsAi ? "IA" : "Flechas ← ↑ ↓ →";
  introWhiteRole.textContent = whiteIsAi ? whiteAiRole : "Jugador 2";
  introWhiteKeys.hidden = whiteIsAi;
  arenaWhiteRole.textContent = whiteIsAi ? whiteAiRole : "Teclas W A S D";
}

startMode.addEventListener("change", () => updateModeLabels(selectedMode(startMode)));
updateModeLabels(selectedMode(startMode));

function start() {
  if (game.isGameStarted) return;
  intro.hidden = true;
  arena.hidden = false;
  game.start(selectedMode(startMode));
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

const matchActions = {
  home: {
    button: homeButton,
    title: "¿Volver al inicio?",
    description: "Se perderá el progreso de esta partida, incluidos los puntos y los pases.",
    confirm: "Salir al inicio",
  },
  restart: {
    button: restartButton,
    title: "¿Volver a empezar?",
    description: "Se borrarán los puntos y los pases de ambos hámsteres y se generará otro laberinto.",
    confirm: "Reiniciar partida",
  },
};
type MatchAction = keyof typeof matchActions;
let pendingAction: MatchAction | undefined;

function openMatchDialog(action: MatchAction) {
  if (pendingAction || !game.isGameStarted) return;

  pendingAction = action;
  const settings = matchActions[action];
  matchDialogTitle.textContent = settings.title;
  matchDialogDescription.textContent = settings.description;
  confirmMatchAction.textContent = settings.confirm;
  restartMode.hidden = restartMode.disabled = action === "home";
  if (action === "restart") selectMode(restartMode, game.mode);
  matchDialog.returnValue = "";
  game.pause();
  matchDialog.showModal();
}

homeButton.addEventListener("click", () => openMatchDialog("home"));
restartButton.addEventListener("click", () => openMatchDialog("restart"));
matchDialog.addEventListener("close", () => {
  const action = pendingAction;
  pendingAction = undefined;
  if (!action) return;

  if (matchDialog.returnValue !== "confirm") {
    game.resume();
    matchActions[action].button.focus({ preventScroll: true });
    return;
  }

  if (action === "home") {
    game.stop();
    arena.hidden = true;
    intro.hidden = false;
    const option = selectMode(startMode, game.mode);
    updateModeLabels(game.mode);
    window.scrollTo(0, 0);
    option.focus();
    return;
  }

  game.start(selectedMode(restartMode));
  board.focus({ preventScroll: true });
});
