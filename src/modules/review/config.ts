export const DAY_MS = 86_400_000;

/** Product defaults; all intervals are elapsed UTC days, not calendar days. */
export const REVIEW_CONFIG = Object.freeze({
  minMastery: 30,
  minEvidence: 2,
  initialIntervalDays: 1,
  minIntervalDays: 0.25,
  maxIntervalDays: 60,
  highConfidence: 0.7,
  evidenceForFullConfidence: 10,
  strongMastery: 80,
  growthMultiplier: 2,
  failureReduction: 0.5,
  dueSoonFraction: 0.25,
  overdueDays: 1,
  relearningFailures: 2,
  trendWindow: 6,
  assistanceReduction: 0.5,
  lowConfidenceGrowth: 1.5,
  decayPointsPerInterval: 6,
  maxDecayPoints: 30,
  relearningConfidenceFactor: 0.5,
  recentlyStrengthenedDays: 7,
  minLearningBetweenReviews: 2,
  priority: { due: 40, overdue: 60, relearning: 80, confusion: 10, declining: 5, maxAge: 10 },
});
