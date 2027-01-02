import {
  keepPreviousData,
  QueryClient,
  type QueryKey,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toInstant, toLocal } from "../activities/dates.ts";
import type { Typed } from "../year-list.tsx";
import { api, ApiError, login, rememberCsrf } from "./client.ts";
import type {
  AdminOffering,
  Activity,
  Announcement,
  AnnouncementBody,
  Bell,
  ExamPapers,
  Findable,
  Article,
  ArticleBody,
  ArticleDetail,
  IntensificationBody,
  IntensificationPayload,
  Me,
  ClassSlot,
  CourseMarks,
  Grading,
  Material,
  ActivityRun,
  MyActivity,
  MyOffering,
  MyProjectGrade,
  OfferingSummary,
  PresentationState,
  PresentationsPayload,
  PreviewPayload,
  ProjectGradeEntry,
  ProjectGradesPayload,
  ResolvedOffering,
  OwnMarks,
  Redo,
  RunMark,
  RunMarks,
  RunStudent,
  NewActivity,
  ReadableArticle,
  ScheduleBody,
  Section,
  Templates,
  Unit,
} from "./types.ts";

/**
 * Every read is a `queryOptions` object as well as a hook, so a route loader
 * can `ensureQueryData` the same key a screen then reads with no second
 * request (`router.tsx`).
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // An `ApiError` is a decision the api already made — a 403 does not get
      // better on the third try.
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

/* ── Reads ──────────────────────────────────────────────────────────────── */

/** Null is nobody signed in: subjects are public (F4). */
export const meQuery = queryOptions({
  queryKey: ["me"],
  queryFn: async () => {
    try {
      const me = await api<Me>("GET", "/api/me", undefined, {
        mayBeAnonymous: true,
      });
      rememberCsrf(me.csrf_token);
      return me;
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) return null;
      throw cause;
    }
  },
  staleTime: Infinity,
});

/** For the loader of a page that needs somebody: off to the login if nobody. */
export async function signedIn(): Promise<Me> {
  const me = await queryClient.ensureQueryData(meQuery);
  if (me) return me;
  try {
    login();
  } catch {
    // Never settle, so nothing renders an error while the page is leaving.
    return new Promise<never>(() => {});
  }
}

export const myOfferingsQuery = queryOptions({
  queryKey: ["offerings", "mine"],
  queryFn: async () =>
    (await queryClient.ensureQueryData(meQuery))
      ? api<MyOffering[]>("GET", "/api/offerings/mine")
      : [],
});

/** What the Dashboard lists: an admin is a teacher of every course there.
 *  Under `mine`'s key, so what reads that again reads this too. */
export const managedOfferingsQuery = queryOptions({
  queryKey: [...myOfferingsQuery.queryKey, "managed"],
  queryFn: () => api<MyOffering[]>("GET", "/api/offerings/managed"),
});

export const timetableQuery = queryOptions({
  queryKey: ["timetable"],
  queryFn: () => api<ClassSlot[]>("GET", "/api/offerings/timetable"),
});

export const adminOfferingsQuery = queryOptions({
  queryKey: ["offerings", "admin"],
  queryFn: () => api<AdminOffering[]>("GET", "/api/admin/offerings"),
});

/** Puts offerings in campus or takes them out (F34); nothing of theirs is lost. */
export function useActivate() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ ids, on }: { ids: number[]; on: boolean }) =>
      Promise.all(
        ids.map((id) =>
          api(on ? "POST" : "DELETE", `/api/admin/offerings/${id}/activation`),
        ),
      ),
    // Also when refused: some of them may have gone through.
    onSettled: () =>
      Promise.all([
        // Read again even if not on screen: the routes' loaders use them.
        client.invalidateQueries({
          queryKey: ["offerings"],
          refetchType: "all",
        }),
        client.invalidateQueries({ queryKey: ["offering"] }),
        client.invalidateQueries({ queryKey: findableQuery.queryKey }),
      ]),
  });
}

