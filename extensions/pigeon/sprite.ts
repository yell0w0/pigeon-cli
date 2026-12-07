/**
 * 8-bit pigeon: poses, animation scripts and a half-block renderer.
 * The pigeon itself is drawn by the small 3D model in pigeon3d.ts.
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

/** Where the beak touches the ground in the peckDown pose. */
export const BEAK_X = 15;

/** How each everyday pose looks on the 3D pigeon. */
const STANCES: Record<Exclude<Pose, "fly" | "model">, Stance> = {
	right: {},
	blink: { blink: true },
	bob: { bob: 1 },
	peckHalf: { peck: 0.45 },
	peckDown: { peck: 1 },
	puffA: { puff: 0.7, ruffle: 0.6, roll: (6 * Math.PI) / 180 },
	puffB: { puff: 0.7, ruffle: 0.6, roll: (-6 * Math.PI) / 180 },
};
const poseCache = new Map<Pose, [number, number, string][]>();

/** Draw just the pigeon (no seeds) for a pose. */
function composeBird(pose: Pose, fly: Flight | undefined, width = WIDTH): string[][] {
	const c = blank(width);
	let pixels = fly?.pixels ?? [];
	if (pose !== "fly" && pose !== "model") {
		pixels = poseCache.get(pose) ?? standingFrame(0, HEIGHT, STANCES[pose]);
		poseCache.set(pose, pixels);
	}
	for (const [x, y, colour] of pixels) if (x >= 0 && x < width && y >= 0 && y < HEIGHT) c[y][x] = colour;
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

/** Frames of the standing pigeon with its head turned and cocked. */
const tiltCache = new Map<string, Flight>();
function tilted(deg: number, tilt: number, ms: number, blink = false, slide?: number): Step {
	const key = `${deg}:${tilt}:${blink}:${slide}`;
	let frame = tiltCache.get(key);
	if (!frame) {
		const headTilt = (tilt * Math.PI) / 180;
		frame = { pixels: standingFrame((deg * Math.PI) / 180, HEIGHT, { headTilt, headSlide: slide, blink }) };
		tiltCache.set(key, frame);
	}
	return { pose: "model", ms, fly: frame };
}
/** Roll the head from one tilt to another; slides default to following the tilt. */
function tiltHead(deg: number, from: number, to: number, steps: number, ms: number, slides?: [number, number]): Step[] {
	const out: Step[] = [];
	for (let i = 1; i <= steps; i++) {
		const t = i / steps;
		const e = t * t * (3 - 2 * t);
		const slide = slides && Math.round((slides[0] + (slides[1] - slides[0]) * e) * 100) / 100;
		out.push(tilted(deg, Math.round(from + (to - from) * e), ms, false, slide));
	}
	return out;
}

/**
 * Curious: turns to look at you and cocks its head, then keeps rolling it
 * clockwise over to the other side, eyes turning round with it, and back.
 */
const SIDE = 0.77; // head slide at the first tilt (sin 50°)
export const CURIOUS: Step[] = [
	hold(0, 100),
	...turnHead(0, 90, 5, 60),
	hold(90, 450),
	...tiltHead(90, 0, 50, 4, 70),
	tilted(90, 50, 900),
	...tiltHead(90, 50, 130, 6, 80, [SIDE, -SIDE]),
	tilted(90, 130, 800, false, -SIDE),
	tilted(90, 130, 130, true, -SIDE),
	tilted(90, 130, 500, false, -SIDE),
	...tiltHead(90, 130, 0, 6, 70, [-SIDE, 0]),
	hold(90, 350),
	...turnHead(90, 0, 5, 60),
	hold(0, 150),
	{ pose: "right", ms: 200 },
];

// ── Preen (/clean) ──────────────────────────────────────────────────────
//
// Modelled on a pigeon preening on a balcony: she fluffs up into a round
// ball, dips her head into her chest a few times, then swings it back
// over her shoulder to the base of her tail, which fans out and lifts
// towards her. Then the tail closes and she slowly smooths back down.
// Everything is slow and deliberate; nothing bounces.

const DEG_ = Math.PI / 180;
const ease = (t: number) => t * t * (3 - 2 * t);
const pose3d = (head: number, st: Stance, ms: number): Step => ({
	pose: "model",
	ms,
	fly: { pixels: standingFrame(head * DEG_, HEIGHT, st) },
});
const TURNED = -15 * DEG_; // body turned a little towards you while preening

/** Ease from one stance to another over `steps` frames. */
function blend(head: [number, number], from: Stance, to: Stance, steps: number, ms: number): Step[] {
	const out: Step[] = [];
	for (let i = 1; i <= steps; i++) {
		const e = ease(i / steps);
		const st: Record<string, number> = {};
		for (const k of new Set([...Object.keys(from), ...Object.keys(to)])) {
			const f = (from as Record<string, number>)[k] ?? 0;
			const t = (to as Record<string, number>)[k] ?? 0;
			st[k] = f + (t - f) * e;
		}
		out.push(pose3d(head[0] + (head[1] - head[0]) * e, st as Stance, ms));
	}
	return out;
}

const FLAT: Stance = { bodyYaw: 0 };
const FLUFFED: Stance = { puff: 1, ball: 1, bodyYaw: TURNED };
const CHEST: Stance = { ...FLUFFED, chest: 1 };
const CHEST_YAW = 20;
const RUMP: Stance = { ...FLUFFED, tuck: 1, wingPreen: 1, combAt: 1, tailFan: 1 };
const RUMP_YAW = 165;

function fluffUp(): Step[] {
	return [hold(0, 200), ...blend([0, 0], FLAT, FLUFFED, 5, 110), pose3d(0, FLUFFED, 250)];
}

/** Slowly smooth back down to the ordinary standing pigeon. */
function settle(): Step[] {
	return [
		pose3d(0, FLUFFED, 300),
		...blend([0, 0], FLUFFED, FLAT, 6, 130),
		hold(0, 300),
		{ pose: "blink", ms: 140 },
		{ pose: "right", ms: 300 },
		{ pose: "bob", ms: 180 },
		{ pose: "right", ms: 200 },
	];
}

/** Head down into the chest: slow dips, a pause, a few more. */
function chestDips(): Step[] {
	const out: Step[] = [...blend([0, CHEST_YAW], FLUFFED, CHEST, 4, 110)];
	const dips = (n: number) => {
		for (let i = 0; i < n; i++) {
			out.push(pose3d(CHEST_YAW, { ...CHEST, nibble: 1 }, 180));
			out.push(pose3d(CHEST_YAW, CHEST, 240));
		}
	};
	dips(3);
	out.push(pose3d(CHEST_YAW, CHEST, 500));
	dips(2);
	out.push(...blend([CHEST_YAW, 0], CHEST, FLUFFED, 3, 110), pose3d(0, FLUFFED, 250));
	return out;
}

/** Head back to the base of the tail, which fans up towards it. */
function tailWork(): Step[] {
	const out: Step[] = [...blend([0, RUMP_YAW], FLUFFED, RUMP, 6, 110)];
	const work = (n: number) => {
		for (let i = 0; i < n; i++) {
			out.push(pose3d(RUMP_YAW, { ...RUMP, combAt: 0.85, nibble: 1 }, 200));
			out.push(pose3d(RUMP_YAW, RUMP, 240));
		}
	};
	work(3);
	out.push(pose3d(RUMP_YAW, RUMP, 550));
	work(2);
	out.push(...blend([RUMP_YAW, 0], RUMP, FLUFFED, 5, 110));
	return out;
}

export const PREENS = {
	/** The whole thing: chest, then tail. */
	full: () => [...fluffUp(), ...chestDips(), ...tailWork(), ...settle()],
	chest: () => [...fluffUp(), ...chestDips(), ...settle()],
	tail: () => [...fluffUp(), ...tailWork(), ...settle()],
} as const;
export type PreenName = keyof typeof PREENS;

const preenCache = new Map<PreenName, Step[]>();
/** A preen: the one named, or (usually the full one) at random. */
export function clean(name?: PreenName): Step[] {
	const r = Math.random();
	const pick: PreenName = name ?? (r < 0.5 ? "full" : r < 0.75 ? "chest" : "tail");
	let steps = preenCache.get(pick);
	if (!steps) {
		steps = PREENS[pick]();
		preenCache.set(pick, steps);
	}
	return steps;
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
	for (const f of flightFrames(width, HEIGHT, 9, arriving)) {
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
