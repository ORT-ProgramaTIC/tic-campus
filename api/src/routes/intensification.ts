import { Router, type Request } from "express";
import type { Db } from "../db/client.js";
import { isUuid } from "../library/program.js";
import { ApiError } from "../middleware/errors.js";
import { actorFrom } from "../offerings/access.js";
import {
  canEditIntensification,
  checkEntry,
  checkPatch,
  createEntry,
  currentOfferings,
  currentTeachers,
  deleteEntry,
  enrolledOfferingIds,
  listEntries,
  updateEntry,
} from "../offerings/intensification.js";

/**
 * Intensificación (December/February 2026). Signed-in only; **the guard is on
 * the mount** (`index.ts`). Everybody signed in reads every entry — a student
 * also looks at other subjects', a tutor at all of them — and `mine` says
 * which offerings the caller is enrolled in, for the "Mis materias" view.
 * Teachers edit any entry.
 */
export function createIntensificationRoutes(db: Db): Router {
  const router = Router();

  async function canEdit(req: Request): Promise<boolean> {
    const { record } = req.session!;
    return canEditIntensification(db, actorFrom(record.userId, record.claims));
  }

  async function mustEdit(req: Request): Promise<void> {
    if (!(await canEdit(req))) {
      throw new ApiError(
        403,
        "forbidden",
        "La intensificación la cargan los docentes.",
      );
    }
  }

  function rowId(req: Request): string {
    const id = String(req.params.id);
    if (!isUuid(id)) throw new ApiError(404, "not_found", "No encontrado.");
    return id;
  }

  router.get("/", (req, res, next) => {
    void (async () => {
      try {
        const offerings = await currentOfferings(db);
        const [editor, entries, mine] = await Promise.all([
          canEdit(req),
          listEntries(db, offerings),
          enrolledOfferingIds(db, req.session!.record.userId),
        ]);
        if (editor) {
          const teachers = await currentTeachers(db);
          res
            .status(200)
            .json({ canEdit: true, entries, mine, offerings, teachers });
          return;
        }
        res.status(200).json({ canEdit: false, entries, mine });
      } catch (cause) {
        next(cause);
      }
    })();
  });

  router.post("/", (req, res, next) => {
    void (async () => {
      try {
        await mustEdit(req);
        const id = await createEntry(
          db,
          checkEntry(req.body),
          req.session!.record.userId,
        );
        res.status(201).json({ id });
      } catch (cause) {
        next(cause);
      }
    })();
  });

  router.patch("/:id", (req, res, next) => {
    void (async () => {
      try {
        await mustEdit(req);
        await updateEntry(db, rowId(req), checkPatch(req.body));
        res.status(204).end();
      } catch (cause) {
        next(cause);
      }
    })();
  });

  router.delete("/:id", (req, res, next) => {
    void (async () => {
      try {
        await mustEdit(req);
        await deleteEntry(db, rowId(req));
        res.status(204).end();
      } catch (cause) {
        next(cause);
      }
    })();
  });

  return router;
}
