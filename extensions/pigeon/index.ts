/**
 * Pigeon harness for pi.
 *
 * - Replaces the start-up header with an 8-bit pigeon that looks around
 *   when pi starts, then pecks at crumbs, blinks and glances about while
 *   the session is empty.
 * - The pigeon stops moving (sits still) as soon as the conversation starts,
 *   so it never redraws once it has scrolled out of view.
 * - Swaps the "working" spinner for pecked crumbs and pigeon-ish messages.
 */

import type { ExtensionAPI, ExtensionContext, Theme } from "@mariozechner/pi-coding-agent";
import { VERSION } from "@mariozechner/pi-coding-agent";
import { truncateToWidth, visibleWidth } from "@mariozechner/pi-tui";
import { homedir } from "node:os";
import {
	BLINK,
	CRUMB_SPOTS,
	compose,
	GLANCE,
	LOOK_AROUND,
	PALETTE,
	type Pose,
	peck,
	renderGrid,
	type Step,
	WIDTH,
} from "./sprite.ts";

const BEAK_X = 22; // where the beak lands in the peckDown pose
const GAP = "   ";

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
}

class PigeonHeader {
	private pose: Pose = "right";
	private crumbs = [...CRUMB_SPOTS];
	private queue: Step[] = [];
	private timer: ReturnType<typeof setTimeout> | undefined;
	private running = false;
	private cache = new Map<string, string[]>();

	constructor(
		private readonly tui: Tui,
		private readonly theme: Theme,
		private readonly cwd: string,
	) {}

	/** Look around, then carry on pecking until stop() is called. */
	start(): void {
		if (this.running) return;
		this.running = true;
		this.play(LOOK_AROUND.concat(peck(2)));
	}

	/** Sit still. Safe to call more than once. */
	stop(): void {
		this.running = false;
		this.queue = [];
		if (this.timer) clearTimeout(this.timer);
		this.timer = undefined;
		if (this.pose !== "right") {
			this.pose = "right";
			this.tui.requestRender();
		}
	}

	private play(steps: Step[]): void {
		this.queue.push(...steps);
		if (!this.timer) this.next();
	}

	private next = (): void => {
		this.timer = undefined;
		if (!this.running) return;
		const step = this.queue.shift();
		if (!step) {
			this.timer = setTimeout(this.idle, 2500 + Math.random() * 5500);
			return;
		}
		this.pose = step.pose;
		if (step.eat) this.eat();
		this.tui.requestRender();
		this.timer = setTimeout(this.next, step.ms);
	};

	/** Pick something to do while waiting for the user. */
	private idle = (): void => {
		this.timer = undefined;
		if (!this.running) return;
		if (this.crumbs.length === 0) this.crumbs = CRUMB_SPOTS.filter(() => Math.random() < 0.7);
		const r = Math.random();
		if (r < 0.55 && this.crumbs.length > 0) this.play(peck(1 + Math.floor(Math.random() * 3)));
		else if (r < 0.8) this.play(BLINK);
		else this.play(GLANCE);
	};

	/** Eat the crumb under the beak, or nudge the nearest one closer. */
	private eat(): void {
		if (this.crumbs.length === 0) return;
		const nearest = this.crumbs.reduce((a, b) => (Math.abs(a - BEAK_X) <= Math.abs(b - BEAK_X) ? a : b));
		if (nearest === BEAK_X) this.crumbs = this.crumbs.filter((x) => x !== nearest);
		else this.crumbs = this.crumbs.map((x) => (x === nearest ? x + Math.sign(BEAK_X - x) : x));
	}

	private sprite(): string[] {
		const key = `${this.pose}:${this.crumbs.join(",")}`;
		let lines = this.cache.get(key);
		if (!lines) {
			const mode = this.theme.getColorMode?.() ?? "truecolor";
			lines = renderGrid(compose({ pose: this.pose, crumbs: this.crumbs }), mode, PALETTE);
			this.cache.set(key, lines);
		}
		return lines;
	}

	private info(): string[] {
		const t = this.theme;
		const home = homedir();
		const cwd = this.cwd.startsWith(home) ? `~${this.cwd.slice(home.length)}` : this.cwd;
		return [
			"",
			"",
			`${t.bold(t.fg("accent", "pigeon"))}${t.fg("dim", ` · pi v${VERSION}`)}`,
			t.fg("muted", "a pi harness · coo coo"),
			t.fg("dim", cwd),
			"",
			t.fg("dim", "/ commands · ! bash · esc interrupt"),
			"",
		];
	}

	render(width: number): string[] {
		const sprite = this.sprite();
		if (width < WIDTH) return [];
		const info = this.info();
		const textWidth = width - WIDTH - GAP.length;
		const lines = sprite.map((line, i) => {
			const text = info[i] ?? "";
			if (textWidth < 12 || !text) return line;
			return `${line}${GAP}${truncateToWidth(text, textWidth)}`;
		});
		return ["", ...lines.map((l) => (visibleWidth(l) > width ? truncateToWidth(l, width) : l)), ""];
	}

	invalidate(): void {
		this.cache.clear();
	}

	dispose(): void {
		this.stop();
	}
}

function crumbIndicator(theme: Theme) {
	const crumb = (s: string) => theme.fg("warning", s);
	return {
		frames: ["·  ", "·· ", "···", " ··", "  ·", "   "].map(crumb),
		intervalMs: 160,
	};
}

/** True once anything has been added to the conversation. */
function hasConversation(ctx: ExtensionContext): boolean {
	return ctx.sessionManager.getEntries().some((e) => e.type === "message");
}

export default function pigeon(pi: ExtensionAPI) {
	let header: PigeonHeader | undefined;

	pi.on("session_start", async (_event, ctx) => {
		if (!ctx.hasUI) return;
		const animate = !hasConversation(ctx) && process.env.PIGEON_STILL !== "1";
		ctx.ui.setHeader((tui, theme) => {
			header = new PigeonHeader(tui, theme, ctx.cwd);
			if (animate) header.start();
			return header;
		});
		ctx.ui.setWorkingIndicator(crumbIndicator(ctx.ui.theme));
		ctx.ui.setTitle("pigeon");
	});

	// Anything that adds to the chat can push the header off screen.
	// Redrawing it there would force pi to repaint the whole terminal, so sit still.
	const settle = async () => header?.stop();
	pi.on("input", settle);
	pi.on("agent_start", settle);
	pi.on("user_bash", settle);

	pi.on("agent_start", async (_event, ctx) => {
		if (!ctx.hasUI) return;
		ctx.ui.setWorkingMessage(WORKING_MESSAGES[Math.floor(Math.random() * WORKING_MESSAGES.length)]);
	});

	pi.on("session_shutdown", async () => {
		header?.dispose();
		header = undefined;
	});
}
