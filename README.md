# matrix-rain

A Claude Code mod that gives the desktop app a Matrix-style look:

- **Digital rain backdrop.** Green katakana and digits fall in three depth layers behind frosted dark-green glass, so the chat stays readable. It's pure SVG and CSS with no script.
- **Phosphor-green theme.** This is dark mode only.
- **Context status line.** It shows how full the context window is, the tokens used and left, the model, the session cost and your rate-limit windows. It updates after every turn:

  ```
  ctx ▰▰▰▱▱▱▱▱▱▱ 31%  ·  62k/200k (138k free)  ·  claude-opus-5-5  ·  $0.84  ·  5h 12%  ·  7d 3%
  ```

  A `⚠` appears once the context passes 80%.
- **`/rain` toggle.** `/rain off` hides the rain and keeps the theme and status line. `/rain on` brings it back, and `/rain` alone switches it. Your choice is remembered across sessions.
- **`/matrix` toggle.** `/matrix off` turns off the whole look (theme, rain and status line) and puts the app back to its own look. `/matrix on` brings it back, with the rain as you last left it, and `/matrix` alone switches it. This choice is remembered too.
- **Every thread follows.** Run `/matrix` or `/rain` in one thread, and your other open threads change to match within a few seconds. A thread only clears a look it put up itself, so another mod's theme is left alone.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install matrix-rain --marketplace Dnamb/matrix-rain
```

Answer `y` to add the marketplace, then pick a scope. The user scope makes it load in every session.

From a shell:

```bash
claude plugin install matrix-rain --marketplace Dnamb/matrix-rain
```

In the desktop app, where `/plugin` doesn't run:
1. Click **+** next to the prompt box, then **Plugins**.
2. Choose **Add marketplace** and enter `Dnamb/matrix-rain`.
3. Choose **Add plugin**.

A mod installed from a terminal at the user scope also loads in the desktop app's Code tab. Run `/reload-plugins` in any session that was already open.

## How the rain keeps moving

The desktop app stops an SVG backdrop's animation a few seconds after it appears. To work around that, the mod draws a fresh image every 2.5 s, and the start of each column's animation is set from the wall clock. Each new image therefore continues exactly where the last one left off, with no jump.

## Develop

- `hooks/register.tsx` holds the theme, the scene and the status line.
- `hooks/make-colors.js` is the theme helper from Claude Code's mod kit, included unchanged.

```bash
claude plugin validate .
```

```bash
claude plugin test .
```

To try local changes, run `claude --plugin-dir .` from this folder.

## License

MIT
