import type { Collectible } from "./Collectible";
import type { Position } from "./Position";
import type { PortalTraversal } from "./portals";

export type Movement = "TOP" | "BOTTOM" | "LEFT" | "RIGHT";
export type PlayerNumber = 1 | 2;
export type GameMode = "ai-vs-ai" | "solo" | "two-player";

export const aiPlayersByMode: Record<GameMode, readonly PlayerNumber[]> = {
  "ai-vs-ai": [1, 2],
  solo: [2],
  "two-player": [],
};

export function isAiControlled(mode: GameMode, player: PlayerNumber) {
  return aiPlayersByMode[mode].includes(player);
}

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
  | { type: "start" | "stop" | "spawn" }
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
      portal?: PortalTraversal;
      portalsChanged?: boolean;
    };