/** Every activated offering of the current year (F6). */
export const offeringsQuery = queryOptions({
  queryKey: ["offerings", "current"],
  queryFn: () => api<OfferingSummary[]>("GET", "/api/offerings"),
});

export const offeringQuery = (
  year: string,
  subject: string,
  offering: string,
) =>
  queryOptions({
    queryKey: ["offering", year, subject, offering],
    queryFn: () =>
      api<ResolvedOffering>(
        "GET",
        `/api/offerings/${encodeURIComponent(year)}/${encodeURIComponent(subject)}/${encodeURIComponent(offering)}`,
      ),
  });

/** Whether the caller runs a course's page; a past year's stays as it was. */
export function useManages(offering: ResolvedOffering | undefined) {
  const current = useOfferings().data;
  return (
    !!offering?.can.manageOffering &&
    !!current?.some((one) => one.offeringId === offering.offeringId)
  );
}

/** `path` is the offering's. */
export const readableArticleQuery = (path: string, slug: string) =>
  queryOptions({
    queryKey: ["readable-article", path, slug],
    queryFn: () =>
      api<ReadableArticle>(
        "GET",
        `/api/offerings${path}/${encodeURIComponent(slug)}`,
      ),
  });

/** Refetched every minute: estimates move as teams present, and the api
 *  computes them against its own clock on every read (F45). */
export const presentationsQuery = (offeringId: number) =>
  queryOptions({
    queryKey: ["presentations", offeringId],
    queryFn: () =>
      api<PresentationsPayload>(
        "GET",
        `/api/homes/${offeringId}/presentations`,
      ),
    refetchInterval: 60_000,
  });

/** The staff Notas table (F47). */
export const projectGradesQuery = (offeringId: number) =>
  queryOptions({
    queryKey: ["project-grades", offeringId],
    queryFn: () =>
      api<ProjectGradesPayload>(
        "GET",
        `/api/homes/${offeringId}/project-grades`,
      ),
  });

/** The student's own grade, `null` unless visible (F50). */
export const myProjectGradeQuery = (offeringId: number) =>
  queryOptions({
    queryKey: ["project-grades", offeringId, "mine"],
    queryFn: () =>
      api<MyProjectGrade>(
        "GET",
        `/api/homes/${offeringId}/project-grades/mine`,
      ),
  });

/** Intensificación: every entry for a teacher, a student's own otherwise. */
export const intensificationQuery = queryOptions({
  queryKey: ["intensificacion"],
  queryFn: () => api<IntensificationPayload>("GET", "/api/intensificacion"),
});

/** None for whoever is not signed in. */
export const announcementsQuery = queryOptions({
  queryKey: ["announcements"],
  queryFn: async () =>
    (await queryClient.ensureQueryData(meQuery))
      ? api<Announcement[]>("GET", "/api/announcements")
      : [],
});

export function useAnnouncementsChange() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      method,
      id,
      body,
    }: {
      method: "POST" | "PUT" | "DELETE";
      id?: string;
      body?: AnnouncementBody;
    }) => api(method, `/api/announcements${id ? `/${id}` : ""}`, body),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: announcementsQuery.queryKey }),
  });
}

/** Read when the search opens. */
export const findableQuery = queryOptions({
  queryKey: ["findable"],
  queryFn: () => api<Findable[]>("GET", "/api/offerings/findable"),
  staleTime: 5 * 60_000,
});

/** The activities that are exams (F58), by id, with the ones each replaces: a
 *  recuperatorio has some. */
export const examsQuery = queryOptions({
  queryKey: ["exams"],
  queryFn: () =>
    api<{ activityId: number; covers: number[] }[]>(
      "GET",
      "/api/offerings/exams",
    ).then((all) => new Map(all.map((one) => [one.activityId, one.covers]))),
});

/** The runs of recuperatorios that others of the caller's courses sit. */
export const excusedQuery = queryOptions({
  queryKey: ["excused"],
  queryFn: () =>
    api<number[]>("GET", "/api/offerings/mine/excused").then(
      (all) => new Set(all),
    ),
});

