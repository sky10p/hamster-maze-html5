import type { Collectible } from "./Collectible";
import type { Maze } from "./Maze";
import type { Movement } from "./models";
import { directionOrder, legalStep } from "./movement";
import { EMPTY_PORTALS, type PortalLayout } from "./portals";
import { Position } from "./Position";

export type AiOpponentContext = {
  position: Position;
  passes: number;
  movedThisTick: boolean;
  pickupsUntilPortalRefresh?: number;
};

type RouteOption = {
  steps: number;
  passesSpent: number;
  cost: number;
  firstStep: Movement;
};

type SearchNode = {
  cell: number;
  position: Position;
  passesSpent: number;
  firstStep?: Movement;
};

type TargetEvaluation = {
  item: Collectible;
  route: RouteOption;
};

type OpenNeighbor = {
  cell: number;
  direction: Movement;
};

const WALL_PASS_COST_PENALTY = 2;

function routeCost(steps: number, passesSpent: number) {
  return steps + passesSpent * WALL_PASS_COST_PENALTY;
}

function directionRank(direction?: Movement) {
  return direction ? directionOrder.indexOf(direction) : -1;
}

function cellIndex(maze: Maze, position: Position) {
  if (
    position.x < 0 || position.x >= maze.dimensionX ||
    position.y < 0 || position.y >= maze.dimensionY
  ) return -1;
  return position.y * maze.dimensionX + position.x;
}

function compareRoutes(a: RouteOption, b: RouteOption) {
  return a.cost - b.cost ||
    a.passesSpent - b.passesSpent ||
    a.steps - b.steps ||
    directionRank(a.firstStep) - directionRank(b.firstStep);
}

function compareTargets(a: TargetEvaluation, b: TargetEvaluation) {
  const wheelDiff = Number(b.item.kind === "wheel") - Number(a.item.kind === "wheel");
  return a.route.cost - b.route.cost ||
    wheelDiff ||
    a.route.passesSpent - b.route.passesSpent ||
    a.route.steps - b.route.steps ||
    directionRank(a.route.firstStep) - directionRank(b.route.firstStep);
}

function winsRace(mySteps: number, oppSteps: number, opponentMovedThisTick: boolean) {
  if (!Number.isFinite(mySteps)) return false;
  if (!Number.isFinite(oppSteps)) return true;
  const myTick = mySteps - 1;
  const oppTick = opponentMovedThisTick ? oppSteps : oppSteps - 1;
  if (myTick !== oppTick) return myTick < oppTick;
  // Turn priority alternates every tick. If opponent moved first on tick 0,
  // this hamster moves first on odd ticks; otherwise it moves first on even ticks.
  return opponentMovedThisTick ? myTick % 2 === 1 : myTick % 2 === 0;
}

function findParetoRoutes(
  maze: Maze,
  start: Position,
  passes: number,
  targetCells: ReadonlySet<number>,
  portals: PortalLayout,
): Map<number, RouteOption[]> {
  const results = new Map<number, RouteOption[]>();
  const startCell = cellIndex(maze, start);
  if (startCell === -1 || targetCells.size === 0) return results;

  const totalCells = maze.dimensionX * maze.dimensionY;
  const fewestPasses = new Int32Array(totalCells).fill(passes + 1);
  const levels: SearchNode[][] = [[{ cell: startCell, position: start, passesSpent: 0 }]];

  for (let steps = 0; steps < levels.length; steps++) {
    const nodes = levels[steps];
    if (!nodes) continue;

    nodes.sort((a, b) =>
      a.passesSpent - b.passesSpent || directionRank(a.firstStep) - directionRank(b.firstStep),
    );

    for (const node of nodes) {
      if (fewestPasses[node.cell] <= node.passesSpent) continue;
      fewestPasses[node.cell] = node.passesSpent;

      if (node.firstStep && targetCells.has(node.cell)) {
        const list = results.get(node.cell) ?? [];
        list.push({
          steps,
          passesSpent: node.passesSpent,
          cost: routeCost(steps, node.passesSpent),
          firstStep: node.firstStep,
        });
        results.set(node.cell, list);
      }

      for (const direction of directionOrder) {
        const step = legalStep(maze, node.position, direction, passes - node.passesSpent, portals);
        if (!step) continue;

        const nextCell = cellIndex(maze, step.to);
        const nextPasses = node.passesSpent + (step.crossedWall ? 1 : 0);
        if (fewestPasses[nextCell] <= nextPasses) continue;

        const nextLevel = (levels[steps + 1] ??= []);
        nextLevel.push({
          cell: nextCell,
          position: step.to,
          passesSpent: nextPasses,
          firstStep: node.firstStep ?? direction,
        });
      }
    }
  }

  return results;
}

