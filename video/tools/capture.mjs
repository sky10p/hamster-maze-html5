import {createServer} from "node:http";
import {createReadStream, existsSync} from "node:fs";
import {mkdir, writeFile, copyFile} from "node:fs/promises";
import {extname, join, relative, resolve} from "node:path";
import {spawnSync} from "node:child_process";
import {chromium} from "playwright";

const [legacyPath, currentPath, chromePath] = process.argv.slice(2);
if (!legacyPath || !currentPath || !chromePath) {
  throw new Error("Usage: node tools/capture.mjs <legacy-dist> <current-dist> <chrome-binary>");
}

const sourceDirs = {before: resolve(legacyPath), after: resolve(currentPath)};
const media = resolve("public");
const evidence = resolve("evidence");
const view = {width: 1280, height: 800};
const types = {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml"};
await mkdir(media, {recursive: true});
await mkdir(evidence, {recursive: true});

const server = createServer((request, response) => {
  const match = /^\/(before|after)\/(.*)$/.exec(new URL(request.url, "http://127.0.0.1").pathname);
  if (!match) return response.writeHead(404).end();
  const base = sourceDirs[match[1]];
  const file = resolve(base, match[2] || "index.html");
  if (relative(base, file).startsWith("..") || !existsSync(file)) return response.writeHead(404).end();
  response.setHeader("Content-Type", types[extname(file)] || "application/octet-stream");
  createReadStream(file).pipe(response);
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({executablePath: chromePath, headless: true});
const errors = [];

async function openPage(viewport = view) {
  const page = await browser.newPage({viewport, deviceScaleFactor: 1});
  page.on("pageerror", (error) => errors.push(error.message));
  return page;
}

async function setupCapturePage() {
  const page = await openPage();
  await page.addInitScript(() => {
    // Fix the random seed for this isolated browser capture, keeping the game itself unmodified.
    let seed = Number(new URLSearchParams(location.search).get("take")) || 1;
    Math.random = () => {
      seed = (1664525 * seed + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    window.capturedSprites = [];
    const graphics = CanvasRenderingContext2D.prototype;
    const clear = graphics.clearRect;
    const draw = graphics.drawImage;
    graphics.clearRect = function (...args) {
      if (this.canvas.id === "canvas") window.capturedSprites = [];
      return clear.apply(this, args);
    };
    graphics.drawImage = function (asset, ...args) {
      if (this.canvas.id === "canvas" && args.length === 8 && asset instanceof HTMLImageElement) {
        window.capturedSprites.push({
          name: new URL(asset.src).pathname.split("/").at(-1),
          x: Math.round((args[4] - 35) / 26),
          y: Math.round((args[5] - 30) / 26),
        });
      }
      return draw.call(this, asset, ...args);
    };
  });
  const startTime = new Date("2026-12-06T09:00:00Z");
  await page.clock.install({time: startTime});
  await page.clock.pauseAt(new Date(startTime.getTime() + 200));
  return page;
}

function readBoard(page) {
  return page.evaluate(() => {
    const context = document.querySelector("#canvas").getContext("2d");
    const {data} = context.getImageData(0, 0, 850, 450);
    const directions = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    const cells = Array.from({length: 450}, (_, i) => {
      const col = i % 30;
      const row = Math.floor(i / 30);
      const x = 35 + col * 26;
      const y = 30 + row * 26;
      return [[x + 12, y], [x + 25, y + 12], [x + 12, y + 25], [x, y + 12]]
        .map(([px, py], dir) => {
          const index = (py * 850 + px) * 4;
          const [dx, dy] = directions[dir];
          const wall = data[index + 3] > 170 && data[index] < 105;
          return !wall && col + dx >= 0 && col + dx < 30 && row + dy >= 0 && row + dy < 15;
        });
    });
    return {sprites: window.capturedSprites, cells};
  });
}

function route(board, from, to) {
  const steps = [-30, 1, 30, -1];
  const start = from.y * 30 + from.x;
  const goal = to.y * 30 + to.x;
  const queue = [{cell: start, moves: []}];
  const visited = new Set([start]);
  for (const {cell, moves} of queue) {
    if (cell === goal) return moves;
    board.cells[cell].forEach((open, dir) => {
      const next = cell + steps[dir];
      if (!open || visited.has(next)) return;
      visited.add(next);
      queue.push({cell: next, moves: [...moves, dir]});
    });
  }
  throw new Error("No path from a player to the collectible");
}

async function start(page, seed) {
  await page.goto(origin + "/after/?take=" + seed);
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    () => window.capturedSprites.some(({name}) => name.startsWith("hamster_blanco-")),
    {polling: 50},
  );
}

async function encode(name, frames) {
  const timeline = join(evidence, name + ".ffconcat");
  const lines = ["ffconcat version 1.0"];
  for (const frame of frames) {
    lines.push("file '" + frame.file + "'", "duration " + frame.duration.toFixed(3));
  }
  lines.push("file '" + frames.at(-1).file + "'");
  await writeFile(timeline, lines.join("\n") + "\n");
  const output = join(media, name + ".mp4");
  const result = spawnSync("ffmpeg", [
    "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", timeline,
    "-t", frames.reduce((duration, frame) => duration + frame.duration, 0).toFixed(3), "-vf", "fps=30", "-c:v", "libx264", "-crf", "17", "-preset", "fast",
    "-pix_fmt", "yuv420p", "-movflags", "+faststart", output,
  ], {stdio: "inherit"});
  if (result.status !== 0) throw new Error("Encoding failed: " + name);
}

try {
  const legacy = await openPage();
  await legacy.goto(origin + "/before/");
  await legacy.waitForTimeout(140);
  await legacy.screenshot({path: join(media, "before-intro.png")});
  await legacy.keyboard.press("Enter");
  await legacy.waitForTimeout(140);
  await legacy.screenshot({path: join(media, "before-maze.png")});
  await legacy.close();

  const page = await setupCapturePage();
  let selected;
  for (let seed = 1; seed <= 28; seed++) {
    await start(page, seed);
    await page.clock.runFor(1000);
    const board = await readBoard(page);
    const fruit = board.sprites.find(({name}) => name.startsWith("frutas-"));
    if (!fruit) throw new Error("The new build did not show a fruit at one second");
    const candidates = [
      {sprite: board.sprites.find(({name}) => name.startsWith("hamster-")), keys: ["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"], score: "#score-1"},
      {sprite: board.sprites.find(({name}) => name.startsWith("hamster_blanco-")), keys: ["w", "d", "s", "a"], score: "#score-2"},
    ];
    for (const {sprite, keys, score} of candidates) {
      const path = route(board, sprite, fruit);
      if (!selected || path.length < selected.path.length) selected = {seed, keys, score, path};
    }
    if (selected.path.length >= 3 && selected.path.length <= 12) break;
  }
  console.log("Selected gameplay take", selected);
  await page.clock.resume();
  await page.goto(origin + "/after/?take=" + selected.seed);
  await page.screenshot({path: join(media, "after-intro.png")});
  await page.getByRole("button", {name: "Jugar"}).click();
  await page.screenshot({path: join(media, "after-maze.png")});

  const gameplay = [];
  const reset = [];
  async function shot(clip, name, duration) {
    const file = name + ".png";
    await page.screenshot({path: join(evidence, file), animations: "disabled"});
    clip.push({file, duration});
  }

  await shot(gameplay, "fruit-00-empty", 1);
  await page.waitForFunction(() => window.capturedSprites.some(({name}) => name.startsWith("frutas-")), {polling: 50});
  await shot(gameplay, "fruit-01-spawned", 1.05);
  for (const [i, step] of selected.path.entries()) {
    await page.keyboard.press(selected.keys[step]);
    await shot(gameplay, "fruit-step-" + i, 0.18);
  }
  if (await page.locator(selected.score).textContent() !== "1") {
    throw new Error("Replayed keyboard inputs did not collect the fruit");
  }
  const movingTime = 0.18 * selected.path.length;
  await shot(gameplay, "fruit-02-scored", 6 - movingTime);
  await encode("fruit-gameplay", gameplay);

  await shot(reset, "restart-00-scored", 0.6);
  await page.getByRole("button", {name: "Volver a empezar"}).click();
  await shot(reset, "restart-01-dialog", 2);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(130);
  if (await page.locator(selected.score).textContent() !== "1") throw new Error("Cancel lost the score");
  await shot(reset, "restart-02-kept", 1.05);
  await page.getByRole("button", {name: "Volver a empezar"}).click();
  await shot(reset, "restart-03-dialog-again", 1.1);
  await page.getByRole("button", {name: "Reiniciar partida"}).click();
  await page.waitForTimeout(130);
  if (await page.locator(selected.score).textContent() !== "0") throw new Error("Confirmation did not reset the score");
  await shot(reset, "restart-04-cleared", 3.25);
  await encode("restart-gameplay", reset);

  const mobile = await openPage({width: 390, height: 844});
  await mobile.goto(origin + "/after/");
  await mobile.screenshot({path: join(media, "mobile-intro.png")});
  await mobile.getByRole("button", {name: "Jugar"}).click();
  await mobile.waitForTimeout(1100);
  await mobile.screenshot({path: join(media, "mobile-maze.png")});
  const noOverflow = await mobile.evaluate(() => document.documentElement.scrollWidth === innerWidth);
  await mobile.close();

  const artPath = resolve(currentPath, "..", "src", "images", "hamster-habitat.svg");
  await copyFile(artPath, join(media, "habitat.svg"));
  await writeFile(join(evidence, "capture.json"), JSON.stringify({
    legacyRevision: "b370e50",
    desktop: view,
    narrow: {width: 390, height: 844, noOverflow},
    gameplayTake: selected,
    gameplayDuration: 8.05,
    restartDuration: 8,
    browserErrors: errors,
  }, null, 2));
  if (errors.length || !noOverflow) throw new Error("Capture found a browser error or horizontal overflow");
} finally {
  await browser.close();
  server.close();
}
