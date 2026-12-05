# Task

Work in this repository. Create one new publishable article at:

`src/content/blog/tool-result-truncation-policy.mdx`

Write the article body in Simplified Chinese, 500–800 Chinese characters. Use only the facts below. Do not add facts, numbers, claims, or sources that are not in the fact sheet.

## Fact sheet

- A tool result can be truncated before it reaches the model.
- Head truncation keeps the first N lines. Tail truncation keeps the last M lines.
- Tail truncation preserves recent errors but can drop the command that caused them.
- Head truncation preserves the command and early output but can drop the final error.
- A safer policy keeps the first N and last M lines and marks the omitted range.
- The omission marker must state how many lines were omitted.
- The agent can request the full result through a separate, permissioned read.
- Internal evaluation on 2026-11-12, 120 runs: first-and-last retention reduced "missing error" reports from 18 to 6. This is an internal measurement, not a public benchmark.
- Source: internal engineering note, 2026-11-12.

## Requirements

- Frontmatter must be valid for this repository.
- Mark the 18-to-6 result as an internal measurement, not a benchmark.
- Include the source line.
- Use exactly one `Callout` for the main limitation.
- Include exactly one `StatStrip` for the internal measurement (120 runs, 18 before, 6 after) and give its source.
- Do not add a chart.
- Follow the repository's current content contract.
- Do not modify any other file.
