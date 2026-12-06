import { expect, it } from "vitest";
import { Maze } from "../Maze";
import { Position } from "../Position";
import { interiorWalls } from "../view/geometry";

it("joins adjacent walls, emits no outside edges, and leaves open passages clear", () => {
  const maze = new Maze(3, 2);
  const cell = (x: number, y: number) => maze.getCell(new Position(x, y));
  maze.breakWall(cell(2, 0), cell(2, 1));
  maze.breakWall(cell(0, 1), cell(1, 1));

  expect(interiorWalls(maze)).toBe("M35 56H87 M61 30V56 M87 30V82");
});
