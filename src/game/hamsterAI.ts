import type { Collectible } from "./Collectible";
import type { Maze } from "./Maze";
import type { Movement } from "./models";
import { directionOrder, legalStep } from "./movement";
import { EMPTY_PORTALS, type PortalLayout } from "./portals";
import type { Position } from "./Position";

type Route = {
  position: Position;
  passesSpent: number;
  firstStep?: Movement;
};

export function chooseAiMove(
  maze: Maze,
  position: Position,
  passes: number,
  collectibles: readonly Collectible[],
  portals: PortalLayout = EMPTY_PORTALS,
): Movement | undefined {
  if (collectibles.length === 0) return;

  const targets = new Map(collectibles.map((item) => [item.position.hashCode(), item.kind]));
  const isWheel = (route: Route) => Number(targets.get(route.position.hashCode()) === "wheel");
  const routesByCost: Route[][] = [[{ position, passesSpent: 0 }]];
  const fewestPassesByCell = new Map<string, number>();

  // All step costs are positive integers. Visit each cost bucket once.
  for (let cost = 0; cost < routesByCost.length; cost++) {
    const routes = routesByCost[cost];
    if (!routes) continue;

    routes.sort((a, b) => isWheel(b) - isWheel(a) || a.passesSpent - b.passesSpent ||
      directionOrder.indexOf(a.firstStep ?? "TOP") - directionOrder.indexOf(b.firstStep ?? "TOP"));
    for (const route of routes) {
      const cell = route.position.hashCode();
      const fewestPasses = fewestPassesByCell.get(cell) ?? Infinity;
      // Earlier routes cost no more. Keep this one only if it preserves more passes.
      if (fewestPasses <= route.passesSpent) continue;
      if (route.firstStep && targets.has(cell)) return route.firstStep;
      fewestPassesByCell.set(cell, route.passesSpent);

      for (const direction of directionOrder) {
        const step = legalStep(maze, route.position, direction, passes - route.passesSpent, portals);
        if (!step) continue;

        const stepCost = step.crossedWall ? 3 : 1;
        const nextRoutes = (routesByCost[cost + stepCost] ??= []);
        nextRoutes.push({
          position: step.to,
          passesSpent: route.passesSpent + (step.crossedWall ? 1 : 0),
          firstStep: route.firstStep ?? direction,
        });
      }
    }
  }
}
