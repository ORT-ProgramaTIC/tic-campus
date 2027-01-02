/**
 * What the api answers, for the routes the web calls — written by hand from
 * `api/src`, not imported from it: the two are separate builds, and the api's
 * types carry drizzle and Express with them. Each type names its source, so a
 * change there has an obvious place to land here.
 *
 * JSON turns every `Date` into an ISO string; those fields are `string` here.
 */

/* ── Session (`api/src/routes/auth.ts`, `createMeRoute`) ─────────────────── */

export interface Me {
  me: {
    id: number;
    email: string | null;
    name: string | null;
    given_name: string | null;
    family_name: string | null;
    roles: string[];
  };
  csrf_token: string;
  /** Where to send the browser after `POST /api/auth/logout`. */
  idp_logout_url: string;
}

/* ── Offerings (`api/src/offerings/catalog.ts`, `access.ts`, `content.ts`) ── */

export interface OfferingSummary {
  offeringId: number;
  subjectId: number;
  subjectName: string;
  /** Display-only; tells two offerings of one subject apart. */
  offeringName: string | null;
  courseNames: string[];
  year: number;
  /** `/<year>/<subject>/<offering>` — the only thing a link is built from. */
  path: string;
}

/** `GET /api/admin/offerings`: the year's, in campus or not (F34). */
export interface AdminOffering extends OfferingSummary {
  activated: boolean;
}

/** `GET /api/offerings/timetable`: one class of the week (F61). */
export interface ClassSlot {
  offeringId: number;
  subjectName: string;
  offeringName: string | null;
  courseNames: string[];
  kind: "mandatory" | "optional";
  termKind: "first" | "second" | "full";
  day: string;
  /** 1–6. */
  block: number;
  classroom: string | null;
  teachers: string[];
  mine: "student" | "teacher" | null;
}

/** `GET /api/offerings/mine`. */
export interface MyOffering extends OfferingSummary {
  roles: ("student" | "teacher")[];
  openRevisions: number;
  /** Whether it uses marks (F55). */
  marks: boolean;
}

/** `GET /api/subjects/:id/program`: every year's units, in order. */
export interface Unit {
  id: string;
  year: number;
  title: string;
  /** Markdown. */
  contents: string;
}

/** `GET /api/subjects/:id/material`: every year's, in order. */
export interface Material {
  id: string;
  year: number;
  type: "Tutorial" | "Herramienta" | "Demo" | "Bibliografía" | "Extra";
  title: string;
  description: string;
  url: string;
  imageId: string | null;
}

/** `GET /api/subjects/:id/articles`: every year's, in order. */
export interface Article {
  id: string;
  slug: string;
  year: number;
  /** What every version of one article shares. */
  family: string;
  /** Set on an activity's instructions: its title and courses are that one's. */
  activityId: number | null;
  title: string;
  subtitle: string;
  imageId: string | null;
  unitId: string | null;
  published: boolean;
  hasUnpublishedDraft: boolean;
  archivedAt: string | null;
  courses: ArticleCourse[];
}

/** One course that shows an article, and what it is marked as there. */
export interface ArticleCourse {
  offeringId: number;
  publishedAt: string | null;
  /** On an activity's: tic-registry's run, where its date is changed. */
  runId: number | null;
  isNew: boolean;
  optional: boolean;
}

/** An article on a course's page. */
export interface HomeArticle {
  slug: string;
  title: string;
  subtitle: string;
  imageId: string | null;
  unitId: string | null;
  publishedAt: string | null;
  /** Whether its text was: one that was not is only a draft. */
  published: boolean;
  /** False when only staff see it here. */
  public: boolean;
  /** Set on an activity's instructions; `dueAt` is its deadline. */
  activityId: number | null;
  dueAt: string | null;
  isNew: boolean;
  optional: boolean;
}

/** `GET /api/offerings/:year/:subject/:offering/:article`. */
export interface ReadableArticle extends HomeArticle {
  body: string;
  /** What was asked in an exam (F58), once published in this course. */
  papers: ExamPaper[];
}

export interface ExamPaper {
  id: string;
  title: string;
  /** Markdown. */
  body: string;
}

/** `GET /api/subjects/:id/exams/:activityId/papers`, by runs. */
export interface ExamPapers {
  papers: (ExamPaper & { runs: number[] })[];
  published: number[];
}

export interface ArticleDetail extends Article {
  draft: { id: string; body: string } | null;
}

/** What a save sends: the article whole, and the caller's courses. */
export interface ArticleBody {
  title: string;
  subtitle: string;
  imageId: string | null;
  body: string;
  unitId: string | null;
  baseVersionId: string | null;
  publish: boolean;
  courses: Pick<
    ArticleCourse,
    "offeringId" | "publishedAt" | "isNew" | "optional"
  >[];
  leave: number[];
  versionOf: string | null;
}

