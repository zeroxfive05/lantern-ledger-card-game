# 🏮 LANTERN LEDGER — every losing card flips the tide

[![make.fun bounty](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/zeroxfive05/lantern-ledger-card-game/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/zeroxfive05/lantern-ledger-card-game/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000)

A tide-flipping trick duel against Captain Sable's ghost crew, built for the
[make.fun best-card-game bounty](https://make.fun/bounty/best-card-game-20261218-0000).

## The one twist

The **losing card of every trick sets the new tide (trump) suit**. Win a trick
and the suit your opponent just lost with becomes trump (+6 power) for the
next one — so every sacrifice arms somebody. Sacrifice wrong and you hand
Sable her next lantern; sacrifice right and you flip the tide away from the
Crown she is guarding. Her whole hand is revealed by lantern light, and her
on-screen tell is derived from the same numbers her AI prices, so the hint
is always honest.

## How a match runs

- **40-card deck** — Lanterns, Anchors, Waves and Gulls, 2–10 plus a Crown
  in each suit; every card shows its value, suit and energy cost.
- **12 tricks** on the fog clock; follow the led suit if you can.
- Higher power (value + tide +6 + surge chain +2) wins a **lantern**; the
  margin wounds the loser's **30 hull**.
- First to **7 lanterns**, or sink the hull, before the fog closes.
- Energy refills +3 a trick, so Crowns (cost 4) are a real decision.

## Play it

Open `game/index.html` in desktop Chrome — no build step, no network, no
external assets. Click a card (or keys 1–5), then **Play card** (Enter).
`?seed=<n>` deals a deterministic match.

## Layout

- `game/index.html` — the table, rails, overlays and all styling.
- `game/src/tide-ledger-engine.js` — deck, tide-flip rules, Captain Sable's
  card pricing and her honest tell.
- `game/src/tide-ledger-render.js` — rendering, input, screenshot staging,
  headless auto-play hook.
- `game/src/tide-ledger-audio.js` — local WebAudio synth (no audio files).
- `main.ts` + `vendor/makefun-game.ts` — the make.fun hand-in: copies
  `game/` and `screenshots/` to the output and builds the judge dossier.
- `screenshots/` — four renders of the real game; `1-cover` is the cover.

MIT licensed — see `LICENSE`.
