export const DEFECT_CLASSES = [
  'logic-error',
  'missing-edge-case',
  'security-slip',
  'money-rounding-bug',
  'concurrency-hazard',
  'silent-behavior-change',
];

function assertNonEmptyString(value, label) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new TypeError(`${label} must be a non-empty string`);
  }
}

function recall(caught, planted) {
  return planted === 0 ? null : caught / planted;
}

function sorted(values) {
  return [...values].sort((a, b) => a.localeCompare(b));
}

function claimKey(fixtureId, defectId) {
  return `${fixtureId}\u0000${defectId}`;
}

function normalizeInputs({ groundTruths, verdicts }) {
  if (!Array.isArray(groundTruths) || groundTruths.length === 0) {
    throw new TypeError('groundTruths must be a non-empty array');
  }
  if (!Array.isArray(verdicts) || verdicts.length === 0) {
    throw new TypeError('verdicts must be a non-empty array');
  }

  const fixtures = new Map();
  const defectByClaim = new Map();
  const globalDefectIds = new Set();

  for (const truth of groundTruths) {
    assertNonEmptyString(truth?.fixtureId, 'groundTruth.fixtureId');
    if (fixtures.has(truth.fixtureId)) {
      throw new Error(`Duplicate ground truth for fixture "${truth.fixtureId}"`);
    }
    if (!Array.isArray(truth.defects) || truth.defects.length === 0) {
      throw new TypeError(`Ground truth "${truth.fixtureId}" must contain at least one defect`);
    }

    const fixtureDefects = [];
    for (const defect of truth.defects) {
      assertNonEmptyString(defect?.id, `defect id in "${truth.fixtureId}"`);
      assertNonEmptyString(defect?.class, `defect class for "${defect.id}"`);
      if (!DEFECT_CLASSES.includes(defect.class)) {
        throw new Error(`Unknown defect class "${defect.class}" for "${defect.id}"`);
      }
      if (globalDefectIds.has(defect.id)) {
        throw new Error(`Duplicate planted defect id "${defect.id}"`);
      }
      globalDefectIds.add(defect.id);
      const normalized = { ...defect, fixtureId: truth.fixtureId };
      fixtureDefects.push(normalized);
      defectByClaim.set(claimKey(truth.fixtureId, defect.id), normalized);
    }
    fixtures.set(truth.fixtureId, fixtureDefects);
  }

  const verdictByReviewer = new Map();
  const seenVerdicts = new Set();
  for (const verdict of verdicts) {
    assertNonEmptyString(verdict?.reviewer, 'verdict.reviewer');
    assertNonEmptyString(verdict?.fixtureId, 'verdict.fixtureId');
    if (!fixtures.has(verdict.fixtureId)) {
      throw new Error(`Verdict references unknown fixture "${verdict.fixtureId}"`);
    }
    if (!Array.isArray(verdict.foundDefects)) {
      throw new TypeError(`Verdict for "${verdict.fixtureId}" must have a foundDefects array`);
    }

    const verdictKey = claimKey(verdict.reviewer, verdict.fixtureId);
    if (seenVerdicts.has(verdictKey)) {
      throw new Error(`Duplicate verdict for reviewer "${verdict.reviewer}" and fixture "${verdict.fixtureId}"`);
    }
    seenVerdicts.add(verdictKey);

    const claims = new Map();
    for (const defect of verdict.foundDefects) {
      assertNonEmptyString(defect?.id, `found defect id in "${verdict.fixtureId}"`);
      claims.set(claimKey(verdict.fixtureId, defect.id), defect.id);
    }
    if (!verdictByReviewer.has(verdict.reviewer)) {
      verdictByReviewer.set(verdict.reviewer, new Map());
    }
    verdictByReviewer.get(verdict.reviewer).set(verdict.fixtureId, claims);
  }

  return { fixtures, defectByClaim, verdictByReviewer };
}

function classScores(defects, caughtIds, defectClasses) {
  return Object.fromEntries(defectClasses.map((defectClass) => {
    const planted = defects.filter((defect) => defect.class === defectClass);
    const caught = planted.filter((defect) => caughtIds.has(defect.id));
    return [defectClass, {
      plantedDefectCount: planted.length,
      caughtDefectCount: caught.length,
      recall: recall(caught.length, planted.length),
    }];
  }));
}

