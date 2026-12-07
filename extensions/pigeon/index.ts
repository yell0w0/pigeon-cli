/**
 * Pigeon harness for pi.
 *
 * - Replaces the start-up header with an 8-bit pigeon that looks around
 *   (right, front, left) when pi starts.
 * - Every so often it pecks at the three seeds in front of it, blinks,
 *   glances about, bobs or ruffles its feathers. Once the seeds are gone
 *   it stops pecking and only does the other animations.
 * - While the agent works the seeds become a three-dot loader. When the
 *   run finishes, three fresh seeds are left for the pigeon to peck.
 * - In pi's fullscreen mode (the default from pi 1.x) the pigeon is pinned
 *   to the top of the screen and keeps animating all session while the
 *   chat scrolls beneath it. In regular mode it is an ordinary header and
 *   sits still once the chat starts, because redrawing a header that has
 *   scrolled away there makes pi repaint the whole terminal.
 */

import type { ExtensionAPI, ExtensionContext, Theme } from "@mariozechner/pi-coding-agent";
import { VERSION } from "@mariozechner/pi-coding-agent";
import * as piTui from "@mariozechner/pi-tui";
import { truncateToWidth } from "@mariozechner/pi-tui";
import { homedir } from "node:os";
import {
	arrival,
	BEAK_X,
	clean,
	PREENS,
	type PreenName,
	BLINK,
	BOB,
	compose,
	CURIOUS,
	type Flight,
	flight,
	GLANCE,
	LOOK_AROUND,
	PALETTE,
	type Pose,
	peck,
	RUFFLE,
	renderCells,
	renderGrid,
	SEED_HOP,
	SEED_SPOTS,
	STARE,
	type Step,
	WIDTH,
} from "./sprite.ts";

const GAP = "  ";
/** Seconds between idle animations: min, max. */
const IDLE_SECONDS: [number, number] = [9, 20];
/** Seed indexes shown by each frame of the loader. */
const LOADER = [[], [0], [0, 1], [0, 1, 2], [1, 2], [2]];
const LOADER_MS = 260;

const WORKING_MESSAGES = [
	"pecking…",
	"cooing…",
	"strutting…",
	"foraging for crumbs…",
	"bobbing head…",
	"ruffling feathers…",
	"homing in…",
];

interface Tui {
	requestRender(force?: boolean): void;
	mode?: "regular" | "fullscreen";
}

interface Component {
	render(width: number): string[];
	invalidate(): void;
}

/** What pinning needs from pi's fullscreen TUI (not part of the public API). */
interface LayoutTui {
	layoutRoot?: Component;
	setLayoutRoot(component: Component | undefined): void;
}

type VStackClass = new (entries: object[]) => Component;

/**
 * Pin a component to the top of pi's fullscreen screen, above the
 * scrolling chat. Fullscreen pi lays the screen out as a column (chat,
 * then the input dock); this puts one more row on top. If pi lays the
 * screen out again (say after a resize of the renderer), the pin is
 * re-applied. Returns an unpin function, or undefined when this pi
 * doesn't expose what's needed, in which case the caller falls back to an
 * ordinary header.
 */
function pinToTop(tui: Tui, pinned: Component): (() => void) | undefined {
	const VStack = (piTui as unknown as { VStack?: VStackClass }).VStack;
	const t = tui as unknown as LayoutTui;
	if (typeof VStack !== "function" || typeof t.setLayoutRoot !== "function" || !t.layoutRoot) return undefined;
	const original = t.setLayoutRoot;
	let base: Component | undefined;
	let wrapped: Component | undefined;
	const wrap = (root: Component | undefined) => {
		base = root;
		wrapped = root && new VStack([
			{ component: pinned, basis: "auto", grow: 0, shrink: 0, minSize: 0 },
			{ component: root, basis: 0, grow: 1, shrink: 1, minSize: 1 },
		]);
		return wrapped;
	};
	try {
		const setLayoutRoot = (root: Component | undefined) => {
			original.call(t, root === wrapped ? root : wrap(root));
		};
		t.setLayoutRoot = setLayoutRoot;
		setLayoutRoot(t.layoutRoot);
	} catch {
		return undefined;
	}
	return () => {
		t.setLayoutRoot = original;
		original.call(t, base);
		tui.requestRender(true);
	};
}

