import type {
  AssignmentForStudent,
  AssignmentForTeacher,
  AssignmentQuizStatus,
  TeacherAssignmentScore,
  TeacherAssignmentStudentScore,
  TeacherClassStudent,
  TeacherClassSummary,
  TeacherClassesListResponse,
  TeacherGameScore,
} from '../../api/client.ts';
import type { OfflineRepository } from './repository.ts';

export type OfflineProfile = { id: string } | null;

export function isClassroomDataReady(input: {
  isLoading: boolean;
  user: unknown;
  offlineProfile: OfflineProfile;
}): boolean {
  return !input.isLoading && Boolean(input.user || input.offlineProfile);
}

export function buildOfflinePage<T>(items: T[]) {
  return {
    items,
    page: { nextCursor: null, hasMore: false },
  };
}

export async function hasOfflineClassroom(repository: OfflineRepository, classId?: string): Promise<boolean> {
  const classrooms = await repository.readCollection('classrooms');
  return classId === undefined
    ? classrooms.length > 0
    : classrooms.some((classroom) => String(classroom.id) === classId);
}

export async function hasOfflineAssignment(repository: OfflineRepository, assignmentId: string): Promise<boolean> {
  const assignments = await repository.readCollection('assignments');
  return assignments.some((assignment) => String(assignment.id) === assignmentId);
}

export async function readOfflineTeacherClasses(repository: OfflineRepository) {
  const [classrooms, students] = await Promise.all([
    repository.readCollection('classrooms'),
    repository.readCollection('classStudents'),
  ]);
  return classrooms.map((classroom) => ({
    id: String(classroom.id),
    name: String(classroom.name ?? 'Classroom'),
    createdAt: String(classroom.created_at ?? classroom.createdAt ?? ''),
    archivedAt: typeof classroom.archived_at === 'string' ? classroom.archived_at : null,
    studentCount: students.filter((student) => String(student.class_id ?? student.classId ?? '') === String(classroom.id)).length,
  }));
}

export function mergePendingTeacherClasses(
  cached: TeacherClassSummary[],
  remote: TeacherClassesListResponse,
  pendingIds: ReadonlySet<string>,
): TeacherClassesListResponse {
  const cachedById = new Map(cached.map((classroom) => [classroom.id, classroom]));
  const remoteClasses = [...remote.classes, ...remote.archivedClasses];
  const merged = remoteClasses.map((classroom) => pendingIds.has(classroom.id) && cachedById.has(classroom.id)
    ? cachedById.get(classroom.id)!
    : classroom);
  const remoteIds = new Set(remoteClasses.map((classroom) => classroom.id));
  for (const classroom of cached) {
    if (pendingIds.has(classroom.id) && !remoteIds.has(classroom.id)) merged.push(classroom);
  }
  return {
    classes: merged.filter((classroom) => classroom.archivedAt === null),
    archivedClasses: merged.filter((classroom) => classroom.archivedAt !== null),
  };
}

export async function readPendingClassMutationIds(repository: OfflineRepository): Promise<string[]> {
  const operations = await repository.getOutbox();
  return operations
    .filter((operation) => operation.type === 'class.create' || operation.type === 'class.rename')
    .map((operation) => operation.entityId);
}

export async function hasPendingClassMutations(repository: OfflineRepository): Promise<boolean> {
  return (await readPendingClassMutationIds(repository)).length > 0;
}

function resolveStudentMembership(students: Record<string, unknown>[], studentId: string) {
  return students
    .filter((row) => String(row.student_id ?? row.studentId ?? row.id ?? '') === studentId)
    .sort((left, right) => {
      const leftJoined = String(left.joined_at ?? left.joinedAt ?? '');
      const rightJoined = String(right.joined_at ?? right.joinedAt ?? '');
      return rightJoined.localeCompare(leftJoined);
    })[0] ?? null;
}

