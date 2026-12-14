export const QUIZ_MODE_MAX_POINTS = 3;

export function normalizeQuizGameResult(
  isQuizMode: boolean,
  score: number,
  maxScore: number,
) {
  if (!isQuizMode) return { score, maxScore };

  return {
    score: Math.min(Math.max(score, 0), QUIZ_MODE_MAX_POINTS),
    maxScore: QUIZ_MODE_MAX_POINTS,
  };
}
