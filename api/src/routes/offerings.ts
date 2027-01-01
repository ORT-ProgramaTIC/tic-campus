import { Router, type RequestHandler } from "express";
import type { Db } from "../db/client.js";
import { excusedRuns, readExams } from "../library/exams.js";
import { ApiError } from "../middleware/errors.js";
import { actorFrom, capabilitiesFor, NONE } from "../offerings/access.js";
import {
  listActivated,
  listMine,
  resolveBySlug,
} from "../offerings/catalog.js";
import { readTimetable } from "../offerings/timetable.js";
import {
  findable,
  homeContent,
  readableArticle,
} from "../offerings/content.js";

/**
 * The public face of an offering (F6, F32).
 *
 * All five routes are mounted whether or not a login is configured: campus's
 * content is public (F4), and `/mine` answers 401 rather than 404 because the
 * session middleware is what refuses it — an unconfigured client secret makes
 * `/api/auth/*` disappear, not these.
 */

/**
 * `?year=2027`, or nothing at all.
 *
 * Absent means the **current** school year, which `directory.*` states as
 * `is_current` — never `new Date().getFullYear()`, which is the same answer
 * until it is not, in the weeks either side of a year change.
 *
 * Four digits, validated with a regex rather than zod: it is the whole of this
 * slice's input, and MEV validates path parameters the same way.
 */
function yearFrom(raw: unknown): number | undefined {
  if (raw === undefined) return undefined;
  if (typeof raw !== "string" || !/^\d{4}$/.test(raw)) {
    throw new ApiError(
      400,
      "invalid_year",
      "El año tiene que ser de 4 dígitos.",
    );
  }
  return Number(raw);
}

export interface OfferingGuards {
  /** Refuses without a session. */
  guard: RequestHandler;
  /** Attaches one if there is one, and never refuses. */
  maybeSession: RequestHandler;
}

export function createOfferingRoutes(
  db: Db,
  { guard, maybeSession }: OfferingGuards,
): Router {
  const router = Router();

  // Every offering campus has activated for a year: what an anonymous visitor
  // picks from (F6).
  router.get("/", (req, res, next) => {
    void (async () => {
      try {
        res.status(200).json(await listActivated(db, yearFrom(req.query.year)));
      } catch (cause) {
        next(cause);
      }
    })();
  });

  /** What the search looks in (F57). Public: only what anybody may read. */
  router.get("/findable", (_req, res, next) => {
    findable(db).then((all) => res.status(200).json(all), next);
  });

  /** Which activities are exams (F58). Public: a course's Home says so. */
  router.get("/exams", (_req, res, next) => {
    readExams(db).then((all) => res.status(200).json(all), next);
  });

  router.get("/mine/excused", guard, (req, res, next) => {
    excusedRuns(db, req.session!.record.userId).then(
      (all) => res.status(200).json(all),
      next,
    );
  });

  /** The week's classes (F61). Public; signed in, it says which are one's own. */
  router.get("/timetable", maybeSession, (req, res, next) => {
    const record = req.session?.record;
    const actor = record ? actorFrom(record.userId, record.claims) : null;
    readTimetable(db, actor).then((all) => res.status(200).json(all), next);
  });

  // Ahead of `/:year/:subject/:offering`, which would otherwise match `/mine`
  // as a year and answer 400 for it. Express routes in mount order.
  router.get("/mine", guard, (req, res, next) => {
    void (async () => {
      try {
        const { record } = req.session!;
        const actor = actorFrom(record.userId, record.claims);
        res
          .status(200)
          .json(await listMine(db, actor, yearFrom(req.query.year)));
      } catch (cause) {
        next(cause);
      }
    })();
  });

  router.get("/managed", guard, (req, res, next) => {
    const { record } = req.session!;
    const actor = actorFrom(record.userId, record.claims);
    listMine(db, actor, undefined, true).then(
      (all) => res.status(200).json(all),
      next,
    );
  });

  /**
   * A public URL, resolved (F32) — with what this caller may do with it (F5).
   *
   * The capabilities ride along because every client that opens a home needs
   * them to decide what to render, and asking separately would be a second
   * round trip that can disagree with the first. Anonymous callers get all
   * three false rather than a missing key, so there is no shape to branch on.
   */
  router.get("/:year/:subject/:offering", maybeSession, (req, res, next) => {
    void (async () => {
      try {
        const year = yearFrom(req.params.year);
        if (year === undefined)
          throw new ApiError(404, "not_found", "No encontrado.");
        const offering = await resolveBySlug(
          db,
          year,
          String(req.params.subject),
          String(req.params.offering),
        );
        if (!offering) {
          throw new ApiError(
            404,
            "not_found",
            "No encontramos esa materia. Puede que le hayan cambiado el nombre.",
          );
        }
        const session = req.session;
        const can = session
          ? await capabilitiesFor(
              db,
              actorFrom(session.record.userId, session.record.claims),
              offering.offeringId,
              offering.subjectId,
            )
          : NONE;
        const content = await homeContent(
          db,
          offering.offeringId,
          offering.subjectId,
          can,
        );
        res.status(200).json({ ...offering, can, ...content });
      } catch (cause) {
        next(cause);
      }
    })();
  });

  /**
   * The fourth segment: one article of one offering (F32).
   *
   * Public, like the home it hangs off (F4) — with two exceptions that both
   * answer **404 rather than 403**: a use whose `publishedAt` has not arrived,
   * and one marked `restricted`. A 403 would confirm the article is there,
   * which for an exam statement or a solution is most of what somebody
   * fishing wanted to know.
   *
   * **The body is the published version**, never the draft, so every offering
   * using the article reads the same text (F8). It is Markdown exactly as the
   * teacher typed it: the directives are the renderer's to understand (F7).
   */
  router.get(
    "/:year/:subject/:offering/:article",
    maybeSession,
    (req, res, next) => {
      void (async () => {
        try {
          const year = yearFrom(req.params.year);
          if (year === undefined) throw notFound();
          const offering = await resolveBySlug(
            db,
            year,
            String(req.params.subject),
            String(req.params.offering),
          );
          if (!offering) throw notFound();

          const session = req.session;
          const can = session
            ? await capabilitiesFor(
                db,
                actorFrom(session.record.userId, session.record.claims),
                offering.offeringId,
                offering.subjectId,
              )
            : NONE;
          const found = await readableArticle(
            db,
            offering.offeringId,
            String(req.params.article),
            can,
          );
          if (!found) throw notFound();
          res.status(200).json({ ...found, can });
        } catch (cause) {
          next(cause);
        }
      })();
    },
  );

  return router;
}

function notFound(): ApiError {
  return new ApiError(404, "not_found", "No encontramos esa página.");
}