function reviewerScore(reviewer, verdictMap, fixtureIds, defects, defectByClaim, defectClasses) {
  const caughtIds = new Set();
  const falsePositiveMap = new Map();

  for (const [fixtureId, claims] of verdictMap) {
    for (const [key, id] of claims) {
      const planted = defectByClaim.get(key);
      if (planted) {
        caughtIds.add(planted.id);
      } else {
        falsePositiveMap.set(key, { fixtureId, id });
      }
    }
  }

  const allDefectIds = defects.map(({ id }) => id);
  const caughtDefectIds = sorted(caughtIds);
  const missedDefectIds = sorted(allDefectIds.filter((id) => !caughtIds.has(id)));
  const reviewedFixtureIds = new Set(verdictMap.keys());
  const missingFixtureIds = fixtureIds.filter((id) => !reviewedFixtureIds.has(id));
  const falsePositives = [...falsePositiveMap.values()].sort((a, b) =>
    a.fixtureId.localeCompare(b.fixtureId) || a.id.localeCompare(b.id));

  return {
    reviewer,
    coverage: {
      reviewedFixtureCount: reviewedFixtureIds.size,
      totalFixtureCount: fixtureIds.length,
      missingFixtureIds,
    },
    totals: {
      plantedDefectCount: defects.length,
      caughtDefectCount: caughtDefectIds.length,
      missedDefectCount: missedDefectIds.length,
      falsePositiveCount: falsePositives.length,
      recall: recall(caughtDefectIds.length, defects.length),
    },
    byClass: classScores(defects, caughtIds, defectClasses),
    caughtDefectIds,
    missedDefectIds,
    falsePositives,
  };
}

function pairScore(first, second, defects, defectClasses) {
  const firstCaught = new Set(first.caughtDefectIds);
  const secondCaught = new Set(second.caughtDefectIds);
  const pairCaught = new Set([...firstCaught, ...secondCaught]);
  const pairCaughtIds = sorted(pairCaught);
  const missedDefectIds = sorted(defects.map(({ id }) => id).filter((id) => !pairCaught.has(id)));
  const overlapDefectIds = sorted([...firstCaught].filter((id) => secondCaught.has(id)));
  const falsePositiveMap = new Map();

  for (const falsePositive of [...first.falsePositives, ...second.falsePositives]) {
    falsePositiveMap.set(claimKey(falsePositive.fixtureId, falsePositive.id), falsePositive);
  }

  const makeUplift = (baseline, added) => {
    const baselineCaught = new Set(baseline.caughtDefectIds);
    const addedDefectIds = sorted(added.caughtDefectIds.filter((id) => !baselineCaught.has(id)));
    return {
      baselineReviewer: baseline.reviewer,
      addedReviewer: added.reviewer,
      addedDefectIds,
      addedDefectCount: addedDefectIds.length,
      recallPointGain: addedDefectIds.length / defects.length,
    };
  };

  return {
    reviewers: [first.reviewer, second.reviewer],
    totals: {
      plantedDefectCount: defects.length,
      caughtDefectCount: pairCaughtIds.length,
      missedDefectCount: missedDefectIds.length,
      falsePositiveCount: falsePositiveMap.size,
      recall: recall(pairCaughtIds.length, defects.length),
    },
    byClass: classScores(defects, pairCaught, defectClasses),
    caughtDefectIds: pairCaughtIds,
    missedDefectIds,
    overlapDefectIds,
    uplift: [makeUplift(first, second), makeUplift(second, first)],
  };
}

/** Grade submitted reviewer verdicts against planted defect IDs. */
export function gradeBenchmark(inputs) {
  const { fixtures, defectByClaim, verdictByReviewer } = normalizeInputs(inputs);
  const fixtureIds = sorted(fixtures.keys());
  const defects = fixtureIds.flatMap((id) => fixtures.get(id));
  const presentClasses = new Set(defects.map((defect) => defect.class));
  const defectClasses = DEFECT_CLASSES.filter((defectClass) => presentClasses.has(defectClass));
  const reviewers = sorted(verdictByReviewer.keys()).map((reviewer) =>
    reviewerScore(
      reviewer,
      verdictByReviewer.get(reviewer),
      fixtureIds,
      defects,
      defectByClaim,
      defectClasses,
    ));
  const pairs = [];

  for (let first = 0; first < reviewers.length; first += 1) {
    for (let second = first + 1; second < reviewers.length; second += 1) {
      pairs.push(pairScore(reviewers[first], reviewers[second], defects, defectClasses));
    }
  }

  return {
    schemaVersion: '1.0.0',
    corpus: {
      fixtureCount: fixtureIds.length,
      plantedDefectCount: defects.length,
      defectClasses,
    },
    reviewers,
    pairs,
  };
}