export interface Capabilities {
  editLibrary: boolean;
  /** Teaches this offering: gates the teacher page. */
  manageOffering: boolean;
  /** Enrolled in it. */
  seeOwnMarks: boolean;
}

export type Section =
  "program" | "articles" | "links" | "marks" | "presentations";

/** `GET /api/offerings/:year/:subject/:offering`. `articles` is typed
 *  loosely until a screen reads it. */
export interface ResolvedOffering extends OfferingSummary {
  can: Capabilities;
  sections: Section[];
  links: { title: string; url: string }[];
  /** In this offering's order. Hidden ones come only to staff. */
  program: (Unit & { hidden: boolean })[];
  material: Material[];
  articles: HomeArticle[];
}

/* ── Announcements (`api/src/offerings/announcements.ts`, F56) ───────────── */

/** `GET /api/announcements`: the caller's, the newest first. */
export interface Announcement {
  id: string;
  title: string;
  /** Markdown. */
  body: string;
  /** Null is the whole school. */
  offerings: number[] | null;
  /** `YYYY-MM-DD`, the last day it shows. */
  endsOn: string | null;
  createdAt: string;
  author: string;
  /** Only who can edit it still gets one that ended. */
  ended: boolean;
  canEdit: boolean;
}

/* ── Search (`api/src/offerings/content.ts`, F57) ────────────────────────── */

/** `GET /api/offerings/findable`: this year's, public. */
export interface Findable {
  kind: "article" | "activity" | "exam" | "material";
  title: string;
  subtitle: string;
  offerings: number[];
  /** Its page in any of them; null for a material. */
  slug: string | null;
  /** A material's, outside campus. */
  url: string | null;
}

/* ── The bell (`api/src/offerings/notifications.ts`, F30) ────────────────── */

export interface Notification {
  kind: "announcement" | "activity" | "exam" | "marks" | "revision";
  /** With `kind`, unique. */
  id: string;
  at: string;
  title: string;
  read: boolean;
  /** Null for an announcement. */
  offeringId: number | null;
  /** An activity's instructions, in that offering's Home. */
  slug: string | null;
}

/** `GET /api/notifications`: the last 30 days, the newest first. */
export interface Bell {
  asOf: string;
  unread: number;
  items: Notification[];
}

export type AnnouncementBody = Pick<
  Announcement,
  "title" | "body" | "offerings" | "endsOn"
>;

/* ── Presentations (`api/src/offerings/presentations.ts`, F45) ────────────── */

export type PresentationState =
  "pending" | "presenting" | "presented" | "passed" | "failed" | "absent";

export interface Slot {
  blockId: string;
  /** 1-based. */
  slot: number;
  /** `YYYY-MM-DD`, Buenos Aires. */
  date: string;
  /** `HH:MM`. */
  start: string;
  end: string;
  /** Its start was typed by a teacher rather than automatic. */
  overridden: boolean;
  /** Struck on this date: draw it crossed out, it goes to nobody. */
  skipped: boolean;
}

export interface Block {
  /** Minted by the client (`crypto.randomUUID()`) when the block is created. */
  id: string;
  round: number;
  date: string;
  /** 1–6. */
  block: number;
  slotCount: number;
  /** One `HH:MM` or `null` (automatic) per slot; `null` for all automatic. */
  slotStarts: (string | null)[] | null;
  skippedSlots: number[];
  /** Read-only, computed: send `Block` without it. */
  slots: Slot[];
}

export interface Estimate extends Slot {
  /** Holding its pinned slot rather than placed by the queue. */
  pinned: boolean;
}

export interface Presentation {
  id: string;
  projectId: number;
  /** `null`: the project was archived or emptied upstream since it was queued. */
  name: string | null;
  round: number;
  position: number;
  state: PresentationState;
  pin: { blockId: string; slot: number } | null;
  /** `null`: finished, or more teams than slots. */
  estimate: Estimate | null;
  /** Its pinned slot passed with the team still waiting; placed by the queue. */
  pinMissed: boolean;
}

export interface Member {
  name: string | null;
  surname: string | null;
  /** tic-registry's slug (`ux-ui`); `trackLabel` reads it. */
  track: string;
}

export interface Team {
  projectId: number;
  name: string;
  /** By surname. Every signed-in reader sees every team's. */
  members: Member[];
}

export interface QueueStart {
  round: number;
  blockId: string;
  slot: number;
}

export interface ClassBlock {
  day: "monday" | "tuesday" | "wednesday" | "thursday" | "friday";
  block: number;
  classroom: string | null;
}

