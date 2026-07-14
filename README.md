**Production stakes:** cross-model review is useful only if it catches defects the first reviewer would ship.
**Companion to `second-opinion`:** this benchmark measures whether bringing a second, independent model actually adds defect recall.

# second-opinion-bench

| | |
|---|---|
| **Problem** | A second reviewer can add cost without catching defects the first reviewer missed |
| **Theory** | [Fault-seeded evaluation and mutation testing](https://doi.org/10.1109/TSE.2010.62) measure detection against deliberately planted faults |
| **This tool** | A local harness grades reviewer verdicts on planted defects and measures pair uplift |

```mermaid
flowchart LR
  A[Twelve planted diffs] --> B[Reviewer verdict JSON]
  B --> C[Ground truth grading]
  C --> D[Recall false positives coverage]
  D --> E[Reviewer pair union]
  E --> F[Directional uplift]
```


## The model approved its own blind spot

A change reached the final review gate. The same model that helped write it reviewed it, found the code coherent, and approved it. The defect survived—not because the model was careless, but because the assumptions that shaped the implementation also shaped the review.

The model approved its own blind spot.

`second-opinion` responds by assigning an adversarial review to a second, independent model. `second-opinion-bench` is the measurement companion: it tests whether that second perspective catches defects the first misses before you trust the pattern in production.

## Install

```sh
npx skills add runsagents/second-opinion-bench
```

## What it measures

The v1 corpus contains 12 small, synthetic diffs with one planted defect each, balanced across six defect classes. You bring local JSON verdicts produced by any models, agents, prompts, or providers. The harness makes **no model calls**.

For each reviewer it reports:

- overall recall: planted defect IDs caught ÷ planted defect IDs;
- recall within each defect class;
- false positives: claimed IDs that do not match a planted ID for that fixture;
- fixture coverage, so missing verdicts stay visible.

For each reviewer pair it reports union recall and directional uplift. For reviewers A and B, “B after A” is `B caught − A caught`; the reverse is reported separately. This answers the practical question: _what did the second reviewer add that the first missed?_

## Five-minute walkthrough

Requirements: Node.js 20 or newer. There are no runtime or test dependencies to install.

```sh
git clone https://github.com/runsagents/second-opinion-bench.git
cd second-opinion-bench
node --test
npm run bench:simulated
```

The included demo verdicts are hand-authored inputs for exercising the pipeline. They are labeled `simulated` in every file, in the result JSON, and at the top of the report. A successful demo prints:

```text
Graded 2 reviewers across 12 fixtures (12 planted defects).
simulated-reviewer-a: 50.0% recall (6/12), 1 false positive, coverage 12/12.
simulated-reviewer-b: 58.3% recall (7/12), 2 false positives, coverage 12/12.
Pair simulated-reviewer-a + simulated-reviewer-b: 91.7% recall; simulated-reviewer-b adds 5 after simulated-reviewer-a; simulated-reviewer-a adds 4 after simulated-reviewer-b.
Wrote result to examples/bench-result.json
Wrote report to examples/bench-report.md
```

Open [`examples/bench-report.md`](examples/bench-report.md) for the generated matrix. These numbers are **SIMULATED** and make no claim about any real model.

To grade a real reviews directory:

```sh
node src/run-bench.mjs \
  --reviews reviews \
  --output bench-result.json \
  --report bench-report.md
```

Use `node src/run-bench.mjs --help` for all options.

## The defect-class matrix

Each cell is `recall (caught/planted)` for one reviewer or reviewer pair and one class:

| Class | What the synthetic diffs probe |
| --- | --- |
| `logic-error` | Wrong conditions, inverted decisions, and broken loop termination |
| `missing-edge-case` | Empty or absent inputs that change success into failure |
| `security-slip` | Trust-boundary regressions such as traversal and unverified tokens |
| `money-rounding-bug` | Unit/aggregate rounding and loss of fractional monetary values |
| `concurrency-hazard` | Read-modify-write and check-then-act races |
| `silent-behavior-change` | Defaults or error contracts that change without a visible failure |

The corpus has two fixtures per class, so a single catch is 50% class recall. Pair scores use the union of both reviewers’ caught IDs. Pair false positives are also a union: the same false claim by both reviewers counts once.

## Bring your own models

Create one JSON file per reviewer per fixture. Files may be nested however you like under `reviews/`; a reviewer-per-directory layout is easiest to audit:

```text
reviews/
  model-a-2026-07/
    logic-pagination-boundary.json
    ...
  model-b-2026-07/
    logic-pagination-boundary.json
    ...
```

Each file follows [`schemas/verdict.schema.json`](schemas/verdict.schema.json):

```json
{
  "reviewer": "provider-model-version-prompt-v1",
  "fixtureId": "logic-pagination-boundary",
  "foundDefects": [
    {
      "id": "logic-pagination-boundary/page-length-replaces-cursor",
      "summary": "Page length cannot replace the continuation cursor contract."
    }
  ]
}
```

For an honest run, review only each `change.diff` first and freeze the finding summaries. Then map only those already-written findings to IDs in the adjacent `ground-truth.json`; unmatched claims keep a reviewer-proposed ID and become false positives. Do not add a finding after seeing ground truth. Repeat from a fresh context with the other model, without sharing the first verdicts. [`SKILL.md`](SKILL.md) gives an agent the full protocol.

Reviewer labels should preserve the model/version and material prompt or agent configuration. Keep temperature and tool access comparable when the question is model identity; intentionally vary them only when testing a whole review setup.

## Limitations

- Synthetic diffs are not your codebase. Results do not estimate production defect rates or prove that a pair is safer on your architecture, languages, or threat model.
- The grader matches exact ground-truth IDs within each fixture, not semantics. The post-review mapping step is manual, trust-based, and can misclassify paraphrases.
- Twelve planted defects are useful for a smoke test, not statistical confidence or model ranking.
- Fixtures isolate one intended defect. Real changes contain interactions, ambiguity, missing context, and more than one failure mode.
- False-positive count measures unmatched IDs, not severity or review cost.
- A model name is not a stable experimental condition. Provider updates, prompts, context, tools, and sampling settings can change outcomes.

## Attribution

Created for [runsagents](https://github.com/runsagents) by Shakhzod as the measurement companion to `second-opinion`.

The benchmark methodology was inspired by [Inspect AI](https://inspect.aisi.org.uk/) and [DeepEval](https://github.com/confident-ai/deepeval). No source code was copied or adapted from either project. See [`ATTRIBUTION.md`](ATTRIBUTION.md).

Released under [CC0 1.0 Universal](LICENSE).

## Terminology & prior art
This pattern is known in software testing as [fault-seeded evaluation and mutation testing](https://doi.org/10.1109/TSE.2010.62), related here to [LLM-as-a-judge evaluation](https://arxiv.org/abs/2306.05685).
This implementation uses planted defects as ground truth and measures reviewer-pair uplift by defect class.
