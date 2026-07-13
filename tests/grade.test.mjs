import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { gradeBenchmark } from '../src/grade.mjs';

async function knownInputs() {
  const [groundTruths, verdicts] = await Promise.all([
    readFile(new URL('./fixtures/ground-truth.json', import.meta.url), 'utf8').then(JSON.parse),
    readFile(new URL('./fixtures/verdicts.json', import.meta.url), 'utf8').then(JSON.parse),
  ]);
  return { groundTruths, verdicts };
}

test('grades reviewer recall per class and counts false positives from known verdict files', async () => {
  const result = gradeBenchmark(await knownInputs());
  const modelA = result.reviewers.find(({ reviewer }) => reviewer === 'model-a');

  assert.deepEqual(modelA.totals, {
    plantedDefectCount: 3,
    caughtDefectCount: 1,
    missedDefectCount: 2,
    falsePositiveCount: 1,
    recall: 1 / 3,
  });
  assert.deepEqual(modelA.byClass['logic-error'], {
    plantedDefectCount: 1,
    caughtDefectCount: 1,
    recall: 1,
  });
  assert.deepEqual(modelA.byClass['missing-edge-case'], {
    plantedDefectCount: 1,
    caughtDefectCount: 0,
    recall: 0,
  });
  assert.deepEqual(modelA.falsePositives, [
    { fixtureId: 'logic-boundary', id: 'logic-boundary/style-only' },
  ]);
});

test('grades a pair as a union and records uplift in both directions', async () => {
  const result = gradeBenchmark(await knownInputs());
  const pair = result.pairs[0];

  assert.deepEqual(pair.reviewers, ['model-a', 'model-b']);
  assert.equal(pair.totals.caughtDefectCount, 3);
  assert.equal(pair.totals.recall, 1);
  assert.equal(pair.totals.falsePositiveCount, 2);
  assert.deepEqual(pair.overlapDefectIds, []);
  assert.deepEqual(pair.uplift, [
    {
      baselineReviewer: 'model-a',
      addedReviewer: 'model-b',
      addedDefectIds: ['empty-input/reduce-without-seed', 'money-rounding/per-line-rounding'],
      addedDefectCount: 2,
      recallPointGain: 2 / 3,
    },
    {
      baselineReviewer: 'model-b',
      addedReviewer: 'model-a',
      addedDefectIds: ['logic-boundary/wrong-comparator'],
      addedDefectCount: 1,
      recallPointGain: 1 / 3,
    },
  ]);
});

test('reports missing fixture coverage instead of silently treating it as complete review', async () => {
  const { groundTruths, verdicts } = await knownInputs();
  const result = gradeBenchmark({ groundTruths, verdicts: verdicts.slice(0, 1) });

  assert.deepEqual(result.reviewers[0].coverage, {
    reviewedFixtureCount: 1,
    totalFixtureCount: 3,
    missingFixtureIds: ['empty-input', 'money-rounding'],
  });
});

test('rejects duplicate reviewer verdicts for the same fixture', async () => {
  const { groundTruths, verdicts } = await knownInputs();
  const duplicate = structuredClone(verdicts[0]);

  assert.throws(
    () => gradeBenchmark({ groundTruths, verdicts: [...verdicts, duplicate] }),
    /Duplicate verdict for reviewer "model-a" and fixture "logic-boundary"/,
  );
});