export function useSaveExam(subjectId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      activityId,
      covers,
    }: {
      activityId: number;
      covers: number[];
    }) =>
      api("PUT", `/api/subjects/${subjectId}/exams/${activityId}`, { covers }),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: examsQuery.queryKey }),
        client.invalidateQueries({ queryKey: COURSE_MARKS }),
      ]),
  });
}

export const examPapersQuery = (subjectId: number, activityId: number) =>
  queryOptions({
    queryKey: ["exam-papers", subjectId, activityId],
    queryFn: () =>
      api<ExamPapers>(
        "GET",
        `/api/subjects/${subjectId}/exams/${activityId}/papers`,
      ),
  });

export function usePapersChange(subjectId: number, activityId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      method,
      path,
      body,
    }: {
      method: "POST" | "PUT" | "DELETE";
      path: string;
      body?: unknown;
    }) =>
      api(
        method,
        `/api/subjects/${subjectId}/exams/${activityId}/${path}`,
        body,
      ),
    onSuccess: () =>
      client.invalidateQueries({
        queryKey: examPapersQuery(subjectId, activityId).queryKey,
      }),
  });
}

const bellQuery = queryOptions({
  queryKey: ["bell"],
  queryFn: () => api<Bell>("GET", "/api/notifications"),
  refetchInterval: 5 * 60_000,
});
export const useBell = () => useQuery(bellQuery);

/** Whoever opens the bell has seen what is in it. Which ones were new stays
 *  marked until it is next read. */
export function useSeeBell() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (bell: Bell) =>
      api("POST", "/api/notifications/seen", { until: bell.asOf }),
    onSuccess: () =>
      client.setQueryData(
        bellQuery.queryKey,
        (bell) => bell && { ...bell, unread: 0 },
      ),
  });
}

/** Every activity of the subjects the caller teaches, any year (F52). */
export const activitiesQuery = queryOptions({
  queryKey: ["activities"],
  queryFn: () => api<Activity[]>("GET", "/api/registry/activities"),
});

/** The published activities of the courses the caller is a student of. */
export const myActivitiesQuery = queryOptions({
  queryKey: ["my-activities"],
  queryFn: () => api<MyActivity[]>("GET", "/api/registry/my/activities"),
});

/** Under the activities' key, so a change to a team reads it again too. */
export const runStudentsQuery = (runId: number) =>
  queryOptions({
    queryKey: [...activitiesQuery.queryKey, "students", runId],
    queryFn: () =>
      api<RunStudent[]>("GET", `/api/registry/activity-runs/${runId}/students`),
  });

/** Refetched on coming back to the tab: that is where one was just made. */
export const templatesQuery = (subjectId: number) =>
  queryOptions({
    queryKey: ["templates", subjectId],
    queryFn: () =>
      api<Templates>("GET", `/api/registry/subjects/${subjectId}/templates`),
    refetchOnWindowFocus: true,
  });

/** A subject's articles, every year's (F8). */
export const articlesQuery = (subjectId: number) =>
  queryOptions({
    queryKey: ["articles", subjectId],
    queryFn: () => api<Article[]>("GET", `/api/subjects/${subjectId}/articles`),
  });

/** Never from the cache: the editor starts from it, and a save against an old
 *  draft is refused (F12). */
export const articleQuery = (subjectId: number, id: string) =>
  queryOptions({
    queryKey: ["article", subjectId, id],
    queryFn: () =>
      api<ArticleDetail>("GET", `/api/subjects/${subjectId}/articles/${id}`),
    gcTime: 0,
    staleTime: Infinity,
  });

export const useMe = () => useQuery(meQuery);
export const useIntensification = () => useQuery(intensificationQuery);
export const useMyOfferings = () => useQuery(myOfferingsQuery);
export const useOfferings = () => useQuery(offeringsQuery);
export const usePresentations = (offeringId: number) =>
  useQuery(presentationsQuery(offeringId));

