/**
 * 8-bit pigeon sprite: pixel data, poses and a half-block renderer.
 *
 * Every terminal row shows two pixel rows using "▀" (top pixel in the
 * foreground colour, bottom pixel in the background colour), so the
 * 18x12 pixel canvas is 18 columns by 6 rows of text.
 *
 * No pi imports here, so this file can be run on its own for previews.
 */

import { flightFrames, type Stance, standingFrame } from "./pigeon3d.ts";

// ── Palette ─────────────────────────────────────────────────────────────
// Change these to recolour the pigeon. Keep themes/pigeon.json in step.
export const PALETTE: Record<string, string> = {
	K: "#1f222b", // outline
	G: "#8d96aa", // body (blue-grey)
	L: "#bcc4d4", // light feathers
	D: "#4b5264", // wing bars, tail band, closed eye
	N: "#3fcf9b", // iridescent neck: green
	P: "#a56ce0", // iridescent neck: purple
	E: "#ff8c2e", // eye
	W: "#eef0f6", // cere (the white bump on the beak)
	B: "#3b3e48", // beak
	F: "#f2809c", // feet
	C: "#e6bb63", // seed
};

export const WIDTH = 18;
export const HEIGHT = 12;
/** Pixel row the feet and seeds sit on. */
const GROUND = HEIGHT - 1;

type Grid = string[];

// Body facing right, without neck or head. "." is transparent.
const BODY: Grid = [
	"..................",
	"..................",
	"..................",
	"..................",
	"..................",
	"....KKKKK.........",
	".KKDLLLLGGGGGGGK..",
	"KDDDDLDDLGGGGGGK..",
	".KKDDLLLLGGGGGK...",
	"....KKKKGGGGKK....",
	".......KKKKK......",
	"........F.F.......",
];

// Feathers fluffed out, two frames so the ruffle shakes.
const BODY_PUFF_A: Grid = [
	"..................",
	"..................",
	"..................",
	"..................",
	"...K.K.K..........",
	"..KLKLKKKK........",
	"KKDLLLLLGGGGGGGK..",
	"KDDDDLDDLGGGGGGGK.",
	"KKDDDLLLLGGGGGGK..",
	"..KKKKKKGGGGGKK...",
	".......KKKKK......",
	"........F.F.......",
];

const BODY_PUFF_B: Grid = [
	"..................",
	"..................",
	"..................",
	"..................",
	"..K.K.K.K.........",
	".KLKLKLKKK........",
	"KKDLLLLLGGGGGGGGK.",
	".KDDDLDDLGGGGGGGK.",
	"KKDDDLLLLGGGGGGK..",
	"..KKKKKKGGGGGKK...",
	".......KKKKK......",
	"........F.F.......",
];

const NECK_UP: Grid = [
	".KNPK.",
	"KNPNNK",
	"PNNPGK",
];

const NECK_PUFF: Grid = [
	"KNNPKK",
	"KNPNNPK",
	"PNNPNGK",
];

const NECK_HALF: Grid = [
	".KNPK..",
	"KNPNNPK",
	"PNNPNK.",
];

const NECK_PECK: Grid = [
	"KNNK..",
	"KPNNPK",
	".KNPNK",
];

const HEAD_RIGHT: Grid = [
	".KKK..",
	"KGGEK.",
	"KGGGWB",
];

const HEAD_RIGHT_BLINK: Grid = [
	".KKK..",
	"KGGDK.",
	"KGGGWB",
];

// Head tipped down to the ground for a peck.
const HEAD_PECK: Grid = [
	".KKK.",
	"KGGEK",
	".KWK.",
	"..B..",
];

/** The pigeon in the air: pre-rendered pixels from pigeon3d.ts. */
export interface Flight {
	pixels: [number, number, string][];
}

export type Pose =
	| "right"
	| "blink"
	| "bob"
	| "peckHalf"
	| "peckDown"
	| "puffA"
	| "puffB"
	| "fly" // in the air: see Frame.fly
	| "model"; // the 3D standing pigeon (look-around): see Frame.fly

export interface Frame {
	pose: Pose;
	/** Seed x positions on the ground row. */
	seeds: number[];
	/** A seed in the air: x position and pixels above the ground. */
	hop?: { x: number; lift: number };
	/** Where the pigeon is when the pose is "fly". */
	fly?: Flight;
}

function blank(width = WIDTH): string[][] {
	return Array.from({ length: HEIGHT }, () => Array.from({ length: width }, () => "."));
}

