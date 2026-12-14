import type { AttemptGameResultInput, AssignmentQuizState } from '../../api/client.ts';
import type { OfflineRepository } from './repository.ts';

type QuizStartResult = { attemptId: string; state: AssignmentQuizState };

function now(): string {
  return new Date().toISOString();
}

function readAttemptGameResults(attempt: Record<string, unknown>): AttemptGameResultInput[] {
  if (!Array.isArray(attempt.gameResults)) return [];
  return attempt.gameResults
    .filter((row): row is Record<string, unknown> => Boolean(row && typeof row === 'object'))
    .map((row) => ({
      topicId: String(row.topic_id ?? row.topicId ?? ''),
      gameId: String(row.game_id ?? row.gameId ?? ''),
      gameOrder: Number(row.game_order ?? row.gameOrder ?? 0),
      score: Number(row.score ?? 0),
      maxScore: Number(row.max_score ?? row.maxScore ?? 0),
      completedAt: typeof (row.completed_at ?? row.completedAt) === 'string'
        ? String(row.completed_at ?? row.completedAt)
        : undefined,
    }));
}

function mergeGameResults(
  savedResults: AttemptGameResultInput[],
  attemptResults: unknown,
): AttemptGameResultInput[] {
  const merged = new Map<string, AttemptGameResultInput>();
  for (const row of savedResults) {
    if (row.gameId) merged.set(row.gameId, row);
  }
  if (Array.isArray(attemptResults)) {
    for (const row of readAttemptGameResults({ gameResults: attemptResults })) {
      if (row.gameId) merged.set(row.gameId, row);
    }
  }
  return Array.from(merged.values()).sort((left, right) => left.gameOrder - right.gameOrder);
}

function stateFromAttempt(
  assignmentId: string,
  lessonId: string,
  attempt: Record<string, unknown>,
  gameResults?: AttemptGameResultInput[],
): AssignmentQuizState {
  const mergedResults = gameResults && gameResults.length > 0
    ? gameResults
    : readAttemptGameResults(attempt);
  return {
    status: attempt.status === 'completed' ? 'completed' : 'in_progress',
    assignmentId,
    lessonId,
    attemptId: String(attempt.id),
    currentGameOrder: typeof attempt.currentGameOrder === 'number' ? attempt.currentGameOrder : typeof attempt.current_game_order === 'number' ? attempt.current_game_order : 0,
    score: typeof attempt.score === 'number' ? attempt.score : 0,
    maxScore: typeof attempt.maxScore === 'number' ? attempt.maxScore : typeof attempt.max_score === 'number' ? attempt.max_score : 0,
    gameResults: mergedResults,
    completedAt: typeof attempt.completedAt === 'string' ? attempt.completedAt : typeof attempt.completed_at === 'string' ? attempt.completed_at : null,
  };
}

async function readGameResults(repository: OfflineRepository, attemptId: string): Promise<AttemptGameResultInput[]> {
  const rows = await repository.readCollection('attemptGameResults');
  return rows
    .filter((row) => String(row.attempt_id ?? row.attemptId ?? '') === attemptId)
    .map((row) => ({
      topicId: String(row.topic_id ?? row.topicId ?? ''),
      gameId: String(row.game_id ?? row.gameId ?? ''),
      gameOrder: Number(row.game_order ?? row.gameOrder ?? 0),
      score: Number(row.score ?? 0),
      maxScore: Number(row.max_score ?? row.maxScore ?? 0),
      completedAt: typeof (row.completed_at ?? row.completedAt) === 'string' ? String(row.completed_at ?? row.completedAt) : undefined,
    }));
}

async function dependenciesForAttempt(repository: OfflineRepository, attemptId: string): Promise<string[]> {
  const operations = await repository.getOutbox();
  return operations.filter((operation) => operation.entityId === attemptId).map((operation) => operation.operationId);
}

export async function startOfflineAssignmentQuiz(
  repository: OfflineRepository,
  studentId: string,
  assignmentId: string,
  lessonId: string,
  idFactory?: () => string,
): Promise<QuizStartResult> {
  const existing = (await repository.readCollection('attempts')).find((attempt) => {
    return (attempt.assignment_id ?? attempt.assignmentId) === assignmentId
      && (attempt.student_id ?? attempt.studentId) === studentId;
  });
  if (existing) {
    const mergedResults = mergeGameResults(
      await readGameResults(repository, String(existing.id)),
      existing.gameResults,
    );
    return {
      attemptId: String(existing.id),
      state: stateFromAttempt(assignmentId, lessonId, existing, mergedResults),
    };
  }
  const attemptId = idFactory?.() ?? crypto.randomUUID();
  const attempt = {
    id: attemptId,
    student_id: studentId,
    assignment_id: assignmentId,
    lesson_id: lessonId,
    status: 'in_progress',
    quiz_mode: true,
    currentGameOrder: 0,
    score: 0,
    maxScore: 0,
    gameResults: [],
    startedAt: now(),
    completedAt: null,
  };
  await repository.applyMutation({
    actorId: studentId,
    type: 'assignmentQuiz.start',
    entityId: attemptId,
    payload: { assignmentId, lessonId, ...attempt },
    dependencies: [],
  });
  return { attemptId, state: stateFromAttempt(assignmentId, lessonId, attempt) };
}