/**
 * Where every team would land if `body` were saved; `null` asks nothing. The
 * previous answer stays on screen while the next one is on its way, so the
 * Cronograma does not flash empty on every edit.
 */
export function usePreview(offeringId: number, body: ScheduleBody | null) {
  return useQuery({
    queryKey: ["preview", offeringId, body],
    queryFn: () =>
      api<PreviewPayload>(
        "POST",
        `/api/homes/${offeringId}/presentations/preview`,
        body,
      ),
    enabled: body !== null,
    placeholderData: keepPreviousData,
    staleTime: Infinity,
  });
}

/* ── Writes ─────────────────────────────────────────────────────────────── */

/**
 * Save the schedule whole. A `409 stale_schedule` arrives as an `ApiError`
 * with that `code`: the screen offers a reload, which is refetching
 * `presentationsQuery` and dropping its local edits.
 */
export function useSaveSchedule(offeringId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: ScheduleBody) =>
      api<{ savedAt: string }>(
        "PUT",
        `/api/homes/${offeringId}/presentations`,
        body,
      ),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: ["presentations", offeringId] }),
  });
}

/**
 * One team's state, applied to the cache before the api answers and rolled
 * back if it refuses. The refetch afterwards brings the moved estimates —
 * a team marked done frees its slot for the rest.
 */
export function useSetState(offeringId: number) {
  const client = useQueryClient();
  const key = ["presentations", offeringId];
  return useMutation({
    mutationFn: ({ id, state }: { id: string; state: PresentationState }) =>
      api<{ state: PresentationState }>(
        "PATCH",
        `/api/homes/${offeringId}/presentations/${id}/state`,
        { state },
      ),
    onMutate: async ({ id, state }) => {
      await client.cancelQueries({ queryKey: key });
      const before = client.getQueryData<PresentationsPayload>(key);
      if (before) {
        client.setQueryData<PresentationsPayload>(key, {
          ...before,
          presentations: before.presentations.map((one) =>
            one.id === id ? { ...one, state } : one,
          ),
        });
      }
      return { before };
    },
    onError: (_error, _vars, context) => {
      if (context?.before) client.setQueryData(key, context.before);
    },
    // The preview reads states from the database too: an open Cronograma's
    // estimates move with them.
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: key }),
        client.invalidateQueries({ queryKey: ["preview", offeringId] }),
      ]),
  });
}

/**
 * Grades and visibility, a cell or a bulk flip alike (F47): applied to the
 * cache first and rolled back if the api refuses, the way `useSetState` does.
 */
export function useSaveProjectGrades(offeringId: number) {
  const client = useQueryClient();
  const key = ["project-grades", offeringId];
  return useMutation({
    mutationFn: (entries: ProjectGradeEntry[]) =>
      api<{ saved: true }>("PUT", `/api/homes/${offeringId}/project-grades`, {
        entries,
      }),
    onMutate: async (entries) => {
      await client.cancelQueries({ queryKey: key, exact: true });
      const before = client.getQueryData<ProjectGradesPayload>(key);
      if (before) {
        const next = new Map(entries.map((entry) => [entry.studentId, entry]));
        client.setQueryData<ProjectGradesPayload>(key, {
          ...before,
          rows: before.rows.map((row) => {
            const entry = next.get(row.studentId);
            if (!entry) return row;
            return {
              ...row,
              grade:
                entry.value === null
                  ? null
                  : { value: entry.value, visible: entry.visible },
            };
          }),
        });
      }
      return { before };
    },
    onError: (_error, _entries, context) => {
      if (context?.before) client.setQueryData(key, context.before);
    },
    onSettled: () => client.invalidateQueries({ queryKey: key }),
  });
}

/**
 * Intensificación's three writes, one hook: create, edit (teachers, ámbito,
 * note) or delete an entry, then refetch the list. No optimistic update — the
 * popup waits for the answer, since a 409 has to stay on the form.
 */