function stamp(canvas: string[][], grid: Grid, ox: number, oy: number): void {
	for (let y = 0; y < grid.length; y++) {
		for (let x = 0; x < grid[y].length; x++) {
			const c = grid[y][x];
			const cy = oy + y;
			const cx = ox + x;
			if (c !== "." && cy >= 0 && cy < HEIGHT && cx >= 0 && cx < canvas[0].length) canvas[cy][cx] = c;
		}
	}
}

/** Where the beak touches the ground in the peckDown pose. */
export const BEAK_X = 15;

/** Draw just the pigeon (no seeds) for a pose. */
function composeBird(pose: Pose, fly: Flight | undefined, width = WIDTH): string[][] {
	const c = blank(width);
	if (pose === "fly" || pose === "model") {
		for (const [x, y, colour] of fly?.pixels ?? []) if (x >= 0 && x < width && y >= 0 && y < HEIGHT) c[y][x] = colour;
		return c;
	}
	stamp(c, pose === "puffA" ? BODY_PUFF_A : pose === "puffB" ? BODY_PUFF_B : BODY, 0, 0);
	switch (pose) {
		case "right":
		case "blink":
			stamp(c, NECK_UP, 9, 3);
			stamp(c, pose === "blink" ? HEAD_RIGHT_BLINK : HEAD_RIGHT, 9, 0);
			break;
		case "bob":
			stamp(c, NECK_UP, 10, 4);
			stamp(c, HEAD_RIGHT, 11, 1);
			break;
		case "puffA":
		case "puffB":
			stamp(c, NECK_PUFF, 9, 3);
			stamp(c, HEAD_RIGHT, pose === "puffA" ? 9 : 10, 0);
			break;
		case "peckHalf":
			stamp(c, NECK_HALF, 10, 4);
			stamp(c, HEAD_RIGHT, 12, 2);
			break;
		case "peckDown":
			stamp(c, NECK_PECK, 10, 4);
			stamp(c, HEAD_PECK, BEAK_X - 2, 7);
			break;
	}
	return c;
}

/**
 * Build the pixel grid for one frame. `width` widens the canvas to the
 * right (the pigeon stays at the left) so it can fly across the header.
 */
export function compose(frame: Frame, width = WIDTH): string[][] {
	const c = blank(width);
	for (const x of frame.seeds) if (x >= 0 && x < width) c[GROUND][x] = "C";
	const bird = composeBird(frame.pose, frame.fly, width);
	for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < width; x++) if (bird[y][x] !== ".") c[y][x] = bird[y][x];
	// Drawn last so a bouncing seed shows in front of the beak.
	if (frame.hop && frame.hop.x >= 0 && frame.hop.x < width) c[GROUND - frame.hop.lift][frame.hop.x] = "C";
	return c;
}

/**
 * A missed seed is flicked up and lands right under the beak, so the
 * pigeon's next peck gets it.
 * Each entry: [share of the way to the beak (0 to 1), lift in pixels, ms].
 */
export const SEED_HOP: [number, number, number][] = [
	[0, 1, 60],
	[0.5, 2, 90],
	[1, 1, 70],
	[1, 0, 90],
	[1, 1, 70],
];

// ── Rendering ───────────────────────────────────────────────────────────

export type ColorMode = "truecolor" | "256color";

