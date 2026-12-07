/**
 * A tiny 3D pigeon for /fly and the look-around.
 *
 * The bird is a cloud of coloured points (body, neck, head, tail and two
 * flapping wings). Each frame it is rotated (heading, bank and pitch),
 * placed on a flight path, projected with perspective and pixelated, then
 * given the same dark outline as the hand-drawn sprites. That lets it bank
 * and turn on screen and shrink as it flies into the distance.
 *
 * The same approach draws the standing pigeon for the look-around, with
 * its head turning from right, through facing you, to left.
 *
 * Model axes: x forward (beak), y up, z towards the right wing.
 * World axes: X right across the screen, Y up, Z away from the viewer.
 */

type Vec = [number, number, number];

interface Point {
	p: Vec;
	/** Colour seen from above / outside. */
	c: string;
	/** Colour of the underside (wings and tail), if different. */
	under?: string;
	/** Surface normal for two-sided parts (wings, tail). */
	n?: Vec;
	/**
	 * Small details (the eyes): drawn over anything else on that pixel
	 * while `n` faces the camera, and not at all when it faces away.
	 */
	onTop?: boolean;
}

const STEP = 0.22;

function range(a: number, b: number, step = STEP): number[] {
	const out: number[] = [];
	for (let v = a; v <= b + 1e-9; v += step) out.push(v);
	return out;
}

/** Points filling an ellipsoid. */
function ellipsoid(center: Vec, r: Vec, colour: (p: Vec) => string): Point[] {
	const pts: Point[] = [];
	for (const x of range(-r[0], r[0]))
		for (const y of range(-r[1], r[1]))
			for (const z of range(-r[2], r[2])) {
				if ((x / r[0]) ** 2 + (y / r[1]) ** 2 + (z / r[2]) ** 2 > 1) continue;
				const p: Vec = [center[0] + x, center[1] + y, center[2] + z];
				pts.push({ p, c: colour(p) });
			}
	return pts;
}

function rotX([x, y, z]: Vec, a: number): Vec {
	const c = Math.cos(a);
	const s = Math.sin(a);
	return [x, y * c - z * s, y * s + z * c];
}

function rotY([x, y, z]: Vec, a: number): Vec {
	const c = Math.cos(a);
	const s = Math.sin(a);
	return [x * c + z * s, y, -x * s + z * c];
}

function rotZ([x, y, z]: Vec, a: number): Vec {
	const c = Math.cos(a);
	const s = Math.sin(a);
	return [x * c - y * s, x * s + y * c, z];
}

/** One wing: a flat, tapering blade out along +z (side = 1) or -z (side = -1). */
function wing(side: 1 | -1, flap: number): Point[] {
	const pts: Point[] = [];
	const span = 5.6;
	for (const t of range(0, span, STEP * 0.8)) {
		const u = t / span;
		// Chord tapers and sweeps back towards the tip.
		const lead = 1.1 - 0.5 * u;
		const trail = -1.5 - 0.9 * u + 1.6 * u * u;
		for (const x of range(trail, lead, STEP * 0.8)) {
			// Two dark wing bars across the inner wing, darker tips.
			const bar = u < 0.55 && (Math.abs(x + 0.2) < 0.22 || Math.abs(x + 0.75) < 0.22);
			const colour = u > 0.82 ? "D" : bar ? "D" : "L";
			const local: Vec = [x, 0.55, side * (1.0 + t)];
			// Flap: rotate about the shoulder line (the x axis at the root).
			const rooted: Vec = [local[0], local[1] - 0.55, local[2] - side * 1.0];
			const flapped = rotX(rooted, -side * flap);
			const p: Vec = [flapped[0], flapped[1] + 0.55, flapped[2] + side * 1.0];
			const n = rotX([0, 1, 0], -side * flap);
			pts.push({ p, c: colour, under: u > 0.82 ? "D" : "G", n });
		}
	}
	return pts;
}

/**
 * A wing raised from the shoulder and partly opened, for preening under
 * it: `lift` 0 to 1 raises it up to WING_LIFT and opens it to about two
 * thirds of its flying span. Top face light with bars, underside pale.
 */
