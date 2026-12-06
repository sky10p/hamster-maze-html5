import { MAX_SPRITES, MAZE_DIMENSION_X, MAZE_DIMENSION_Y } from "../constants/constants";
import { random } from "../utils/random";
import { createCollectible, type Collectible } from "./Collectible";
import { chooseAiMove } from "./hamsterAI";
import { Maze } from "./Maze";
import {
  aiPlayersByMode,
  isAiControlled,
  type GameEvent,
  type GameMode,
  type GameProperties,
  type Movement,
  type PlayerNumber,
  type PlayerProperties,
} from "./models";
import { legalStep } from "./movement";
import { EMPTY_PORTALS, generatePortals, PICKUPS_PER_PORTAL_LAYOUT } from "./portals";
import { Position } from "./Position";

function createPlayer(position = new Position(0, 0)): PlayerProperties {
  return { position, score: 0, wallsCanJump: 0, movement: undefined };
}

const AI_STEP_DELAY = 250;

export class Game {
  isGameStarted = false;
  readonly maze = new Maze(MAZE_DIMENSION_X, MAZE_DIMENSION_Y);
  readonly gameProperties: GameProperties = {
    player1Properties: createPlayer(),
    player2Properties: createPlayer(),
  };
  collectibles: Collectible[] = [];

  private spawnTimer?: ReturnType<typeof setTimeout>;
  private aiTimer?: ReturnType<typeof setTimeout>;
  private firstAiIndex = 0;
  private currentMode: GameMode = "two-player";
  private nextSpawnAt = 0;
  private spawnDelayRemaining = 0;
  private isPaused = false;
  private portalLayout = EMPTY_PORTALS;
  private portalPickupCount = 0;

  constructor(private readonly onChange: (event: GameEvent) => void = () => {}) {}

  get mode(): GameMode {
    return this.currentMode;
  }

  get portals() {
    return this.portalLayout;
  }

  get pickupsUntilPortalRefresh() {
    return PICKUPS_PER_PORTAL_LAYOUT - this.portalPickupCount;
  }

  start(mode: GameMode = this.mode) {
    this.clearSpawnTimer();
    this.clearAiTimer();
    this.currentMode = mode;
    this.isGameStarted = true;
    this.isPaused = false;
    this.collectibles = [];
    this.maze.initialize();
    this.maze.generate();
    this.portalLayout = generatePortals(this.maze);
    this.portalPickupCount = 0;

    const cells = this.maze.getCells();
    const first = random(cells.length);
    const second = (first + 1 + random(cells.length - 1)) % cells.length;
    const { player1Properties, player2Properties } = this.gameProperties;
    Object.assign(player1Properties, createPlayer(cells[first].position));
    Object.assign(player2Properties, createPlayer(cells[second].position));
    this.updateCell(player1Properties.position);
    this.updateCell(player2Properties.position);
    this.addCollectible("fruit");
    const aiCount = aiPlayersByMode[mode].length;
    this.firstAiIndex = aiCount > 1 ? random(aiCount) : 0;
    this.scheduleSpawn(1000);
    this.scheduleAiStep();
    this.onChange({ type: "start" });
  }

  stop() {
    if (!this.isGameStarted) return;

    this.isGameStarted = false;
    this.isPaused = false;
    this.clearSpawnTimer();
    this.clearAiTimer();
    this.collectibles = [];
    this.portalLayout = EMPTY_PORTALS;
    this.portalPickupCount = 0;
    for (const player of Object.values(this.gameProperties)) {
      this.maze.getCell(player.position).state = "EMPTY";
      Object.assign(player, createPlayer());
    }
    this.onChange({ type: "stop" });
  }

  pause() {
    if (!this.isGameStarted || this.isPaused) return;
    this.isPaused = true;
    this.spawnDelayRemaining = Math.max(0, this.nextSpawnAt - Date.now());
    this.clearSpawnTimer();
    this.clearAiTimer();
  }

  resume() {
    if (!this.isPaused) return;
    this.isPaused = false;
    this.scheduleSpawn(this.spawnDelayRemaining);
    this.scheduleAiStep();
  }

  move(playerNumber: PlayerNumber, movement: Movement) {
    if (isAiControlled(this.mode, playerNumber)) return;
    this.movePlayer(playerNumber, movement);
  }