export function useSaveIntensification() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (
      change:
        | { kind: "create"; body: IntensificationBody }
        | {
            kind: "update";
            id: string;
            body: Pick<IntensificationBody, "teacherIds" | "ambito" | "note">;
          }
        | { kind: "delete"; id: string },
    ) =>
      change.kind === "create"
        ? api("POST", "/api/intensificacion", change.body)
        : change.kind === "update"
          ? api("PATCH", `/api/intensificacion/${change.id}`, change.body)
          : api("DELETE", `/api/intensificacion/${change.id}`),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: intensificationQuery.queryKey }),
  });
}

/** And the articles, which list an activity's instructions with its dates. */
const readActivitiesAgain = (client: QueryClient) =>
  Promise.all([
    client.invalidateQueries({ queryKey: activitiesQuery.queryKey }),
    client.invalidateQueries({ queryKey: ["articles"] }),
    client.invalidateQueries({ queryKey: ["offering"] }),
  ]);

export function useCreateActivity() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: NewActivity) =>
      api<{ id: number }>("POST", "/api/registry/activities", body),
    onSuccess: () => readActivitiesAgain(client),
  });
}

/** One change to an activity or a run of it: `path` is tic-registry's, under
 *  `/campus`. Settles once the list is read again. */
export function useActivityChange() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      method = "POST",
      path,
      body,
    }: {
      method?: "POST" | "PATCH" | "DELETE";
      path: string;
      body?: unknown;
    }) => api(method, `/api/registry${path}`, body),
    onSuccess: () => readActivitiesAgain(client),
  });
}

/** What a student does in a run of theirs (F53): their team, or accepting. */
export function useMyTeamChange(runId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      method,
      path,
      body,
    }: {
      method: "POST" | "PUT" | "DELETE";
      path: string;
      body?: unknown;
    }) => api(method, `/api/registry/my/runs/${runId}/${path}`, body),
    // Also when refused: somebody took the last place, or accepted first.
    onSettled: () =>
      client.invalidateQueries({ queryKey: myActivitiesQuery.queryKey }),
  });
}

/** How a subject's activities are marked, by run (F55). */
export const gradingQuery = (subjectId: number) =>
  queryOptions({
    queryKey: ["grading", subjectId],
    queryFn: () =>
      api<
        (Omit<Grading, "revisionsUntil"> & {
          runId: number;
          revisionsUntil: string | null;
        })[]
      >("GET", `/api/subjects/${subjectId}/grading`).then((all) =>
        all.map((one) => ({
          ...one,
          revisionsUntil: toLocal(one.revisionsUntil),
        })),
      ),
  });

export function useSaveGrading(subjectId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      activityId,
      offeringIds,
      grading,
    }: {
      activityId: number;
      offeringIds: number[];
      grading: Grading;
    }) => {
      // Creating an activity answers without its runs.
      const activities = await client.fetchQuery(activitiesQuery);
      const runs = activities
        .find((one) => one.id === activityId)!
        .runs.filter((run) => offeringIds.includes(run.offering_id));
      return api("PUT", `/api/subjects/${subjectId}/grading`, {
        runs: runs.map((run) => ({
          ...grading,
          revisionsUntil: toInstant(grading.revisionsUntil),
          runId: run.id,
        })),
      });
    },
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({
          queryKey: gradingQuery(subjectId).queryKey,
        }),
        client.invalidateQueries({ queryKey: COURSE_MARKS }),
      ]),
  });
}

/** Turns an offering's marks on or off. */
export function useSetSection(offeringId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ section, on }: { section: Section; on: boolean }) =>
      api("PUT", `/api/homes/${offeringId}/sections/${section}`, { on }),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ["offerings"] }),
        // Its page's tabs.
        client.invalidateQueries({ queryKey: ["offering"] }),
      ]),
  });
}

const COURSE_MARKS = ["course-marks"];

/** A course's marks, and what they add up to (F55). */
export const courseMarksQuery = (offeringId: number) =>
  queryOptions({
    queryKey: [...COURSE_MARKS, offeringId],
    queryFn: () => api<CourseMarks>("GET", `/api/homes/${offeringId}/marks`),
  });

