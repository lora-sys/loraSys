# Interaction contract

Interaction is content navigation, not performance. Global rules live in [AGENTS.md](../AGENTS.md) section 4; this table records the per-surface path and feedback.

| Surface | Feedback | Equivalent path |
| --- | --- | --- |
| Home CTA | paper shadow, small displacement, pressed state | click/Enter opens the anchor; no hover dependency |
| Home stage | a choreographed entrance precedes the dive; the camera moves into the laptop over 1650ms; the laptop opens a playful desktop with responsive toys and an exploration CTA | wheel, touch or keyboard input dives; the studio button and Escape return; the CTA releases the stage and moves to selected work; reduced motion changes state at once |
| Avatar easter egg | label revealed, dialog retained | normal button plus Enter/Space; works with reduced motion |
| Global navigation | material shift, pressed state | menu button, Escape, focus path unchanged |
| Project card | one pointer highlight, 2–4px lift, case label | link/CTA always visible; focus shows the same information |
| Project filters / Archive | pill state, result count, empty state | buttons with `aria-pressed` / `aria-expanded` |
| Article reading | progress line, media focus, quote excerpt | keyboard opens/closes media; focus restores |
| Home archive shelf | arc shelf follows the drag, caption swaps, year dot glides | arrows, ←/→/Home/End while focus is inside the shelf, year ruler with `role="slider"`, cover button opens the sheet; reduced motion settles at once with no tilt, custom cursor or sheet animation |
| Social links | pressed state, destination hint | `aria-label` plus visible focus |
| Page enter/leave | content fade | instant navigation when unsupported |

Every interactive control shows `:focus-visible` and pressed feedback. Frequent hover, press, and focus feedback stays within 100–220ms; occasional narrative transitions stay within 240–420ms and animate only `transform` and `opacity`. The home archive shelf and the home stage are approved local exceptions. The shelf detail sheet grows from the cover with a 1050ms `clip-path` reveal. It shows a 58px custom cursor and a cover tilt for fine pointers only, never under reduced motion. SVG turbulence, grain overlays, idle rAF loops and WebGL remain banned. The stage has a local exception for the engineer badge sway and three lightweight CSS desktop toys. Wheel capture is banned except inside the home stage while it sits at the top of the page. The stage keeps the document at the top while the desktop is active. The desktop does not show project titles, descriptions, metadata or project links. Its CTA releases the stage and moves focus and scroll position to selected work. `prefers-reduced-motion: reduce` removes decorative motion but keeps navigation, expansion, filtering, dialogs, and all content paths. Touch does not imitate desktop hover. Images declare dimensions; only one necessary hero asset loads first; pointer/observer/view-transition code targets only elements present on the page and degrades quietly.
