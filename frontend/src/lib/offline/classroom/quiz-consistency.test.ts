import { describe, expect, it } from 'vitest';
import { createMemoryStore } from './memoryStore';
import { createOfflineRepository } from './repository';
import {
  checkpointOfflineAssignmentQuiz,
  completeOfflineAssignmentQuiz,
  readOfflineAssignmentQuiz,
  startOfflineAssignmentQuiz,
} from './quiz';
import { readOfflineAssignments, readOfflineRoster } from './queries';
import { buildOfflineTeacherClassReport } from './reports';
import { buildTeacherAssignedQuizzes } from '@features/teacher/model/assignments';
import { buildTeacherAssignedQuizPdfModel } from '@/lib/teacher/assigned-quizzes-pdf';
import type { AssignmentForTeacher } from '@/lib/api/client';

describe('offline quiz scoring, resume, and teacher reporting', () => {
  it('preserves prior game results when resuming offline even with bootstrapped server results', async () => {
    const repository = createOfflineRepository(createMemoryStore());
    await repository.putSnapshot('assignments', [
      { id: 'assign-1', class_id: 'class-1', lesson_id: 'sequencing', name: 'Pilot Test', created_at: '2026-12-08T00:00:00.000Z' },
    ]);
    await repository.putSnapshot('attempts', [
      {
        id: 'attempt-1',
        student_id: 'student-1',
        assignment_id: 'assign-1',
        class_id: 'class-1',
        lesson_id: 'sequencing',
        status: 'in_progress',
        current_game_order: 1,
        score: 3,
        max_score: 0,
      },
    ]);
    await repository.putSnapshot('attemptGameResults', [
      {
        id: 'gr-0',
        attempt_id: 'attempt-1',
        student_id: 'student-1',
        topic_id: 'sequencing',
        game_id: 'sequencing:0',
        game_order: 0,
        score: 3,
        max_score: 3,
        completed_at: '2026-12-08T01:00:00.000Z',
      },
    ]);

    await checkpointOfflineAssignmentQuiz(repository, 'student-1', {
      attemptId: 'attempt-1',
      assignmentId: 'assign-1',
      lessonId: 'sequencing',
      score: 5,
      gameResult: { topicId: 'sequencing', gameId: 'sequencing:1', gameOrder: 1, score: 2, maxScore: 3 },
    });

    const resumed = await readOfflineAssignmentQuiz(repository, 'student-1', 'assign-1', 'sequencing');
    expect(resumed.currentGameOrder).toBe(2);
    expect(resumed.score).toBe(5);
    expect(resumed.gameResults.map((row) => row.gameId)).toEqual(['sequencing:0', 'sequencing:1']);

    await checkpointOfflineAssignmentQuiz(repository, 'student-1', {
      attemptId: 'attempt-1',
      assignmentId: 'assign-1',
      lessonId: 'sequencing',
      score: 8,
      gameResult: { topicId: 'sequencing', gameId: 'sequencing:2', gameOrder: 2, score: 3, maxScore: 3 },
    });

    const resumedAgain = await readOfflineAssignmentQuiz(repository, 'student-1', 'assign-1', 'sequencing');
    expect(resumedAgain.gameResults.map((row) => row.gameId)).toEqual([
      'sequencing:0',
      'sequencing:1',
      'sequencing:2',
    ]);
  });

  it('exposes consistent offline student quiz scores to teacher views, PDF export, and class reports', async () => {
    const repository = createOfflineRepository(createMemoryStore());
    await repository.putSnapshot('classrooms', [
      { id: 'class-1', name: 'Section A', join_code: 'SECA', created_at: '2026-12-01T00:00:00.000Z' },
    ]);
    await repository.putSnapshot('classStudents', [
      {
        id: 'student-1',
        class_id: 'class-1',
        student_id: 'student-1',
        joined_at: '2026-12-01T01:00:00.000Z',
        profiles: { id: 'student-1', full_name: 'Ana Student', first_name: 'Ana', last_name: 'Student' },
      },
      {
        id: 'student-2',
        class_id: 'class-1',
        student_id: 'student-2',
        joined_at: '2026-12-01T02:00:00.000Z',
        profiles: { id: 'student-2', full_name: 'Ben Student', first_name: 'Ben', last_name: 'Student' },
      },
    ]);
    await repository.putSnapshot('assignments', [
      { id: 'assign-1', class_id: 'class-1', lesson_id: 'sequencing', name: 'Pilot Test', created_at: '2026-12-08T00:00:00.000Z' },
    ]);

    for (const [studentId, score1, score2] of [['student-1', 3, 2], ['student-2', 1, 3]] as const) {
      const started = await startOfflineAssignmentQuiz(repository, studentId, 'assign-1', 'sequencing', () => `attempt-${studentId}`);
      await checkpointOfflineAssignmentQuiz(repository, studentId, {
        attemptId: started.attemptId,
        assignmentId: 'assign-1',
        lessonId: 'sequencing',
        score: score1,
        gameResult: { topicId: 'sequencing', gameId: 'sequencing:0', gameOrder: 0, score: score1, maxScore: 3 },
      });
      const resumed = await readOfflineAssignmentQuiz(repository, studentId, 'assign-1', 'sequencing');
      await completeOfflineAssignmentQuiz(repository, studentId, {
        attemptId: started.attemptId,
        assignmentId: 'assign-1',
        lessonId: 'sequencing',
        score: score1 + score2,
        maxScore: 6,
        gameResults: [
          ...resumed.gameResults,
          { topicId: 'sequencing', gameId: 'sequencing:6', gameOrder: 6, score: score2, maxScore: 3 },
        ],
      });
    }

    const student1Assignments = await readOfflineAssignments(repository, 'student-1');
    expect(student1Assignments[0]).toMatchObject({
      status: 'completed',
      currentGameOrder: 7,
      score: 5,
      maxScore: 6,
      completed: true,
    });

    const teacherAssignments = (await readOfflineAssignments(repository, 'class-1', null)) as AssignmentForTeacher[];
    const roster = await readOfflineRoster(repository, 'class-1');
    const quizzes = buildTeacherAssignedQuizzes(teacherAssignments, roster.students);
    const pdf = buildTeacherAssignedQuizPdfModel(quizzes[0], '2026-12-14T00:00:00.000Z');

    expect(pdf.summaryRows).toEqual([
      ['Student', 'Ana', '5 / 6 (83%)', 'Completed'],
      ['Student', 'Ben', '4 / 6 (67%)', 'Completed'],
    ]);

    const report = buildOfflineTeacherClassReport(
      await repository.readCollection('classrooms'),
      await repository.readCollection('classStudents'),
      await repository.readCollection('attemptGameResults'),
      'class-1',
      'all',
      await repository.readCollection('attempts'),
    );
    expect(report.hasData).toBe(true);
    expect(report.studentRows.map((row) => row.averageScorePct)).toEqual([83, 67]);
  });
});
