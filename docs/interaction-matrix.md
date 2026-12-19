# Interaction contract

Interaction is content navigation. Global rules live in [AGENTS.md](../AGENTS.md). This table records each control, its feedback, and the fallback path.

| Surface             | Feedback                                                 | Fallback path and stop condition                                                                                                                                |
| ------------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home introduction   | Work, Writing, Say hello, and current project note       | Select or press Enter to move to the section; the project note opens its Work anchor; no hover dependency                                                       |
| Lab directory       | Experiment cards link to complete records                | Select or press Enter opens the localized record; the Work link returns to the parent directory                                                                 |
| Lab record          | Question, evidence boundary, result, limits, and links   | Source and demo links open in a new tab; the Lab link returns to the localized directory                                                                        |
| Project carousel    | One visible editorial card, copy and pressed arrow state | Manual arrows stop automatic rotation; pointer stay, keyboard focus, and a visible pause button keep it paused                                                  |
| Three-step workflow | Selected step and visible explanation                    | Buttons and arrow keys select a step; pointer stay and focus pause rotation; reduced motion shows the selected step without travel                              |
| Xi'an clock         | Local time and honest browser connectivity               | Clock and status pause when the tab hides; `navigator.onLine` is labelled as browser connectivity, never as the author's presence                               |
| Spotify             | Track choice and player appear after activation          | Select a track, then activate the player; leaving the page or opening the shelf closes it; without JavaScript the external track link remains                   |
| Article reading     | One progress line, active contents item, media focus     | Keyboard opens and closes media; focus returns to its trigger; contents links preserve article reading                                                          |
| Article back to top | One button shared with the reading-progress state        | Appears after the article header leaves view; reduced motion scrolls instantly                                                                                  |
| Home archive shelf  | Arc follows drag, caption swaps, year dot glides         | Arrows, ←/→/Home/End, and the year ruler work while focus is inside; cover button opens the sheet; initialization waits until the shelf approaches the viewport |
| Social links        | Pressed state and destination hint                       | `aria-label` and visible focus                                                                                                                                  |
| Page enter          | One content fade and small rise                          | No animation on long-form headings or paragraphs; reduced motion removes it                                                                                     |

Every interactive control has `:focus-visible` and pressed feedback. Hover, press, and focus feedback stays within 100–220ms. Occasional transitions stay within 240–420ms and animate only `transform` and `opacity`.

## Plum background

The seeded artwork is generated offline by `scripts/plum-art.mjs`. The client shows one fixed, pointer-transparent full-screen image with one fade. Branches enter from all four edges and weaken at the center so text remains readable. The narrow layout uses the same full composition, not an upper-corner crop. The image does not follow the pointer, capture scroll, request a CDN, or keep a drawing loop. Dark mode reduces brightness. Reduced motion and no-JavaScript access show the final artwork immediately. The opaque showcase wrapper prevents it from appearing behind the shelf.

## Locked areas

The archive shelf and its detail sheet are approved local exceptions. The sheet grows from the cover with a 1050ms `clip-path` reveal. It uses a 58px custom cursor and cover tilt for fine pointers only, never under reduced motion. The shelf, showcase, and detail sheet keep their existing styles, dimensions, data, interactions, and initialization boundary. Only the outer observation boundary may change; do not alter locked shelf files to fit a tool.

The former HomeStage, Laptop Dive, avatar easter egg, idle rAF loops, SVG turbulence, grain overlays, and WebGL are removed. Wheel capture is banned. No animation may hide article text or delay a content link.

`prefers-reduced-motion: reduce` removes decorative motion but keeps navigation, expansion, filtering, dialogs, and every content path. Touch does not imitate desktop hover. Images declare dimensions; noncritical media stays lazy; observers target only elements present on the page and degrade quietly.
