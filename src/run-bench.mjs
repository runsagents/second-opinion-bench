#!/usr/bin/env node

import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { gradeBenchmark } from './grade.mjs';
import { renderMarkdownReport } from './report.mjs';

const DEFAULT_FIXTURES = fileURLToPath(new URL('../fixtures/diffs', import.meta.url));

function usage() {
  return `Usage:
  node src/run-bench.mjs --reviews <directory> [options]

Options:
  --fixtures <path>  Fixture directory or ground-truth JSON file
                     (default: fixtures/diffs)
  --output <file>    Write machine-readable result (default: bench-result.json)
  --report <file>    Write Markdown report (default: bench-report.md)
  --simulated        Label result and report as simulated
  --help             Show this help

This command reads local JSON files only. It never calls a model.`;
}

function parseArguments(argv) {
  const options = {
    fixtures: DEFAULT_FIXTURES,
    output: path.resolve('bench-result.json'),
    report: path.resolve('bench-report.md'),
    simulated: false,
  };
  const valueOptions = new Map([
    ['--reviews', 'reviews'],
    ['--fixtures', 'fixtures'],
    ['--output', 'output'],
    ['--report', 'report'],
  ]);

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--help' || argument === '-h') {
      options.help = true;
      continue;
    }
    if (argument === '--simulated') {
      options.simulated = true;
      continue;
    }
    const key = valueOptions.get(argument);
    if (!key) {
      throw new Error(`Unknown option "${argument}"\n\n${usage()}`);
    }
    const value = argv[index + 1];
    if (!value || value.startsWith('--')) {
      throw new Error(`${argument} requires a value`);
    }
    options[key] = path.resolve(value);
    index += 1;
  }

  if (!options.help && !options.reviews) {
    throw new Error(`--reviews is required\n\n${usage()}`);
  }
  return options;
}

async function jsonFilesRecursively(root) {
  const information = await stat(root);
  if (information.isFile()) {
    return root.endsWith('.json') ? [root] : [];
  }
  if (!information.isDirectory()) {
    return [];
  }

  const entries = await readdir(root, { withFileTypes: true });
  const nested = await Promise.all(entries
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((entry) => {
      const entryPath = path.join(root, entry.name);
      if (entry.isDirectory()) return jsonFilesRecursively(entryPath);
      return entry.isFile() && entry.name.endsWith('.json') ? [entryPath] : [];
    }));
  return nested.flat();
}

async function parseJson(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    throw new Error(`Could not parse JSON file ${file}: ${error.message}`);
  }
}

async function loadGroundTruths(fixturesPath) {
  const information = await stat(fixturesPath);
  let files;
  if (information.isFile()) {
    files = [fixturesPath];
  } else {
    files = (await jsonFilesRecursively(fixturesPath)).filter((file) =>
      path.basename(file) === 'ground-truth.json' || file.endsWith('.ground-truth.json'));
  }
  if (files.length === 0) {
    throw new Error(`No ground-truth JSON files found under ${fixturesPath}`);
  }
  const parsed = await Promise.all(files.map(parseJson));
  return parsed.flatMap((value) => Array.isArray(value) ? value : [value]);
}

async function loadVerdicts(reviewsPath) {
  const files = await jsonFilesRecursively(reviewsPath);
  if (files.length === 0) {
    throw new Error(`No verdict JSON files found under ${reviewsPath}`);
  }
  const parsed = await Promise.all(files.map(parseJson));
  return parsed.flatMap((value) => Array.isArray(value) ? value : [value]);
}

async function writeText(file, contents) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, contents);
}

function percentage(value) {
  return `${(value * 100).toFixed(1)}%`;
}

function plural(count, singular, pluralForm = `${singular}s`) {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

function printSummary(result, options) {
  console.log(`Graded ${result.reviewers.length} reviewers across ${result.corpus.fixtureCount} fixtures (${result.corpus.plantedDefectCount} planted defects).`);
  for (const reviewer of result.reviewers) {
    console.log(`${reviewer.reviewer}: ${percentage(reviewer.totals.recall)} recall (${reviewer.totals.caughtDefectCount}/${reviewer.totals.plantedDefectCount}), ${plural(reviewer.totals.falsePositiveCount, 'false positive')}, coverage ${reviewer.coverage.reviewedFixtureCount}/${reviewer.coverage.totalFixtureCount}.`);
  }
  for (const pair of result.pairs) {
    const [afterFirst, afterSecond] = pair.uplift;
    console.log(`Pair ${pair.reviewers[0]} + ${pair.reviewers[1]}: ${percentage(pair.totals.recall)} recall; ${afterFirst.addedReviewer} adds ${afterFirst.addedDefectCount} after ${afterFirst.baselineReviewer}; ${afterSecond.addedReviewer} adds ${afterSecond.addedDefectCount} after ${afterSecond.baselineReviewer}.`);
  }
  console.log(`Wrote result to ${path.relative(process.cwd(), options.output) || options.output}`);
  console.log(`Wrote report to ${path.relative(process.cwd(), options.report) || options.report}`);
}

export async function run(argv = process.argv.slice(2)) {
  const options = parseArguments(argv);
  if (options.help) {
    console.log(usage());
    return;
  }

  const [groundTruths, verdicts] = await Promise.all([
    loadGroundTruths(options.fixtures),
    loadVerdicts(options.reviews),
  ]);
  const graded = gradeBenchmark({ groundTruths, verdicts });
  const result = options.simulated ? { ...graded, simulated: true } : graded;
  await Promise.all([
    writeText(options.output, `${JSON.stringify(result, null, 2)}\n`),
    writeText(options.report, renderMarkdownReport(result, { simulated: options.simulated })),
  ]);
  printSummary(result, options);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run().catch((error) => {
    console.error(`Error: ${error.message}`);
    process.exitCode = 1;
  });
}