function resolveTeacherName(
  classroom: Record<string, unknown>,
  profiles: Record<string, unknown>[],
): string {
  const direct = classroom.teacher_name ?? classroom.teacherName;
  if (typeof direct === 'string' && direct.trim()) return direct;
  const teacherId = String(classroom.teacher_id ?? classroom.teacherId ?? '');
  const teacherProfile = (teacherId
    ? profiles.find((profile) => String(profile.id ?? '') === teacherId)
    : undefined)
    ?? profiles.find((profile) => profile.role === 'teacher');
  const fullName = teacherProfile?.full_name ?? teacherProfile?.fullName;
  return typeof fullName === 'string' && fullName.trim() ? fullName : 'Teacher';
}

export async function readOfflineClassroom(
  repository: OfflineRepository,
  role: 'teacher' | 'student',
  classId?: string,
  studentId?: string,
) {
  const [classrooms, students, profiles] = await Promise.all([
    repository.readCollection('classrooms'),
    repository.readCollection('classStudents'),
    role === 'student' ? repository.readCollection('profiles') : Promise.resolve([]),
  ]);
  const membership = role === 'student' && studentId
    ? resolveStudentMembership(students, studentId)
    : null;
  const membershipClassId = membership ? String(membership.class_id ?? membership.classId ?? '') : '';
  const classroom = role === 'teacher'
    ? (classId ? classrooms.find((row) => String(row.id) === classId) : classrooms.length === 1 ? classrooms[0] : undefined) ?? null
    : studentId
      ? (membership
        ? (membershipClassId
          ? classrooms.find((row) => String(row.id) === membershipClassId)
          : classrooms.length === 1 ? classrooms[0] : undefined)
        : students.length === 0 && classrooms.length === 1 ? classrooms[0] : undefined) ?? null
      : (classId ? classrooms.find((row) => String(row.id) === classId) : classrooms[0]) ?? null;
  if (!classroom) return null;
  if (role === 'teacher') {
    const studentClassIds = new Set(students.map((row) => String(row.class_id ?? row.classId ?? '')).filter(Boolean));
    const classStudentCount = studentClassIds.size === 0 && classrooms.length === 1
      ? students.length
      : students.filter((row) => String(row.class_id ?? row.classId ?? '') === String(classroom.id)).length;
    return {
      id: String(classroom.id),
      name: String(classroom.name ?? 'Classroom'),
      createdAt: String(classroom.created_at ?? classroom.createdAt ?? ''),
      archivedAt: typeof classroom.archived_at === 'string' ? classroom.archived_at : null,
      studentCount: classStudentCount,
    };
  }
  return {
    id: String(classroom.id),
    teacherName: resolveTeacherName(classroom, profiles),
    joinedAt: String(membership?.joined_at ?? membership?.joinedAt ?? classroom.joined_at ?? classroom.joinedAt ?? ''),
  };
}

