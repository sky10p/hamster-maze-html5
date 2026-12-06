import { CELL_SIZE, MARGIN_LEFT, MARGIN_TOP } from "../constants/constants";
import { random } from "../utils/random";
import type { Position } from "./Position";

export type CollectibleImages = Record<"fruit" | "wheel", HTMLImageElement>;

export class Sprite {
  readonly wallsJumpPowerup: number;
  private readonly image: HTMLImageElement;
  private readonly sourceX: number;
  private readonly sourceY: number;
  private readonly sourceSize: number;

  constructor(
    readonly position: Position,
    images: CollectibleImages,
    kind: keyof CollectibleImages,
  ) {
    this.image = images[kind];
    if (kind === "wheel") {
      this.wallsJumpPowerup = 1 + random(9);
      this.sourceX = 0;
      this.sourceY = 0;
      this.sourceSize = 302;
    } else {
      this.wallsJumpPowerup = 0;
      this.sourceX = 21 + random(3) * 175;
      this.sourceY = 58 + random(2) * 175;
      this.sourceSize = 175;
    }
  }

  draw(graphics: CanvasRenderingContext2D) {
    if (!this.image.complete || this.image.naturalWidth === 0) return;
    const { x, y } = this.position;
    graphics.drawImage(
      this.image,
      this.sourceX, this.sourceY, this.sourceSize, this.sourceSize,
      MARGIN_LEFT + x * (CELL_SIZE + 1), MARGIN_TOP + y * (CELL_SIZE + 1),
      CELL_SIZE, CELL_SIZE,
    );
  }
}
