# pigeon-cli

Pigeon themed harness for [pi](https://github.com/badlogic/pi-mono).

```
         ▄▀▀▀▄
         ▀▀▀▀▀▀     pigeon · pi v1.8.0
    ▄▄▄▄▄▀▀▀▀▀▀     a pi harness · coo coo
▄▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀    ~/code/my-project
 ▀▀▀▀▀▀▀▀▀▀▀▀▀▀     / commands · ! bash · esc interrupt
       ▀▀▀▀▀ ▄ ▄ ▄
```

(It's in colour in the terminal: blue-grey body, green and purple neck, orange eye, pink feet, yellow seeds.)

## What it does

- **8-bit pigeon header.** Replaces pi's start-up logo with a small pixel-art pigeon (18 columns × 6 rows), drawn in half-block characters.
- **Looks around on start-up.** It turns its head right, to the front, then left, and back again, then blinks and bobs.
- **Idles now and then.** Every 9 to 20 seconds it does one thing: pecks at the seeds, blinks, glances around, stares out at you, bobs, or ruffles its feathers.
- **Seeds run out.** There are three seeds. A peck that misses flicks the nearest seed up so it bounces down under the beak, and the pigeon pecks straight back down to eat it. Once all three are eaten it stops pecking and only does the other moves.
- **`/fly`.** The pigeon takes off and flies right across the header, over the text. Near the right edge it banks and turns away from you, on screen. It flies back left, small and far off, banks round towards you, and flares to land on the same spot. The flight uses a tiny 3D pigeon drawn in the same 8-bit style, so it really tilts into the turns.
- **Loader while the agent works.** The seeds turn into three dots that appear and disappear. When the run finishes, three fresh seeds are left for the pigeon to peck.
- **Working indicator.** The spinner under the chat uses the same three dots, with a pigeon message ("strutting…", "foraging for crumbs…").
- **`pigeon` theme.** A dark theme built from the same colours.

In pi's fullscreen mode (the default in pi 1.x) the pigeon keeps moving all session. In regular mode (`"tuiMode": "regular"`) it sits still once the chat starts. There, redrawing a header that has scrolled out of view makes pi repaint the whole terminal.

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

Set `PIGEON_STILL=1` to keep the pigeon from moving.

## Changing the colours

The colours are kept in two places. Change both together:

- `extensions/pigeon/sprite.ts` → `PALETTE`: the pigeon's pixels.
- `themes/pigeon.json` → `vars`: the rest of pi's UI.

pi reloads the theme as soon as you save the file. Restart pi to see sprite changes.

Timing is set at the top of `extensions/pigeon/index.ts`: `IDLE_SECONDS` sets how often the pigeon does something, `LOADER_MS` sets the loader speed.

## Layout

```
extensions/pigeon/index.ts   header, animation timing and working indicator
extensions/pigeon/sprite.ts  pixel data, poses, half-block renderer
extensions/pigeon/flight3d.ts  3D pigeon and flight path for /fly
themes/pigeon.json           pi theme
```
