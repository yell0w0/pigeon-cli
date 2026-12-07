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
	S: "#6b7387", // shadow under a lifted wing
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

// ── Preens (/clean) ─────────────────────────────────────────────────────
//
// Five ways a pigeon tidies itself, all on the 3D standing pigeon. Each
// starts with a little puff and ends with a rouse: a quick all-over shake
// and the feathers smoothing back down.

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
		const st: Stance = {};
		for (const k of new Set([...Object.keys(from), ...Object.keys(to)]) as Set<keyof Stance>) {
			const f = from[k];
			const t = to[k];
			if (typeof f === "boolean" || typeof t === "boolean") (st as Record<string, unknown>)[k] = e < 0.5 ? f : t;
			else (st as Record<string, number>)[k] = (f ?? 0) + ((t ?? 0) - (f ?? 0)) * e;
		}
		out.push(pose3d(head[0] + (head[1] - head[0]) * e, st, ms));
	}
	return out;
}

/** Fluff up from standing. */
function puffUp(to: Stance = {}): Step[] {
	return [hold(0, 150), ...blend([0, 0], {}, { puff: 1, bodyYaw: TURNED, ...to }, 3, 90)];
}

/** The rouse: puffed right up, a quick shake side to side, then smooth down. */
function rouse(from: Stance = { puff: 1, bodyYaw: TURNED }): Step[] {
	const out: Step[] = [];
	for (const dx of [1, -1, 1, -1, 0]) out.push(pose3d(0, { ...from, puff: 1, shiftX: dx }, 55));
	out.push(pose3d(0, { ...from, puff: 1 }, 160));
	out.push(...blend([0, 0], { puff: 1, bodyYaw: from.bodyYaw }, {}, 4, 100));
	out.push(hold(0, 250), { pose: "right", ms: 250 }, { pose: "bob", ms: 160 }, { pose: "right", ms: 200 });
	return out;
}

/** Back: head right back over the shoulder, nibbling the back feathers. */
function backPreen(): Step[] {
	const sit: Stance = { puff: 1, bodyYaw: TURNED };
	const tucked: Stance = { ...sit, tuck: 1 };
	const out = [...puffUp(), ...blend([0, 165], sit, tucked, 6, 85)];
	for (const nib of [1, -1, 1, -1, 1, -1]) out.push(pose3d(165, { ...tucked, nibble: nib }, 140));
	out.push(pose3d(165, tucked, 380));
	for (const nib of [1, -1, 1, -1]) out.push(pose3d(165, { ...tucked, nibble: nib }, 140));
	out.push(...blend([165, 0], tucked, sit, 5, 85), ...rouse());
	return out;
}

/** Wing: head back, beak combing along the wing from shoulder to tip, twice. */
function wingPreen(): Step[] {
	const sit: Stance = { puff: 0.6, bodyYaw: TURNED };
	const at = (combAt: number, nibble = 0): Stance => ({ ...sit, tuck: 1, wingPreen: 1, combAt, nibble });
	const out = [...puffUp({ puff: 0.6 }), ...blend([0, 165], sit, at(0), 6, 85)];
	for (let pass = 0; pass < 2; pass++) {
		// Comb slowly down the wing with little nibbles, then hop back up.
		for (let i = 1; i <= 6; i++) out.push(pose3d(165, at(i / 6, i % 2 ? 1 : 0), 130));
		out.push(pose3d(165, at(1), 200));
		out.push(...blend([165, 165], at(1), at(0), 2, 90));
	}
	out.push(...blend([165, 0], at(0), sit, 5, 85), ...rouse(sit));
	return out;
}

/** Chest: head bent down into the breast feathers, quick dips. */
function chestPreen(): Step[] {
	const sit: Stance = { puff: 1, bodyYaw: TURNED };
	const down: Stance = { ...sit, chest: 1 };
	const out = [...puffUp(), ...blend([0, 30], sit, down, 4, 90)];
	for (const nib of [1, 0, 1, 0, 1, 0]) out.push(pose3d(30, { ...down, nibble: nib }, nib ? 120 : 170));
	out.push(pose3d(30, down, 380));
	for (const nib of [1, 0, 1, 0]) out.push(pose3d(30, { ...down, nibble: nib }, nib ? 120 : 170));
	out.push(...blend([30, 0], down, sit, 4, 90), ...rouse());
	return out;
}

/** Under the wing: near wing held out, head tucked underneath, dipping. */
function underWingPreen(): Step[] {
	const sit: Stance = { puff: 1, bodyYaw: TURNED };
	const lifted: Stance = { ...sit, wingLift: 1 };
	const under: Stance = { ...lifted, tuck: 1, underWing: 1 };
	const out = [...puffUp(), ...blend([0, 0], sit, lifted, 4, 80), pose3d(0, lifted, 220)];
	out.push(...blend([0, 165], lifted, under, 6, 85));
	for (const nib of [1, 0, 1, 0, 1, 0]) out.push(pose3d(165, { ...under, nibble: nib }, nib ? 140 : 180));
	out.push(pose3d(165, under, 420));
	for (const nib of [1, 0, 1, 0]) out.push(pose3d(165, { ...under, nibble: nib }, nib ? 140 : 180));
	out.push(...blend([165, 0], under, lifted, 5, 85), ...blend([0, 0], lifted, sit, 4, 80), ...rouse());
	return out;
}

/** Scratch: up on one leg, foot to the face, eyes shut, scritch-scritch. */
function scratchPreen(): Step[] {
	const sit: Stance = { puff: 0.4, bodyYaw: TURNED };
	const up: Stance = { ...sit, scratch: 1, headTilt: -20 * DEG_, headSlide: 0 };
	const out = [...puffUp({ puff: 0.4 }), ...blend([0, 60], sit, up, 4, 90)];
	for (let i = 0; i < 10; i++) out.push(pose3d(60, { ...up, scratchJig: i % 2 ? -1 : 1, blink: i > 0 && i < 9 }, 75));
	out.push(pose3d(60, { ...up, blink: true }, 300));
	for (let i = 0; i < 6; i++) out.push(pose3d(60, { ...up, scratchJig: i % 2 ? -1 : 1, blink: true }, 75));
	out.push(pose3d(60, up, 250), ...blend([60, 0], up, sit, 4, 90), ...rouse(sit));
	return out;
}

export const PREENS = {
	back: backPreen,
	wing: wingPreen,
	chest: chestPreen,
	under: underWingPreen,
	scratch: scratchPreen,
} as const;
export type PreenName = keyof typeof PREENS;

const preenCache = new Map<PreenName, Step[]>();
/** A preen: the one named, or one at random. */
export function clean(name?: PreenName): Step[] {
	const names = Object.keys(PREENS) as PreenName[];
	const pick = name ?? names[Math.floor(Math.random() * names.length)];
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
