import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';

import { DEFECT_CLASSES } from '../src/grade.mjs';

const corpusUrl = new URL('../fixtures/diffs/', import.meta.url);

test('ships a balanced 12-fixture synthetic corpus with one planted defect per diff', async () => {
  const directories = (await readdir(corpusUrl, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  assert.equal(directories.length, 12);

  const truths = [];
  for (const directory of directories) {
    const base = new URL(`${directory}/`, corpusUrl);
    const [diff, truth] = await Promise.all([
      readFile(new URL('change.diff', base), 'utf8'),
      readFile(new URL('ground-truth.json', base), 'utf8').then(JSON.parse),
    ]);
    assert.match(diff, /^diff --git /);
    assert.equal(truth.fixtureId, directory);
    assert.equal(truth.synthetic, true);
    assert.equal(truth.defects.length, 1);
    truths.push(truth);
  }

  const counts = Object.fromEntries(DEFECT_CLASSES.map((defectClass) => [defectClass, 0]));
  const ids = new Set();
  for (const truth of truths) {
    const [defect] = truth.defects;
    counts[defect.class] += 1;
    assert.equal(ids.has(defect.id), false, `duplicate defect ID: ${defect.id}`);
    ids.add(defect.id);
  }
  assert.deepEqual(counts, Object.fromEntries(DEFECT_CLASSES.map((defectClass) => [defectClass, 2])));
});

test('schemas are valid JSON and simulated inputs are complete and explicitly labeled', async () => {
  await Promise.all([
    readFile(new URL('../schemas/verdict.schema.json', import.meta.url), 'utf8').then(JSON.parse),
    readFile(new URL('../schemas/bench-result.schema.json', import.meta.url), 'utf8').then(JSON.parse),
  ]);

  const reviewRoot = new URL('../examples/reviews/', import.meta.url);
  const reviewers = (await readdir(reviewRoot, { withFileTypes: true })).filter((entry) => entry.isDirectory());
  assert.equal(reviewers.length, 2);
  for (const reviewer of reviewers) {
    const files = (await readdir(new URL(`${reviewer.name}/`, reviewRoot))).filter((name) => name.endsWith('.json'));
    assert.equal(files.length, 12);
    for (const file of files) {
      const verdict = JSON.parse(await readFile(new URL(`${reviewer.name}/${file}`, reviewRoot), 'utf8'));
      assert.equal(verdict.simulated, true);
      assert.equal(verdict.reviewer, reviewer.name);
    }
  }
});
