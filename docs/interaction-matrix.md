# Interaction contract

Interaction is content navigation, not performance. Global rules live in [AGENTS.md](../AGENTS.md) section 4; this table records the per-surface path and feedback.

| Surface | Feedback | Equivalent path |
| --- | --- | --- |
| Home CTA | paper shadow, small displacement, pressed state | click/Enter opens the anchor; no hover dependency |
| Avatar easter egg | label revealed, dialog retained | normal button plus Enter/Space; works with reduced motion |
| Global navigation | material shift, pressed state | menu button, Escape, focus path unchanged |
| Project card | one pointer highlight, 2–4px lift, case label | link/CTA always visible; focus shows the same information |
| Project filters / Archive | pill state, result count, empty state | buttons with `aria-pressed` / `aria-expanded` |
| Article reading | progress line, media focus, quote excerpt | keyboard opens/closes media; focus restores |
| Favorites / anime | drag inertia, index, description switch | arrows, left/right keys, normal scrolling |
| Social links | pressed state, destination hint | `aria-label` plus visible focus |
| Page enter/leave | content fade | instant navigation when unsupported |

Every interactive control shows `:focus-visible` and pressed feedback. Frequent hover, press, and focus feedback stays within 100–220ms; occasional narrative transitions stay within 240–420ms and animate only `transform` and `opacity`. `prefers-reduced-motion: reduce` removes decorative motion but keeps navigation, expansion, filtering, dialogs, and all content paths. Touch does not imitate desktop hover. Images declare dimensions; only one necessary hero asset loads first; pointer/observer/view-transition code targets only elements present on the page and degrades quietly.
