import { assertEquals } from "jsr:@std/assert";
import { normalizeQuizGameResult, QUIZ_MODE_MAX_POINTS } from "../../../../src/lib/games/quiz-scoring.ts";

Deno.test("quiz mode maps every game onto a three-point rubric", () => {
  assertEquals(QUIZ_MODE_MAX_POINTS, 3);
  assertEquals(normalizeQuizGameResult(true, 10, 10), { score: 3, maxScore: 3 });
  assertEquals(normalizeQuizGameResult(true, 4, 10), { score: 1, maxScore: 3 });
  assertEquals(normalizeQuizGameResult(true, 5, 10), { score: 2, maxScore: 3 });
  assertEquals(normalizeQuizGameResult(true, -1, 10), { score: 0, maxScore: 3 });
  assertEquals(normalizeQuizGameResult(true, 12, 10), { score: 3, maxScore: 3 });
});

Deno.test("free play keeps the game-provided result unchanged", () => {
  assertEquals(normalizeQuizGameResult(false, 10, 10), { score: 10, maxScore: 10 });
});
