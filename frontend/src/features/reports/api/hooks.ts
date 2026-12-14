import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import { isAuthReadyForData } from '@features/auth/model/session-state';
import { api } from '@/lib/api/client';
import type { TeacherReportsWindowKey } from '@/lib/teacher/reports';
import { useOfflineClassroom } from '@/lib/offline/classroom/useOfflineClassroom';
import { buildOfflineTeacherClassReport } from '@/lib/offline/classroom/reports';
import { reportKeys } from '@infrastructure/api/queryKeys';
import { loadOnlineFirst } from '@infrastructure/api/online-first';

function browserIsOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

export function useTeacherReportsOverview(classId: string, window: TeacherReportsWindowKey, studentCursor?: string | null) {
  const { user, teacherUser, isLoading } = useAuth();
  const { repository } = useOfflineClassroom();
  const teacherActor = teacherUser?.role === 'teacher' ? teacherUser : user;

  return useQuery({
    queryKey: reportKeys.overview(classId, window, studentCursor ?? null),
    queryFn: async () => {
      return loadOnlineFirst({
        isOffline: browserIsOffline(),
        readCache: async () => {
          const [classrooms, students, gameResults, attempts] = await Promise.all([
            repository.readCollection('classrooms'),
            repository.readCollection('classStudents'),
            repository.readCollection('attemptGameResults'),
            repository.readCollection('attempts'),
          ]);
          if (!browserIsOffline() && !classrooms.some((classroom) => String(classroom.id) === classId)) return null;
          return buildOfflineTeacherClassReport(
            classrooms,
            students,
            gameResults,
            classId,
            window,
            attempts,
          );
        },
        readServer: () => api.reports.overview(classId, window, { studentCursor }),
      });
    },
    enabled: Boolean(classId) && isAuthReadyForData(isLoading, teacherActor),
  });
}

export function useTeacherClassReport(classId: string, window: TeacherReportsWindowKey, studentCursor?: string | null) {
  const { user, teacherUser, isLoading } = useAuth();
  const { repository } = useOfflineClassroom();
  const teacherActor = teacherUser?.role === 'teacher' ? teacherUser : user;

  return useQuery({
    queryKey: reportKeys.class(classId, window, studentCursor ?? null),
    queryFn: async () => {
      return loadOnlineFirst({
        isOffline: browserIsOffline(),
        readCache: async () => {
          const [classrooms, students, gameResults, attempts] = await Promise.all([
            repository.readCollection('classrooms'),
            repository.readCollection('classStudents'),
            repository.readCollection('attemptGameResults'),
            repository.readCollection('attempts'),
          ]);
          if (!browserIsOffline() && !classrooms.some((classroom) => String(classroom.id) === classId)) return null;
          return buildOfflineTeacherClassReport(classrooms, students, gameResults, classId, window, attempts);
        },
        readServer: () => api.reports.classDetail(classId, window, { studentCursor }),
      });
    },
    enabled: !!classId && isAuthReadyForData(isLoading, teacherActor),
  });
}