function bestRoute(options: readonly RouteOption[] | undefined): RouteOption | undefined {
  if (!options || options.length === 0) return;
  let best = options[0];
  for (let i = 1; i < options.length; i++) {
    if (compareRoutes(options[i], best) < 0) best = options[i];
  }
  return best;
}

function bestWinningRoute(
  options: readonly RouteOption[] | undefined,
  oppSteps: number,
  opponentMovedThisTick: boolean,
): RouteOption | undefined {
  if (!options) return;
  let best: RouteOption | undefined;
  for (const option of options) {
    if (!winsRace(option.steps, oppSteps, opponentMovedThisTick)) continue;
    if (!best || compareRoutes(option, best) < 0) best = option;
  }
  return best;
}

function fastestSteps(options: readonly RouteOption[] | undefined) {
  return options && options.length > 0 ? options[0].steps : Infinity;
}

function buildOpenGraph(maze: Maze, portals: PortalLayout): OpenNeighbor[][] {
  const totalCells = maze.dimensionX * maze.dimensionY;
  const adjacency: OpenNeighbor[][] = Array.from({ length: totalCells }, () => []);

  for (let y = 0; y < maze.dimensionY; y++) {
    for (let x = 0; x < maze.dimensionX; x++) {
      const from = new Position(x, y);
      const fromIndex = y * maze.dimensionX + x;
      for (const direction of directionOrder) {
        const step = legalStep(maze, from, direction, 0, portals);
        if (!step) continue;
        adjacency[fromIndex].push({ cell: cellIndex(maze, step.to), direction });
      }
    }
  }

  return adjacency;
}

function fillDistances(
  adjacency: readonly OpenNeighbor[][],
  startCell: number,
  distances: Int16Array,
  queue: Int16Array,
) {
  distances.fill(-1);
  distances[startCell] = 0;
  let head = 0;
  let tail = 0;
  queue[tail++] = startCell;

  while (head < tail) {
    const current = queue[head++];
    const nextDistance = distances[current] + 1;
    for (const neighbor of adjacency[current]) {
      if (distances[neighbor.cell] !== -1) continue;
      distances[neighbor.cell] = nextDistance;
      queue[tail++] = neighbor.cell;
    }
  }
}

