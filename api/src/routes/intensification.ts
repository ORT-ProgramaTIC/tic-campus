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
 * the mount** (`index.ts`). Teachers read every entry and edit any of them; a
 * student reads the entries of the offerings they are enrolled in.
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
        const editor = await canEdit(req);
        const offerings = await currentOfferings(db);
        if (editor) {
          const [entries, teachers] = await Promise.all([
            listEntries(db, offerings),
            currentTeachers(db),
          ]);
          res.status(200).json({ canEdit: true, entries, offerings, teachers });
          return;
        }
        const mine = await enrolledOfferingIds(db, req.session!.record.userId);
        res.status(200).json({
          canEdit: false,
          entries: await listEntries(db, offerings, mine),
        });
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