export const ownMarksQuery = (offeringId: number) =>
  queryOptions({
    queryKey: ["own-marks", offeringId],
    queryFn: () => api<OwnMarks>("GET", `/api/homes/${offeringId}/marks/mine`),
  });

export function useAskRevision(offeringId: number, runId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { reason: string; comment: string }) =>
      api("POST", `/api/homes/${offeringId}/runs/${runId}/revisions`, body),
    // Also when refused: a teammate may have just asked.
    onSettled: () =>
      client.invalidateQueries({
        queryKey: ownMarksQuery(offeringId).queryKey,
      }),
  });
}

export function useAnswerRevision(offeringId: number, id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (answer: string) =>
      api("POST", `/api/homes/${offeringId}/run-revisions/${id}/answer`, {
        answer,
      }),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({
          queryKey: courseMarksQuery(offeringId).queryKey,
        }),
        // How many are waiting.
        client.invalidateQueries({ queryKey: myOfferingsQuery.queryKey }),
      ]),
  });
}

/** One change to them: the percentage, or a student's recuperatorio. */
export function useCourseMarksChange(offeringId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      method,
      path,
      body,
    }: {
      method: "POST" | "PUT" | "DELETE";
      path: string;
      body?:
        | { weight: number }
        | { students: number[] | null }
        | Omit<Redo, "id" | "runId">;
    }) => api(method, `/api/homes/${offeringId}/${path}`, body),
    onSuccess: () =>
      client.invalidateQueries({
        queryKey: courseMarksQuery(offeringId).queryKey,
      }),
  });
}

const runPath = (run: ActivityRun) =>
  `/api/homes/${run.offering_id}/runs/${run.id}`;

/** One activity's marks in one course (F55). */
export const runMarksQuery = (run: ActivityRun) =>
  queryOptions({
    queryKey: ["run-marks", run.id],
    queryFn: () => api<RunMarks>("GET", `${runPath(run)}/marks`),
    // The page's fields start from it, so a visit never starts from an old one.
    gcTime: 0,
  });

export function useSaveRunMark(run: ActivityRun, studentId: number) {
  const client = useQueryClient();
  return useMutation({
    // One at a time, so an older one never lands last.
    scope: { id: `mark-${run.id}-${studentId}` },
    mutationFn: (mark: Omit<RunMark, "studentId">) =>
      api("PUT", `${runPath(run)}/marks/${studentId}`, mark),
    onSuccess: (_saved, mark) => {
      void client.invalidateQueries({ queryKey: COURSE_MARKS });
      client.setQueryData(
        runMarksQuery(run).queryKey,
        (now) =>
          now && {
            ...now,
            marks: [
              ...now.marks.filter((one) => one.studentId !== studentId),
              { ...mark, studentId },
            ],
          },
      );
    },
  });
}

export function usePublishRunMarks(run: ActivityRun) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (published: boolean) =>
      api("PUT", `${runPath(run)}/published`, { published }),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: runMarksQuery(run).queryKey }),
        client.invalidateQueries({ queryKey: COURSE_MARKS }),
      ]),
  });
}

/** An activity's instructions (F52), created by the first save. */
export function useSaveInstructions(subjectId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      activityId,
      body,
    }: {
      activityId: number;
      body: Pick<
        ArticleBody,
        "subtitle" | "imageId" | "unitId" | "body" | "baseVersionId"
      >;
    }) =>
      api<{ id: string; draftId: string }>(
        "PUT",
        `/api/subjects/${subjectId}/activities/${activityId}/instructions`,
        body,
      ),
    onSuccess: ({ id }) =>
      Promise.all([
        client.invalidateQueries({
          queryKey: articlesQuery(subjectId).queryKey,
        }),
        client.invalidateQueries({
          queryKey: articleQuery(subjectId, id).queryKey,
        }),
      ]),
  });
}

