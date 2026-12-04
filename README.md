# pigeon-cli

Pigeon themed harness for [pi](https://github.com/badlogic/pi-mono).

```
              ▄▄▄
            ▄▀▀▀▀▀▄
            ▀▀▀▀▀▀▀▀         pigeon · pi v0.73.1
            ▀▀▀▀▀▀▄          a pi harness · coo coo
   ▄▄▄▀▀▀▀▀▀▀▀▀▀▀▀▀▀         ~/code/my-project
▄▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀
 ▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀         / commands · ! bash · esc interrupt
         ▀▀▀▀▀▀▀▀▀  ▄ ▄ ▄
```

(It's in colour in the terminal: blue-grey body, green and purple neck, orange eye, pink feet.)

## What it does

- **8-bit pigeon header.** Replaces pi's start-up logo with a pixel-art pigeon drawn in half-block characters.
- **Looks around on start-up.** It turns its head left and right, blinks and bobs.
- **Pecks while you think.** Until you type something, it pecks at crumbs every few seconds, eats them, and new crumbs appear. Now and then it blinks or glances around instead.
- **Sits still once you start.** When you send a message or run a `!` command, the pigeon stops moving. Animating a header that has scrolled out of view would make pi repaint the whole terminal.
- **Working indicator.** While the agent works you see pecked crumbs (`·· `) and a pigeon message ("strutting…", "foraging for crumbs…").
- **`pigeon` theme.** A dark theme built from the same colours.

## Install

```bash
pi install git:github.com/yell0w0/pigeon-cli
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

## Layout

```
extensions/pigeon/index.ts   header, animation timing and working indicator
extensions/pigeon/sprite.ts  pixel data, poses, half-block renderer
themes/pigeon.json           pi theme
```
