import { useQuery } from "@tanstack/react-query";
import { Megaphone, Plus } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { formatDue, today } from "../activities/dates.ts";
import { CARD, LINK } from "../activities/page.tsx";
import { PILL, ROWS } from "../activities/teams.tsx";
import { FIELD, PRIMARY, SECONDARY, STATE_TONE } from "../activities/ui.ts";
import {
  announcementsQuery,
  useAnnouncementsChange,
  useMe,
  managedOfferingsQuery,
  useOfferings,
} from "../api/queries.ts";
import type {
  Announcement,
  MyOffering,
  OfferingSummary,
} from "../api/types.ts";
import { ConfirmButton } from "../confirm.tsx";
import { CourseFilter, useCourse } from "../course-filter.tsx";
import { rotationName } from "../labels.ts";
import { Text } from "../markdown.tsx";
import { BAR, FRAME } from "../panel.tsx";
import { Problem } from "../problem.tsx";
import { Toggle } from "../toggle.tsx";

/** Announcements (F56): a tile in Inicio, a card in each course's Home and a
 *  tab in the Dashboard. */

const courseName = (offering: OfferingSummary) =>
  `${offering.subjectName} · ${rotationName(offering)}`;

const DATE = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "short",
  // A calendar day, not an instant.
  timeZone: "UTC",
});

export function AnnouncementItem({
  announcement: one,
}: {
  announcement: Announcement;
}) {
  const offerings = useOfferings().data ?? [];
  const change = useAnnouncementsChange();
  const to = one.offerings
    ? offerings
        .filter(({ offeringId }) => one.offerings!.includes(offeringId))
        .map(courseName)
        .join(", ")
    : "Toda la escuela";
  return (
    <article>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="min-w-0 font-semibold wrap-break-word">{one.title}</h3>
        {one.ended && (
          <span className={`${PILL} ${STATE_TONE.Terminada}`}>Terminado</span>
        )}
      </div>
      <p className="text-xs wrap-break-word text-ink-muted">
        {to} · {one.author} · {formatDue(one.createdAt)}
        {one.canEdit && one.endsOn && (
          <>
            {" · "}
            <span className="whitespace-nowrap">
              Hasta: {DATE.format(new Date(one.endsOn))}
            </span>
          </>
        )}
      </p>
      <div className="mt-1 text-sm wrap-break-word">
        <Text under={2}>{one.body}</Text>
      </div>
      {one.canEdit && (
        <div className="mt-1 -ml-3 flex">
          <Editor announcement={one} />
          <ConfirmButton
            label="Borrar"
            question={`¿Borrar ${one.title}?`}
            run={() => change.mutateAsync({ method: "DELETE", id: one.id })}
          />
        </div>
      )}
    </article>
  );
}

/** `dark` is for a black title bar; `offeringId` is the course it starts with,
 *  on that course's page. */
export const NewAnnouncement = (look: {
  dark?: boolean;
  offeringId?: number;
}) => <Editor {...look} />;

