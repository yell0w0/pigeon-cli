/**
 * 8-bit pigeon sprite: pixel data, poses and a half-block renderer.
 *
 * Every terminal row shows two pixel rows using "▀" (top pixel in the
 * foreground colour, bottom pixel in the background colour), so the
 * 18x12 pixel canvas is 18 columns by 6 rows of text.
 *
 * No pi imports here, so this file can be run on its own for previews.
 */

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

const mirror = (g: Grid): Grid => g.map((row) => [...row].reverse().join(""));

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

const HEAD_LEFT = mirror(HEAD_RIGHT);

// Looking straight out of the screen: both eyes, beak in the middle.
const HEAD_FRONT: Grid = [
	".KKK.",
	"KEGEK",
	"KGWGK",
	".KBK.",
];

// Head tipped down to the ground for a peck.
const HEAD_PECK: Grid = [
	".KKK.",
	"KGGEK",
	".KWK.",
	"..B..",
];

export type Pose =
	| "right"
	| "left"
	| "front"
	| "blink"
	| "bob"
	| "peckHalf"
	| "peckDown"
	| "puffA"
	| "puffB";

export interface Frame {
	pose: Pose;
	/** Seed x positions on the ground row. */
	seeds: number[];
	/** A seed in the air: x position and pixels above the ground. */
	hop?: { x: number; lift: number };
}

function blank(): string[][] {
	return Array.from({ length: HEIGHT }, () => Array.from({ length: WIDTH }, () => "."));
}

function stamp(canvas: string[][], grid: Grid, ox: number, oy: number): void {
	for (let y = 0; y < grid.length; y++) {
		for (let x = 0; x < grid[y].length; x++) {
			const c = grid[y][x];
			const cy = oy + y;
			const cx = ox + x;
			if (c !== "." && cy >= 0 && cy < HEIGHT && cx >= 0 && cx < WIDTH) canvas[cy][cx] = c;
		}
	}
}

/** Where the beak touches the ground in the peckDown pose. */
export const BEAK_X = 15;

/** Build the pixel grid for one frame. */
export function compose(frame: Frame): string[][] {
	const c = blank();
	stamp(c, frame.pose === "puffA" ? BODY_PUFF_A : frame.pose === "puffB" ? BODY_PUFF_B : BODY, 0, 0);
	for (const x of frame.seeds) if (x >= 0 && x < WIDTH) c[GROUND][x] = "C";

	switch (frame.pose) {
		case "right":
		case "blink":
			stamp(c, NECK_UP, 9, 3);
			stamp(c, frame.pose === "blink" ? HEAD_RIGHT_BLINK : HEAD_RIGHT, 9, 0);
			break;
		case "left":
			stamp(c, NECK_UP, 9, 3);
			stamp(c, HEAD_LEFT, 8, 0);
			break;
		case "front":
			stamp(c, NECK_UP, 9, 3);
			stamp(c, HEAD_FRONT, 9, 0);
			break;
		case "bob":
			stamp(c, NECK_UP, 10, 4);
			stamp(c, HEAD_RIGHT, 11, 1);
			break;
		case "puffA":
		case "puffB":
			stamp(c, NECK_PUFF, 9, 3);
			stamp(c, HEAD_RIGHT, frame.pose === "puffA" ? 9 : 10, 0);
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
	// Drawn last so a bouncing seed shows in front of the beak.
	if (frame.hop && frame.hop.x >= 0 && frame.hop.x < WIDTH) c[GROUND - frame.hop.lift][frame.hop.x] = "C";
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

/** Render a pixel grid to terminal lines (HEIGHT / 2 lines, WIDTH columns each). */
export function renderGrid(grid: string[][], mode: ColorMode = "truecolor", palette = PALETTE): string[] {
	const lines: string[] = [];
	for (let y = 0; y < grid.length; y += 2) {
		let line = "";
		for (let x = 0; x < WIDTH; x++) {
			const top = palette[grid[y][x]];
			const bottom = palette[grid[y + 1]?.[x] ?? "."];
			if (top && bottom) line += `${sgr(top, "fg", mode)}${sgr(bottom, "bg", mode)}▀${RESET}`;
			else if (top) line += `${sgr(top, "fg", mode)}▀${RESET}`;
			else if (bottom) line += `${sgr(bottom, "fg", mode)}▄${RESET}`;
			else line += " ";
		}
		lines.push(line);
	}
	return lines;
}

// ── Animation scripts ───────────────────────────────────────────────────

export interface Step {
	pose: Pose;
	ms: number;
	/** Eat (or nudge) the seed nearest the beak when this step is shown. */
	eat?: boolean;
}

/** Played once on start-up: the pigeon looks around, via the front. */
export const LOOK_AROUND: Step[] = [
	{ pose: "right", ms: 600 },
	{ pose: "front", ms: 350 },
	{ pose: "left", ms: 800 },
	{ pose: "front", ms: 300 },
	{ pose: "right", ms: 600 },
	{ pose: "front", ms: 250 },
	{ pose: "left", ms: 450 },
	{ pose: "front", ms: 250 },
	{ pose: "right", ms: 700 },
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
	{ pose: "front", ms: 250 },
	{ pose: "left", ms: 1100 },
	{ pose: "front", ms: 250 },
	{ pose: "right", ms: 200 },
];

export const STARE: Step[] = [
	{ pose: "front", ms: 1400 },
	{ pose: "right", ms: 200 },
];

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
