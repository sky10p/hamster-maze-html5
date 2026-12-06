import {Composition} from "remotion";
import {HamsterMazeFilm} from "./Composition";

export const RemotionRoot = () => (
  <Composition
    id="HamsterMaze"
    component={HamsterMazeFilm}
    durationInFrames={1500}
    fps={30}
    width={1920}
    height={1080}
  />
);