function chooseCounterPositionMove(
  maze: Maze,
  myPosition: Position,
  opponentFinish: Position,
  maxSteps: number,
  portals: PortalLayout,
  portalsPersistAfterPickup: boolean,
): Movement | undefined {
  const myCell = cellIndex(maze, myPosition);
  const finishCell = cellIndex(maze, opponentFinish);
  if (myCell === -1 || finishCell === -1) return;

  const totalCells = maze.dimensionX * maze.dimensionY;
  const currentAdj = buildOpenGraph(maze, portals);
  const futureAdj = portalsPersistAfterPickup ? currentAdj : buildOpenGraph(maze, EMPTY_PORTALS);

  const queue = new Int16Array(totalCells);
  const oppDist = new Int16Array(totalCells);
  fillDistances(futureAdj, finishCell, oppDist, queue);

  // BFS from my current cell within maxSteps using 0 wall passes.
  const myDist = new Int16Array(totalCells).fill(-1);
  const firstSteps: (Movement | undefined)[] = new Array(totalCells);
  myDist[myCell] = 0;
  let head = 0;
  let tail = 0;
  queue[tail++] = myCell;
  const reachable: number[] = [myCell];

  while (head < tail) {
    const current = queue[head++];
    const dist = myDist[current];
    if (dist >= maxSteps) continue;
    for (const { cell: nextCell, direction } of currentAdj[current]) {
      if (myDist[nextCell] !== -1) continue;
      myDist[nextCell] = dist + 1;
      firstSteps[nextCell] = firstSteps[current] ?? direction;
      queue[tail++] = nextCell;
      reachable.push(nextCell);
    }
  }

  const nonDeadEnds = reachable.filter((cell) => futureAdj[cell].length > 1);
  const candidates = nonDeadEnds.length > 0 ? nonDeadEnds : reachable;

  const candidateDist = new Int16Array(totalCells);
  let bestCell = myCell;
  let bestLead = -1;
  let bestWins = -1;
  let bestTotalDist = Infinity;

  for (const candidate of candidates) {
    fillDistances(futureAdj, candidate, candidateDist, queue);

    let lead = 0;
    let wins = 0;
    let totalDist = 0;
    for (let u = 0; u < totalCells; u++) {
      const myD = candidateDist[u];
      if (myD === -1) continue;
      totalDist += myD;
      const oppD = oppDist[u];
      if (oppD === -1) {
        lead += totalCells;
        wins++;
      } else if (myD < oppD) {
        lead += oppD - myD;
        wins++;
      }
    }

    if (
      lead > bestLead ||
      (lead === bestLead && wins > bestWins) ||
      (lead === bestLead && wins === bestWins && totalDist < bestTotalDist) ||
      (lead === bestLead && wins === bestWins && totalDist === bestTotalDist && candidate < bestCell)
    ) {
      bestCell = candidate;
      bestLead = lead;
      bestWins = wins;
      bestTotalDist = totalDist;
    }
  }

  return firstSteps[bestCell];
}

function predictOpponentPrimaryTarget(
  maze: Maze,
  collectibles: readonly Collectible[],
  myRoutes: ReadonlyMap<number, RouteOption[]>,
  oppRoutes: ReadonlyMap<number, RouteOption[]>,
  opponentMovedThisTick: boolean,
): TargetEvaluation | undefined {
  let bestWinning: TargetEvaluation | undefined;
  let bestFallback: TargetEvaluation | undefined;

  for (const item of collectibles) {
    const targetCell = cellIndex(maze, item.position);
    const oppOptions = oppRoutes.get(targetCell);
    if (!oppOptions || oppOptions.length === 0) continue;

    const fallbackRoute = bestRoute(oppOptions)!;
    const fallbackCandidate: TargetEvaluation = { item, route: fallbackRoute };
    if (!bestFallback || compareTargets(fallbackCandidate, bestFallback) < 0) {
      bestFallback = fallbackCandidate;
    }

    // From opponent's perspective, check which routes beat our fastest possible arrival.
    const myFastest = fastestSteps(myRoutes.get(targetCell));
    let oppWinningRoute: RouteOption | undefined;
    for (const option of oppOptions) {
      if (winsRace(myFastest, option.steps, opponentMovedThisTick)) continue;
      if (!oppWinningRoute || compareRoutes(option, oppWinningRoute) < 0) {
        oppWinningRoute = option;
      }
    }

    if (oppWinningRoute) {
      const candidate: TargetEvaluation = { item, route: oppWinningRoute };
      if (!bestWinning || compareTargets(candidate, bestWinning) < 0) {
        bestWinning = candidate;
      }
    }
  }

  return bestWinning ?? bestFallback;
}

