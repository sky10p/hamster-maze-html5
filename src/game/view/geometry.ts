import { CELL_SIZE, MARGIN_LEFT, MARGIN_TOP } from "../../constants/constants";
import type { Maze } from "../Maze";
import { Position } from "../Position";

export function cellCenter(position: Position) {
  return {
    x: MARGIN_LEFT + (position.x + 0.5) * CELL_SIZE,
    y: MARGIN_TOP + (position.y + 0.5) * CELL_SIZE,
  };
}

// Draw each internal boundary once and join consecutive edges into a single run.
export function interiorWalls(maze: Maze) {
  const paths: string[] = [];

  function addRuns(length: number, hasWall: (index: number) => boolean, add: (from: number, to: number) => void) {
    let start = -1;
    for (let index = 0; index <= length; index++) {
      if (index < length && hasWall(index)) {
        if (start === -1) start = index;
      } else if (start !== -1) {
        add(start * CELL_SIZE, index * CELL_SIZE);
        start = -1;
      }
    }
  }

  for (let row = 1; row < maze.dimensionY; row++) {
    const y = MARGIN_TOP + row * CELL_SIZE;
    addRuns(maze.dimensionX, (col) => maze.getCell(new Position(col, row)).walls.top,
      (from, to) => paths.push(`M${MARGIN_LEFT + from} ${y}H${MARGIN_LEFT + to}`));
  }
  for (let col = 1; col < maze.dimensionX; col++) {
    const x = MARGIN_LEFT + col * CELL_SIZE;
    addRuns(maze.dimensionY, (row) => maze.getCell(new Position(col, row)).walls.left,
      (from, to) => paths.push(`M${x} ${MARGIN_TOP + from}V${MARGIN_TOP + to}`));
  }
  return paths.join(" ");
}