/**
 * Saves a subject's list for a school year whole, which is how the api takes
 * it. From a fresh read, so a colleague's edit since is kept.
 */
function useSaveYear<T extends { year: number }, New>(
  query: { queryKey: QueryKey; queryFn: () => Promise<T[]> },
  year: number,
  send: (list: (T | New)[]) => Promise<unknown>,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (change: (now: T[]) => (T | New)[]) => {
      const all = await query.queryFn();
      return send(change(all.filter((one) => one.year === year)));
    },
    onSuccess: () => refreshYear(client, query.queryKey),
  });
}

/** A subject's list and its courses' pages, which show it. */
const refreshYear = (client: QueryClient, queryKey: QueryKey) =>
  Promise.all([
    client.invalidateQueries({ queryKey }),
    client.invalidateQueries({ queryKey: ["offering"] }),
  ]);

const programOf = (subjectId: number) => ({
  queryKey: ["program", subjectId],
  queryFn: () => api<Unit[]>("GET", `/api/subjects/${subjectId}/program`),
});

/** A subject's program, every year's (F15). */
export const programQuery = (subjectId: number) =>
  queryOptions(programOf(subjectId));

export const useSaveProgram = (subjectId: number, year: number) =>
  useSaveYear<Unit, Typed<Unit>>(programOf(subjectId), year, (units) =>
    api("PUT", `/api/subjects/${subjectId}/program`, { units }),
  );

const materialOf = (subjectId: number) => ({
  queryKey: ["material", subjectId],
  queryFn: () => api<Material[]>("GET", `/api/subjects/${subjectId}/material`),
});

/** A subject's Material, every year's. */
export const materialQuery = (subjectId: number) =>
  queryOptions(materialOf(subjectId));

export const useSaveMaterial = (subjectId: number, year: number) =>
  useSaveYear<Material, Typed<Material>>(
    materialOf(subjectId),
    year,
    (material) =>
      api("PUT", `/api/subjects/${subjectId}/material`, { material }),
  );

export function useDeleteMaterial(subjectId: number) {
  const client = useQueryClient();
  const { queryKey } = materialOf(subjectId);
  return useMutation({
    mutationFn: (id: string) =>
      api("DELETE", `/api/subjects/${subjectId}/material/${id}`),
    onSuccess: () => refreshYear(client, queryKey),
  });
}

export function useDeleteUnit(subjectId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api("DELETE", `/api/subjects/${subjectId}/program/${id}`),
    onSuccess: () => refreshYear(client, programQuery(subjectId).queryKey),
  });
}

/** `id` null creates it. */
export function useSaveArticle(subjectId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string | null; body: ArticleBody }) =>
      api<{ id: string; draftId: string }>(
        id ? "PUT" : "POST",
        `/api/subjects/${subjectId}/articles${id ? `/${id}` : ""}`,
        body,
      ),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: articlesQuery(subjectId).queryKey }),
  });
}

/** Order, archive, restore or mark in a course: `path` goes under the subject's articles. */
export function useArticlesChange(subjectId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      method,
      path,
      body,
    }: {
      method: "POST" | "PUT" | "PATCH" | "DELETE";
      path: string;
      body?: unknown;
    }) => api(method, `/api/subjects/${subjectId}/articles/${path}`, body),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({
          queryKey: articlesQuery(subjectId).queryKey,
        }),
        client.invalidateQueries({ queryKey: ["offering"] }),
      ]),
  });
}

/** A file of the subject's (F9), served at `/api/uploads/:id`. */
export function useUpload(subjectId: number) {
  return useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return api<{ id: string }>(
        "POST",
        `/api/subjects/${subjectId}/uploads`,
        form,
      );
    },
  });
}

/** Revoke the session here, then end it at tic-auth too. */
export function useLogout() {
  return useMutation({
    mutationFn: () =>
      api<{ idp_logout_url: string }>("POST", "/api/auth/logout"),
    onSuccess: ({ idp_logout_url }) => window.location.assign(idp_logout_url),
  });
}