function openWing(side: 1 | -1, lift: number): Point[] {
	const pts: Point[] = [];
	const span = 0.8 + 1.9 * lift;
	const raise = WING_LIFT * lift;
	const sweep = -55 * DEG * lift; // tip leans back over the tail
	for (const t of range(0, span, STEP * 0.8)) {
		const u = t / 2.7;
		const lead = 0.7 - 0.5 * u;
		const trail = -1.9 + 0.6 * u * u;
		for (const x of range(trail, lead, STEP * 0.8)) {
			const tip = x < trail + 0.45 || u > 0.85;
			const edge = x > lead - 0.3;
			const bar = Math.abs(x + 0.5) < 0.2;
			const rooted: Vec = [x, 0, side * t];
			const raised = rotX(rooted, -side * raise);
			const p = add(rotZ(raised, sweep), [0, 0, side * 1.1]);
			const n = rotZ(rotX([0, 1, 0], -side * raise), sweep);
			const top = tip ? "D" : bar ? "D" : "L";
			const under = tip ? "D" : edge ? "W" : "L";
			pts.push({ p, c: top, under, n });
		}
	}
	return pts;
}

function tail(): Point[] {
	const pts: Point[] = [];
	for (const t of range(0, 2.3, STEP * 0.8)) {
		const half = 0.45 + 0.45 * t;
		for (const z of range(-half, half, STEP * 0.8)) {
			pts.push({ p: [-2.6 - t, 0.15 - 0.1 * t, z], c: t > 1.7 ? "D" : "G", under: t > 1.7 ? "D" : "L", n: [0, 1, 0] });
		}
	}
	return pts;
}

/** The pigeon's points for a wing angle (radians, positive = wings up). */
function model(flap: number): Point[] {
	const neckColour = (p: Vec) => (Math.round(p[1] * 3 + p[2] * 2) % 2 === 0 ? "N" : "P");
	return [
		...ellipsoid([0, 0, 0], [2.8, 1.35, 1.25], (p) => (p[1] < -0.5 ? "L" : "G")),
		...ellipsoid([2.2, 0.9, 0], [0.9, 1.0, 0.85], neckColour),
		...ellipsoid([2.9, 1.95, 0], [0.8, 0.75, 0.7], () => "G"),
		{ p: [3.35, 2.15, 0.62], c: "E" },
		{ p: [3.35, 2.15, -0.62], c: "E" },
		{ p: [3.62, 2.0, 0], c: "W" },
		{ p: [3.9, 1.85, 0], c: "B" },
		{ p: [4.1, 1.8, 0], c: "B" },
		...tail(),
		...wing(1, flap),
		...wing(-1, flap),
	];
}

export interface Pose3D {
	/** World position: X screen pixels, Y pixels up from the ground, Z depth. */
	pos: Vec;
	/** Heading: 0 flies right, PI/2 flies away, PI flies left. */
	yaw: number;
	/** Bank: positive dips the right wing. */
	roll: number;
	/** Nose up. */
	pitch: number;
	/** Wing angle in radians. */
	flap: number;
}

export interface Camera {
	/** Pixels per model unit at depth 0. */
	scale: number;
	/** Perspective distance: scale halves at Z = dist. */
	dist: number;
	/** Screen x that far-away things converge to. */
	vanishX: number;
	/** Pixel row of the ground (where Y = 0 at depth 0). */
	groundRow: number;
	/** Pixel row far-away things converge to. */
	horizonRow: number;
}

/** The camera sits a little above the flight path, looking along +Z. */
const TO_CAMERA: Vec = (() => {
	const v: Vec = [0, 0.35, -1];
	const len = Math.hypot(...v);
	return [v[0] / len, v[1] / len, v[2] / len];
})();

