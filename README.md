# pigeon-cli

Pigeon themed harness for [pi](https://github.com/badlogic/pi-mono).

<img width="782" height="145" alt="Screenshot 2026-12-05 at 17 04 31" src="https://github.com/user-attachments/assets/bcd9b6c3-d717-46ef-a237-2d5cf018d543"/>

## What it does

- **8-bit pigeon header.** Replaces pi's start-up logo with a small pixel-art pigeon (18 columns × 6 rows), drawn in half-block characters. The pigeon is a tiny 3D model rendered as pixels, so every move (pecking, preening, flying, turning its head) has real depth.
- **Flies in on start-up.** When pi opens, the pigeon swoops in from the right already banking, crosses back in the distance, banks round towards you and lands on its spot.
- **Then looks around.** The head swings smoothly from right, round to face you, then left and back.
- **Idles now and then.** Every 9 to 20 seconds it does one thing: pecks at the seeds, blinks, glances around, stares out at you, looks at you and cocks its head, rolling it round from one side to the other, bobs, ruffles its feathers, or now and then (a bit more rarely) has a preen.
- **Seeds run out.** There are three seeds. A peck that misses flicks the nearest seed up so it bounces down under the beak, and the pigeon pecks straight back down to eat it. Once all three are eaten it stops pecking and only does the other moves.
- **`/fly`.** The pigeon takes off and flies right across the header, over the text, tipped slightly so you see its back. Near the right edge it rolls the other way and banks into a turn away from you, on screen. It flies back left, small and far off, banks round towards you, growing smoothly back to full size as it glides in, and flares to land on the same spot.
- **`/clean`.** A preen, picked at random from five, or name one: `/clean back` (head over the shoulder, nibbling its back), `/clean wing` (combing down the wing), `/clean chest` (dipping into its breast feathers), `/clean under` (head tucked under a raised wing) or `/clean scratch` (up on one leg, scratching its face with its eyes shut). Each ends with a quick shake and the feathers smoothing down.
- **Loader while the agent works.** The seeds turn into three dots that appear and disappear. When the run finishes, three fresh seeds are left for the pigeon to peck.
- **Working indicator.** The spinner under the chat uses the same three dots, with a pigeon message ("strutting…", "foraging for crumbs…").
- **`pigeon` theme.** A dark theme built from the same colours.

In pi's fullscreen mode (the default in pi 1.x) the pigeon is pinned to the top of the screen: the chat scrolls underneath it, and it keeps moving all session. In regular mode (`"tuiMode": "regular"`) it sits still once the chat starts. There, redrawing a header that has scrolled out of view makes pi repaint the whole terminal.

## Install

```bash
pi install git:github.com/yell0w0/pigeon-cli
```

To get a newer version later:

```bash
pi update
```

Then pick the theme with `/settings`, or add it to `~/.pi/agent/settings.json`:

```json
{ "theme": "pigeon" }
```

To try it once without installing:

```bash
pi -e git:github.com/yell0w0/pigeon-cli
```

Set `PIGEON_STILL=1` to keep the pigeon from moving, or `PIGEON_SCROLL=1` to let it scroll away with the chat instead of staying pinned at the top.

## Changing the colours

The colours are kept in two places. Change both together:

- `extensions/pigeon/sprite.ts` → `PALETTE`: the pigeon's pixels.
- `themes/pigeon.json` → `vars`: the rest of pi's UI.

pi reloads the theme as soon as you save the file. Restart pi to see pigeon colour changes.

Timing is set at the top of `extensions/pigeon/index.ts`: `IDLE_SECONDS` sets how often the pigeon does something, `LOADER_MS` sets the loader speed.

## Layout

```
extensions/pigeon/index.ts   header, animation timing and working indicator
extensions/pigeon/sprite.ts  palette, poses, animation scripts, half-block renderer
extensions/pigeon/pigeon3d.ts  3D pigeon: /fly and the look-around
themes/pigeon.json           pi theme
```
