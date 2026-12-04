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

// ── Flight ──────────────────────────────────────────────────────────────
// Facing right; mirrored for flying left. Three sizes: close, further
// away and far away.

// Head held up on a short neck, round chest, short fanned tail.
const FLY_CLOSE_UP: Grid = [
	"....KK..........",
	"...KLLK....KKK..",
	"...KLDLK..KGGEK.",
	"....KLDLK.KGGGWB",
	".KK..KLLKKNPNK..",
	"KDDKKKLLKNPNGGK.",
	"KDDGGGGGGGGGGGK.",
	".KKGGGGGGGGGGK..",
	"...KKKKKKKKKK...",
];

const FLY_CLOSE_DOWN: Grid = [
	"................",
	"...........KKK..",
	"..........KGGEK.",
	"..........KGGGWB",
	".KK......KNPNK..",
	"KDDKKKKKKNPNGGK.",
	"KDDGGGGGGGGGGGK.",
	".KKGLLLLLGGGGK..",
	"...KKLDDLLGGK...",
	".....KLDDLKK....",
	"......KLLK......",
	".......KK.......",
];

// Tilted back (nose up): climbing away, or flaring to land.
const FLY_CLOSE_TILT_UP: Grid = [
	"....KK......KKK..",
	"...KLLK....KGGEK.",
	"...KLDLK...KGGGWB",
	"....KLDLK.KNPNK..",
	".....KLLKKNPNGK..",
	"......KLLGGGGGK..",
	"....KKGGGGGGGGK..",
	"..KKDGGGGGGGGK...",
	"KKDDGKKGGGGKK....",
	"KDDKK..KKKK......",
	".KK..............",
];

const FLY_CLOSE_TILT_DOWN: Grid = [
	"............KKK..",
	"...........KGGEK.",
	"...........KGGGWB",
	"..........KNPNK..",
	"........KKNPNGK..",
	"......KKGGGGGGK..",
	"....KKGGGGGGGGK..",
	"..KKDGLLLLGGGK...",
	"KKDDGKLDDLLGK....",
	"KDDKK.KLDDLK.....",
	".KK....KLLK......",
	".......KK........",
];

const FLY_MID_UP: Grid = [
	"..KK..KK..",
	"..KLK.KGEB",
	"KK.KLKNPK.",
	"KDKKGGGGK.",
	".KKKKKKK..",
];

const FLY_MID_DOWN: Grid = [
	"......KK..",
	".....KGEB.",
	"KK..KNPK..",
	"KDKKGGGGK.",
	".KKLLGGK..",
	"...KLK....",
	"....K.....",
];

const FLY_MID_TILT_UP: Grid = [
	"......KK.",
	"..KK.KGEB",
	"..KLKNPK.",
	"...KLGGK.",
	".KKGGGK..",
	"KDKKKK...",
	".K.......",
];

const FLY_MID_TILT_DOWN: Grid = [
	"......KK.",
	".....KGEB",
	"....KNPK.",
	"..KKGGGK.",
	"KKDLLGK..",
	".KKLK....",
	"...K.....",
];

const FLY_FAR_UP: Grid = [
	"D...D",
	".DGD.",
	"..G..",
];

const FLY_FAR_DOWN: Grid = [
	"..G..",
	".DGD.",
	"D...D",
];

export type FlySize = "close" | "mid" | "far";

// [level, tilted back], each [wings up, wings down].
const FLY_SPRITES: Record<FlySize, [[Grid, Grid], [Grid, Grid]]> = {
	close: [
		[FLY_CLOSE_UP, FLY_CLOSE_DOWN],
		[FLY_CLOSE_TILT_UP, FLY_CLOSE_TILT_DOWN],
	],
	mid: [
		[FLY_MID_UP, FLY_MID_DOWN],
		[FLY_MID_TILT_UP, FLY_MID_TILT_DOWN],
	],
	far: [
		[FLY_FAR_UP, FLY_FAR_DOWN],
		[FLY_FAR_UP, FLY_FAR_DOWN],
	],
};

/** The pigeon in the air, drawn with its top-left corner at x, y. */
export interface Flight {
	size: FlySize;
	wings: "up" | "down";
	facing: "left" | "right";
	/** Tilted back, nose up. */
	tilt?: boolean;
	x: number;
	y: number;
}

export type Pose =
	| "right"
	| "left"
	| "front"
	| "blink"
	| "bob"
	| "peckHalf"
	| "peckDown"
	| "puffA"
	| "puffB"
	| "fly"; // in the air: see Frame.fly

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
	if (pose === "fly") {
		if (fly) {
			const [up, down] = FLY_SPRITES[fly.size][fly.tilt ? 1 : 0];
			const grid = fly.wings === "up" ? up : down;
			stamp(c, fly.facing === "left" ? mirror(grid) : grid, fly.x, fly.y);
		}
		return c;
	}
	stamp(c, pose === "puffA" ? BODY_PUFF_A : pose === "puffB" ? BODY_PUFF_B : BODY, 0, 0);
	switch (pose) {
		case "right":
		case "blink":
			stamp(c, NECK_UP, 9, 3);
			stamp(c, pose === "blink" ? HEAD_RIGHT_BLINK : HEAD_RIGHT, 9, 0);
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

/**
 * /fly: take off to the right and fly out across the header (over the
 * text), getting smaller as it goes. Circle back far away along the top,
 * right to left, then come round from the left, growing, and land on the
 * same spot facing right.
 *
 * `width` is the header width in columns (one pixel per column).
 */
export function flight(width: number): Step[] {
	const steps: Step[] = [{ pose: "bob", ms: 160 }];
	let flap = 0;
	const fly = (
		size: FlySize,
		facing: "left" | "right",
		path: [number, number, boolean?][],
		ms: number,
	) => {
		for (const [x, y, tilt] of path) {
			const wings = flap++ % 2 === 0 ? "up" : "down";
			steps.push({ pose: "fly", ms, fly: { size, wings, facing, tilt, x, y } });
		}
	};
	const stride = (n: number) => Math.max(2, Math.round(width / n));

	// Take off and head right over the text, tilting back as it climbs
	// away, so it eases into the distance.
	fly("close", "right", [[0, 3], [1, 2], [3, 1], [5, 0], [8, 0, true], [11, -1, true], [14, -1, true]], 110);
	const out: [number, number, boolean][] = [];
	for (let x = 22; x < width + 2; x += stride(28)) out.push([x, x < width / 2 ? 0 : 1, true]);
	fly("mid", "right", out, 110);
	steps.push({ pose: "fly", ms: 450 }); // out of sight

	// The far side of the circle: small, along the top, right to left.
	const back: [number, number][] = [];
	for (let x = width; x > -6; x -= stride(32)) back.push([x, Math.round(1 + Math.sin(x / 9))]);
	fly("far", "left", back, 100);
	steps.push({ pose: "fly", ms: 350 });

	// Come round on the near side from the left, flare (tilt back) and land.
	fly("mid", "right", [[-9, 0], [-6, 1], [-3, 2]], 110);
	fly("close", "right", [[-7, 1], [-4, 2], [-2, 1, true], [0, 1, true]], 120);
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