/** Pixels of one frame of the 3D pigeon: [x, y, colour], outlined. */
export function rasterize(
	pose: Pose3D,
	cam: Camera,
	width: number,
	height: number,
	points: Point[] = model(pose.flap),
): [number, number, string][] {
	const persp = cam.dist / (cam.dist + pose.pos[2]);
	const s = cam.scale * persp; // pixels per model unit for this frame
	// Model -> world: pitch about z, bank about x, then heading about y.
	const toWorld = (v: Vec): Vec => rotY(rotX(rotZ(v, pose.pitch), pose.roll), -pose.yaw);
	const depth = new Map<string, number>();
	const colour = new Map<string, string>();
	for (const pt of points) {
		const w = toWorld(pt.p);
		let c = pt.c;
		if (pt.under && pt.n) {
			const n = toWorld(pt.n);
			if (n[0] * TO_CAMERA[0] + n[1] * TO_CAMERA[1] + n[2] * TO_CAMERA[2] < 0) c = pt.under;
		}
		const sx = cam.vanishX + (pose.pos[0] - cam.vanishX) * persp + w[0] * s;
		const sy = cam.horizonRow + (cam.groundRow - pose.pos[1] - cam.horizonRow) * persp - w[1] * s;
		const px = Math.round(sx);
		const py = Math.round(sy);
		if (px < 0 || px >= width || py < 0 || py >= height) continue;
		const key = `${px},${py}`;
		let z = w[2];
		if (pt.onTop && pt.n) {
			const n = toWorld(pt.n);
			if (n[0] * TO_CAMERA[0] + n[1] * TO_CAMERA[1] + n[2] * TO_CAMERA[2] < -0.3) continue;
			z -= 3;
		}
		const d = depth.get(key);
		if (d === undefined || z < d) {
			depth.set(key, z);
			colour.set(key, c);
		}
	}
	const out: [number, number, string][] = [];
	for (const [key, c] of colour) {
		const [x, y] = key.split(",").map(Number);
		out.push([x, y, c]);
	}
	// Dark outline, as on the hand-drawn sprites. Tiny far-off birds skip it.
	if (s >= 0.7) {
		const outline = new Set<string>();
		for (const [x, y] of out.slice())
			for (const [dx, dy] of [
				[1, 0],
				[-1, 0],
				[0, 1],
				[0, -1],
			]) {
				const nx = x + dx;
				const ny = y + dy;
				const k = `${nx},${ny}`;
				if (nx < 0 || nx >= width || ny < 0 || ny >= height || colour.has(k) || outline.has(k)) continue;
				outline.add(k);
				out.push([nx, ny, "K"]);
			}
	}
	return out;
}

export interface FlightFrame {
	pixels: [number, number, string][];
	ms: number;
}

const DEG = Math.PI / 180;
const FLAP = [38 * DEG, 8 * DEG, -24 * DEG, 8 * DEG];

/**
 * The /fly route, as rendered frames for a header `width` pixels wide and
 * `height` pixels tall. Seen from above it is an oval:
 *
 *   take off → right along the front → bank and turn away (on screen)
 *   → back left, far away and small → bank and turn towards the viewer
 *   → right along the front → flare and land.
 *
 * With `arrival`, only the second half plays: the pigeon appears at the
 * right already banking, flies back far away, banks round and lands.
 */
