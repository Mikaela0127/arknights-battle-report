# Design system

Status: **approved by the owner on 2026-12-14; binding.** Any major visual change (see
"Changes that need approval") needs the owner's explicit approval first, in chat,
before it is built.

The source of truth for values is the token block at the top of
`src/public/styles.css`. This file says what the tokens are for and which rules do not
move.

## Origin

Shape, translucency, the control shadow and the focus ring follow the owner's personal
site (its `src/styles/global.css`).

- Its controls:
  - a 14px track, padding 4px, with an 11px sliding selection;
  - the selection carries a 1px/4px soft shadow and moves in 180 ms;
  - icon buttons are round.
- Its top bar is 95% opaque with no blur.
- Its focus ring is 3px of the accent colour at 24% opacity, offset 2px.

Colours, fonts and the game trim are this project's own:
- the fluorescent green accent `#00ffc4` with dark grey in dark mode, chosen by the
  owner on 2026-12-12 after the official colours; since 2026-12-14 the light theme uses
  a bright mint of the same hue, `#3cdcb0` (the owner found `#00ffc4` too loud on white
  and the old `#007a5e` too dark);
- the tactical trim, requested by the owner on 2026-12-13.

## Colour roles

| Token | Light | Dark | Used for |
|---|---|---|---|
| `--accent` | `#3cdcb0` | `#00ffc4` | fills: primary buttons, chart marks, calendar cells, trim |
| `--accent-text` | `#092920` | `#092920` | text on an `--accent` fill |
| `--accent-strong` | `#00775b` | `#00ffc4` | text and thin lines in the accent hue |
| `--accent-soft`, `--control-selected` | `#dcf7ef`, `#cdf3e7` | dark green tints | secondary buttons, badges, the segmented-control selection |

- Never set text in `--accent` on a light surface: a light green on white is under 2:1.
  Accent-coloured text uses `--accent-strong`, which reads at 4.5:1 or better on every
  light surface and tint above.
- The entry animation's light palette uses a slightly deeper mint (`--ia: #1fae86`) so
  its markers hold up against the pale board.

## Shape scale

| Token | Value | Used for |
|---|---|---|
| `--surface-radius` | 16px | cards, the share and info dialogs; card corner brackets |
| `--panel-radius` | 14px | menus, report blocks, tiles, match cards, the consent card |
| `--control-radius` | 14px | the track of a segmented control (`.slider`) |
| `--control-inner-radius` | 11px | its sliding selection; buttons, inputs, selects |
| `--inset-radius` | 10px | code boxes, notices, banners, list rows, tooltips, the QR code |
| `--icon-radius` | 8px | operator and strategy images |
| `--cell-radius` | 6px | calendar cells and chart columns |
| `--pill-radius` | 999px | chips, alliance tags, the grade badge, play-style stamps |
| `50%` | round | icon-only buttons (theme, close, the bound-account button), strategy portraits |

- No new radius values. A new component takes the token of the role it plays.
- Never set every radius to one value. That is what the 2026-12-13 art pass did
  (6/4/3px everywhere), and it is why this file exists.

## Translucency and depth

- **Top bar**: `--glass` at 95% opacity, no `backdrop-filter`.
- **Menus, dialogs and tooltips**: opaque (`--glass-card` has no alpha) and no blur.
  Text behind a menu must never show through.
- **Modal scrim**: the only blur left, `rgb(0 0 0 / 0.5)` with a 4px blur behind open
  dialogs.
- **Shadows**:
  - the selection in a segmented control uses `--control-shadow` (1px/4px, about 12%);
  - menus and dialogs use `--shadow`;
  - nothing else casts a shadow.
- **Disabled controls**: opacity 0.5.

## Controls

- **Segmented control** (`.slider`, placed by `slider.js`):
  - the track is `--control` with 4px padding;
  - unselected options are transparent with muted text;
  - one pill (`--control-selected` plus the control shadow) slides between options in
    180 ms;
  - no animation under `prefers-reduced-motion`.
- **Buttons**, all on `--control-inner-radius`:
  - primary: solid `--accent-strong`;
  - `.secondary`: `--accent-soft`;
  - `.ghost`: the grey control surface, as on the owner's site;
  - `.danger`: outline;
  - `.link-button`: underlined text.
- **Icon-only buttons**: 34px (32px inside menus), round.
- **Inputs and selects**: `--control-inner-radius`, the control surface or `--raised`.
- **Focus**: 3px `--focus` outline, offset 2px, on every focusable control.

## Game trim (this project's own)

Allowed and drawn only from theme tokens:
- the board-grid background;
- the accent bar under the top bar;
- corner brackets on cards (following `--surface-radius`);
- the skewed markers before card and block headings;
- the accent edge on tiles;
- the hatch on result bands;
- the radar glow in dark mode;
- the 3D entry animation: once per tab on load, and again as the transition after every
  theme switch (owner, 2026-12-14). Any key or press skips it; reduced motion turns it
  off.
  The Integrated Strategies site plays its own variant with the same overlay, HUD, timing
  and rules: a run map whose route lights up to the boss in place of the 8×8 board
  (owner's request and approval, 2026-12-14).
  Its theme banner carries the tile accent edge; the 2026-12-14 report layout there was
  owner-approved from before/after screenshots (`docs/rogue-report.md`, the "Layout per theme" bullet).

Trim decorates surfaces; it never changes their shape or translucency.

## Changes that need approval

Ask the owner first, with a before/after screenshot, for any change to:
- a token value in the shape scale, translucency, shadows or focus ring;
- the theme palettes (`[data-theme]` blocks) or fonts;
- the look of a control type (segmented control, button kinds, icon buttons, inputs);
- adding or removing a game-trim element, or the entry animation;
- page layout: header structure, card order, column grid.

No approval is needed to:
- apply the existing tokens to a new component;
- fix a bug that makes the page differ from this file;
- change copy;
- fix spacing inside one component.
