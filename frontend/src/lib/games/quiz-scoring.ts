export const QUIZ_MODE_MAX_POINTS = 3;

export function normalizeQuizGameResult(
  isQuizMode: boolean,
  score: number,
  maxScore: number,
) {
  if (!isQuizMode) return { score, maxScore };

  const boundedMaxScore = Math.max(maxScore, 0);
  const boundedScore = Math.min(Math.max(score, 0), boundedMaxScore);

  return {
    score: boundedMaxScore > 0
      ? Math.round((boundedScore / boundedMaxScore) * QUIZ_MODE_MAX_POINTS)
      : 0,
    maxScore: QUIZ_MODE_MAX_POINTS,
  };
}
