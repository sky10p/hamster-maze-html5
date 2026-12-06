import { random } from "../utils/random";
import type { Position } from "./Position";

const fruitKinds = ["apple", "strawberry", "orange", "grapes", "cherries", "pear"] as const;
export type FruitKind = (typeof fruitKinds)[number];

export type Collectible =
  | { kind: "fruit"; fruit: FruitKind; position: Position; wallsJumpPowerup: 0 }
  | { kind: "wheel"; position: Position; wallsJumpPowerup: number };

export function createCollectible(position: Position, kind: Collectible["kind"]): Collectible {
  if (kind === "wheel") return { kind, position, wallsJumpPowerup: 1 + random(9) };
  return { kind, position, fruit: fruitKinds[random(fruitKinds.length)], wallsJumpPowerup: 0 };
}
