import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

test('CLI recursively loads verdict files and writes result plus simulated report', async (t) => {
  const temporary = await mkdtemp(path.join(tmpdir(), 'second-opinion-bench-'));
  t.after(() => rm(temporary, { recursive: true, force: true }));

  const [groundTruths, verdicts] = await Promise.all([
    readFile(new URL('./fixtures/ground-truth.json', import.meta.url), 'utf8').then(JSON.parse),
    readFile(new URL('./fixtures/verdicts.json', import.meta.url), 'utf8').then(JSON.parse),
  ]);
  const corpusDirectory = path.join(temporary, 'corpus');
  const reviewsDirectory = path.join(temporary, 'reviews');
  await mkdir(corpusDirectory, { recursive: true });
  await writeFile(path.join(corpusDirectory, 'ground-truth.json'), `${JSON.stringify(groundTruths)}\n`);
  for (const verdict of verdicts) {
    const reviewerDirectory = path.join(reviewsDirectory, verdict.reviewer);
    await mkdir(reviewerDirectory, { recursive: true });
    await writeFile(
      path.join(reviewerDirectory, `${verdict.fixtureId}.json`),
      `${JSON.stringify(verdict)}\n`,
    );
  }

  const output = path.join(temporary, 'out', 'result.json');
  const report = path.join(temporary, 'out', 'report.md');
  const run = spawnSync(process.execPath, [
    new URL('../src/run-bench.mjs', import.meta.url).pathname,
    '--fixtures', corpusDirectory,
    '--reviews', reviewsDirectory,
    '--output', output,
    '--report', report,
    '--simulated',
  ], { encoding: 'utf8' });

  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /Graded 2 reviewers across 3 fixtures \(3 planted defects\)\./);
  assert.match(run.stdout, /Pair model-a \+ model-b: 100\.0% recall; model-b adds 2 after model-a; model-a adds 1 after model-b\./);
  const result = JSON.parse(await readFile(output, 'utf8'));
  assert.equal(result.pairs[0].totals.recall, 1);
  assert.match(await readFile(report, 'utf8'), /Report — SIMULATED/);
});

test('CLI rejects an empty reviews directory without attempting model calls', async (t) => {
  const temporary = await mkdtemp(path.join(tmpdir(), 'second-opinion-bench-empty-'));
  t.after(() => rm(temporary, { recursive: true, force: true }));
  await mkdir(path.join(temporary, 'reviews'));

  const run = spawnSync(process.execPath, [
    new URL('../src/run-bench.mjs', import.meta.url).pathname,
    '--reviews', path.join(temporary, 'reviews'),
  ], { encoding: 'utf8' });

  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /No verdict JSON files found/);
});
