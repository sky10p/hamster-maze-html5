import { CELL_SIZE, MARGIN_LEFT, MARGIN_TOP } from "../../constants/constants";
import type { Collectible } from "../Collectible";
import type { Game } from "../Game";
import type { GameEvent, Movement, PlayerNumber } from "../models";
import { wallKey, type PortalPair, type PortalTraversal, type PortalWall } from "../portals";
import type { Position } from "../Position";
import { cellCenter, interiorWalls } from "./geometry";

const svgNamespace = "http://www.w3.org/2000/svg";

function svg<K extends keyof SVGElementTagNameMap>(
  tag: K, attributes: Record<string, string | number> = {},
): SVGElementTagNameMap[K] {
  const element = document.createElementNS(svgNamespace, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
}

const facings: Record<Movement, string> = {
  TOP: "back", BOTTOM: "front", LEFT: "side", RIGHT: "side",
};

const nudges: Record<Movement, [number, number]> = {
  TOP: [0, -2.6], RIGHT: [2.6, 0], BOTTOM: [0, 2.6], LEFT: [-2.6, 0],
};

const portalColors = [
  "#236260", "#9d3e53", "#305e9d", "#653982", "#456425",
  "#9a421d", "#665319", "#48478c", "#80365e", "#563b31",
];

const poses = {
  scamper: {
    keys: [{ transform: "scale(.94,1.05)" }, { transform: "translateY(-1.7px) scale(1.05,.94)" },
      { transform: "scale(1)" }],
    duration: 130,
  },
  munch: {
    keys: [{ transform: "scale(1.02,.92)" }, { transform: "translateY(-1.5px) scale(1.12,1.02)" },
      { transform: "scale(.98,1.05)" }, { transform: "scale(1)" }],
    duration: 260,
  },
  charge: {
    keys: [{ transform: "scale(.87,.86)" }, { transform: "translateY(-3.2px) scale(1.15,1.16)" },
      { transform: "translateY(-1.3px) scale(1.04)" }, { transform: "scale(1)" }],
    duration: 430,
  },
  phase: {
    keys: [{ transform: "scale(.81,1.13)", opacity: .8 }, { transform: "scale(1.17,.9)", opacity: .55 },
      { transform: "scale(1)", opacity: 1 }],
    duration: 200,
  },
};

type Actor = ReturnType<typeof createActor>;
type Pose = keyof typeof poses | "bump";

function wallCenter({ negative, positive }: PortalWall) {
  const first = cellCenter(negative);
  const second = cellCenter(positive);
  return `translate(${(first.x + second.x) / 2} ${(first.y + second.y) / 2})`;
}

function createActor(player: PlayerNumber) {
  const root = svg("g", {
    class: player === 2 ? "hamster-actor hamster-white" : "hamster-actor",
    "data-player": player, "data-pose": "idle",
  });
  const shadow = svg("ellipse", { class: "hamster-shadow", cy: 9.5, rx: 8.5, ry: 2.5 });
  const halo = svg("g", { class: "hamster-halo" });
  halo.append(
    svg("circle", { r: 12.35 }),
    svg("path", { d: "M-11 -7l1.5 2 2.3-.1-1.6 1.6.7 2.2-2-1.2-2 1.2.7-2.2-1.6-1.6 2.3.1Z" }),
  );
  const pose = svg("g", { class: "hamster-pose" });
  const body = svg("g", { class: "hamster-body" });
  const art = svg("use", { href: "#maze-hamster-front", x: -13.1, y: -13.5, width: 26.2, height: 26.2 });
  body.append(art);
  pose.append(body);
  root.append(shadow, halo, pose);
  return { root, pose, art, animation: undefined as Animation | undefined };
}

export class MazeView {
  private readonly reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  private readonly walls = svg("g", { class: "maze-walls" });
  private readonly portals = svg("g", { class: "maze-portals", "aria-hidden": "true" });
  private readonly targetLayer = svg("g", { class: "maze-touch-target", "aria-hidden": "true" });
  private readonly items = svg("g");
  private readonly players = svg("g");
  private readonly effects = svg("g", { class: "maze-effects" });
  private readonly itemViews = new Map<Collectible, SVGGElement>();
  private actors = { 1: createActor(1), 2: createActor(2) };

  constructor(board: SVGSVGElement) {
    board.append(
      svg("rect", { class: "maze-floor", width: "100%", height: "100%", rx: 11 }),
      svg("rect", { fill: "url(#maze-grain)", width: "100%", height: "100%", rx: 11 }),
      this.walls, this.portals, this.targetLayer, this.items, this.players, this.effects,
    );
    this.reduceMotion.addEventListener("change", () => {
      if (this.reduceMotion.matches) this.clearMotion();
    });
  }

  update(game: Game, event: GameEvent) {
    if (event.type === "stop") {
      this.clearBoard();
      return;
    }
    if (event.type === "start") this.reset(game);
    if (event.type === "start" || (event.type === "move" && event.portalsChanged)) {
      this.updatePortals(game.portals.pairs);
    }
    this.updateItems(game.collectibles);

    const { player1Properties: first, player2Properties: second } = game.gameProperties;
    const shared = first.position.equals(second.position);
    const teleported = event.type === "move" && event.portal ? event.player : undefined;
    this.placeActor(this.actors[1], first.position, first.wallsCanJump, shared ? -1 : 0, teleported === 1);
    this.placeActor(this.actors[2], second.position, second.wallsCanJump, shared ? 1 : 0, teleported === 2);

    if (event.type === "blocked") {
      const actor = this.actors[event.player];
      this.face(actor, event.direction);
      this.animatePose(actor, "bump", event.direction);
    } else if (event.type === "move") {
      this.playMove(event);
    }
  }

  setTouchTarget(position?: Position) {
    this.targetLayer.replaceChildren();
    if (!position) return;
    const { x, y } = cellCenter(position);
    const marker = svg("g", { class: "touch-target-marker", transform: `translate(${x} ${y})` });
    marker.append(
      svg("circle", { class: "touch-target-ring", r: 9.5 }),
      svg("circle", { class: "touch-target-dot", r: 2.6 }),
    );
    this.targetLayer.append(marker);
  }

  private clearBoard() {
    this.clearMotion();
    this.items.replaceChildren();
    this.itemViews.clear();
    this.players.replaceChildren();
    this.walls.replaceChildren();
    this.portals.replaceChildren();
    this.targetLayer.replaceChildren();
  }

  private reset(game: Game) {
    this.clearBoard();
    this.actors = { 1: createActor(1), 2: createActor(2) };
    this.players.replaceChildren(this.actors[1].root, this.actors[2].root);

    const width = game.maze.dimensionX * CELL_SIZE;
    const height = game.maze.dimensionY * CELL_SIZE;
    const frame = `M${MARGIN_LEFT} ${MARGIN_TOP}h${width}v${height}h${-width}Z`;
    const path = `${frame} ${interiorWalls(game.maze)}`;
    this.walls.replaceChildren(
      svg("path", { d: path, class: "maze-wall-shadow" }),
      svg("path", { d: path, class: "maze-wall-timber" }),
      svg("path", { d: path, class: "maze-wall-bevel" }),
    );
  }

  private clearMotion() {
    for (const actor of Object.values(this.actors)) {
      actor.animation?.cancel();
      actor.animation = undefined;
      actor.root.dataset.pose = "idle";
    }
    for (const animation of this.effects.getAnimations({ subtree: true })) animation.cancel();
    this.effects.replaceChildren();
  }

  private updatePortals(pairs: readonly PortalPair[]) {
    this.portals.replaceChildren();
    for (const { id, walls } of pairs) {
      for (const wall of walls) {
        const vertical = wall.negative.x !== wall.positive.x;
        const marker = svg("g", {
          class: "portal-marker", "data-portal": id, "data-wall": wallKey(wall.negative, wall.positive),
          transform: wallCenter(wall), color: portalColors[id - 1],
        });
        const label = svg("text", { "text-anchor": "middle", "dominant-baseline": "central" });
        label.textContent = String(id);
        marker.append(svg("path", { d: vertical ? "M0 -11V11" : "M-11 0H11" }), svg("circle", { r: 8.6 }), label);
        this.portals.append(marker);
      }
    }
  }

  private updateItems(collectibles: readonly Collectible[]) {
    for (const [item, node] of this.itemViews) {
      if (collectibles.includes(item)) continue;
      node.remove();
      this.itemViews.delete(item);
    }
    for (const item of collectibles) {
      if (this.itemViews.has(item)) continue;
      const { x, y } = cellCenter(item.position);
      const symbol = item.kind === "wheel" ? "wheel" : item.fruit;
      const view = svg("g", {
        class: `collectible collectible-${item.kind}`,
        "data-item": symbol, "data-cell": item.position.hashCode(), transform: `translate(${x} ${y})`,
      });
      view.append(svg("ellipse", { class: "collectible-shadow", cy: 8.6, rx: 6.4, ry: 1.65 }));
      if (item.kind === "wheel") view.append(svg("circle", { class: "wheel-backlight", cy: -.4, r: 11 }));
      view.append(svg("use", {
        class: "collectible-art", href: `#maze-${symbol}`, x: -10.8, y: -11.5, width: 21.6, height: 21.6,
      }));
      this.items.append(view);
      this.itemViews.set(item, view);
    }
  }

  private placeActor(actor: Actor, position: Position, passes: number, overlap: -1 | 0 | 1, teleported: boolean) {
    const { x, y } = cellCenter(position);
    actor.root.dataset.cell = position.hashCode();
    actor.root.classList.toggle("is-teleporting", teleported);
    actor.root.style.transform = `translate(${x + 5.8 * overlap}px, ${y + 3 * overlap}px)`;
    actor.root.classList.toggle("is-sharing", overlap !== 0);
    actor.root.classList.toggle("is-charged", passes > 0);
  }

  private face(actor: Actor, direction: Movement) {
    actor.root.dataset.facing = direction;
    actor.art.setAttribute("href", `#maze-hamster-${facings[direction]}`);
    actor.art.setAttribute("transform", direction === "LEFT" ? "scale(-1 1)" : "scale(1)");
  }

  private playMove(event: Extract<GameEvent, { type: "move" }>) {
    const actor = this.actors[event.player];
    this.face(actor, event.direction);
    const wheel = event.collected?.kind === "wheel" ? event.collected : undefined;
    const pose = wheel ? "charge" : (event.portal || event.crossedWall) ? "phase" : event.collected ? "munch" : "scamper";
    this.animatePose(actor, pose, event.direction);
    if (this.reduceMotion.matches) return;
    if (event.portal) this.portalBurst(event.portal);
    if (event.crossedWall) this.wallRipple(event.from, event.to);
    if (wheel) this.pickup(event.to, wheel.wallsJumpPowerup);
    else if (event.collected) this.pickup(event.to);
  }

  private portalBurst({ id, entry, exit }: PortalTraversal) {
    for (const wall of [entry, exit]) {
      const effect = svg("g", { transform: wallCenter(wall), color: portalColors[id - 1] });
      const ring = svg("circle", { class: "portal-ripple", r: 10 });
      effect.append(ring);
      this.effects.append(effect);
      const animation = ring.animate([
        { transform: "scale(.65)", opacity: .9 },
        { transform: "scale(1.05)", opacity: .85, offset: .25 },
        { transform: "scale(1.9)", opacity: 0 },
      ], { duration: 360, easing: "ease-out" });
      animation.onfinish = () => effect.remove();
    }
  }

  private animatePose(actor: Actor, pose: Pose, direction: Movement) {
    if (this.reduceMotion.matches) return;
    actor.animation?.cancel();
    actor.root.dataset.pose = pose;

    const [x, y] = nudges[direction];
    const motion = pose === "bump"
      ? { keys: [{ transform: "scale(1)" }, { transform: `translate(${x}px, ${y}px) scale(.93,1.05)` },
          { transform: "scale(1)" }], duration: 125 }
      : poses[pose];
    const animation = actor.pose.animate(motion.keys, { duration: motion.duration, easing: "ease-out" });
    actor.animation = animation;
    animation.onfinish = () => {
      if (actor.animation !== animation) return;
      actor.root.dataset.pose = "idle";
      actor.animation = undefined;
    };
  }

  private wallRipple(from: Position, to: Position) {
    const start = cellCenter(from);
    const end = cellCenter(to);
    const ripple = svg("path", {
      class: "phase-ripple", d: "M0 -11Q-2.5 -6 0 0T0 11",
      transform: `translate(${(start.x + end.x) / 2} ${(start.y + end.y) / 2}) rotate(${from.y === to.y ? 0 : 90})`,
    });
    this.effects.append(ripple);
    const animation = ripple.animate([
      { opacity: 0, strokeWidth: 3.8 }, { opacity: 1, strokeWidth: 2.6, offset: .24 },
      { opacity: 0, strokeWidth: .5 },
    ], { duration: 370, easing: "ease-out" });
    animation.onfinish = () => ripple.remove();
  }

  private pickup(position: Position, passes?: number) {
    const { x, y } = cellCenter(position);
    const effect = svg("g", { class: passes ? "wheel-pickup" : "fruit-pickup", transform: `translate(${x} ${y})` });
    const burst = svg("g", { class: "pickup-burst" });
    burst.append(svg("path", { d: "M-15 -4h5m-2.5-2.5v5M9 -11h6m-3-3v6M12 5h4m-2-2v4" }));
    if (passes) burst.prepend(svg("circle", { r: 12 }));
    effect.append(burst);
    this.effects.append(effect);
    const animation = burst.animate([
      { transform: "scale(.55)", opacity: 0 }, { transform: "scale(1.04)", opacity: 1, offset: .28 },
      { transform: "scale(1.45)", opacity: 0 },
    ], { duration: passes ? 520 : 280, easing: "ease-out", fill: "forwards" });
    if (passes) {
      const caption = svg("text", { class: "pickup-label", y: -15, "text-anchor": "middle" });
      caption.textContent = `+${passes} ${passes === 1 ? "pase" : "pases"}`;
      effect.append(caption);
      const labelAnimation = caption.animate([
        { transform: "translateY(3px)", opacity: 0 },
        { transform: "translateY(-3px)", opacity: 1, offset: .18 },
        { transform: "translateY(-5px)", opacity: 1, offset: .75 },
        { transform: "translateY(-9px)", opacity: 0 },
      ], { duration: 900, easing: "ease-out" });
      labelAnimation.onfinish = () => effect.remove();
    } else {
      animation.onfinish = () => effect.remove();
    }
  }
}
