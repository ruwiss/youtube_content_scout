# Design — ContentScout

A locked design system for this extension. Every surface (popup, dashboard
videos, dashboard channels) reads this file before emitting code. Do not
regenerate per page — extend or amend this file when the system needs to grow.

## Genre
atmospheric

## Macrostructure family
- Marketing pages: n/a (no marketing site)
- App pages: Catalogue — inventory header, hairline filter band, uniform
  16/9 product cards. Variation knobs: density 4-up, price treatment under
  name (views / velocity), micro-action exclude.
- Content pages: n/a
- Popup: compact Catalogue launcher (wordmark + one index line + one CTA)

## Theme
Aurora (atmospheric cluster). Dark cool-cyan paper, Sentient display,
Geist body, cyan accent.

- `--color-paper`   oklch(12% 0.022 200)
- `--color-paper-2` oklch(16% 0.024 200)
- `--color-paper-3` oklch(20% 0.026 200)
- `--color-ink`     oklch(94% 0.012 200)
- `--color-ink-2`   oklch(78% 0.018 200)
- `--color-rule`    oklch(28% 0.022 200)
- `--color-accent`  oklch(78% 0.11 195)
- `--color-focus`   oklch(80% 0.12 195)

Axes: dark / roman-serif / cool

## Typography
- Display: Sentient, weight 500, style normal (wordmark + empty-state titles)
- Body: Geist, weight 400
- Mono / outlier: Geist Mono, weight 500 — tabular metrics only
- Display tracking: −0.03em
- Type scale anchor: `--text-xl` = 1.375rem (app, not marketing display)

## Spacing
4-point named scale. Values live in `src/dashboard/tokens.css`. Pages must
use named tokens (`var(--space-md)`), never raw values.

## Motion
- Easings: `--ease-out` 0.16/1/0.3/1 · `--ease-in` 0.7/0/0.84/0 · `--ease-in-out` 0.65/0/0.35/1
- Reveal pattern: none (Catalogue default-off). Two primitives only: card
  image scale 1.02 on hover · button press translateY(1px)
- Reduced-motion fallback: opacity-only, ≤ 150 ms.

## Microinteractions stance
- silent success: never celebrate a visible result
- hover delay 800 ms · focus delay 0 ms
- optimistic where already implemented; keep exclude confirm (reversible
  but multi-step sync consequence)
- no glass, no pill soup, no gradient fills

## CTA voice
- Primary CTA: ink fill, 0 radius, paper text, compact padding
- Secondary CTA: 1px ink/rule outline, transparent fill, same radius

## Per-page allowances
- Marketing pages MAY use enrichment (none exist).
- App pages MUST NOT use enrichment — thumbnails carry the page.
- Popup: typography only.

## What pages MUST share
- The wordmark “ContentScout” in Sentient, roman typesetting.
- The cyan accent and its placement (≤ 5 % per viewport; blooms are the
  atmospheric exception, two cool radials, fixed, no animation).
- Display + body + mono pairing.
- CTA voice (slab, no pills).
- Catalogue index line as the page header (counts + last sync).

## What pages MAY differ on
- Popup is a launcher, not a grid.
- Channels tab uses F3 tabular rows instead of F6 cards.

## Nav and footer
- Nav: N3 side-rail (left, 12ch, text-only). Collapses to a top bar
  below 48rem.
- Footer: Ft2 inline single line.

## Exports

See `src/dashboard/tokens.css` (source of truth). Root `tokens.css`
re-exports that file.

### tokens.css
```css
:root {
  --color-paper:      oklch(12% 0.022 200);
  --color-paper-2:    oklch(16% 0.024 200);
  --color-ink:        oklch(94% 0.012 200);
  --color-ink-2:      oklch(78% 0.018 200);
  --color-rule:       oklch(28% 0.022 200);
  --color-accent:     oklch(78% 0.11 195);
  --color-accent-ink: oklch(16% 0.03 200);
  --color-focus:      oklch(80% 0.12 195);

  --font-display: "Sentient", "Newsreader", ui-serif, Georgia, serif;
  --font-body:    "Geist", ui-sans-serif, system-ui, sans-serif;
  --font-outlier: "Geist Mono", ui-monospace, monospace;

  --space-3xs: 0.25rem;  --space-2xs: 0.5rem;  --space-xs: 0.75rem;
  --space-sm:  1rem;     --space-md:  1.5rem;  --space-lg: 2rem;
  --space-xl:  3rem;     --space-2xl: 4.5rem;  --space-3xl: 7rem;

  --text-xs: 0.75rem;  --text-sm: 0.875rem; --text-md: 1.125rem;
  --text-lg: 1.375rem; --text-xl: 1.75rem;  --text-2xl: 2.25rem;

  --ease-out: cubic-bezier(0.16, 1, 0.3, 1);
  --dur-short: 220ms;
  --radius-card: 0; --radius-pill: 0; --radius-input: 0;
}
```

### Tailwind v4 `@theme`
```css
@theme {
  --color-paper:   oklch(12% 0.022 200);
  --color-ink:     oklch(94% 0.012 200);
  --color-accent:  oklch(78% 0.11 195);
  --font-display:  "Sentient", ui-serif, Georgia, serif;
  --font-body:     "Geist", ui-sans-serif, system-ui, sans-serif;
  --spacing-md:    1.5rem;
  --text-md:       1.125rem;
  --ease-out:      cubic-bezier(0.16, 1, 0.3, 1);
}
```

### DTCG `tokens.json`
```json
{
  "color": {
    "paper":  { "$value": "oklch(12% 0.022 200)", "$type": "color" },
    "ink":    { "$value": "oklch(94% 0.012 200)", "$type": "color" },
    "accent": { "$value": "oklch(78% 0.11 195)", "$type": "color" }
  },
  "font": {
    "display": { "$value": "Sentient", "$type": "fontFamily" },
    "body":    { "$value": "Geist", "$type": "fontFamily" }
  },
  "space": {
    "md": { "$value": "1.5rem", "$type": "dimension" }
  }
}
```

### shadcn/ui CSS variables
```css
:root {
  --background:         12%  0.022 200;
  --foreground:         94%  0.012 200;
  --primary:            78%  0.11  195;
  --primary-foreground: 16%  0.03  200;
  --muted:              28%  0.022 200;
  --muted-foreground:   72%  0.016 200;
  --border:             28%  0.022 200;
  --input:              28%  0.022 200;
  --ring:               80%  0.12  195;
  --radius:             0;
}
```
