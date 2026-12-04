/**
 * 8-bit pigeon sprite: pixel data, poses and a half-block renderer.
 *
 * Every terminal row shows two pixel rows using "▀" (top pixel in the
 * foreground colour, bottom pixel in the background colour), so the
 * 26x16 pixel canvas is 26 columns by 8 rows of text.
 *
 * No pi imports here, so scripts/preview.ts can run this file on its own.
 */

// ── Palette ─────────────────────────────────────────────────────────────
// Change these to recolour the pigeon. Keep themes/pigeon.json in step.
export const PALETTE: Record<string, string> = {
	K: "#1f222b", // outline
	G: "#8d96aa", // body (blue-grey)
	L: "#bcc4d4", // light feathers
	D: "#4b5264", // wing bars, tail band
	N: "#3fcf9b", // iridescent neck: green
	P: "#a56ce0", // iridescent neck: purple
	E: "#ff8c2e", // eye
	W: "#eef0f6", // cere (the white bump on the beak)
	B: "#3b3e48", // beak
	F: "#f2809c", // feet
	C: "#e6bb63", // crumb
};

export const WIDTH = 26;
export const HEIGHT = 16;

type Grid = string[];

// Body facing right, without neck or head. "." is transparent.
const BODY: Grid = [
	"..........................",
	"..........................",
	"..........................",
	"..........................",
	"..........................",
	"..........................",
	"..........................",
	"..........................",
	"......KKKKKKKGGGGGK.......",
	"...KKKLLLLLLGGGGGGGK......",
	".KKDDDLLDDDLLGGGGGGGK.....",
	"KDDDDDLLLLDDDLGGGGGGK.....",
	".KKKKDDLLLLLLLGGGGGK......",
	".....KKKKGGGGGGGGGK.......",
	".........KKKKKKKKK........",
	"..........FF.FF...........",
];

// Upright neck, joins the shoulders to the head.
const NECK_UP: Grid = [
	".KNNK.",
	"KNPNPK",
	"KPNNNPK",
	"KNNPNNGK",
];

// Neck stretched forward and down while pecking.
const NECK_PECK: Grid = [
	"KNNPK...",
	"KPNNNPK.",
	".KNPNNPK",
	"..KNNPNK",
];

const NECK_HALF: Grid = [
	"KNNPKK..",
	"KPNNNPNK",
	".KNPNNPK",
];

const HEAD_RIGHT: Grid = [
	"..KKK...",
	".KGGGK..",
	"KGGGEGK.",
	"KGGGGWBB",
	".KGGGK..",
];

const HEAD_RIGHT_BLINK: Grid = [
	"..KKK...",
	".KGGGK..",
	"KGGGKGK.",
	"KGGGGWBB",
	".KGGGK..",
];

const HEAD_LEFT: Grid = HEAD_RIGHT.map((row) => [...row].reverse().join(""));

// Head tipped down to the ground for a peck.
const HEAD_PECK: Grid = [
	".KKK.",
	"KGGGK",
	"KGEGK",
	"KGGGK",
	".KWK.",
	"..B..",
];

export type Pose = "right" | "left" | "blink" | "peckDown" | "peckHalf" | "bob";

export interface Frame {
	pose: Pose;
	/** Crumb x positions on the ground row. */
	crumbs: number[];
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

/** Build the pixel grid for one frame. */
export function compose(frame: Frame): string[][] {
	const c = blank();
	stamp(c, BODY, 0, 0);
	for (const x of frame.crumbs) if (x >= 0 && x < WIDTH) c[HEIGHT - 1][x] = "C";
	const neckX = 12;
	switch (frame.pose) {
		case "right":
		case "blink":
		case "left":
			stamp(c, NECK_UP, neckX, 5);
			if (frame.pose === "left") stamp(c, HEAD_LEFT, neckX - 2, 1);
			else stamp(c, frame.pose === "blink" ? HEAD_RIGHT_BLINK : HEAD_RIGHT, neckX, 1);
			break;
		case "bob":
			stamp(c, NECK_UP, neckX + 1, 5);
			stamp(c, HEAD_RIGHT, neckX + 2, 2);
			break;
		case "peckHalf":
			stamp(c, NECK_HALF, 15, 7);
			stamp(c, HEAD_RIGHT, 18, 4);
			break;
		case "peckDown":
			stamp(c, NECK_PECK, 15, 7);
			stamp(c, HEAD_PECK, 20, 10);
			break;
	}
	return c;
}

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
	/** Eat the crumb nearest the beak when this step is shown. */
	eat?: boolean;
}

/** Played once on start-up: the pigeon looks around. */
export const LOOK_AROUND: Step[] = [
	{ pose: "right", ms: 500 },
	{ pose: "left", ms: 700 },
	{ pose: "right", ms: 450 },
	{ pose: "left", ms: 350 },
	{ pose: "right", ms: 600 },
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
		steps.push({ pose: "peckDown", ms: 170, eat: i === times - 1 });
		steps.push({ pose: "peckHalf", ms: 90 });
		steps.push({ pose: "right", ms: 220 });
	}
	return steps;
}

export const BLINK: Step[] = [
	{ pose: "blink", ms: 130 },
	{ pose: "right", ms: 200 },
];

export const GLANCE: Step[] = [
	{ pose: "left", ms: 900 },
	{ pose: "right", ms: 200 },
];

/** Ground positions where crumbs can land, in front of the beak. */
export const CRUMB_SPOTS = [20, 22, 24];
