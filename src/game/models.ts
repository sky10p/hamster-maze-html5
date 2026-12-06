import type { Collectible } from "./Collectible";
import type { Position } from "./Position";

export type Movement = "TOP" | "BOTTOM" | "LEFT" | "RIGHT";
export type PlayerNumber = 1 | 2;

export type PlayerProperties = {
  movement?: Movement;
  position: Position;
  score: number;
  wallsCanJump: number;
};

export type GameProperties = {
  player1Properties: PlayerProperties;
  player2Properties: PlayerProperties;
};

export type GameEvent =
  | { type: "start" | "spawn" }
  | { type: "passes"; player: PlayerNumber }
  | { type: "blocked"; player: PlayerNumber; direction: Movement }
  | {
      type: "move";
      player: PlayerNumber;
      direction: Movement;
      from: Position;
      to: Position;
      crossedWall: boolean;
      collected?: Collectible;
    };