/** Stands in for the header in the chat while the pigeon is pinned. */
const EMPTY_HEADER: Component = { render: () => [], invalidate() {} };

const pick = <T>(items: T[]): T => items[Math.floor(Math.random() * items.length)];

class PigeonHeader {
	private pose: Pose = "right";
	private seeds = [...SEED_SPOTS];
	private queue: Step[] = [];
	private stepTimer: ReturnType<typeof setTimeout> | undefined;
	private loaderTimer: ReturnType<typeof setInterval> | undefined;
	private loaderFrame = 0;
	private hop: { x: number; lift: number; to: number } | undefined;
	private flying: Flight | undefined;
	private width = 80;
	private arriving = false;
	/** A flight or preen is playing; idle moves and repeats wait. */
	private setPiece = false;
	private hopTimer: ReturnType<typeof setTimeout> | undefined;
	private running = false;
	private busy = false;
	private cache = new Map<string, string[]>();

	constructor(
		private readonly tui: Tui,
		private readonly theme: Theme,
		private readonly cwd: string,
	) {}

	/**
	 * Fly in from the right and land, look around, then idle until stop()
	 * is called. The flight needs the header width, so it starts on the
	 * first render; until then the pigeon is out of sight.
	 */
	start(): void {
		if (this.running) return;
		this.running = true;
		this.pose = "fly";
		this.flying = undefined;
		this.arriving = true;
	}

	/** Sit still for good. Safe to call more than once. */
	stop(): void {
		this.running = false;
		this.arriving = false;
		this.setPiece = false;
		this.queue = [];
		this.stopLoader();
		this.landHop();
		if (this.stepTimer) clearTimeout(this.stepTimer);
		this.stepTimer = undefined;
		this.pose = "right";
		this.tui.requestRender();
	}

	/**
	 * Fly off and come back. Returns false when the pigeon is sitting still
	 * for good (regular mode after the chat has started).
	 */
	fly(): boolean {
		return this.perform(() => flight(this.width));
	}

	/** Have a little preen (a random one, or the one named). Same return value as fly(). */
	clean(name?: PreenName): boolean {
		return this.perform(() => clean(name));
	}

	/** Drop what it's doing and play a set piece, unless one is already on. */
	private perform(steps: () => Step[]): boolean {
		if (!this.running) return false;
		if (this.arriving || this.setPiece) return true;
		this.setPiece = true;
		this.landHop();
		if (this.stepTimer) clearTimeout(this.stepTimer);
		this.stepTimer = undefined;
		this.queue = [];
		this.play(steps());
		return true;
	}

	/** The agent started or finished working. */
	setBusy(busy: boolean): void {
		if (!this.running || busy === this.busy) return;
		this.busy = busy;
		if (busy) {
			// Drop any queued pecks: the seeds are a loader now.
			this.queue = this.queue.filter((s) => !s.pose.startsWith("peck"));
			if (this.pose.startsWith("peck")) this.pose = "right";
			this.landHop();
			this.loaderFrame = 0;
			this.seeds = [];
			this.loaderTimer = setInterval(() => {
				this.loaderFrame = (this.loaderFrame + 1) % LOADER.length;
				this.seeds = LOADER[this.loaderFrame].map((i) => SEED_SPOTS[i]);
				this.tui.requestRender();
			}, LOADER_MS);
		} else {
			this.stopLoader();
			this.seeds = [...SEED_SPOTS]; // fresh seeds to peck at
		}
		this.tui.requestRender();
	}

	private stopLoader(): void {
		if (this.loaderTimer) clearInterval(this.loaderTimer);
		this.loaderTimer = undefined;
	}

	private play(steps: Step[]): void {
		this.queue.push(...steps);
		if (!this.stepTimer) this.next();
	}

	private next = (): void => {
		this.stepTimer = undefined;
		if (!this.running) return;
		const step = this.queue.shift();
		if (!step) {
			this.setPiece = false;
			const [min, max] = IDLE_SECONDS;
			this.stepTimer = setTimeout(this.idle, (min + Math.random() * (max - min)) * 1000);
			return;
		}
		this.pose = step.pose;
		this.flying = step.fly;
		if (step.eat) this.eat();
		this.tui.requestRender();
		this.stepTimer = setTimeout(this.next, step.ms);
	};

