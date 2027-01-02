import {
  and,
  arrayOverlaps,
  asc,
  desc,
  eq,
  inArray,
  isNull,
} from "drizzle-orm";
import type { Db } from "../db/client.js";
import { directoryActivityRun, directoryUser } from "../db/schema/directory.js";
import { runGrading } from "../db/schema/run-grading.js";
import { runResult } from "../db/schema/run-result.js";
import { runRevision } from "../db/schema/run-revision.js";
import { ApiError } from "../middleware/errors.js";

/** Asking for a mark to be looked at again (F55). It changes no mark: the
 *  teacher does, and answers. */

/** The 2026 campus's. */
export const REASONS = [
  "Estaba sin hacer",
  "Quedó incompleto",
  "Para aprobar",
  "Para mejorar nota",
  "Otro",
] as const;

export interface RunRevision {
  id: string;
  runId: number;
  students: number[];
  requestedBy: number;
  requestedByName: string;
  reason: string;
  comment: string;
  requestedAt: Date;
  answer: string | null;
  answeredAt: Date | null;
}

/** Oldest first. */
export async function listRevisions(
  db: Db,
  runIds: number[],
): Promise<RunRevision[]> {
  const rows = await db
    .select({
      id: runRevision.id,
      runId: runRevision.runId,
      students: runRevision.students,
      requestedBy: runRevision.requestedBy,
      name: directoryUser.name,
      surname: directoryUser.surname,
      reason: runRevision.reason,
      comment: runRevision.comment,
      requestedAt: runRevision.requestedAt,
      answer: runRevision.answer,
      answeredAt: runRevision.answeredAt,
    })
    .from(runRevision)
    .innerJoin(directoryUser, eq(directoryUser.id, runRevision.requestedBy))
    .where(inArray(runRevision.runId, runIds))
    .orderBy(asc(runRevision.requestedAt), asc(runRevision.id));
  return rows.map(({ name, surname, ...row }) => ({
    ...row,
    requestedByName: [name, surname].filter(Boolean).join(" "),
  }));
}

export interface RevisionInput {
  reason: string;
  comment: string;
}

export async function fileRevision(
  db: Db,
  offeringId: number,
  runId: number,
  /** Their team, or just them; the caller took it from tic-registry. */
  students: number[],
  requestedBy: number,
  input: RevisionInput,
): Promise<void> {
  await db.transaction(async (tx) => {
    // Locked, so of two at once the second sees the first.
    const [grading] = await tx
      .select({
        type: runGrading.type,
        publishedAt: runGrading.resultsPublishedAt,
        revisions: runGrading.revisions,
        until: runGrading.revisionsUntil,
      })
      .from(runGrading)
      .where(
        and(
          eq(runGrading.runId, runId),
          inArray(
            runGrading.runId,
            tx
              .select({ id: directoryActivityRun.id })
              .from(directoryActivityRun)
              .where(eq(directoryActivityRun.offeringId, offeringId)),
          ),
        ),
      )
      .for("update");
    if (!grading?.publishedAt) {
      throw new ApiError(
        404,
        "not_found",
        "Esa actividad no tiene notas publicadas.",
      );
    }
    if (!grading.revisions) {
      throw new ApiError(
        409,
        "revisions_closed",
        "Esa actividad no acepta pedidos de revisión.",
      );
    }
    if (grading.until && grading.until < new Date()) {
      throw new ApiError(
        409,
        "revisions_closed",
        "Ya pasó la fecha límite para pedir revisión.",
      );
    }
    // A class activity with nothing recorded counts as a cross, which is a mark.
    if (grading.type === "numeric") {
      const [mark] = await tx
        .select({ value: runResult.value, absent: runResult.absent })
        .from(runResult)
        .where(
          and(eq(runResult.runId, runId), eq(runResult.studentId, requestedBy)),
        )
        .orderBy(desc(runResult.recordedAt))
        .limit(1);
      if (!mark || (mark.value === null && !mark.absent)) {
        throw new ApiError(
          409,
          "not_marked",
          "Esa actividad todavía no tiene tu nota.",
        );
      }
    }
    const open = await tx
      .select({ id: runRevision.id })
      .from(runRevision)
      .where(
        and(
          eq(runRevision.runId, runId),
          isNull(runRevision.answeredAt),
          arrayOverlaps(runRevision.students, students),
        ),
      )
      .limit(1);
    if (open.length > 0) {
      throw new ApiError(
        409,
        "revision_open",
        "Ya hay un pedido de revisión sin responder.",
      );
    }
    await tx
      .insert(runRevision)
      .values({ ...input, runId, students, requestedBy });
  });
}

export async function answerRevision(
  db: Db,
  offeringId: number,
  id: string,
  answeredBy: number,
  answer: string,
): Promise<void> {
  const answered = await db
    .update(runRevision)
    .set({ answer, answeredBy, answeredAt: new Date() })
    .where(
      and(
        eq(runRevision.id, id),
        inArray(
          runRevision.runId,
          db
            .select({ id: directoryActivityRun.id })
            .from(directoryActivityRun)
            .where(eq(directoryActivityRun.offeringId, offeringId)),
        ),
      ),
    )
    .returning({ id: runRevision.id });
  if (answered.length === 0) {
    throw new ApiError(404, "not_found", "No encontramos ese pedido.");
  }
}

/** Who is in the caller's team for a run, from tic-registry's
 *  `/my/activities`; on their own if it has none. */
export function teamOf(
  activities: unknown,
  runId: number,
  userId: number,
): number[] {
  const mine = activities as {
    runs: { id: number; groups: { members: { user_id: number }[] }[] }[];
  }[];
  const members = mine
    .flatMap((one) => one.runs)
    .filter((run) => run.id === runId)
    .flatMap((run) => run.groups)
    .map((group) => group.members.map((one) => one.user_id))
    // Those one may still join come along with one's own.
    .find((ids) => ids.includes(userId));
  return members ?? [userId];
}

/** Bodies are client-supplied; this is the whole of what is accepted. */
export function checkRevision(raw: unknown): RevisionInput {
  const { reason, comment } = (raw ?? {}) as Record<string, unknown>;
  if (!(REASONS as readonly unknown[]).includes(reason)) {
    throw invalid("Elegí un motivo.");
  }
  const text = checkComment(comment);
  if (reason === "Otro" && text === "") throw invalid("Contá el motivo.");
  return { reason: reason as string, comment: text };
}

export function checkRevisionAnswer(raw: unknown): string {
  const text = checkComment(((raw ?? {}) as { answer?: unknown }).answer);
  if (text === "") throw invalid("La respuesta no puede quedar vacía.");
  return text;
}

function checkComment(raw: unknown): string {
  if (typeof raw !== "string" || raw.length > 2000) {
    throw invalid("El comentario es un texto de hasta 2000 letras.");
  }
  return raw.trim();
}

function invalid(message: string): ApiError {
  return new ApiError(400, "invalid_body", message);
}