export function chooseAiMove(
  maze: Maze,
  position: Position,
  passes: number,
  collectibles: readonly Collectible[],
  portals: PortalLayout = EMPTY_PORTALS,
  opponent?: AiOpponentContext,
): Movement | undefined {
  if (collectibles.length === 0) return;

  const targetCells = new Set<number>();
  for (const item of collectibles) {
    const idx = cellIndex(maze, item.position);
    if (idx !== -1) targetCells.add(idx);
  }
  if (targetCells.size === 0) return;

  const myRoutes = findParetoRoutes(maze, position, passes, targetCells, portals);

  if (!opponent) {
    let best: TargetEvaluation | undefined;
    for (const item of collectibles) {
      const route = bestRoute(myRoutes.get(cellIndex(maze, item.position)));
      if (!route) continue;
      const candidate: TargetEvaluation = { item, route };
      if (!best || compareTargets(candidate, best) < 0) best = candidate;
    }
    return best?.route.firstStep;
  }

  const oppRoutes = findParetoRoutes(maze, opponent.position, opponent.passes, targetCells, portals);
  const oppPrimary = predictOpponentPrimaryTarget(
    maze, collectibles, myRoutes, oppRoutes, opponent.movedThisTick,
  );

  // If the opponent will pick up their primary target first, other collectibles
  // can only be reached by the opponent after finishing that pickup.
  const portalsPersist = (opponent.pickupsUntilPortalRefresh ?? 2) > 1;
  let oppFollowupRoutes: ReadonlyMap<number, RouteOption[]> | undefined;
  if (oppPrimary && collectibles.length > 1) {
    const secondaryTargets = new Set(targetCells);
    secondaryTargets.delete(cellIndex(maze, oppPrimary.item.position));
    if (secondaryTargets.size > 0) {
      const oppRemainingPasses =
        opponent.passes - oppPrimary.route.passesSpent + oppPrimary.item.wallsJumpPowerup;
      oppFollowupRoutes = findParetoRoutes(
        maze,
        oppPrimary.item.position,
        oppRemainingPasses,
        secondaryTargets,
        portalsPersist ? portals : EMPTY_PORTALS,
      );
    }
  }

  let bestWinnable: TargetEvaluation | undefined;
  for (const item of collectibles) {
    const targetCell = cellIndex(maze, item.position);
    const myOptions = myRoutes.get(targetCell);
    if (!myOptions || myOptions.length === 0) continue;

    let oppEffectiveSteps = fastestSteps(oppRoutes.get(targetCell));
    if (oppPrimary && item !== oppPrimary.item && oppFollowupRoutes) {
      const followupSteps = fastestSteps(oppFollowupRoutes.get(targetCell));
      oppEffectiveSteps = oppPrimary.route.steps + followupSteps;
    }

    const winningRoute = bestWinningRoute(myOptions, oppEffectiveSteps, opponent.movedThisTick);
    if (!winningRoute) continue;

    const candidate: TargetEvaluation = { item, route: winningRoute };
    if (!bestWinnable || compareTargets(candidate, bestWinnable) < 0) {
      bestWinnable = candidate;
    }
  }

  if (bestWinnable) return bestWinnable.route.firstStep;

  if (!oppPrimary) return;

  // No collectible on the board is winnable: pivot to the best counter-position
  // to maximize our expected step lead for the next random spawn.
  const oppPickupTick = opponent.movedThisTick ? oppPrimary.route.steps : oppPrimary.route.steps - 1;
  const movesBeforeOppOnPickupTick = opponent.movedThisTick
    ? oppPickupTick % 2 === 1
    : oppPickupTick % 2 === 0;
  const movesBeforeOppPickup = Math.max(1, oppPickupTick + (movesBeforeOppOnPickupTick ? 1 : 0));
  return chooseCounterPositionMove(
    maze,
    position,
    oppPrimary.item.position,
    movesBeforeOppPickup,
    portals,
    portalsPersist,
  );
}