	/** Pick something to do while waiting. Only pecks when there are seeds. */
	private idle = (): void => {
		this.stepTimer = undefined;
		if (!this.running) return;
		const canPeck = !this.busy && this.seeds.length > 0;
		if (canPeck && Math.random() < 0.5) {
			this.play(peck(Math.random() < 0.7 ? 1 : 2));
			return;
		}
		// A preen is a treat: rarer than the rest.
		if (Math.random() < 0.1) {
			this.play(clean());
			return;
		}
		this.play(pick([BLINK, BLINK, GLANCE, STARE, CURIOUS, RUFFLE, BOB]));
	};

	/**
	 * Eat the seed under the beak. On a miss, the nearest seed is flicked up
	 * to land under the beak, and the pigeon goes straight back down for it.
	 */
	private eat(): void {
		this.landHop();
		if (this.busy || this.seeds.length === 0) return;
		const nearest = this.seeds.reduce((a, b) => (Math.abs(a - BEAK_X) <= Math.abs(b - BEAK_X) ? a : b));
		this.seeds = this.seeds.filter((x) => x !== nearest);
		if (nearest === BEAK_X) return;
		this.startHop(nearest, BEAK_X);
		// Follow-up peck straight after this one finishes coming back up.
		const endOfPeck = this.queue.findIndex((s) => s.pose === "right");
		this.queue.splice(endOfPeck + 1, 0, ...peck(1));
	}

	/** Lift a missed seed, carry it to `to` and let it bounce once. */
	private startHop(from: number, to: number): void {
		let i = 0;
		const tick = () => {
			if (i >= SEED_HOP.length) {
				this.landHop();
				this.tui.requestRender();
				return;
			}
			const [share, lift, ms] = SEED_HOP[i++];
			this.hop = { x: Math.round(from + (to - from) * share), lift, to };
			this.hopTimer = setTimeout(tick, ms);
			this.tui.requestRender();
		};
		tick();
	}

	/** Finish a hop at once: the seed lands where it was heading. */
	private landHop(): void {
		if (this.hopTimer) clearTimeout(this.hopTimer);
		this.hopTimer = undefined;
		if (this.hop) this.seeds = [...this.seeds, this.hop.to].sort((a, b) => a - b);
		this.hop = undefined;
	}

	private sprite(): string[] {
		if (this.pose === "model") {
			const frame = { pose: this.pose, seeds: this.seeds, hop: this.hop, fly: this.flying };
			return renderGrid(compose(frame), this.colorMode(), PALETTE);
		}
		const key = [this.pose, this.seeds.join(","), this.hop ? `${this.hop.x}/${this.hop.lift}` : ""].join(":");
		let lines = this.cache.get(key);
		if (!lines) {
			const frame = { pose: this.pose, seeds: this.seeds, hop: this.hop };
			lines = renderGrid(compose(frame), this.colorMode(), PALETTE);
			this.cache.set(key, lines);
		}
		return lines;
	}

	private colorMode() {
		return this.theme.getColorMode?.() ?? "truecolor";
	}

	/** Header text, as runs of [style, text] per line. */
	private info(): [(s: string) => string, string][][] {
		const t = this.theme;
		const home = homedir();
		const cwd = this.cwd.startsWith(home) ? `~${this.cwd.slice(home.length)}` : this.cwd;
		const dim = (s: string) => t.fg("dim", s);
		return [
			[],
			[
				[(s) => t.bold(t.fg("accent", s)), "pigeon"],
				[dim, ` · pi v${VERSION}`],
			],
			[[(s) => t.fg("muted", s), "a pi harness · coo coo"]],
			[[dim, cwd]],
			[[dim, "/ commands · ! bash · esc interrupt"]],
			[],
		];
	}

	render(width: number): string[] {
		if (width < WIDTH) return [];
		this.width = width;
		if (this.arriving) {
			this.arriving = false;
			this.setPiece = true;
			setTimeout(() => this.play([...arrival(width), ...LOOK_AROUND]), 0);
		}
		const info = this.info();
		const textWidth = width - WIDTH - GAP.length;
		if (this.pose === "fly") return ["", ...this.renderFlight(width, textWidth >= 10 ? info : []), ""];
		const lines = this.sprite().map((line, i) => {
			const text = (info[i] ?? []).map(([style, str]) => style(str)).join("");
			if (textWidth < 10 || !text) return line;
			return `${line}${GAP}${truncateToWidth(text, textWidth)}`;
		});
		return ["", ...lines, ""];
	}

