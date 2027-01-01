import { useQueries, useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  CalendarClock,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Megaphone,
  MessageCircleQuestion,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { BLOCKS, blockTime, formatDue } from "../activities/dates.ts";
import { PILL } from "../activities/teams.tsx";
import {
  activitiesQuery,
  announcementsQuery,
  articlesQuery,
  courseMarksQuery,
  examsQuery,
  excusedQuery,
  myActivitiesQuery,
  offeringQuery,
  timetableQuery,
  useMe,
  useMyOfferings,
} from "../api/queries.ts";
import type { MyOffering } from "../api/types.ts";
import { rotationName } from "../labels.ts";
import { BAR, FRAME } from "../panel.tsx";
import { Problem } from "../problem.tsx";
import { AnnouncementItem, NewAnnouncement } from "./announcements.tsx";
import { Calendar } from "./calendar.tsx";
import { daysLeft, runsIn, toAccept, toMark, upcoming } from "./due.ts";
import { isProyecto } from "./materias.tsx";
import {
  at,
  classDetail,
  className,
  currentHalf,
  DAYS,
  inHalf,
  schoolDay,
} from "./timetable.ts";

/**
 * Inicio: what waits for the caller across their subjects. One page for
 * everybody: a tile shows for whoever it has something for, so who teaches one
 * subject and studies another gets both kinds.
 */

const subjectPath = (offering: MyOffering) =>
  offering.path.slice(0, offering.path.lastIndexOf("/"));
const dashboard = (offering: MyOffering) =>
  `/dashboard${subjectPath(offering)}`;
const courseName = (offering: MyOffering) =>
  `${offering.subjectName} · ${rotationName(offering)}`;
const idsOf = (offerings: MyOffering[]) =>
  new Set(offerings.map((one) => one.offeringId));

export function Inicio() {
  const me = useMe().data?.me;
  const offerings = useMyOfferings();
  const mine = (offerings.data ?? []).filter((one) => !isProyecto(one));
  const taught = mine.filter((one) => one.roles.includes("teacher"));
  const studied = mine.filter((one) => one.roles.includes("student"));
  const byId = new Map(mine.map((one) => [one.offeringId, one]));

  const own = useQuery({ ...myActivitiesQuery, enabled: studied.length > 0 });
  const all = useQuery({ ...activitiesQuery, enabled: taught.length > 0 });
  const pages = useQueries({
    queries: studied.map((one) => {
      const [year, subject, offering] = one.path.slice(1).split("/");
      return offeringQuery(year, subject, offering);
    }),
  });
  const marks = useQueries({
    queries: taught
      .filter((one) => one.marks)
      .map((one) => courseMarksQuery(one.offeringId)),
  });
  const articles = useQueries({
    queries: [...new Set(taught.map((one) => one.subjectId))].map((id) =>
      articlesQuery(id),
    ),
  });

  const exams = useQuery(examsQuery);
  const excused = useQuery({ ...excusedQuery, enabled: studied.length > 0 });
  const announcements = useQuery(announcementsQuery);
  const timetable = useQuery(timetableQuery);
  const posts = taught.length > 0 || !!me?.roles.includes("admin");

  const reads = [
    offerings,
    exams,
    excused,
    announcements,
    timetable,
    own,
    all,
    ...pages,
    ...marks,
    ...articles,
  ];
  const error = reads.find((one) => one.error)?.error;
  // All at once, so no tile moves another while they arrive.
  if (reads.some((one) => one.isLoading)) return null;

  const now = new Date();
  const studying = runsIn(own.data ?? [], idsOf(studied)).filter(
    ({ run }) => !excused.data?.has(run.id),
  );
  const teaching = runsIn(all.data ?? [], idsOf(taught));

  /** Its page in the course, once it has instructions. */
  const pageOf = (activityId: number, offering: MyOffering) => {
    const slug = pages
      .find((one) => one.data?.offeringId === offering.offeringId)
      ?.data?.articles.find((one) => one.activityId === activityId)?.slug;
    return `${offering.path}/home${slug ? `/${slug}` : ""}`;
  };

  const isExam = (id: number) => !!exams.data?.has(id);
  const kindOf = (id: number) => {
    const covers = exams.data?.get(id);
    return !covers ? "" : covers.length ? "Recuperatorio · " : "Examen · ";
  };

  const dated = [
    ...studying.map(({ activity, run }) => {
      const offering = byId.get(run.offering_id)!;
      return {
        run,
        title: activity.title,
        of: kindOf(activity.id) + offering.subjectName,
        to: pageOf(activity.id, offering),
      };
    }),
    ...teaching
      // A draft has nobody working on it.
      .filter(({ run }) => run.published_at)
      .map(({ activity, run }) => {
        const offering = byId.get(run.offering_id)!;
        return {
          run,
          title: activity.title,
          of: kindOf(activity.id) + courseName(offering),
          to: `${dashboard(offering)}/actividades/${activity.id}`,
        };
      }),
  ];
  const due = upcoming(dated, now);
  // An admin is sent every course's. Proyecto's do show.
  const ids = idsOf(offerings.data ?? []);
  const told = (announcements.data ?? []).filter(
    (one) => !one.ended && (one.offerings?.some((id) => ids.has(id)) ?? true),
  );
  const accept = toAccept(
    studying.filter(({ activity }) => !isExam(activity.id)),
    me?.id ?? 0,
  );
  const fresh = pages.flatMap(({ data }) =>
    data
      ? data.articles
          .filter((one) => one.isNew && one.public)
          .map((article) => ({ article, page: data }))
      : [],
  );
  const marking = toMark(
    teaching,
    marks.flatMap((one) => one.data ?? []),
    now,
  );
  const revisions = taught.filter((one) => one.marks && one.openRevisions > 0);
  const scheduled = articles
    .flatMap((one) => one.data ?? [])
    .filter((one) => !one.archivedAt && one.published)
    .flatMap((article) =>
      article.courses
        .filter(
          ({ offeringId, publishedAt }) =>
            taught.some((one) => one.offeringId === offeringId) &&
            publishedAt &&
            new Date(publishedAt) > now,
        )
        .map((course) => ({ article, course })),
    )
    .sort(
      (a, b) =>
        Date.parse(a.course.publishedAt!) - Date.parse(b.course.publishedAt!),
    );

  const news = (told.length > 0 || posts) && (
    <Tile
      title="Anuncios"
      icon={Megaphone}
      tone="bg-lilac-300"
      empty="No hay anuncios."
      end={posts && <NewAnnouncement dark />}
    >
      {told.map((one) => (
        <li key={one.id} className="px-6 py-3">
          <AnnouncementItem announcement={one} />
        </li>
      ))}
    </Tile>
  );

  const week = inHalf(
    (timetable.data ?? []).filter((one) => one.mine),
    currentHalf(now),
  );
  const { day, isToday } = schoolDay(now);
  const classes = week.length > 0 && (
    <Tile
      title={isToday ? "Hoy" : DAYS.find((one) => one.value === day)!.label}
      icon={CalendarDays}
      tone="bg-mint-soft"
      empty="No hay clases."
      end={
        <Link
          to="/horario"
          className="rounded-xl bg-lilac-300 px-3 py-1.5 text-sm font-medium text-ink hover:bg-lilac-500 hover:text-white"
        >
          Horario
        </Link>
      }
    >
      {BLOCKS.flatMap((start, index) =>
        at(week, day, index + 1).map((one) => (
          <Row
            key={`${start} ${one.offeringId}`}
            to={
              offerings.data?.find((of) => of.offeringId === one.offeringId)
                ?.path ?? "/horario"
            }
            title={className(one)}
            of={[
              `${start} a ${blockTime(start, "end")}`,
              classDetail({ ...one, teachers: [] }),
            ]
              .filter(Boolean)
              .join(" · ")}
          />
        )),
      )}
    </Tile>
  );

  return (
    <>
      <h1 className="text-xl font-semibold">Inicio</h1>
      {error && <Problem error={error} />}
      {/* Whatever tiles there are fill each row between them. */}
      <div className="mt-4 flex flex-wrap gap-4">
        {marking.length > 0 && (
          <Tile
            title="A corregir"
            icon={ClipboardCheck}
            tone="bg-peach-soft"
            wide
          >
            {marking.map(({ activity, run, marked, total }) => {
              const offering = byId.get(run.offering_id)!;
              return (
                <Row
                  key={run.id}
                  to={`${dashboard(offering)}/actividades/${activity.id}/cursos/${run.id}/notas`}
                  date={run.due_at}
                  title={activity.title}
                  of={kindOf(activity.id) + courseName(offering)}
                >
                  <span className="text-sm text-ink-muted tabular-nums">
                    {marked} de {total}
                  </span>
                </Row>
              );
            })}
          </Tile>
        )}
        {/* After the first wide tile, whichever it is. */}
        {marking.length > 0 && classes}
        {marking.length > 0 && news}
        {revisions.length > 0 && (
          <Tile
            title="Revisiones"
            icon={MessageCircleQuestion}
            tone="bg-lilac-300"
          >
            {revisions.map((one) => (
              <Row
                key={one.offeringId}
                to={`${dashboard(one)}/revisiones`}
                title={one.subjectName}
                of={rotationName(one)}
              >
                <span className="rounded-full bg-lilac-700 px-2 py-0.5 text-xs font-semibold text-white tabular-nums">
                  {one.openRevisions}
                  <span className="sr-only"> pendientes</span>
                </span>
              </Row>
            ))}
          </Tile>
        )}
        <Tile
          title="Próximas fechas"
          icon={CalendarClock}
          tone="bg-lilac-300"
          wide
        >
          {due.map(({ run, title, of, to }) => {
            const left = daysLeft(run.due_at!, now);
            const soon = !left.startsWith("En");
            return (
              <Row
                key={`${to} ${run.id}`}
                to={to}
                date={run.due_at}
                soon={soon}
                title={title}
                of={of}
              >
                <span
                  className={`${PILL} ${soon ? "bg-amber-200 text-amber-900" : "bg-gray-100 text-gray-700"}`}
                >
                  {left}
                </span>
              </Row>
            );
          })}
        </Tile>
        {marking.length === 0 && classes}
        {marking.length === 0 && news}
        {mine.length > 0 && (
          <Calendar
            items={dated}
            row={({ run, title, of, to }) => (
              <Row
                key={`${to} ${run.id}`}
                to={to}
                date={run.due_at}
                title={title}
                of={of}
              />
            )}
          />
        )}
        {accept.length > 0 && (
          <Tile title="Por aceptar" icon={ClipboardList} tone="bg-peach-soft">
            {accept.map(({ activity, run }) => {
              const offering = byId.get(run.offering_id)!;
              return (
                <Row
                  key={run.id}
                  to={pageOf(activity.id, offering)}
                  title={activity.title}
                  of={offering.subjectName}
                />
              );
            })}
          </Tile>
        )}
        {fresh.length > 0 && (
          <Tile title="Nuevo" icon={Sparkles} tone="bg-mint-soft">
            {fresh.map(({ article, page }) => (
              <Row
                key={`${page.path}/${article.slug}`}
                to={`${page.path}/home/${article.slug}`}
                title={article.title}
                of={page.subjectName}
              />
            ))}
          </Tile>
        )}
        {scheduled.length > 0 && (
          <Tile title="Programado" icon={Clock} tone="bg-sky-soft">
            {scheduled.map(({ article, course }) => {
              const offering = byId.get(course.offeringId)!;
              return (
                <Row
                  key={`${article.id} ${course.offeringId}`}
                  to={`${offering.path}/home/${article.slug}`}
                  date={course.publishedAt}
                  title={article.title}
                  of={courseName(offering)}
                />
              );
            })}
          </Tile>
        )}
        {mine.length > 0 && (
          <Tile title="Mis materias" icon={BookOpen} tone="bg-sky-soft" wide>
            {[...Map.groupBy(mine, subjectPath).values()].map((courses) => {
              const teaches = courses.some((one) =>
                one.roles.includes("teacher"),
              );
              return (
                <li
                  key={courses[0].path}
                  className="flex flex-wrap items-center gap-x-4 gap-y-2 px-6 py-3"
                >
                  <Link
                    to={teaches ? dashboard(courses[0]) : courses[0].path}
                    className="min-w-0 flex-1 font-medium wrap-break-word hover:text-lilac-700"
                  >
                    {courses[0].subjectName}
                  </Link>
                  <span className="flex flex-wrap gap-2">
                    {courses.map((one) => (
                      <Link
                        key={one.path}
                        to={one.path}
                        aria-label={`${one.subjectName} ${rotationName(one)}`}
                        className="rounded-lg border border-lilac-300 bg-lilac-100 px-3 py-1 text-sm font-medium text-lilac-700 hover:bg-lilac-300 hover:text-ink"
                      >
                        {rotationName(one)}
                      </Link>
                    ))}
                  </span>
                </li>
              );
            })}
          </Tile>
        )}
      </div>
    </>
  );
}

function Tile({
  title,
  icon: Icon,
  tone,
  wide = false,
  end,
  empty = "No hay fechas.",
  children,
}: {
  title: string;
  icon: LucideIcon;
  /** Its icon's square. */
  tone: string;
  wide?: boolean;
  /** At the bar's other end. */
  end?: ReactNode;
  empty?: string;
  children: ReactNode[];
}) {
  return (
    <section
      className={`${FRAME} grow ${wide ? "basis-full lg:basis-[36rem]" : "basis-full sm:basis-72"}`}
    >
      <div className={BAR}>
        <span
          className={`grid size-8 shrink-0 place-items-center rounded-lg text-onyx ${tone}`}
        >
          <Icon className="size-4.5" aria-hidden />
        </span>
        <h2 className="min-w-0 flex-1">{title}</h2>
        {end}
      </div>
      {children.length === 0 ? (
        <p className="px-6 py-5 text-sm text-ink-muted">{empty}</p>
      ) : (
        <ul className="py-2">{children}</ul>
      )}
    </section>
  );
}

const DAY = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "short",
  timeZone: "America/Argentina/Buenos_Aires",
});