/** `GET /api/homes/:offeringId/presentations`. */
export interface PresentationsPayload {
  blocks: Block[];
  teams: Team[];
  presentations: Presentation[];
  /** The caller's own project ids — the student banner's team(s). */
  mine: number[];
  queueStarts: QueueStart[];
  /** Send it back as `base` on the next save; `null` if never saved. */
  savedAt: string | null;
  /** Staff only: the weekly modules a block may use. */
  classBlocks?: ClassBlock[];
  /** Staff only: blocks 1–6 with their bell times. */
  bell?: Record<string, { start: string; end: string }>;
}

/** `PUT /api/homes/:offeringId/presentations`. Order in `presentations` is
 *  position within each round; anything left out is deleted. */
export interface ScheduleBody {
  base: string | null;
  blocks: Omit<Block, "slots">[];
  presentations: {
    projectId: number;
    round: number;
    pin: { blockId: string; slot: number } | null;
  }[];
  queueStarts: QueueStart[];
}

/** One row of `POST …/presentations/preview`: where a team would land if the
 *  body were saved. In the body's order. */
export interface PreviewRow {
  /** `null`: a team this body adds. */
  id: string | null;
  projectId: number;
  round: number;
  position: number;
  state: PresentationState;
  pin: { blockId: string; slot: number } | null;
  estimate: Estimate | null;
  pinMissed: boolean;
}

export interface PreviewPayload {
  blocks: Block[];
  presentations: PreviewRow[];
}

/* ── Proyecto grades (`api/src/offerings/project-grades.ts`, F46) ────────── */

export type ProjectGradeValue =
  "10" | "9" | "8" | "7" | "6" | "pia" | "diciembre";

export interface ProjectRef {
  name: string;
  /** tic-registry's slug; `trackLabel` reads it. */
  track: string;
}

/** One row of `GET /api/homes/:offeringId/project-grades`. */
export interface GradeRow {
  studentId: number;
  name: string | null;
  surname: string | null;
  /** `NR4A`; `null` for someone who left. */
  course: string | null;
  projects: ProjectRef[];
  /** `false`: left the offering, still holds a grade here. */
  enrolled: boolean;
  grade: { value: ProjectGradeValue; visible: boolean } | null;
}

export interface ProjectGradesPayload {
  rows: GradeRow[];
  /** The year is closed (F35): render without controls. */
  locked: boolean;
}

/** `GET …/project-grades/mine`: `grade` is `null` unless visible (F50). */
export interface MyProjectGrade {
  grade: ProjectGradeValue | null;
  projects: ProjectRef[];
}

/** `PUT …/project-grades`. `value: null` clears. */
export type ProjectGradeEntry =
  | { studentId: number; value: null }
  | { studentId: number; value: ProjectGradeValue; visible: boolean };

/* ── Intensificación (December/February 2026) ───────────────────────────── */

/** One offering's teachers in one cell: date and period 1–6. */
export interface IntensificationEntry {
  id: string;
  date: string;
  block: number;
  offering: OfferingSummary;
  teachers: { id: number; name: string }[];
  ambito: string | null;
  note: string | null;
}

/** Everybody teaching this year, and what they teach — the form pre-loads
 *  an offering's own. */
export interface TeacherOption {
  id: number;
  name: string;
  offeringIds: number[];
}

/** `GET /api/intensificacion`: every entry for everybody, and `mine`, the
 *  offerings the caller is enrolled in. A teacher also gets the form's lists. */
export type IntensificationPayload =
  | {
      canEdit: true;
      entries: IntensificationEntry[];
      mine: number[];
      offerings: OfferingSummary[];
      teachers: TeacherOption[];
    }
  | { canEdit: false; entries: IntensificationEntry[]; mine: number[] };

export interface IntensificationBody {
  date: string;
  block: number;
  offeringId: number;
  teacherIds: number[];
  ambito: string | null;
  note: string | null;
}

/* ── Activities: tic-registry's rows, relayed by `/api/registry` (F52) ──── */

export interface ActivityGroup {
  id: number;
  label: string | null;
  slug: string;
  accepted_at: string | null;
  setup_done_at: string | null;
  setup_error: string | null;
  repo_url: string | null;
  members: { user_id: number }[];
}

/** `GET /api/registry/activity-runs/:id/students`. */
export interface RunStudent {
  id: number;
  name: string | null;
  surname: string | null;
  /** False for one still in a team who left the subject. */
  enrolled: boolean;
}

/** A group as its students are sent it: without why its set-up failed. */
export interface MyGroup extends Omit<
  ActivityGroup,
  "setup_error" | "members"
> {
  members: { user_id: number; name: string | null; surname: string | null }[];
}

/** `GET /api/registry/my/activities`. */
export interface MyActivity extends Omit<Activity, "runs"> {
  runs: ActivityRun<MyGroup>[];
}

