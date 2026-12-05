# Agent context ablation

Tests whether repository instructions and skills improve an agent's output on one content task.

## Conditions

- A: full `AGENTS.md`, all repository Markdown, and all Skills.
- B: task-relevant root instructions in `b-root.md`, `docs/mdx-content-contract.md`, and the blog-writing Skill with its writing and presentation references.
- C: basic root instructions in `c-root.md` only.

The copies contain Git-tracked files only. They exclude tests, eval answer keys, dependencies, build output, `.claude`, secret-like filenames, credential files, and files with high-confidence secret content. B and C also remove unrelated Markdown except the retained instructions and blog task data. Each run stores a baseline file hash manifest in `metadata.json`. The fingerprint includes all harness files and every repository input selected for the copies. Reuse also requires the same requested model, so context, runner, or scorer edits invalidate old results.

## Run

```sh
IDS="A-1 B-1 C-1" bash evals/agent-context/run.sh   # pilot
RUNS=3 bash evals/agent-context/run.sh              # full matrix
node evals/agent-context/summary.mjs                # automated scores and run metadata
node evals/agent-context/judge.mjs                  # blind review
```

`EVAL_RUNS_DIR` selects the private output directory. `EVAL_MODEL` pins the CLI model; omit it to use the configured provider. `EVAL_MAX_TURNS` defaults to 40 and `EVAL_TIMEOUT_MS` to 600000. `FORCE=1` reruns completed attempts. A completed run is reused only when its harness fingerprint and requested model match.

The CLI uses project settings only, disables MCP servers, user skills, session persistence, and auto-memory, and grants no permission prompts. The judge runs in a fresh empty directory with all tools disabled and receives only article bodies in its prompt. The anonymous mapping is written after judgment. These flags reduce contamination; they do not provide OS-level filesystem isolation. Run the harness only in a disposable checkout without accessible secrets.

The runner writes `agent.json`, `attempt.json`, and `score.json`. A timeout, nonzero exit, agent error, malformed result, or max-turn termination is `invalid` with a null score. It is not a model score of zero. A completed agent that writes an invalid article receives a normal task score.

Automated hard gates are article existence, publishable frontmatter, `draft: false`, repository content validation, and no changes outside the target file. Other checks cover the exact length, source, internal-measurement label, supported numbers, required components and values, chart prohibition, and banned phrases.

`judge.mjs` shuffles completed article bodies, writes the mapping after judgment, and requests structured 1–5 scores for factuality, clarity, restraint, and language. It skips stale, incomplete, or missing articles. Set `JUDGE_SEED` to repeat with another order.

## Limits

- One task and three runs per condition cannot establish general effectiveness. Report valid counts, spread, model identity, invalid reasons, and all-attempt operational cost.
- The judge uses the configured model family and reads body text only. Frontmatter and contract syntax belong to the automated score.
- Conditions A and B differ in document selection and root instructions. The result compares context packages, not individual sentences.
- C keeps generic repository basics. It is not an instruction-free control.
- macOS has no OS sandbox for this harness. File exclusions and CLI flags do not contain a deliberately malicious process.
