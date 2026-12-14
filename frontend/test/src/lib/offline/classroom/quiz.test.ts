import { assertEquals } from 'jsr:@std/assert';
import { createMemoryStore } from '../../../../../src/lib/offline/classroom/memoryStore.ts';
import { createOfflineRepository } from '../../../../../src/lib/offline/classroom/repository.ts';
import {
  checkpointOfflineAssignmentQuiz,
  completeOfflineAssignmentQuiz,
  readOfflineAssignmentQuiz,
  startOfflineAssignmentQuiz,
} from '../../../../../src/lib/offline/classroom/quiz.ts';

Deno.test('offline assignment quiz checkpoints persist the next game order', async () => {
  const repository = createOfflineRepository(createMemoryStore());
  await repository.putSnapshot('assignments', [{
    id: 'assignment-1', lesson_id: 'lesson-1', class_id: 'class-1', student_id: 'student-1',
  }]);
  const started = await startOfflineAssignmentQuiz(repository, 'student-1', 'assignment-1', 'lesson-1', () => 'attempt-1');
  await checkpointOfflineAssignmentQuiz(repository, 'student-1', {
    attemptId: started.attemptId,
    assignmentId: 'assignment-1',
    lessonId: 'lesson-1',
    score: 1,
    gameResult: { topicId: 'lesson-1', gameId: 'lesson-1:0', gameOrder: 0, score: 1, maxScore: 3 },
  });

  const attempt = (await repository.readCollection('attempts'))[0];
  assertEquals(attempt.currentGameOrder, 1);
  assertEquals(attempt.status, 'in_progress');
});

Deno.test('resuming and completing an offline quiz preserves all prior game results and consistent maxScore', async () => {
  const repository = createOfflineRepository(createMemoryStore());
  await repository.putSnapshot('assignments', [{
    id: 'assignment-1', lesson_id: 'sequencing', class_id: 'class-1', student_id: 'student-1',
  }]);

  const started = await startOfflineAssignmentQuiz(repository, 'student-1', 'assignment-1', 'sequencing', () => 'attempt-1');
  await checkpointOfflineAssignmentQuiz(repository, 'student-1', {
    attemptId: started.attemptId,
    assignmentId: 'assignment-1',
    lessonId: 'sequencing',
    score: 2,
    gameResult: { topicId: 'sequencing', gameId: 'sequencing:0', gameOrder: 0, score: 2, maxScore: 3 },
  });

  const resumed = await readOfflineAssignmentQuiz(repository, 'student-1', 'assignment-1', 'sequencing');
  assertEquals(resumed.gameResults.length, 1);
  assertEquals(resumed.gameResults[0]?.maxScore, 3);

  const completed = await completeOfflineAssignmentQuiz(repository, 'student-1', {
    attemptId: started.attemptId,
    assignmentId: 'assignment-1',
    lessonId: 'sequencing',
    score: 5,
    maxScore: 6,
    gameResults: [
      ...resumed.gameResults,
      { topicId: 'sequencing', gameId: 'sequencing:1', gameOrder: 1, score: 3, maxScore: 3 },
    ],
  });

  assertEquals(completed.status, 'completed');
  assertEquals(completed.score, 5);
  assertEquals(completed.maxScore, 6);
  assertEquals(completed.currentGameOrder, 2);
  assertEquals(completed.gameResults.length, 2);
});
