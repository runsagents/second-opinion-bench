function percent(value) {
  return value === null ? 'n/a' : `${(value * 100).toFixed(1)}%`;
}

function scoreCell(score) {
  return `${percent(score.recall)} (${score.caughtDefectCount}/${score.plantedDefectCount})`;
}

function escapeCell(value) {
  return String(value).replaceAll('|', '\\|').replaceAll('\n', ' ');
}

function pairLabel(reviewers) {
  return reviewers.map(escapeCell).join(' + ');
}

/** Render a benchmark result as a stable Markdown report. */
export function renderMarkdownReport(result, { simulated = false } = {}) {
  const lines = [];
  lines.push(`# Second Opinion Bench Report${simulated ? ' — SIMULATED' : ''}`, '');
  if (simulated) {
    lines.push('> **SIMULATED:** These are simulated verdicts, not measured model performance.', '');
  }
  lines.push(
    `Corpus: ${result.corpus.fixtureCount} fixtures, ${result.corpus.plantedDefectCount} planted defects, ${result.reviewers.length} reviewers.`,
    '',
    '## Reviewer summary',
    '',
    '| Reviewer | Coverage | Recall | False positives |',
    '| --- | ---: | ---: | ---: |',
  );
  for (const reviewer of result.reviewers) {
    lines.push(`| ${escapeCell(reviewer.reviewer)} | ${reviewer.coverage.reviewedFixtureCount}/${reviewer.coverage.totalFixtureCount} | ${scoreCell(reviewer.totals)} | ${reviewer.totals.falsePositiveCount} |`);
  }

  lines.push('', '## Defect-class matrix', '');
  lines.push(`| Reviewer or pair | ${result.corpus.defectClasses.map(escapeCell).join(' | ')} |`);
  lines.push(`| --- | ${result.corpus.defectClasses.map(() => '---:').join(' | ')} |`);
  for (const reviewer of result.reviewers) {
    const cells = result.corpus.defectClasses.map((defectClass) => scoreCell(reviewer.byClass[defectClass]));
    lines.push(`| ${escapeCell(reviewer.reviewer)} | ${cells.join(' | ')} |`);
  }
  for (const pair of result.pairs) {
    const cells = result.corpus.defectClasses.map((defectClass) => scoreCell(pair.byClass[defectClass]));
    lines.push(`| ${pairLabel(pair.reviewers)} (pair) | ${cells.join(' | ')} |`);
  }

  lines.push('', '## Reviewer-pair uplift', '');
  if (result.pairs.length === 0) {
    lines.push('_At least two reviewers are required for pair scoring._');
  } else {
    lines.push(
      '| Pair | Pair recall | False positives (union) | Added after first | Added after second |',
      '| --- | ---: | ---: | ---: | ---: |',
    );
    for (const pair of result.pairs) {
      const [afterFirst, afterSecond] = pair.uplift;
      lines.push(`| ${pairLabel(pair.reviewers)} | ${scoreCell(pair.totals)} | ${pair.totals.falsePositiveCount} | +${afterFirst.addedDefectCount} (${percent(afterFirst.recallPointGain)}) | +${afterSecond.addedDefectCount} (${percent(afterSecond.recallPointGain)}) |`);
    }
    lines.push('', '_“Added after first” is the second reviewer’s defects that the first missed; “added after second” is the reverse._');
  }

  const incomplete = result.reviewers.filter(({ coverage }) => coverage.missingFixtureIds.length > 0);
  if (incomplete.length > 0) {
    lines.push('', '## Coverage warnings', '');
    for (const reviewer of incomplete) {
      lines.push(`- ${escapeCell(reviewer.reviewer)} is missing: ${reviewer.coverage.missingFixtureIds.map(escapeCell).join(', ')}`);
    }
  }

  lines.push('');
  return lines.join('\n');
}