export function flightFrames(width: number, height: number, home: number, arrival = false): FlightFrame[] {
	const cam: Camera = {
		scale: 1.15,
		dist: 14,
		vanishX: width * 0.55,
		groundRow: height - 1,
		horizonRow: 1,
	};
	const R = 9; // turn radius, in depth units
	const xRight = width - 16;
	const xLeft = 0;
	const cruise = 5;
	const farUp = 8;
	const frames: FlightFrame[] = [];
	let beat = 0;
	const add = (pos: Vec, yaw: number, roll: number, pitch: number, ms = 105, scale = cam.scale, wing?: number) => {
		const flap = wing ?? FLAP[beat++ % FLAP.length];
		const view = { ...cam, scale };
		frames.push({ pixels: rasterize({ pos, yaw, roll, pitch, flap }, view, width, height), ms });
	};
	const ease = (t: number) => Math.sin(Math.PI * t); // 0 → 1 → 0, for banking
	const smooth = (t: number) => t * t * (3 - 2 * t);
	const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
	// On the ground the bird is drawn at the standing pigeon's size and
	// place; in the air it is a little smaller. Take-off and landing blend
	// between the two so there is no jump.
	const groundScale = STAND_SCALE;
	const restY = STAND_BODY_ROW_FROM_GROUND;

	// Take off: spring up, nose high, shrinking to flying size.
	for (let i = 1; i <= 4; i++) {
		const t = i / 4;
		const e = smooth(t);
		add([home + 9 * t, lerp(restY, cruise, e), 0], 0, 0, (18 * (1 - t) + 4) * DEG, 95, lerp(groundScale, cam.scale, e));
	}

	// Right along the front, rolled a little so its back tips towards you.
	// The roll eases out just before the turn, which then banks the other
	// way: the swap makes the turn read as 3D.
	const lean = -16 * DEG;
	const start = home + 12;
	for (let x = start; x < xRight; x += 3.2) {
		const u = (x - start) / (xRight - start);
		const k = Math.max(0, Math.min(1, u / 0.3, (1 - u) / 0.22));
		add([x, cruise, 0], 0, lean * k * k * (3 - 2 * k), 0);
	}

	// Turn away, banking into the turn: the far wing dips and we see its back.
	const turnSteps = 12;
	let arrivalStart = 0;
	for (let i = 0; i <= turnSteps; i++) {
		if (i === 2) arrivalStart = frames.length;
		const t = i / turnSteps;
		const a = Math.PI * t;
		const y = cruise + (farUp - cruise) * t;
		add([xRight + R * Math.sin(a), y, R - R * Math.cos(a)], a, 42 * DEG * ease(t), 0, 110);
	}

	// Back to the left, far away.
	for (let x = xRight - 4; x > xLeft; x -= 4) add([x, farUp, 2 * R], Math.PI, 0, 0, 100);

	// Turn towards the viewer, banking again: now we see its underside.
	for (let i = 0; i <= turnSteps; i++) {
		const t = i / turnSteps;
		const a = Math.PI + Math.PI * t;
		const y = farUp + (cruise - 1 - farUp) * t;
		add([xLeft + R * Math.sin(a), y, R - R * Math.cos(a)], a, 42 * DEG * ease(t), 0, 110);
	}

	// Glide in, growing back to standing size, then flare: nose up,
	// wings held high to brake, and drop onto the perch.
	const steps = 7;
	for (let i = 1; i <= steps; i++) {
		const t = i / steps;
		const e = smooth(t);
		const pos: Vec = [lerp(xLeft, home, e), lerp(cruise - 0.4, restY + 0.3, e), 0];
		const scale = lerp(cam.scale, groundScale, e);
		const flare = 24 * smooth(Math.min(1, t * 1.3)) * DEG;
		add(pos, 0, 0, flare, 115, scale, i >= steps - 1 ? 42 * DEG : undefined);
	}
	return arrival ? frames.slice(arrivalStart) : frames;
}

// ── Standing pigeon ─────────────────────────────────────────────────────

/** Pixels per model unit for the standing pigeon. */
const STAND_SCALE = 1.75;
/** Standing pigeon's body centre, in pixels above the ground. */
const STAND_BODY_ROW_FROM_GROUND = 2.35 * STAND_SCALE;

/** Where the head goes to preen under the lifted wing. */
const UNDER_WING: Vec = [-0.5, 2.9, -2.1];
/** And the neck, curving down towards it. */
const UNDER_NECK: Vec = [0.6, 3.4, -1.3];

/** How far the near wing is raised when preening under it: held out and up from the body, not straight up. */
const WING_LIFT = 48 * DEG;

/** Model x where the beak meets the ground in a peck (screen column 15). */
const PECK_X = (15 - 9) / 1.75;

