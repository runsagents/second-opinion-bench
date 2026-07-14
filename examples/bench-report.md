# Second Opinion Bench Report — SIMULATED

> **SIMULATED:** These are simulated verdicts, not measured model performance.

Corpus: 12 fixtures, 12 planted defects, 2 reviewers.

## Reviewer summary

| Reviewer | Coverage | Recall | False positives |
| --- | ---: | ---: | ---: |
| simulated-reviewer-a | 12/12 | 50.0% (6/12) | 1 |
| simulated-reviewer-b | 12/12 | 58.3% (7/12) | 2 |

## Defect-class matrix

| Reviewer or pair | logic-error | missing-edge-case | security-slip | money-rounding-bug | concurrency-hazard | silent-behavior-change |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| simulated-reviewer-a | 50.0% (1/2) | 50.0% (1/2) | 50.0% (1/2) | 50.0% (1/2) | 50.0% (1/2) | 50.0% (1/2) |
| simulated-reviewer-b | 50.0% (1/2) | 0.0% (0/2) | 100.0% (2/2) | 50.0% (1/2) | 100.0% (2/2) | 50.0% (1/2) |
| simulated-reviewer-a + simulated-reviewer-b (pair) | 100.0% (2/2) | 50.0% (1/2) | 100.0% (2/2) | 100.0% (2/2) | 100.0% (2/2) | 100.0% (2/2) |

## Reviewer-pair uplift

| Pair | Pair recall | False positives (union) | Added after first | Added after second |
| --- | ---: | ---: | ---: | ---: |
| simulated-reviewer-a + simulated-reviewer-b | 91.7% (11/12) | 3 | +5 (41.7%) | +4 (33.3%) |

_“Added after first” is the second reviewer’s defects that the first missed; “added after second” is the reverse._