export interface ActivityRun<Group = ActivityGroup> {
  id: number;
  offering_id: number;
  due_at: string | null;
  /** Null is a draft, a future date is scheduled. */
  published_at: string | null;
  ended_at: string | null;
  groups: Group[];
}

/** `GET /api/subjects/:id/grading` (F55): a run not listed is not marked. */
export interface Grading {
  /** Done or not done, or a mark from 1 to 10. Null is not marked. */
  type: "done" | "numeric" | null;
  /** Only a `done` one can be. */
  compulsory: boolean;
  /** Whether students can ask for a revision. */
  revisions: boolean;
  /** Until when, as the form holds it; empty is always. */
  revisionsUntil: string;
}

/** One student's, in one course's activity. */
export interface RunMark {
  studentId: number;
  /** 1 done and 0 not done, when that is how it is marked. Null is unmarked. */
  value: number | null;
  /** From an exam (F58): a 1, or no value in a recuperatorio. */
  absent: boolean;
  feedback: string;
}

/** `GET /api/homes/:oferta/runs/:run/marks` (F55). */
export interface RunMarks {
  type: "done" | "numeric";
  /** Null while students do not see them. */
  publishedAt: string | null;
  /** Who sits it, when it is not the whole course. */
  students: number[] | null;
  marks: RunMark[];
}

/** A recuperatorio: its mark replaces what the student got in what it covers. */
export interface Redo {
  id: string;
  /** The exam it came from (F58); null is one given by hand. */
  runId: number | null;
  title: string;
  value: number;
  feedback: string;
  /** Runs. */
  covers: number[];
}

export interface MarkedActivity {
  runId: number;
  activityId: number;
  title: string;
  type: "done" | "numeric";
  compulsory: boolean;
  published: boolean;
  revisions: boolean;
  revisionsUntil: string | null;
  /** An exam that is a recuperatorio (F58): the runs it covers. Null is any
   *  other activity. */
  covers: number[] | null;
}

/** A student's or their team's, about one activity. */
export interface Revision {
  id: string;
  runId: number;
  students: number[];
  requestedBy: number;
  requestedByName: string;
  reason: string;
  comment: string;
  requestedAt: string;
  /** Null while nobody answered. */
  answer: string | null;
  answeredAt: string | null;
}

export interface StudentMarks extends RunStudent {
  marks: (Omit<RunMark, "studentId"> & { runId: number })[];
  /** Oldest first. */
  redos: Redo[];
  /** As `api/src/offerings/year-mark.ts` counts it. */
  year: {
    done: number;
    total: number;
    marked: number | null;
    average: number | null;
    /** What each kind puts into it. */
    parts: { marked: number | null; done: number | null };
    passed: { done: number; total: number };
    compulsory: { done: number; total: number };
    final: number | null;
  };
}

/** `GET /api/homes/:oferta/marks` (F55). */
export interface CourseMarks {
  /** The marked activities' percentage. */
  weight: number;
  /** `students` is who sits it, when not everybody. */
  activities: (MarkedActivity & { students?: number[] | null })[];
  students: StudentMarks[];
  /** Oldest first. */
  revisions: Revision[];
}

/** `GET /api/homes/:oferta/marks/mine`: published marks only. */
export type OwnMarks = Omit<CourseMarks, "students"> & {
  /** Null for staff, who are not in the course. */
  student: StudentMarks | null;
};

export interface RepoResource {
  kind: "repo";
  template: string | null;
}

/** `GET /api/registry/subjects/:id/templates`. */
export interface Templates {
  /** Where they are; null as `new_url`, missing from an older tic-registry. */
  org_url?: string | null;
  /** giTIC's form for a new one; null when the subject has no org there. */
  new_url: string | null;
  templates: { name: string; private: boolean; url: string }[];
}

/** `POST /api/registry/activities`: all of it is saved, or none. */
export interface NewActivity {
  subject_id: number;
  title: string;
  slug: string;
  kind: "team" | "individual";
  resources: RepoResource[];
  students_form_teams: boolean;
  max_team_size: number | null;
  version: string;
  version_of: number | null;
  runs: {
    offering_id: number;
    due_at: string | null;
    published_at: string | null;
  }[];
}

export interface Activity {
  id: number;
  subject_id: number;
  title: string;
  /** BurocraTIC's; here the instructions took its place. */
  description: string;
  slug: string;
  kind: "team" | "individual";
  /** `template` null is an empty repo; no entry, no repo. */
  resources: RepoResource[];
  students_form_teams: boolean;
  max_team_size: number | null;
  version: string;
  /** The first version, on every later one. */
  version_of: number | null;
  archived_at: string | null;
  runs: ActivityRun[];
}
