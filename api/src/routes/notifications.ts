import { Router } from "express";
import type { Db } from "../db/client.js";
import { actorFrom } from "../offerings/access.js";
import {
  checkSeen,
  markSeen,
  myNotifications,
} from "../offerings/notifications.js";

/** The bell (F30), mounted behind `guard`: always the caller's own. */
export function createNotificationRoutes(db: Db): Router {
  const router = Router();

  router.get("/", (req, res, next) => {
    const { record } = req.session!;
    myNotifications(db, actorFrom(record.userId, record.claims)).then(
      (bell) => res.status(200).json(bell),
      next,
    );
  });

  router.post("/seen", (req, res, next) => {
    void (async () => {
      try {
        const until = checkSeen(req.body);
        await markSeen(db, req.session!.record.userId, until);
        res.status(200).json({ saved: true });
      } catch (cause) {
        next(cause);
      }
    })();
  });

  return router;
}