export async function readOfflineAssignmentQuiz(
  repository: OfflineRepository,
  studentId: string,
  assignmentId: string,
  lessonId: string,
): Promise<AssignmentQuizState> {
  const attempt = (await repository.readCollection('attempts')).find((candidate) => {
    return (candidate.assignment_id ?? candidate.assignmentId) === assignmentId
      && (candidate.student_id ?? candidate.studentId) === studentId;
  });
  if (!attempt) {
    return {
      status: 'not_started',
      assignmentId,
      lessonId,
      attemptId: null,
      currentGameOrder: 0,
      score: 0,
      maxScore: 0,
      gameResults: [],
      completedAt: null,
    };
  }
  const mergedResults = mergeGameResults(
    await readGameResults(repository, String(attempt.id)),
    attempt.gameResults,
  );
  return stateFromAttempt(assignmentId, lessonId, attempt, mergedResults);
}

export async function checkpointOfflineAssignmentQuiz(
  repository: OfflineRepository,
  studentId: string,
  input: {
    attemptId: string;
    assignmentId: string;
    lessonId: string;
    score: number;
    gameResult: AttemptGameResultInput;
  },
): Promise<AssignmentQuizState> {
  const current = await repository.readByKey('attempts', input.attemptId);
  if (!current) throw new Error('Start the assignment quiz before saving progress.');
  const currentOrder = typeof current.currentGameOrder === 'number' ? current.currentGameOrder : typeof current.current_game_order === 'number' ? current.current_game_order : 0;
  const savedResults = await readGameResults(repository, input.attemptId);
  const currentResults = mergeGameResults(savedResults, current.gameResults);
  if (input.gameResult.gameOrder < currentOrder) return stateFromAttempt(input.assignmentId, input.lessonId, current, currentResults);
  if (input.gameResult.gameOrder !== currentOrder) throw new Error('Checkpoint is out of order.');
  const nextResults = [
    ...currentResults.filter((row) => row.gameId !== input.gameResult.gameId),
    input.gameResult,
  ].sort((left, right) => left.gameOrder - right.gameOrder);
  const nextMaxScore = nextResults.reduce((sum, row) => sum + row.maxScore, 0);
  const attempt = {
    ...current,
    id: input.attemptId,
    student_id: studentId,
    assignment_id: input.assignmentId,
    lesson_id: input.lessonId,
    status: 'in_progress',
    currentGameOrder: currentOrder + 1,
    score: input.score,
    maxScore: nextMaxScore,
    gameResults: nextResults,
  };
  await repository.applyMutation({
    actorId: studentId,
    type: 'assignmentQuiz.checkpoint',
    entityId: input.attemptId,
    payload: { assignmentId: input.assignmentId, lessonId: input.lessonId, ...attempt, gameResult: input.gameResult },
    dependencies: await dependenciesForAttempt(repository, input.attemptId),
  });
  return stateFromAttempt(input.assignmentId, input.lessonId, attempt, nextResults);
}

export async function completeOfflineAssignmentQuiz(
  repository: OfflineRepository,
  studentId: string,
  input: {
    attemptId: string;
    assignmentId: string;
    lessonId: string;
    score: number;
    maxScore: number;
    durationSeconds?: number;
    gameResults: AttemptGameResultInput[];
  },
): Promise<AssignmentQuizState> {
  const current = await repository.readByKey('attempts', input.attemptId);
  if (!current) throw new Error('Start the assignment quiz before completing it.');
  const currentOrder = typeof current.currentGameOrder === 'number'
    ? current.currentGameOrder
    : typeof current.current_game_order === 'number'
      ? current.current_game_order
      : 0;
  const nextOrder = Math.max(
    currentOrder,
    ...input.gameResults.map((game) => game.gameOrder + 1),
  );
  const completedAt = now();
  const attempt = {
    ...current,
    id: input.attemptId,
    student_id: studentId,
    assignment_id: input.assignmentId,
    lesson_id: input.lessonId,
    status: 'completed',
    currentGameOrder: nextOrder,
    score: input.score,
    maxScore: input.maxScore,
    durationSeconds: input.durationSeconds ?? null,
    gameResults: input.gameResults,
    completedAt,
  };
  await repository.applyMutation({
    actorId: studentId,
    type: 'assignmentQuiz.complete',
    entityId: input.attemptId,
    payload: { assignmentId: input.assignmentId, lessonId: input.lessonId, ...attempt },
    dependencies: await dependenciesForAttempt(repository, input.attemptId),
  });
  return stateFromAttempt(input.assignmentId, input.lessonId, attempt, input.gameResults);
}

export async function submitOfflineAttempt(
  repository: OfflineRepository,
  studentId: string,
  input: {
    lessonId: string;
    classId?: string;
    score: number;
    maxScore: number;
    durationSeconds?: number;
    gameResults?: AttemptGameResultInput[];
  },
  idFactory?: () => string,
) {
  const attemptId = idFactory?.() ?? crypto.randomUUID();
  await repository.applyMutation({
    actorId: studentId,
    type: 'attempt.submit',
    entityId: attemptId,
    payload: { id: attemptId, ...input },
    dependencies: [],
  });
  return { id: attemptId, syncState: 'pending' as const };
}
