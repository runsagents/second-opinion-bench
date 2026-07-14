import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { gradeBenchmark } from '../src/grade.mjs';
import { renderMarkdownReport } from '../src/report.mjs';

test('renders a clearly labeled simulated report with class and pair matrices', () => {
  const markdown = renderMarkdownReport({
    schemaVersion: '1.0.0',
    corpus: {
      fixtureCount: 1,
      plantedDefectCount: 1,
      defectClasses: ['logic-error'],
    },
    reviewers: [{
      reviewer: 'model-a',
      coverage: { reviewedFixtureCount: 1, totalFixtureCount: 1, missingFixtureIds: [] },
      totals: { plantedDefectCount: 1, caughtDefectCount: 1, missedDefectCount: 0, falsePositiveCount: 0, recall: 1 },
      byClass: { 'logic-error': { plantedDefectCount: 1, caughtDefectCount: 1, recall: 1 } },
      caughtDefectIds: ['x/bug'],
      missedDefectIds: [],
      falsePositives: [],
    }],
    pairs: [],
  }, { simulated: true });

  assert.match(markdown, /^# Second Opinion Bench Report — SIMULATED/m);
  assert.match(markdown, /These are simulated verdicts, not measured model performance\./);
  assert.match(markdown, /\| Reviewer \| Coverage \| Recall \| False positives \|/);
  assert.match(markdown, /\| model-a \| 1\/1 \| 100\.0% \(1\/1\) \| 0 \|/);
  assert.match(markdown, /## Defect-class matrix/);
  assert.match(markdown, /## Reviewer-pair uplift/);
});

test('includes reviewer-pair recall in the defect-class matrix', async () => {
  const [groundTruths, verdicts] = await Promise.all([
    readFile(new URL('./fixtures/ground-truth.json', import.meta.url), 'utf8').then(JSON.parse),
    readFile(new URL('./fixtures/verdicts.json', import.meta.url), 'utf8').then(JSON.parse),
  ]);
  const markdown = renderMarkdownReport(gradeBenchmark({ groundTruths, verdicts }));

  assert.match(markdown, /\| model-a \+ model-b \(pair\) \| 100\.0% \(1\/1\) \| 100\.0% \(1\/1\) \| 100\.0% \(1\/1\) \|/);
});