	/**
	 * Mid-flight the canvas spans the whole header. Where the pigeon is, its
	 * pixels are drawn; everywhere else the header text shows through.
	 */
	private renderFlight(width: number, info: [(s: string) => string, string][][]): string[] {
		const frame = { pose: this.pose, seeds: this.seeds, hop: this.hop, fly: this.flying };
		const cells = renderCells(compose(frame, width), this.colorMode(), PALETTE);
		const textStart = WIDTH + GAP.length;
		return cells.map((row, i) => {
			const text: string[] = [];
			for (const [style, str] of info[i] ?? []) for (const ch of str) text.push(style(ch));
			let line = "";
			for (let x = 0; x < width; x++) line += row[x] || text[x - textStart] || " ";
			return line;
		});
	}

	invalidate(): void {
		this.cache.clear();
	}

	dispose(): void {
		this.stop();
	}
}

function seedIndicator(theme: Theme) {
	return {
		frames: LOADER.map((on) => [0, 1, 2].map((i) => (on.includes(i) ? "·" : " ")).join("")).map((s) =>
			theme.fg("warning", s),
		),
		intervalMs: LOADER_MS,
	};
}

/** True once anything has been added to the conversation. */
function hasConversation(ctx: ExtensionContext): boolean {
	return ctx.sessionManager.getEntries().some((e) => e.type === "message");
}

export default function pigeon(pi: ExtensionAPI) {
	let header: PigeonHeader | undefined;
	let fullscreen = false;
	let unpin: (() => void) | undefined;
	const release = () => {
		unpin?.();
		unpin = undefined;
	};

	pi.on("session_start", async (_event, ctx) => {
		if (!ctx.hasUI) return;
		const still = process.env.PIGEON_STILL === "1";
		ctx.ui.setHeader((tui, theme) => {
			fullscreen = (tui as Tui).mode === "fullscreen";
			release();
			header?.dispose();
			header = new PigeonHeader(tui, theme, ctx.cwd);
			if (!still && (fullscreen || !hasConversation(ctx))) header.start();
			// Fullscreen: keep the pigeon at the top while the chat scrolls.
			if (fullscreen && process.env.PIGEON_SCROLL !== "1") {
				unpin = pinToTop(tui as Tui, header);
				if (unpin) return EMPTY_HEADER;
			}
			return header;
		});
		ctx.ui.setWorkingIndicator(seedIndicator(ctx.ui.theme));
		ctx.ui.setTitle("pigeon");
	});

	// Regular mode only: anything added to the chat can push the header off
	// screen, and redrawing it there repaints the whole terminal. Sit still.
	const settle = async () => {
		if (!fullscreen) header?.stop();
	};
	pi.on("input", settle);
	pi.on("user_bash", settle);

	pi.on("agent_start", async (_event, ctx) => {
		await settle();
		header?.setBusy(true);
		if (ctx.hasUI) ctx.ui.setWorkingMessage(pick(WORKING_MESSAGES));
	});

	// agent_settled fires once pi has really finished (after retries and
	// follow-ups). agent_end is the fallback for pi versions without it.
	const done = async () => header?.setBusy(false);
	pi.on("agent_end", done);
	(pi.on as (event: string, handler: () => Promise<void>) => void)("agent_settled", done);

	pi.registerCommand("fly", {
		description: "Send the pigeon for a lap of the sky",
		handler: async (_args, ctx) => {
			if (!header) return;
			if (!header.fly()) ctx.ui.notify("The pigeon is roosting. /fly works in fullscreen mode or before the chat starts.", "info");
		},
	});

	pi.registerCommand("clean", {
		description: `Let the pigeon have a little preen (optionally: ${Object.keys(PREENS).join(", ")})`,
		handler: async (args, ctx) => {
			if (!header) return;
			const want = (typeof args === "string" ? args : "").trim().toLowerCase();
			if (want && !(want in PREENS)) {
				ctx.ui.notify(`Preens: ${Object.keys(PREENS).join(", ")}`, "info");
				return;
			}
			if (!header.clean((want || undefined) as PreenName | undefined)) ctx.ui.notify("The pigeon is roosting. /clean works in fullscreen mode or before the chat starts.", "info");
		},
	});

	pi.on("session_shutdown", async () => {
		release();
		header?.dispose();
		header = undefined;
	});
}
