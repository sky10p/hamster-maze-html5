import { Game } from "./Game";
import brownHamsterUrl from "../images/hamster.png";
import whiteHamsterUrl from "../images/hamster_blanco.png";
import fruitUrl from "../images/frutas.png";
import wheelUrl from "../images/rueda.png";
import type { GameProperties } from "./models";
import { Position } from "./Position";

export const initGame = (canvas: HTMLCanvasElement, onChange: (players: GameProperties) => void): Game => {
  const loadImage = (source: string) => {
    const image = new Image();
    image.src = source;
    return image;
  };
  const spritePlayer1 = loadImage(brownHamsterUrl);
  const spritePlayer2 = loadImage(whiteHamsterUrl);
  const fruit = loadImage(fruitUrl);
  const wheel = loadImage(wheelUrl);

  const gameProperties: GameProperties = {
    player1Properties: {
      score: 0,
      sprite: spritePlayer1,
      wallsCanJump: 0,
      position: new Position(0, 0),
    },
    player2Properties: {
      score: 0,
      sprite: spritePlayer2,
      wallsCanJump: 0,
      position: new Position(0, 0),
    },
  };

  const game = new Game(canvas, gameProperties, { fruit, wheel }, () => onChange(gameProperties));
  for (const image of [spritePlayer1, spritePlayer2, fruit, wheel]) {
    image.addEventListener("load", () => game.render(), { once: true });
  }
  return game;
};
