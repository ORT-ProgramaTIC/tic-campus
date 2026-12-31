import { Router, type Request } from "express";
import type { Db } from "../db/client.js";
import { isUuid } from "../library/program.js";
import { actorFrom } from "../offerings/access.js";
import {
  checkAnnouncement,
  deleteAnnouncement,
  listAnnouncements,
  missing,
  saveAnnouncement,
} from "../offerings/announcements.js";

/** Announcements (F56), mounted behind `guard`. */
export function createAnnouncementRoutes(db: Db): Router {
  const router = Router();
  const actorOf = (req: Request) => {
    const { record } = req.session!;
    return actorFrom(record.userId, record.claims);
  };
  const idOf = (req: Request) => {
    const id = String(req.params.id);
    if (!isUuid(id)) throw missing();
    return id;
  };

  router.get("/", (req, res, next) => {
    listAnnouncements(db, actorOf(req)).then(
      (all) => res.status(200).json(all),
      next,
    );
  });

  router.post("/", (req, res, next) => {
    void (async () => {
      try {
        const input = checkAnnouncement(req.body);
        await saveAnnouncement(db, actorOf(req), null, input);
        res.status(201).json({ saved: true });
      } catch (cause) {
        next(cause);
      }
    })();
  });

  router.put("/:id", (req, res, next) => {
    void (async () => {
      try {
        const input = checkAnnouncement(req.body);
        await saveAnnouncement(db, actorOf(req), idOf(req), input);
        res.status(200).json({ saved: true });
      } catch (cause) {
        next(cause);
      }
    })();
  });

  router.delete("/:id", (req, res, next) => {
    void (async () => {
      try {
        await deleteAnnouncement(db, actorOf(req), idOf(req));
        res.status(200).json({ deleted: true });
      } catch (cause) {
        next(cause);
      }
    })();
  });

  return router;
}
