import { assertEquals, assertMatch } from "jsr:@std/assert";

const quizRenderedColorGames = [
  "src/components/games/1-colors/ColorMatchingGame.tsx",
  "src/components/games/1-colors/BalloonFindingGame.tsx",
  "src/components/games/1-colors/RainbowColorCatcher.tsx",
  "src/components/games/1-colors/RainbowColorDeluxe.tsx",
  "src/components/games/1-colors/RainbowGalaxyExplorer.tsx",
  "src/components/games/1-colors/ChooseWhichColor.tsx",
];

const allColorGames = [
  ...quizRenderedColorGames,
  "src/components/games/1-colors/MultipleChoice.tsx",
];

async function readSource(relativePath: string) {
  return await Deno.readTextFile(new URL(`../${relativePath}`, import.meta.url));
}

Deno.test("rendered colors quiz games report scored terminal completion", async () => {
  for (const path of quizRenderedColorGames) {
    const source = await readSource(path);

    assertMatch(source, /onComplete\?: \(score\?: number, maxScore\?: number\) => void/);
    assertMatch(source, /onComplete(?:\?\.)?\([^,\n]+, [^)\n]+\)/);
    assertEquals(source.includes("onClick={onComplete}"), false);
    assertMatch(source, /onComplete\(\)/);
  }
});

Deno.test("colors quiz games track wrong interactions in total attempts", async () => {
    const expectations: Record<string, RegExp> = {
      "src/components/games/1-colors/ColorMatchingGame.tsx": /setTotalAttempts\(attempts => attempts \+ 1\)/,
      "src/components/games/1-colors/BalloonFindingGame.tsx": /totalAttemptsRef\.current \+= 1/,
    "src/components/games/1-colors/RainbowColorCatcher.tsx": /attemptsRef\.current \+= 1/,
    "src/components/games/1-colors/RainbowColorDeluxe.tsx": /attemptsRef\.current \+= 1/,
    "src/components/games/1-colors/RainbowGalaxyExplorer.tsx": /attemptsRef\.current \+= 1/,
    "src/components/games/1-colors/ChooseWhichColor.tsx": /setTotalAttempts\(attempts => attempts \+ 1\)/,
    "src/components/games/1-colors/MultipleChoice.tsx": /setTotalAttempts\(attempts => attempts \+ 1\)/,
  };

  for (const [path, expected] of Object.entries(expectations)) {
    const source = await readSource(path);
    assertMatch(source, expected, path);
  }
});

Deno.test("timed-out or exhausted color games still expose scored assigned-quiz completion", async () => {
  const exhaustedSource = await readSource("src/components/games/1-colors/RainbowColorCatcher.tsx");
  const timedOutSource = await readSource("src/components/games/1-colors/RainbowColorDeluxe.tsx");
  const explorationSource = await readSource("src/components/games/1-colors/RainbowGalaxyExplorer.tsx");

  assertMatch(exhaustedSource, /allowSkip === false && onComplete/);
  assertMatch(exhaustedSource, /onComplete\(correctItems, Math\.max\(1, totalItems\)\)/);
  assertMatch(timedOutSource, /onComplete && allowSkip === false/);
  assertMatch(timedOutSource, /onComplete\(correctItems, totalItems\)/);
  assertEquals(explorationSource.includes("onComplete && (allowSkip !== false || isCompleted)"), false);
  assertMatch(explorationSource, /onComplete\(correctItems, totalItems\)/);
});

Deno.test("every colors game exposes the assigned-quiz navigation contract", async () => {
  for (const path of allColorGames) {
    const source = await readSource(path);

    assertMatch(source, /allowSkip\?: boolean/, path);
    assertEquals(source.includes("onClick={onComplete}"), false, path);
  }
});

Deno.test("color gameplay back controls are hidden in assigned quizzes", async () => {
  for (const path of [
    "src/components/games/1-colors/RainbowGalaxyExplorer.tsx",
    "src/components/games/1-colors/RainbowColorDeluxe.tsx",
  ]) {
    const source = await readSource(path);
    assertEquals(source.includes("{allowSkip !== false && ("), true, path);
  }
});

