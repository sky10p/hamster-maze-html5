import { Position } from "./Position";

export type Walls = {
  top: boolean;
  right: boolean;
  bottom: boolean;
  left: boolean;
};

export type CellState = "EMPTY" | "PLAYER_1" | "PLAYER_2" | "BOTH";

export class Cell {
  position: Position;
  walls: Walls;
  state: CellState = "EMPTY";

  constructor(position: Position, walls: Walls) {
    this.position = position;
    this.walls = walls;
  }

  isIntact(): boolean {
    return (this.walls.top == true && this.walls.bottom == true && this.walls.right == true && this.walls.left == true);
  }

  validateWalls(): boolean {
    return !this.isIntact();
  }
}