function Row({
  to,
  date,
  soon = false,
  title,
  of,
  children,
}: {
  to: string;
  date?: string | null;
  /** Today or tomorrow. */
  soon?: boolean;
  title: string;
  /** Its subject, and which course for a teacher. */
  of: string;
  children?: ReactNode;
}) {
  const parts = date && DAY.formatToParts(new Date(date));
  const part = (type: string) =>
    parts && parts.find((one) => one.type === type)?.value;
  return (
    <li>
      <Link
        to={to}
        className="flex items-center gap-4 px-6 py-3 hover:bg-lilac-50"
      >
        {date && (
          <time
            dateTime={date}
            className={`grid size-12 shrink-0 place-content-center rounded-xl text-center leading-none ${soon ? "bg-onyx text-white" : "bg-lilac-100 text-lilac-700"}`}
          >
            <span className="text-lg font-semibold">{part("day")}</span>
            <span className="text-xs">{part("month")}</span>
          </time>
        )}
        <span className="min-w-0 flex-1">
          <span className="block font-medium wrap-break-word">{title}</span>
          <span className="block text-sm wrap-break-word text-ink-muted">
            {of}
            {date && " "}
            {date && (
              <span className="whitespace-nowrap">
                · {formatDue(date).split(", ").at(-1)}
              </span>
            )}
          </span>
        </span>
        {children}
      </Link>
    </li>
  );
}
