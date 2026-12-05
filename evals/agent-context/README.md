# Agent context ablation

Tests whether repository instructions and skills improve an agent's output on one content task.

## Conditions

- A: `AGENTS.md` + `docs/` + `.agents/skills/`
- B: `AGENTS.md` + `docs/mdx-content-contract.md`
- C: `AGENTS.md` only

## Run

```sh
IDS="A-1 B-1 C-1" bash evals/agent-context/run.sh   # pilot
RUNS=3 bash evals/agent-context/run.sh              # full matrix
node evals/agent-context/summary.mjs                # automated scores and run metadata
node evals/agent-context/judge.mjs                  # blind review
```

`run.sh` prepares an isolated copy under `${TMPDIR}/lorasys-agent-context-eval`, runs `claude -p` with a 20-turn cap, validates the article with the repository's content validator, and scores it. `judge.mjs` shuffles the bodies, asks a blind judge for 1–5 scores, and prints the unmasked table.

## Limits

- One task and three runs per condition; do not generalize from it.
- The 20-turn cap truncated every run, so turn count and cost are not comparable across conditions.
- The sandbox denies some shell patterns; documentation remains readable through Read/Grep.
- The judge is the same model family and reads body text only. Frontmatter and contract syntax are covered by the automated score.