Deno.test("ChooseWhichColor advances after a wrong assigned-quiz answer", async () => {
  const source = await readSource("src/components/games/1-colors/ChooseWhichColor.tsx");

  assertMatch(source, /if \(allowSkip === false\)[\s\S]*advanceQuestion/);
  assertMatch(source, /setInternalIndex\(prev => prev \+ 1\)/);
  assertMatch(source, /allowSkip === false \? 'Next Question' : 'Try Again'/);
});

Deno.test("ColorMatchingGame consumes wrong items in assigned quizzes", async () => {
  const source = await readSource("src/components/games/1-colors/ColorMatchingGame.tsx");

  assertMatch(source, /quizWrong: boolean/);
  assertMatch(source, /allowSkip === false[\s\S]*quizWrong: true/);
  assertMatch(source, /const quizComplete =/);
  assertMatch(source, /onComplete\(correctItems, allowSkip === false \? items\.length : totalItems\)/);
});

Deno.test("ColorMatchingGame applies assigned wrong-item handling to its click path", async () => {
  const source = await readSource("src/components/games/1-colors/ColorMatchingGame.tsx");

  assertMatch(source, /quizWrong: false/);
  assertMatch(source, /const handleMatch[\s\S]*allowSkip === false[\s\S]*quizWrong: true/);
  assertMatch(source, /if \(item\.matched \|\| item\.quizWrong\) return null/);
});

Deno.test("ColorMatchingGame uses click selection instead of native drag and drop", async () => {
  const source = await readSource("src/components/games/1-colors/ColorMatchingGame.tsx");

  assertMatch(source, /onClick=\{\(\) => setSelectedItemId\(isSelected \? null : item\.id\)\}/);
  assertMatch(source, /onClick=\{\(\) => handleMatch\(color\.id\)\}/);
  assertMatch(source, /Click an object, then click the matching color!/);
  assertEquals(source.includes("draggable"), false);
  assertEquals(source.includes("onDragStart"), false);
  assertEquals(source.includes("onDragOver"), false);
  assertEquals(source.includes("onDrop"), false);
});

Deno.test("BalloonFindingGame consumes wrong balloons in assigned quizzes", async () => {
  const source = await readSource("src/components/games/1-colors/BalloonFindingGame.tsx");

  assertMatch(source, /else[\s\S]*setBalloons\(prev => prev\.filter\(b => b\.id !== balloon\.id\)\)[\s\S]*createBalloon\(false\)/);
  assertMatch(source, /allowSkip !== false[\s\S]{0,240}onClick=\{initRound\}/);
});

Deno.test("BalloonFindingGame completes assigned quizzes after ten total selections", async () => {
  const source = await readSource("src/components/games/1-colors/BalloonFindingGame.tsx");

  assertMatch(source, /allowSkip === false[\s\S]*totalAttemptsRef\.current >= 10/);
});

Deno.test("BalloonFindingGame does not generate a target-colored wrong balloon", async () => {
  const source = await readSource("src/components/games/1-colors/BalloonFindingGame.tsx");

  assertMatch(source, /const wrongColors = COLORS\.filter\(color => color\.name !== tColor\.name\)/);
  assertMatch(source, /: wrongColors\[Math\.floor\(Math\.random\(\) \* wrongColors\.length\)\]/);
});

Deno.test("RainbowColorCatcher hides replay after assigned-quiz game over", async () => {
  const source = await readSource("src/components/games/1-colors/RainbowColorCatcher.tsx");

  assertMatch(source, /const canReplay = allowSkip !== false/);
  assertMatch(source, /canReplay[\s\S]*onClick=\{restartGame\}/);
});