/** Extra posture for the standing pigeon (all default to 0). */
export interface Stance {
	/** Feathers puffed out, 0 to 1. */
	puff?: number;
	/** Feathers ruffled up (messy, fluffed), 0 to 1. */
	ruffle?: number;
	/** Head tucked back into the shoulder feathers, 0 to 1. */
	tuck?: number;
	/** Small preening nibble, -1 to 1. */
	nibble?: number;
	/** Body roll, for a shake (radians). */
	roll?: number;
	/** Body turn towards you (negative) in radians; defaults to following the head. */
	bodyYaw?: number;
	/** Head down to the ground for a peck, 0 to 1. */
	peck?: number;
	/** Head pushed forward in a bob, 0 to 1. */
	bob?: number;
	/** Eyes closed. */
	blink?: boolean;
	/** Head cocked to one side, in radians (rolled about the beak's axis). */
	headTilt?: number;
	/** Head slid sideways, -1 to 1 (defaults to follow `headTilt`). */
	headSlide?: number;
	/** Near wing lifted away from the body, 0 to 1, showing its pale underside. */
	wingLift?: number;
	/** Head pushed in under the lifted wing, 0 to 1 (use with `tuck`). */
	underWing?: number;
	/** Head tucked down into the chest feathers, 0 to 1. */
	chest?: number;
	/** Head running along the near wing while tucked: amount 0 to 1 ... */
	wingPreen?: number;
	/** ... and where along it, 0 at the shoulder to 1 near the tip. */
	combAt?: number;
	/** Near foot lifted up to scratch the head, 0 to 1. */
	scratch?: number;
	/** Scratching jiggle of the foot, -1 to 1. */
	scratchJig?: number;
	/** Whole bird shifted sideways, in pixels (for a shake). */
	shiftX?: number;
}