  private movePlayer(playerNumber: PlayerNumber, movement: Movement) {
    if (!this.isGameStarted || this.isPaused) return;

    const player = this.getPlayer(playerNumber);
    const current = player.position;
    const step = legalStep(this.maze, current, movement, player.wallsCanJump, this.portals);
    if (!step) {
      this.onChange({ type: "blocked", player: playerNumber, direction: movement });
      return;
    }

    const { to: next, direction, crossedWall, portal } = step;
    if (crossedWall) player.wallsCanJump--;
    player.movement = direction;
    player.position = next;
    this.updateCell(current);
    this.updateCell(next);

    const collectible = this.collectibles.find((item) => item.position.equals(next));
    let portalsChanged = false;
    if (collectible) {
      player.score++;
      player.wallsCanJump += collectible.wallsJumpPowerup;
      this.collectibles = this.collectibles.filter((item) => item !== collectible);
      this.portalPickupCount++;
      if (this.portalPickupCount === PICKUPS_PER_PORTAL_LAYOUT) {
        this.portalLayout = generatePortals(this.maze, this.portals);
        this.portalPickupCount = 0;
        portalsChanged = true;
      }
      if (!this.collectibles.some((item) => item.kind === "fruit")) {
        this.addCollectible("fruit");
      }
    }

    this.onChange({
      type: "move", player: playerNumber, direction, from: current, to: next,
      crossedWall, collected: collectible, portal, portalsChanged,
    });
  }

  grantWallPasses(playerNumber: PlayerNumber) {
    if (!this.isGameStarted || this.isPaused) return;
    if (isAiControlled(this.mode, playerNumber)) return;
    this.getPlayer(playerNumber).wallsCanJump += 10;
    this.onChange({ type: "passes", player: playerNumber });
  }

  private getPlayer(playerNumber: PlayerNumber) {
    return playerNumber === 1
      ? this.gameProperties.player1Properties
      : this.gameProperties.player2Properties;
  }

  private updateCell(position: Position) {
    const first = this.getPlayer(1).position.equals(position);
    const second = this.getPlayer(2).position.equals(position);
    this.maze.getCell(position).state = first
      ? (second ? "BOTH" : "PLAYER_1")
      : (second ? "PLAYER_2" : "EMPTY");
  }

  private clearSpawnTimer() {
    clearTimeout(this.spawnTimer);
    this.spawnTimer = undefined;
  }

  private clearAiTimer() {
    clearTimeout(this.aiTimer);
    this.aiTimer = undefined;
  }

  private scheduleAiStep() {
    const players = aiPlayersByMode[this.mode];
    if (!this.isGameStarted || players.length === 0 || this.isPaused || this.aiTimer !== undefined) return;

    this.aiTimer = setTimeout(() => {
      this.aiTimer = undefined;
      // Take turns going first so neither hamster always wins a simultaneous race.
      for (let offset = 0; offset < players.length; offset++) {
        const number = players[(this.firstAiIndex + offset) % players.length];
        const player = this.getPlayer(number);
        const rival = players.length > 1 ? this.getPlayer(number === 1 ? 2 : 1) : undefined;
        const opponent = rival && {
          position: rival.position,
          passes: rival.wallsCanJump,
          movedThisTick: offset > 0,
          pickupsUntilPortalRefresh: this.pickupsUntilPortalRefresh,
        };
        const step = chooseAiMove(
          this.maze, player.position, player.wallsCanJump, this.collectibles, this.portals, opponent,
        );
        if (step) this.movePlayer(number, step);
      }
      this.firstAiIndex = (this.firstAiIndex + 1) % players.length;
      this.scheduleAiStep();
    }, AI_STEP_DELAY);
  }

  private scheduleSpawn(delay: number) {
    if (!this.isGameStarted || this.isPaused || this.spawnTimer !== undefined) return;

    this.nextSpawnAt = Date.now() + delay;
    this.spawnTimer = setTimeout(() => {
      this.spawnTimer = undefined;
      if (this.addCollectible()) this.onChange({ type: "spawn" });
      this.scheduleSpawn(1000 + random(9000));
    }, delay);
  }

  private addCollectible(kind?: Collectible["kind"]) {
    if (this.collectibles.length >= MAX_SPRITES) return false;

    const openCells = this.maze.getCells().filter((cell) =>
      cell.state === "EMPTY" && !this.collectibles.some((item) => item.position.equals(cell.position)),
    );
    if (openCells.length === 0) return false;

    const position = openCells[random(openCells.length)].position;
    this.collectibles.push(createCollectible(position, kind ?? (random(7) === 6 ? "wheel" : "fruit")));
    return true;
  }
}