/** The button and its popup: a new one, or this one's changes. */
function Editor({
  announcement,
  dark = false,
  offeringId,
}: {
  announcement?: Announcement;
  dark?: boolean;
  offeringId?: number;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  // Each opening starts from what is saved.
  const [opened, setOpened] = useState(0);
  // An admin's are every course.
  const { data: managed, error } = useQuery({
    ...managedOfferingsQuery,
    enabled: opened > 0,
  });
  const title = announcement ? "Editar anuncio" : "Nuevo anuncio";
  return (
    <>
      <button
        type="button"
        aria-label={announcement ? `Editar ${announcement.title}` : title}
        onClick={() => {
          setOpened(opened + 1);
          dialog.current?.showModal();
        }}
        className={
          announcement
            ? LINK
            : `${dark ? "rounded-xl bg-lilac-300 px-3 py-1.5 text-sm font-medium text-ink hover:bg-lilac-500 hover:text-white" : offeringId ? SECONDARY : PRIMARY} inline-flex items-center gap-1.5`
        }
      >
        {announcement ? (
          "Editar"
        ) : (
          <>
            <Plus className="size-4" aria-hidden />
            {offeringId ? title : "Nuevo"}
          </>
        )}
      </button>
      <dialog
        ref={dialog}
        aria-label={title}
        className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-3xl border border-line bg-card p-6 text-sm font-normal text-ink backdrop:bg-ink/40"
      >
        <h2 className="text-lg font-semibold">{title}</h2>
        {error && <Problem error={error} />}
        {/* What it starts with depends on them: without, the whole school. */}
        {opened > 0 && managed && (
          <Form
            key={opened}
            taught={managed.filter((one) => one.roles.includes("teacher"))}
            announcement={announcement}
            offeringId={offeringId}
            close={() => dialog.current?.close()}
          />
        )}
      </dialog>
    </>
  );
}

function Form({
  taught,
  announcement,
  offeringId,
  close,
}: {
  taught: MyOffering[];
  announcement?: Announcement;
  offeringId?: number;
  close: () => void;
}) {
  const isAdmin = !!useMe().data?.me.roles.includes("admin");
  // An admin may be changing somebody else's: its courses are there too.
  const already = (useOfferings().data ?? []).filter(
    (one) =>
      announcement?.offerings?.includes(one.offeringId) &&
      !taught.some(({ offeringId }) => offeringId === one.offeringId),
  );
  const courses: OfferingSummary[] = [...taught, ...already];
  const [title, setTitle] = useState(announcement?.title ?? "");
  const [body, setBody] = useState(announcement?.body ?? "");
  const [endsOn, setEndsOn] = useState(announcement?.endsOn ?? "");
  const [school, setSchool] = useState(
    announcement ? announcement.offerings === null : courses.length === 0,
  );
  const [chosen, setChosen] = useState(
    () =>
      new Set(
        announcement?.offerings ??
          (offeringId
            ? [offeringId]
            : courses.length === 1
              ? [courses[0].offeringId]
              : []),
      ),
  );
  const change = useAnnouncementsChange();
  const save = (event: FormEvent) => {
    event.preventDefault();
    change.mutate(
      {
        method: announcement ? "PUT" : "POST",
        id: announcement?.id,
        body: {
          title: title.trim(),
          body: body.trim(),
          offerings: school ? null : [...chosen],
          endsOn: endsOn || null,
        },
      },
      { onSuccess: close },
    );
  };
  return (
    <form onSubmit={save} className="mt-4 space-y-4">
      <label className="block font-medium">
        Título
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          required
          maxLength={200}
          className={FIELD}
        />
      </label>
      <label className="block font-medium">
        Texto
        <textarea
          rows={4}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          required
          maxLength={2000}
          className={FIELD}
        />
      </label>
      {isAdmin && courses.length > 0 && (
        <Toggle
          label="Para"
          options={[
            { value: "courses", label: "Cursos" },
            { value: "school", label: "Toda la escuela" },
          ]}
          value={school ? "school" : "courses"}
          onChange={(value) => setSchool(value === "school")}
        />
      )}
      {!school && (
        <fieldset>
          <legend className={isAdmin ? "sr-only" : "mb-1.5 font-medium"}>
            {isAdmin ? "Cursos" : "Para"}
          </legend>
          <div className="max-h-48 divide-y divide-line overflow-y-auto rounded-xl border border-line">
            {courses.map((one) => (
              <label
                key={one.offeringId}
                className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-lilac-50"
              >
                <input
                  type="checkbox"
                  checked={chosen.has(one.offeringId)}
                  onChange={(event) => {
                    const next = new Set(chosen);
                    if (event.target.checked) next.add(one.offeringId);
                    else next.delete(one.offeringId);
                    setChosen(next);
                  }}
                />
                {courseName(one)}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <label className="block font-medium">
        Mostrar hasta <span className="text-ink-muted">(opcional)</span>
        <input
          type="date"
          value={endsOn}
          // One that ended can be changed without moving its date.
          min={announcement?.ended ? undefined : today()}
          onChange={(event) => setEndsOn(event.target.value)}
          className={`${FIELD} block w-auto!`}
        />
      </label>
      {change.error && <Problem error={change.error} />}
      <div className="flex justify-end gap-3">
        <button type="button" onClick={close} className={SECONDARY}>
          Cancelar
        </button>
        <button
          type="submit"
          disabled={change.isPending || (!school && chosen.size === 0)}
          className={`${PRIMARY} disabled:opacity-60`}
        >
          {announcement ? "Guardar" : "Publicar"}
        </button>
      </div>
    </form>
  );
}

/** On a course's Home: its own, and the school's if it is this year's. */
export function CourseAnnouncements({ offeringId }: { offeringId: number }) {
  const all = useQuery(announcementsQuery).data ?? [];
  const current = !!useOfferings().data?.some(
    (one) => one.offeringId === offeringId,
  );
  const here = all.filter(
    (one) => !one.ended && (one.offerings?.includes(offeringId) ?? current),
  );
  if (here.length === 0) return null;
  return (
    <section className={FRAME}>
      <div className={BAR}>
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-lilac-300 text-onyx">
          <Megaphone className="size-4.5" aria-hidden />
        </span>
        <h2>Anuncios</h2>
      </div>
      <ul className="divide-y divide-line">
        {here.map((one) => (
          <li key={one.id} className="px-6 py-4">
            <AnnouncementItem announcement={one} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Dashboard › Anuncios: the subject's, those that ended too. */
export function AnnouncementsPage({ offerings }: { offerings: MyOffering[] }) {
  const { data, error } = useQuery(announcementsQuery);
  const chosen = useCourse(offerings);
  const courses = chosen ? [chosen] : offerings;
  const shown = data?.filter((one) =>
    courses.some(({ offeringId }) => one.offerings?.includes(offeringId)),
  );
  return (
    <section className={CARD}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <h1 className="text-xl font-semibold">Anuncios</h1>
        <CourseFilter courses={offerings} />
        <div className="ml-auto">
          <NewAnnouncement />
        </div>
      </div>
      {error && <Problem error={error} />}
      {shown?.length === 0 && (
        <p className="mt-4 text-sm text-ink-muted">No hay anuncios.</p>
      )}
      {!!shown?.length && (
        <ul className={ROWS}>
          {shown
            .toSorted((a, b) => Number(a.ended) - Number(b.ended))
            .map((one) => (
              <li key={one.id} className="px-4 py-3">
                <AnnouncementItem announcement={one} />
              </li>
            ))}
        </ul>
      )}
    </section>
  );
}