/** Cheap repeatable noise in [-1, 1] for a point and a seed. */
function noise(i: number, seed: number): number {
	const x = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
	return (x - Math.floor(x)) * 2 - 1;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpVec = (a: Vec, b: Vec, t: number): Vec => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/**
 * The standing pigeon with its head turned `headYaw` radians:
 * 0 looks right, PI/2 looks at you, PI looks left (back over its shoulder).
 */
function standingModel(headYaw: number, st: Stance = {}): Point[] {
	const puff = st.puff ?? 0;
	const ruffle = st.ruffle ?? 0;
	const tuck = st.tuck ?? 0;
	const nibble = st.nibble ?? 0;
	const peck = st.peck ?? 0;
	const bob = st.bob ?? 0;
	const eye = st.blink ? "D" : "E";
	// A cocked head is tiny on screen: keep both eyes on top so neither
	// is lost behind the head. Otherwise eyes are hidden in the usual way.
	const cocked = Math.abs(st.headTilt ?? 0) > 0.01;
	const under = st.underWing ?? 0;
	const pts: Point[] = [];
	let n = 0;
	// Ruffled feathers stick out a little. The bumps are fixed (no per-frame
	// noise), so the outline just looks soft rather than flickering.
	const fluff = (p: Vec, out: Vec, c: string): Point => {
		const i = n++;
		if (ruffle <= 0) return { p, c };
		const r = Math.max(0, noise(i, 1)) * 0.22 * ruffle;
		return { p: [p[0] + out[0] * r, p[1] + out[1] * r, p[2] + out[2] * r], c };
	};
	// Body, nose slightly up. Puffing makes it rounder and taller.
	const grow = 1 + 0.16 * puff;
	const bodyY = 2.35 + 0.12 * puff;
	// With the near wing lifted, the flank it uncovers is in shadow, so the
	// grey head tucked in there still stands out.
	const shaded = (st.wingLift ?? 0) > 0.5;
	for (const pt of ellipsoid([0, 0, 0], [3.0 + 0.2 * puff, 1.2 * grow, 1.3 * grow], () => "G")) {
		const out: Vec = [pt.p[0] / 3, pt.p[1] / 1.2, pt.p[2] / 1.3];
		const [x, y, z] = pt.p;
		const c = shaded && z < -0.3 && y > -0.75 && x > -2.6 && x < 1.3 ? "S" : "G";
		pts.push(fluff(add(rotZ(pt.p, (10 - 14 * peck) * DEG), [0, bodyY, 0]), out, c));
	}
	// Folded wings on both sides: light with two dark bars, dark tips.
	// Preening under it, the near wing (side -1, towards the camera) is
	// raised from the shoulder and half opened instead, its pale underside
	// towards you, so it stands up above the back.
	const lift = st.wingLift ?? 0;
	const tilt = (10 - 14 * peck) * DEG;
	for (const side of [1, -1] as const) {
		if (side === -1 && lift > 0) {
			for (const pt of openWing(side, lift)) {
				const p = add(rotZ(add(pt.p, [-0.35, 0.3 + 0.12 * puff, side * 0.2 * puff]), tilt), [0, bodyY, 0]);
				pts.push({ ...pt, p, n: pt.n && rotZ(pt.n, tilt) });
			}
			continue;
		}
		for (const x of range(-2.7, 0.5, STEP * 0.8))
			for (const y of range(-0.45, 0.55, STEP * 0.8)) {
				if (((x + 1.1) / 1.7) ** 2 + (y / 0.6) ** 2 > 1) continue;
				const bar = Math.abs(x + 0.45) < 0.22 || Math.abs(x + 1.25) < 0.22;
				const c = x < -2.0 ? "D" : bar ? "D" : "L";
				const p = add(rotZ([x, y, side * (1.22 + 0.18 * puff)], tilt), [0, 2.4 + 0.15 * puff, 0]);
				pts.push(fluff(p, [0, 0.4, side], c));
			}
	}
	// Tail, angled down, dark band at the end.
	for (const t of range(0, 2.3, STEP * 0.8)) {
		const half = 0.45 + 0.25 * t;
		for (const z of range(-half, half, STEP * 0.8)) pts.push({ p: [-2.7 - t, 1.95 - 0.3 * t, z], c: t > 1.4 ? "D" : "G" });
	}
	// Legs and feet. Scratching, the near foot comes up in front of the
	// breast to the face and jiggles there.
	const scratch = st.scratch ?? 0;
	for (const z of [-0.45, 0.45]) {
		if (z < 0 && scratch > 0) {
			const jig = st.scratchJig ?? 0;
			const hip: Vec = [1.8, 1.6, -0.9];
			const foot = lerpVec([0.6, 0.15, -0.45], [3.4 + 0.12 * jig, 4.6 + 0.25 * jig, -1.0], scratch);
			for (const t of range(0, 1, STEP / 3)) pts.push({ p: lerpVec(hip, foot, t), c: "F" });
			for (const dx of [-0.25, 0, 0.25]) pts.push({ p: add(foot, [dx, 0.15, 0]), c: "F" });
			continue;
		}
		for (const y of range(0, 1.2, STEP)) pts.push({ p: [0.5, y, z], c: "F" });
		for (const x of range(0.2, 1.1, STEP)) pts.push({ p: [x, 0, z], c: "F" });
	}
	// Neck: iridescent, turns half as far as the head. Tucking pulls it back.
	// Pecking stretches it forward and down; a bob pushes it forward.
	const neckAt = add(
		lerpVec(
			lerpVec(
				lerpVec([2.0, 3.7 + 0.15 * puff, 0], [1.75, 3.35 + 0.15 * puff, -0.15], st.chest ?? 0),
				lerpVec([1.1, 3.85 + 0.2 * puff, -0.6], UNDER_NECK, st.underWing ?? 0),
				tuck,
			),
			[2.75, 2.55, 0],
			peck,
		),
		[0.3 * bob, -0.2 * bob, 0],
	);
	const neckTilt = (-48 * peck - 12 * bob) * DEG;
	const neckR = 1 + 0.12 * puff;
	const neckColour = (p: Vec) => (Math.round(p[1] * 3 + Math.abs(p[2]) * 2) % 2 === 0 ? "N" : "P");
	for (const pt of ellipsoid([0, 0, 0], [0.95 * neckR, 1.25, 0.9 * neckR], neckColour)) {
		pts.push(fluff(add(rotY(rotZ(pt.p, neckTilt), headYaw / 2), neckAt), [pt.p[0], 0, pt.p[2]], pt.c));
	}
	// Head, beak and eyes. Tucked, it lies back on the shoulder with the
	// beak pointing down into the feathers; a nibble rocks it.
	const head: Point[] = [
		...ellipsoid([0, 0, 0], [0.85, 0.8, 0.75], () => "G"),
		{ p: [0.45, 0.22, 0.66], c: eye, onTop: cocked, n: [0.35, 0.2, 1] },
		{ p: [0.45, 0.22, -0.66], c: eye, onTop: cocked, n: [0.35, 0.2, -1] },
		{ p: [0.88, 0.02, 0], c: "W" },
		{ p: [1.15, -0.05, 0], c: "B" },
		{ p: [1.42, -0.1, 0], c: "B" },
	];
	// Pecking puts the beak tip on the ground at PECK_X.
	const chest = st.chest ?? 0;
	const upright: Vec = [2.25 + 0.45 * bob, 5.25 - 0.2 * puff - 0.3 * bob, 0];
	// Chest preen: head bent right down into the breast feathers.
	const standing = lerpVec(upright, [3.2, 3.5 + 0.1 * puff, -0.3], chest);
	// Back preen: head laid back on the shoulder; along the wing for a comb.
	const comb = lerpVec([0.2, 3.85 + 0.1 * puff, -1.5], [-1.9, 3.35 + 0.1 * puff, -1.55], st.combAt ?? 0);
	const back = lerpVec([0.15, 3.85 + 0.1 * puff, -1.5], comb, st.wingPreen ?? 0);
	const tucked: Vec = lerpVec(back, UNDER_WING, st.underWing ?? 0);
	const pecking: Vec = [PECK_X - 0.27, 1.5, 0];
	// Nibbling: on the back, the head rocks; under the wing the whole head
	// dips and comes back up, so the eye stays put on the head.
	const rock: Vec = [0.12 * nibble * tuck, -0.12 * Math.abs(nibble) * tuck, 0];
	const dip: Vec = [0.15 * nibble, -0.5 * Math.max(0, nibble), 0];
	const dipping = Math.max(under, chest);
	let headAt = add(lerpVec(lerpVec(standing, tucked, tuck), pecking, peck), lerpVec(rock, dip, dipping));
	const headPitch = (-60 * tuck + 14 * nibble * tuck * (1 - dipping) - 75 * peck - 95 * chest * (1 - tuck)) * DEG;
	const headTilt = st.headTilt ?? 0;
	// Cocking the head also slides it sideways and down a touch. `headSlide`
	// overrides the sideways part (default: follows the tilt).
	const slide = st.headSlide ?? Math.sin(headTilt);
	const cock = rotY([0, -0.2 * Math.min(1, Math.abs(slide)), -0.6 * slide], headYaw);
	headAt = add(headAt, cock);
	const turn = (v: Vec): Vec => rotY(rotZ(rotX(v, headTilt), headPitch), headYaw);
	for (const pt of head) pts.push({ ...pt, p: add(turn(pt.p), headAt), n: pt.n && turn(pt.n) });
	return pts;
}

function add(a: Vec, b: Vec): Vec {
	return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

/** Pixels of the standing pigeon with its head turned `headYaw` radians. */
export function standingFrame(headYaw: number, height: number, stance: Stance = {}): [number, number, string][] {
	const cam: Camera = { scale: STAND_SCALE, dist: 14, vanishX: 9, groundRow: height - 1, horizonRow: 1 };
	// The body turns a little towards you as the head comes round.
	const bodyYaw = stance.bodyYaw ?? -Math.sin(headYaw) * 18 * DEG;
	const pose = { pos: [9 + (stance.shiftX ?? 0), 0, 0] as Vec, yaw: bodyYaw, roll: stance.roll ?? 0, pitch: 0, flap: 0 };
	return rasterize(pose, cam, 18, height, standingModel(headYaw, stance));
}