Deno.test("RainbowColorCatcher keeps replay available in free play", async () => {
  const source = await readSource("src/components/games/1-colors/RainbowColorCatcher.tsx");

  assertMatch(source, /canReplay && \([\s\S]*Play Again/);
  assertMatch(source, /onClick=\{restartGame\}/);
});

Deno.test("RainbowColorCatcher completes assigned quizzes after ten total selections", async () => {
  const source = await readSource("src/components/games/1-colors/RainbowColorCatcher.tsx");

  assertMatch(source, /allowSkip === false[\s\S]*attemptsRef\.current >= 10/);
});

Deno.test("RainbowColorDeluxe advances after wrong assigned-quiz choices", async () => {
  const source = await readSource("src/components/games/1-colors/RainbowColorDeluxe.tsx");

  assertMatch(source, /if \(allowSkip === false\)[\s\S]*Wrong choice counted[\s\S]*generateBoard\(difficulty\)/);
  assertMatch(source, /const canReplay = allowSkip !== false/);
  assertMatch(source, /canReplay[\s\S]*onClick=\{\(\) => startGame\(difficulty\)\}/);
  assertMatch(source, /canReplay[\s\S]*onClick=\{\(\) => setScreen\('pet'\)\}/);
});

Deno.test("RainbowColorDeluxe completes assigned quizzes after ten total selections", async () => {
  const source = await readSource("src/components/games/1-colors/RainbowColorDeluxe.tsx");

  assertMatch(source, /allowSkip === false[\s\S]*attemptsRef\.current >= 10/);
});

Deno.test("RainbowColorDeluxe preserves free-play retry feedback", async () => {
  const source = await readSource("src/components/games/1-colors/RainbowColorDeluxe.tsx");

  assertMatch(source, /setMessage\("❌ Try Again!"\)/);
  assertMatch(source, /canReplay && \([\s\S]*Play Again/);
});

Deno.test("RainbowGalaxyExplorer advances after wrong assigned-quiz choices", async () => {
  const source = await readSource("src/components/games/1-colors/RainbowGalaxyExplorer.tsx");

  assertMatch(source, /if \(allowSkip === false\)[\s\S]*setLevel[\s\S]*generateAsteroids/);
  assertMatch(source, /const canReplay = allowSkip !== false/);
  assertMatch(source, /canReplay[\s\S]*Play Again/);
});

Deno.test("RainbowGalaxyExplorer preserves free-play retry feedback", async () => {
  const source = await readSource("src/components/games/1-colors/RainbowGalaxyExplorer.tsx");

  assertMatch(source, /setScore\(s => Math\.max\(0, s - 2\)\)/);
  assertMatch(source, /setShake\(true\)/);
  assertMatch(source, /canReplay && \([\s\S]*Play Again/);
});

Deno.test("RainbowGalaxyExplorer uses three quiz levels without changing Free Play", async () => {
  const source = await readSource("src/components/games/1-colors/RainbowGalaxyExplorer.tsx");

  assertMatch(source, /const quizLevelCount = 3/);
  assertMatch(source, /nextLevel < quizLevelCount/);
  assertMatch(source, /setScore\(s => s \+ 1\)/);
  assertMatch(source, /level < GALAXY_COLORS\.length - 1/);
  assertMatch(source, /setScore\(s => s \+ 10\)/);
});

Deno.test("MultipleChoice counts every wrong assigned-quiz item against a fixed maximum", async () => {
  const source = await readSource("src/components/games/1-colors/MultipleChoice.tsx");

  assertMatch(source, /const ASSIGNED_QUESTION_COUNT = 10/);
  assertMatch(source, /colorsData\.slice\(0, ASSIGNED_QUESTION_COUNT\)/);
  assertMatch(source, /const \[wrongItems, setWrongItems\] = useState\(0\)/);
  assertMatch(source, /if \(!opt\.isCorrect\) \{[\s\S]*setWrongItems\(items => items \+ 1\)/);
  assertMatch(source, /allowSkip === false \? questions\.length : Math\.max\(1, totalAttempts\)/);
  assertMatch(source, /You scored \{score\} correct and \{wrongItems\} wrong out of/);
  assertMatch(source, /allowSkip === false \? 'Next Question' : 'Try the next one'/);
  assertMatch(source, /allowSkip === false \? 'Save score & continue' : 'Continue'/);
});

Deno.test("MultipleChoice hides replay after an assigned quiz", async () => {
  const source = await readSource("src/components/games/1-colors/MultipleChoice.tsx");

  assertMatch(source, /const canReplay = allowSkip !== false/);
  assertMatch(source, /canReplay && \([\s\S]*Play Again/);
});