function numberValue(row: Record<string, unknown> | undefined, snake: string, camel: string, fallback = 0): number {
  if (!row) return fallback;
  const value = row[snake] ?? row[camel];
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function readAttemptGameScores(
  attempt: Record<string, unknown>,
  storedGameResults: Record<string, unknown>[],
): TeacherGameScore[] {
  const attemptId = stringValue(attempt, 'id', 'id');
  const fallbackCompletedAt = stringValue(attempt, 'completed_at', 'completedAt')
    || stringValue(attempt, 'updated_at', 'updatedAt');
  const merged = new Map<string, TeacherGameScore>();

  for (const row of storedGameResults) {
    if (stringValue(row, 'attempt_id', 'attemptId') !== attemptId) continue;
    const gameId = stringValue(row, 'game_id', 'gameId');
    if (!gameId) continue;
    const score = numberValue(row, 'score', 'score');
    const maxScore = numberValue(row, 'max_score', 'maxScore');
    merged.set(gameId, {
      gameId,
      score,
      maxScore,
      scorePct: maxScore > 0 ? Math.round((score / maxScore) * 100) : numberValue(row, 'score_pct', 'scorePct'),
      completedAt: stringValue(row, 'completed_at', 'completedAt') || fallbackCompletedAt,
    });
  }

  if (Array.isArray(attempt.gameResults)) {
    for (const entry of attempt.gameResults) {
      if (!entry || typeof entry !== 'object') continue;
      const row = entry as Record<string, unknown>;
      const gameId = stringValue(row, 'game_id', 'gameId');
      if (!gameId) continue;
      const score = numberValue(row, 'score', 'score');
      const maxScore = numberValue(row, 'max_score', 'maxScore');
      merged.set(gameId, {
        gameId,
        score,
        maxScore,
        scorePct: maxScore > 0 ? Math.round((score / maxScore) * 100) : numberValue(row, 'score_pct', 'scorePct'),
        completedAt: stringValue(row, 'completed_at', 'completedAt') || fallbackCompletedAt,
      });
    }
  }

  return Array.from(merged.values()).sort((left, right) => left.gameId.localeCompare(right.gameId));
}

function latestAttemptTimestamp(attempt: Record<string, unknown>): string {
  return stringValue(attempt, 'updated_at', 'updatedAt')
    || stringValue(attempt, 'completed_at', 'completedAt')
    || stringValue(attempt, 'started_at', 'startedAt');
}

function pickLatestAttemptsByKey(
  attempts: Record<string, unknown>[],
  keyFn: (attempt: Record<string, unknown>) => string | null,
): Map<string, Record<string, unknown>> {
  const latest = new Map<string, Record<string, unknown>>();
  for (const attempt of attempts) {
    const key = keyFn(attempt);
    if (!key) continue;
    const current = latest.get(key);
    if (!current || latestAttemptTimestamp(attempt).localeCompare(latestAttemptTimestamp(current)) >= 0) {
      latest.set(key, attempt);
    }
  }
  return latest;
}

export async function readOfflineRoster(repository: OfflineRepository, classId?: string) {
  const [rows, assignments, attempts, storedGameResults] = await Promise.all([
    repository.readCollection('classStudents'),
    repository.readCollection('assignments'),
    repository.readCollection('attempts'),
    repository.readCollection('attemptGameResults'),
  ]);
  const classIds = new Set(rows.map((row) => String(row.class_id ?? row.classId ?? '')).filter(Boolean));
  const selectedClassId = classId ?? (classIds.size === 1 ? [...classIds][0] : null);
  if (!selectedClassId && classIds.size > 1) return { students: [], page: { nextCursor: null, hasMore: false } };
  const scopedRows = selectedClassId ? rows.filter((row) => String(row.class_id ?? row.classId ?? '') === selectedClassId) : rows;
  const classAssignments = selectedClassId
    ? assignments.filter((assignment) => (nullableStringValue(assignment, 'class_id', 'classId') ?? '') === selectedClassId)
    : assignments;

  const students: TeacherClassStudent[] = scopedRows.map((row) => {
    const profile = row.profiles && typeof row.profiles === 'object' ? row.profiles as Record<string, unknown> : row;
    const studentId = String(row.student_id ?? row.studentId ?? profile.id ?? row.id);
    const studentAttempts = attempts.filter((attempt) => stringValue(attempt, 'student_id', 'studentId') === studentId);
    const latestByAssignment = pickLatestAttemptsByKey(studentAttempts, (attempt) => {
      const assignmentId = nullableStringValue(attempt, 'assignment_id', 'assignmentId');
      return assignmentId || null;
    });
    const studentAssignments: TeacherAssignmentScore[] = classAssignments
      .filter((assignment) => {
        const targetStudent = nullableStringValue(assignment, 'student_id', 'studentId');
        return !targetStudent || targetStudent === studentId;
      })
      .map((assignment) => {
        const assignmentId = stringValue(assignment, 'id', 'id');
        const attempt = latestByAssignment.get(assignmentId) ?? null;
        const status: AssignmentQuizStatus = attempt
          ? (attempt.status === 'completed' ? 'completed' : 'in_progress')
          : 'not_started';
        const isCompleted = status === 'completed';
        const score = attempt ? numberValue(attempt, 'score', 'score') : 0;
        const maxScore = attempt ? numberValue(attempt, 'max_score', 'maxScore') : 0;
        return {
          assignmentId,
          name: stringValue(assignment, 'name', 'name') || stringValue(assignment, 'lesson_id', 'lessonId'),
          lessonId: stringValue(assignment, 'lesson_id', 'lessonId'),
          dueAt: nullableStringValue(assignment, 'due_at', 'dueAt'),
          createdAt: stringValue(assignment, 'created_at', 'createdAt'),
          status,
          overallScore: isCompleted ? score : null,
          overallMaxScore: isCompleted ? maxScore : null,
          overallScorePct: isCompleted && maxScore > 0 ? Math.round((score / maxScore) * 100) : null,
          gameScores: attempt ? readAttemptGameScores(attempt, storedGameResults) : [],
        };
      });

    const latestCompletedAttempt = studentAttempts
      .filter((attempt) => attempt.status === 'completed')
      .sort((left, right) => latestAttemptTimestamp(right).localeCompare(latestAttemptTimestamp(left)))[0] ?? null;
    const overallScore = latestCompletedAttempt ? numberValue(latestCompletedAttempt, 'score', 'score') : null;
    const overallMaxScore = latestCompletedAttempt ? numberValue(latestCompletedAttempt, 'max_score', 'maxScore') : null;
    const overallScorePct = overallScore !== null && overallMaxScore !== null && overallMaxScore > 0
      ? Math.round((overallScore / overallMaxScore) * 100)
      : null;
    const allStudentGameScores = new Map<string, TeacherGameScore>();
    for (const attempt of studentAttempts) {
      for (const gameScore of readAttemptGameScores(attempt, storedGameResults)) {
        const existing = allStudentGameScores.get(gameScore.gameId);
        if (!existing || gameScore.completedAt.localeCompare(existing.completedAt) >= 0) {
          allStudentGameScores.set(gameScore.gameId, gameScore);
        }
      }
    }
    const gameScores = Array.from(allStudentGameScores.values()).sort((left, right) => left.gameId.localeCompare(right.gameId));

    return {
      id: studentId,
      fullName: String(profile.full_name ?? profile.fullName ?? 'Student'),
      firstName: String(profile.first_name ?? profile.firstName ?? ''),
      lastName: (profile.last_name ?? profile.lastName ?? null) as string | null,
      joinedAt: String(row.joined_at ?? row.joinedAt ?? ''),
      appCompletionPct: null,
      lastPlayedPct: overallScorePct,
      overallScore,
      overallMaxScore,
      overallScorePct,
      gameScores,
      assignments: studentAssignments,
    };
  });
  return { students, page: { nextCursor: null, hasMore: false } };
}

function stringValue(row: Record<string, unknown>, snake: string, camel: string): string {
  return typeof row[snake] === 'string' ? row[snake] as string : String(row[camel] ?? '');
}

function nullableStringValue(row: Record<string, unknown>, snake: string, camel: string): string | null {
  const value = row[snake] ?? row[camel];
  return typeof value === 'string' ? value : null;
}

export async function readOfflineAssignments(
  repository: OfflineRepository,
  classIdOrStudentId?: string,
  studentId?: string | null,
): Promise<(AssignmentForStudent & Partial<AssignmentForTeacher>)[]> {
  const [assignments, attempts, classrooms, classStudents, storedGameResults] = await Promise.all([
    repository.readCollection('assignments'),
    repository.readCollection('attempts'),
    repository.readCollection('classrooms'),
    repository.readCollection('classStudents'),
    repository.readCollection('attemptGameResults'),
  ]);
  const possibleClassIds = new Set(classrooms.map((row) => String(row.id)));
  const isClassScoped = studentId !== undefined || possibleClassIds.has(classIdOrStudentId ?? '');
  const selectedStudentId = isClassScoped ? studentId ?? undefined : classIdOrStudentId;
  const explicitClassId = isClassScoped ? classIdOrStudentId : undefined;
  const studentMembership = !explicitClassId && selectedStudentId
    ? resolveStudentMembership(classStudents, selectedStudentId)
    : null;
  const classId = explicitClassId ?? (studentMembership ? nullableStringValue(studentMembership, 'class_id', 'classId') ?? undefined : undefined);
  const classroomById = new Map(classrooms.map((row) => [String(row.id), row]));
  const isTeacherQuery = isClassScoped && selectedStudentId === undefined;

  return assignments
    .filter((assignment) => {
      if (classId && nullableStringValue(assignment, 'class_id', 'classId') !== classId) return false;
      if (!selectedStudentId) return true;
      const targetStudent = nullableStringValue(assignment, 'student_id', 'studentId');
      return !targetStudent || targetStudent === selectedStudentId;
    })
    .map((assignment) => {
      const id = stringValue(assignment, 'id', 'id');
      const assignmentClassId = nullableStringValue(assignment, 'class_id', 'classId');
      const attempt = attempts.find((candidate) => {
        return stringValue(candidate, 'assignment_id', 'assignmentId') === id
          && (!selectedStudentId || stringValue(candidate, 'student_id', 'studentId') === selectedStudentId);
      });
      const status: AssignmentQuizStatus = attempt
        ? (attempt.status === 'completed' ? 'completed' : 'in_progress')
        : 'not_started';
      const base = {
        id,
        name: stringValue(assignment, 'name', 'name') || stringValue(assignment, 'lesson_id', 'lessonId'),
        lessonId: stringValue(assignment, 'lesson_id', 'lessonId'),
        classId: assignmentClassId,
        dueAt: nullableStringValue(assignment, 'due_at', 'dueAt'),
        createdAt: stringValue(assignment, 'created_at', 'createdAt'),
        status,
        currentGameOrder: numberValue(attempt, 'current_game_order', 'currentGameOrder'),
        score: numberValue(attempt, 'score', 'score'),
        maxScore: numberValue(attempt, 'max_score', 'maxScore'),
        completed: status === 'completed',
        className: null as string | null,
        studentId: nullableStringValue(assignment, 'student_id', 'studentId'),
      };

      if (!isTeacherQuery) return base;

      const latestAttemptsByStudent = pickLatestAttemptsByKey(
        attempts.filter((candidate) => stringValue(candidate, 'assignment_id', 'assignmentId') === id),
        (candidate) => stringValue(candidate, 'student_id', 'studentId') || null,
      );
      const studentScores: TeacherAssignmentStudentScore[] = Array.from(latestAttemptsByStudent.entries()).map(
        ([attemptStudentId, studentAttempt]) => {
          const attemptStatus: AssignmentQuizStatus = studentAttempt.status === 'completed' ? 'completed' : 'in_progress';
          const isCompleted = attemptStatus === 'completed';
          const score = numberValue(studentAttempt, 'score', 'score');
          const maxScore = numberValue(studentAttempt, 'max_score', 'maxScore');
          return {
            studentId: attemptStudentId,
            status: attemptStatus,
            overallScore: isCompleted ? score : null,
            overallMaxScore: isCompleted ? maxScore : null,
            overallScorePct: isCompleted && maxScore > 0 ? Math.round((score / maxScore) * 100) : null,
            gameScores: readAttemptGameScores(studentAttempt, storedGameResults),
          };
        },
      );
      const classroom = assignmentClassId ? classroomById.get(assignmentClassId) : undefined;
      return {
        ...base,
        className: classroom ? nullableStringValue(classroom, 'name', 'name') : null,
        studentScores,
      };
    });
}