function rgb(hex: string): [number, number, number] {
	const n = Number.parseInt(hex.slice(1), 16);
	return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function to256([r, g, b]: [number, number, number]): number {
	const q = (v: number) => (v < 48 ? 0 : v < 115 ? 1 : Math.floor((v - 35) / 40));
	return 16 + 36 * q(r) + 6 * q(g) + q(b);
}

function sgr(hex: string, layer: "fg" | "bg", mode: ColorMode): string {
	const c = rgb(hex);
	const base = layer === "fg" ? 38 : 48;
	return mode === "truecolor" ? `\x1b[${base};2;${c[0]};${c[1]};${c[2]}m` : `\x1b[${base};5;${to256(c)}m`;
}

const RESET = "\x1b[0m";

/**
 * Render a pixel grid to terminal cells: one array per text row, one entry
 * per column. An empty string means no pixel there (the cell is free).
 */
export function renderCells(grid: string[][], mode: ColorMode = "truecolor", palette = PALETTE): string[][] {
	const rows: string[][] = [];
	for (let y = 0; y < grid.length; y += 2) {
		const row: string[] = [];
		for (let x = 0; x < grid[y].length; x++) {
			const top = palette[grid[y][x]];
			const bottom = palette[grid[y + 1]?.[x] ?? "."];
			if (top && bottom) row.push(`${sgr(top, "fg", mode)}${sgr(bottom, "bg", mode)}▀${RESET}`);
			else if (top) row.push(`${sgr(top, "fg", mode)}▀${RESET}`);
			else if (bottom) row.push(`${sgr(bottom, "fg", mode)}▄${RESET}`);
			else row.push("");
		}
		rows.push(row);
	}
	return rows;
}

/** Render a pixel grid to terminal lines (HEIGHT / 2 lines). */
export function renderGrid(grid: string[][], mode: ColorMode = "truecolor", palette = PALETTE): string[] {
	return renderCells(grid, mode, palette).map((row) => row.map((cell) => cell || " ").join(""));
}

// ── Animation scripts ───────────────────────────────────────────────────

export interface Step {
	pose: Pose;
	ms: number;
	/** Eat (or nudge) the seed nearest the beak when this step is shown. */
	eat?: boolean;
	/** Position in the air, for the "fly" pose. */
	fly?: Flight;
}

/**
 * Head turns use the 3D standing pigeon, so the head swings smoothly
 * round through facing you. `from` and `to` are degrees: 0 right,
 * 90 facing you, 180 left.
 */
const frameCache = new Map<number, Flight>();
function turnHead(from: number, to: number, steps: number, ms: number): Step[] {
	const out: Step[] = [];
	for (let i = 1; i <= steps; i++) {
		const t = i / steps;
		const eased = t * t * (3 - 2 * t);
		const deg = Math.round(from + (to - from) * eased);
		let frame = frameCache.get(deg);
		if (!frame) {
			frame = { pixels: standingFrame((deg * Math.PI) / 180, HEIGHT) };
			frameCache.set(deg, frame);
		}
		out.push({ pose: "model", ms, fly: frame });
	}
	return out;
}

const hold = (deg: number, ms: number): Step => ({ ...turnHead(deg, deg, 1, ms)[0] });

/** Played once on start-up: the pigeon looks around, via facing you. */
export const LOOK_AROUND: Step[] = [
	{ pose: "right", ms: 600 },
	hold(0, 120),
	...turnHead(0, 90, 5, 55),
	hold(90, 380),
	...turnHead(90, 180, 5, 55),
	hold(180, 750),
	...turnHead(180, 90, 4, 55),
	hold(90, 250),
	...turnHead(90, 0, 4, 55),
	hold(0, 550),
	...turnHead(0, 160, 4, 45),
	hold(160, 380),
	...turnHead(160, 0, 4, 45),
	hold(0, 300),
	{ pose: "right", ms: 400 },
	{ pose: "blink", ms: 140 },
	{ pose: "right", ms: 400 },
	{ pose: "bob", ms: 180 },
	{ pose: "right", ms: 180 },
	{ pose: "bob", ms: 180 },
	{ pose: "right", ms: 300 },
];

export function peck(times: number): Step[] {
	const steps: Step[] = [];
	for (let i = 0; i < times; i++) {
		steps.push({ pose: "peckHalf", ms: 90 });
		steps.push({ pose: "peckDown", ms: 170, eat: true });
		steps.push({ pose: "peckHalf", ms: 90 });
		steps.push({ pose: "right", ms: 240 });
	}
	return steps;
}

export const BLINK: Step[] = [
	{ pose: "blink", ms: 130 },
	{ pose: "right", ms: 200 },
];

export const GLANCE: Step[] = [
	hold(0, 100),
	...turnHead(0, 180, 7, 55),
	hold(180, 1100),
	...turnHead(180, 0, 7, 55),
	hold(0, 150),
	{ pose: "right", ms: 200 },
]

export const STARE: Step[] = [
	hold(0, 100),
	...turnHead(0, 90, 5, 60),
	hold(90, 1400),
	...turnHead(90, 0, 5, 60),
	hold(0, 150),
	{ pose: "right", ms: 200 },
]

/**
 * /clean: a preen. The pigeon puffs up, turns its head right back over
 * its shoulder and nibbles at its back feathers, then shakes out its
 * feathers and smooths back down. Uses the 3D standing pigeon.
 */
let cleanSteps: Step[] | undefined;
export function clean(): Step[] {
	if (cleanSteps) return cleanSteps;
	const deg = Math.PI / 180;
	let seed = 1;
	const frame = (head: number, st: Stance, ms: number): Step => ({
		pose: "model",
		ms,
		fly: { pixels: standingFrame(head * deg, HEIGHT, { ...st, seed: seed++ }) },
	});
	const out: Step[] = [hold(0, 150)];
	const turned = -15 * deg; // body turned a little towards you while preening
	// Puff up.
	for (let i = 1; i <= 4; i++) {
		const t = i / 4;
		out.push(frame(0, { puff: t, ruffle: 0.45 * t, bodyYaw: turned * t }, 90));
	}
	// Head back over the shoulder, beak down into the feathers.
	for (let i = 1; i <= 7; i++) {
		const t = i / 7;
		const e = t * t * (3 - 2 * t);
		out.push(frame(165 * e, { puff: 1, ruffle: 0.5, tuck: e, bodyYaw: turned }, 80));
	}
	// Nibble, nibble.
	const nibbles = [1, -0.4, 0.8, -0.8, 0.6, -0.3, 1, -0.6, 0.4, -1];
	for (const nib of nibbles) out.push(frame(165, { puff: 1, ruffle: 0.7, tuck: 1, nibble: nib, bodyYaw: turned }, 115));
	// Lift a little, then back in for a few more.
	out.push(frame(160, { puff: 1, ruffle: 0.6, tuck: 0.65, bodyYaw: turned }, 260));
	for (const nib of [0.8, -0.6, 1, -0.4, 0.6]) {
		out.push(frame(165, { puff: 1, ruffle: 0.8, tuck: 1, nibble: nib, bodyYaw: turned }, 115));
	}
	// Head back round to the front.
	for (let i = 1; i <= 6; i++) {
		const t = i / 6;
		const e = t * t * (3 - 2 * t);
		out.push(frame(165 * (1 - e), { puff: 1, ruffle: 0.7 - 0.2 * t, tuck: 1 - e, bodyYaw: turned }, 80));
	}
	// Shake the feathers out.
	for (const r of [10, -10, 9, -8, 6, -4]) out.push(frame(0, { puff: 1, ruffle: 1, roll: r * deg, bodyYaw: turned }, 70));
	// Smooth down.
	for (let i = 1; i <= 4; i++) {
		const t = 1 - i / 4;
		out.push(frame(0, { puff: t, ruffle: 0.45 * t, bodyYaw: turned * t }, 100));
	}
	out.push(hold(0, 250), { pose: "right", ms: 250 }, { pose: "bob", ms: 160 }, { pose: "right", ms: 200 });
	cleanSteps = out;
	return out;
}

export const RUFFLE: Step[] = [
	{ pose: "puffA", ms: 110 },
	{ pose: "puffB", ms: 110 },
	{ pose: "puffA", ms: 110 },
	{ pose: "puffB", ms: 110 },
	{ pose: "puffA", ms: 160 },
	{ pose: "right", ms: 250 },
	{ pose: "bob", ms: 160 },
	{ pose: "right", ms: 200 },
];

export const BOB: Step[] = [
	{ pose: "bob", ms: 180 },
	{ pose: "right", ms: 180 },
	{ pose: "bob", ms: 180 },
	{ pose: "right", ms: 200 },
];

/** Ground positions for the seeds, in front of the beak. */
export const SEED_SPOTS = [13, 15, 17];

/**
 * /fly: the pigeon takes off, flies right across the header, banks and
 * turns away on screen, comes back far off and small, banks round towards
 * the viewer and lands on the same spot. See pigeon3d.ts.
 *
 * `width` is the header width in columns (one pixel per column).
 */
export function flight(width: number): Step[] {
	return flightSteps(width, false);
}

/**
 * Start-up: the second half of /fly. The pigeon swoops in from the right
 * already banking, crosses back in the distance, banks round and lands.
 */
export function arrival(width: number): Step[] {
	return flightSteps(width, true);
}

function flightSteps(width: number, arriving: boolean): Step[] {
	const steps: Step[] = arriving ? [] : [{ pose: "bob", ms: 160 }];
	for (const f of flightFrames(width, HEIGHT, 7, arriving)) {
		steps.push({ pose: "fly", ms: f.ms, fly: { pixels: f.pixels } });
	}
	if (arriving) {
		steps.push({ pose: "right", ms: 450 });
		return steps;
	}
	steps.push(
		{ pose: "right", ms: 500 },
		{ pose: "bob", ms: 160 },
		{ pose: "right", ms: 160 },
		{ pose: "bob", ms: 160 },
		{ pose: "blink", ms: 130 },
		{ pose: "right", ms: 200 },
	);
	return steps;
}
