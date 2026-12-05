# Article translations

Each language edition is a real MDX article with its own permanent `/blog/<id>` address. A translation declares `language: 'en-US'` and `translationOf: '<original-id>'`; the original needs no reciprocal field, so source synchronization can keep updating it independently.

## Contract

`bun run content:validate` enforces that the original exists, that the two languages differ, and that a published translation does not point to a draft. It rejects self-references, chains, cycles, unsupported locales, and duplicate translations in one language.

Rendering derives the reverse link from the collection and emits a language switch plus reciprocal `hreflang`. Each edition keeps its own canonical URL; `/en/writing/<id>` aliases stay `noindex` redirects.

## Editorial rules

- Preserve source publication and update dates, code behavior, sections, sources, MDX components, and media. Label the edition as a translation.
- Structural equality is not factual fidelity. Read the original and the translation before publication, including diagram labels and code examples.
- When a synchronized original changes, review its translation separately. Never overwrite a translated body automatically or mark an untranslated original as English.
- The authoritative translation map and file hashes live in `content-sync/article-translation-coverage.json`. Read that file instead of copying coverage counts into prose.
