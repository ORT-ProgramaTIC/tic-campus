import { Router, type RequestHandler, type Request } from "express";
import multer from "multer";
import type { Db } from "../db/client.js";
import {
  checkArticle,
  checkCourse,
  listLibrary,
  orderArticles,
  readArticle,
  readVersion,
  saveArticle,
  saveInstructions,
  setArchived,
  changeCourse,
} from "../library/articles.js";
import {
  checkCovers,
  checkPaper,
  deletePaper,
  examPapers,
  publishPapers,
  saveExam,
  savePaper,
} from "../library/exams.js";
import { checkGrading, readGrading, writeGrading } from "../library/grading.js";
import {
  checkMaterial,
  deleteMaterial,
  readMaterial,
  writeMaterial,
} from "../library/material.js";
import {
  checkUnits,
  deleteUnit,
  isUuid,
  readProgram,
  writeProgram,
} from "../library/program.js";
import {
  checkFilename,
  checkMediaType,
  listUploads,
  saveUpload,
} from "../library/uploads.js";
import { ApiError } from "../middleware/errors.js";
import { actorFrom, teachesSubject } from "../offerings/access.js";

/**
 * F9's 20 MB, on its own parser. `index.ts` keeps JSON at 1 MB.
 *
 * **`defParamCharset` is not optional here.** busboy's default is `latin1`, and
 * these are Spanish filenames: `Guía de TPs.pdf` arrives as `GuÃ­a de TPs.pdf`,
 * is stored that way, and comes back out of the database mojibaked forever.
 * Measured against multer 2.4.0 before it was set.
 */
const multipart = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 1 },
  defParamCharset: "utf8",
});

/**
 * A subject's library: its articles and its program (F7, F8, F11, F15).
 *
 * **Scoped to a subject, not to an offering**, because that is what the library
 * is. Editing it is `editLibrary` (F5): teaching *any* offering of the subject,
 * in any year. A teacher fixing a typo in a 2026 article does not have to
 * still be teaching 2026.
 *
 * Nothing here reads or writes an offering. What an offering *does* with an
 * article — where it sits, when it appears, who may read it — is `/api/homes`.
 */

/** A `directory.subject` id: tic-auth's integers, same shape as an offering's. */
function subjectIdFrom(raw: string): number {
  if (!/^\d{1,9}$/.test(raw)) {
    throw new ApiError(404, "not_found", "No encontrado.");
  }
  return Number(raw);
}

function uuidFrom(raw: string): string {
  if (!isUuid(raw)) throw new ApiError(404, "not_found", "No encontrado.");
  return raw;
}

export function createLibraryRoutes(
  db: Db,
  guard: RequestHandler,
  uploadsDir: string,
): Router {
  const router = Router();
  router.use(guard);

  /**
   * Every route here answers for one subject, so the gate is one helper rather
   * than a middleware: `req.params.subjectId` is the router's own parameter and
   * a middleware would have to re-parse it to say anything useful.
   *
   * 403 and never 401 — the person is signed in and refused.
   */
  async function mustEdit(req: Request): Promise<number> {
    const subjectId = subjectIdFrom(String(req.params.subjectId));
    const { record } = req.session!;
    const may = await teachesSubject(
      db,
      actorFrom(record.userId, record.claims),
      subjectId,
    );
    if (!may) {
      throw new ApiError(
        403,
        "forbidden",
        "Esto lo edita quien da esta materia.",
      );
    }
    return subjectId;
  }

  router.get("/:subjectId/articles", (req, res, next) => {
    void (async () => {
      try {
        const subjectId = await mustEdit(req);
        res.status(200).json(await listLibrary(db, subjectId));
      } catch (cause) {
        next(cause);
      }
    })();
  });

  router.post("/:subjectId/articles", (req, res, next) => {
    void (async () => {
      try {
        const subjectId = await mustEdit(req);
        const saved = await saveArticle(
          db,
          subjectId,
          null,
          actorFrom(req.session!.record.userId, req.session!.record.claims),
          checkArticle(req.body),
        );
        res.status(201).json(saved);
      } catch (cause) {
        next(cause);
      }
    })();
  });

  // Above `/:articleId`, which would take `order` for an id.
  router.put("/:subjectId/articles/order", (req, res, next) => {
    void (async () => {
      try {
        const subjectId = await mustEdit(req);
        const { ids } = (req.body ?? {}) as { ids?: unknown };
        if (!Array.isArray(ids) || ids.length > 1000 || !ids.every(isUuid)) {
          throw new ApiError(
            400,
            "invalid_body",
            "`ids` es una lista de artículos.",
          );
        }
        await orderArticles(db, subjectId, ids);
        res.status(200).json({ ordered: true });
      } catch (cause) {
        next(cause);
      }
    })();
  });

  router.get("/:subjectId/articles/:articleId", (req, res, next) => {
    void (async () => {
      try {
        const subjectId = await mustEdit(req);
        const found = await readArticle(
          db,
          subjectId,
          uuidFrom(req.params.articleId),
        );
        if (!found) {
          throw new ApiError(404, "not_found", "No encontramos ese artículo.");
        }
        res.status(200).json(found);
      } catch (cause) {
        next(cause);
      }
    })();
  });

  router.put("/:subjectId/articles/:articleId", (req, res, next) => {
    void (async () => {
      try {
        const subjectId = await mustEdit(req);
        const saved = await saveArticle(
          db,
          subjectId,
          uuidFrom(req.params.articleId),
          actorFrom(req.session!.record.userId, req.session!.record.claims),
          checkArticle(req.body),
        );
        res.status(200).json(saved);
      } catch (cause) {
        next(cause);
      }
    })();
  });

  router.get(
    "/:subjectId/articles/:articleId/versions/:versionId",
    (req, res, next) => {
      void (async () => {
        try {
          const subjectId = await mustEdit(req);
          const version = await readVersion(
            db,
            subjectId,
            uuidFrom(req.params.articleId),
            uuidFrom(req.params.versionId),
          );
          if (!version) {
            throw new ApiError(404, "not_found", "No encontramos esa versión.");
          }
          res.status(200).json(version);
        } catch (cause) {
          next(cause);
        }
      })();
    },
  );

  router.patch(
    "/:subjectId/articles/:articleId/courses/:offeringId",
    (req, res, next) => {
      void (async () => {
        try {
          const subjectId = await mustEdit(req);
          const { record } = req.session!;
          await changeCourse(
            db,
            subjectId,
            uuidFrom(req.params.articleId),
            subjectIdFrom(req.params.offeringId),
            actorFrom(record.userId, record.claims),
            checkCourse(req.body),
          );
          res.status(200).json({ saved: true });
        } catch (cause) {
          next(cause);
        }
      })();
    },
  );

  router.delete("/:subjectId/articles/:articleId", (req, res, next) => {
    void (async () => {
      try {
        const subjectId = await mustEdit(req);
        await setArchived(db, subjectId, uuidFrom(req.params.articleId), true);
        res.status(200).json({ archived: true });
      } catch (cause) {
        next(cause);
      }
    })();
  });

  router.post("/:subjectId/articles/:articleId/restore", (req, res, next) => {
    void (async () => {
      try {
        const subjectId = await mustEdit(req);
        await setArchived(db, subjectId, uuidFrom(req.params.articleId), false);
        res.status(200).json({ archived: false });
      } catch (cause) {
        next(cause);
      }
    })();
  });

  // The title is tic-registry's, so the body carries none.
  router.put(
    "/:subjectId/activities/:activityId/instructions",
    (req, res, next) => {
      void (async () => {
        try {
          const subjectId = await mustEdit(req);
          const { record } = req.session!;
          const saved = await saveInstructions(
            db,
            subjectId,
            subjectIdFrom(req.params.activityId),
            actorFrom(record.userId, record.claims),
            checkArticle({ ...req.body, title: "-" }),
          );
          res.status(200).json(saved);
        } catch (cause) {
          next(cause);
        }
      })();
    },
  );

  router.put("/:subjectId/exams/:activityId", (req, res, next) => {
    void (async () => {
      try {
        const subjectId = await mustEdit(req);
        await saveExam(
          db,
          subjectId,
          subjectIdFrom(req.params.activityId),
          checkCovers(req.body),
        );
        res.status(204).end();
      } catch (cause) {
        next(cause);
      }
    })();
  });

  const PAPERS = "/:subjectId/exams/:activityId/papers";

  router.get(PAPERS, (req, res, next) => {
    void (async () => {
      try {
        const subjectId = await mustEdit(req);
        const activityId = subjectIdFrom(req.params.activityId);
        res.status(200).json(await examPapers(db, subjectId, activityId));
      } catch (cause) {
        next(cause);
      }
    })();
  });

  router.post(PAPERS, (req, res, next) => {
    void (async () => {
      try {
        const subjectId = await mustEdit(req);
        const activityId = subjectIdFrom(req.params.activityId);
        await savePaper(db, subjectId, activityId, null, checkPaper(req.body));
        res.status(204).end();
      } catch (cause) {
        next(cause);
      }
    })();
  });

  router.put(`${PAPERS}/:paperId`, (req, res, next) => {
    void (async () => {
      try {
        await savePaper(
          db,
          await mustEdit(req),
          subjectIdFrom(String(req.params.activityId)),
          uuidFrom(String(req.params.paperId)),
          checkPaper(req.body),
        );
        res.status(204).end();
      } catch (cause) {
        next(cause);
      }
    })();
  });

  router.delete(`${PAPERS}/:paperId`, (req, res, next) => {
    void (async () => {
      try {
        await deletePaper(
          db,
          await mustEdit(req),
          subjectIdFrom(String(req.params.activityId)),
          uuidFrom(String(req.params.paperId)),
        );
        res.status(204).end();
      } catch (cause) {
        next(cause);
      }
    })();
  });

  router.put(
    "/:subjectId/exams/:activityId/papers-published/:runId",
    (req, res, next) => {
      void (async () => {
        try {
          await publishPapers(
            db,
            await mustEdit(req),
            subjectIdFrom(req.params.activityId),
            subjectIdFrom(req.params.runId),
            (req.body as { published?: unknown } | undefined)?.published ===
              true,
          );
          res.status(204).end();
        } catch (cause) {
          next(cause);
        }
      })();
    },
  );

  router.get("/:subjectId/grading", (req, res, next) => {
    void (async () => {
      try {
        res.status(200).json(await readGrading(db, await mustEdit(req)));
      } catch (cause) {
        next(cause);
      }
    })();
  });

  router.put("/:subjectId/grading", (req, res, next) => {
    void (async () => {
      try {
        const subjectId = await mustEdit(req);
        const { runs } = (req.body ?? {}) as { runs?: unknown };
        await writeGrading(db, subjectId, checkGrading(runs));
        res.status(200).json(await readGrading(db, subjectId));
      } catch (cause) {
        next(cause);
      }
    })();
  });

  router.get("/:subjectId/program", (req, res, next) => {
    void (async () => {
      try {
        res.status(200).json(await readProgram(db, await mustEdit(req)));
      } catch (cause) {
        next(cause);
      }
    })();
  });

  /**
   * The whole list in one call: array order is the order (F15).
   *
   * **It never deletes.** A teacher saving a list they loaded before a
   * colleague added a unit would otherwise wipe that unit, and with it every
   * article filed under it — silently, and with no version history to recover
   * from. Removing one is the `DELETE` below.
   */
  router.put("/:subjectId/program", (req, res, next) => {
    void (async () => {
      try {
        const subjectId = await mustEdit(req);
        const body = (req.body ?? {}) as Record<string, unknown>;
        res
          .status(200)
          .json(await writeProgram(db, subjectId, checkUnits(body.units)));
      } catch (cause) {
        next(cause);
      }
    })();
  });

  router.delete("/:subjectId/program/:unitId", (req, res, next) => {
    void (async () => {
      try {
        const subjectId = await mustEdit(req);
        await deleteUnit(db, subjectId, uuidFrom(req.params.unitId));
        res.status(200).json({ deleted: true });
      } catch (cause) {
        next(cause);
      }
    })();
  });

  router.get("/:subjectId/material", (req, res, next) => {
    void (async () => {
      try {
        res.status(200).json(await readMaterial(db, await mustEdit(req)));
      } catch (cause) {
        next(cause);
      }
    })();
  });

  router.put("/:subjectId/material", (req, res, next) => {
    void (async () => {
      try {
        const subjectId = await mustEdit(req);
        const { material } = (req.body ?? {}) as { material?: unknown };
        res
          .status(200)
          .json(await writeMaterial(db, subjectId, checkMaterial(material)));
      } catch (cause) {
        next(cause);
      }
    })();
  });

  router.delete("/:subjectId/material/:materialId", (req, res, next) => {
    void (async () => {
      try {
        const subjectId = await mustEdit(req);
        await deleteMaterial(db, subjectId, uuidFrom(req.params.materialId));
        res.status(200).json({ deleted: true });
      } catch (cause) {
        next(cause);
      }
    })();
  });

  /**
   * The subject's files (F9). Here rather than in a router of their own
   * because an upload is library — the same subject, the same `editLibrary`
   * gate, the same `mustEdit`. Only *serving* them is elsewhere, and only
   * because that read must not be behind `guard`.
   *
   * **There is no `DELETE`.** Nothing here knows which articles reference a
   * file — the reference is Markdown, which the api does not parse (F7, F44) —
   * so a delete would break articles silently and with nothing to restore
   * from, unlike an article's own version history (F11). It waits for an
   * editor that can show a teacher where a file is used.
   */
  router.get("/:subjectId/uploads", (req, res, next) => {
    void (async () => {
      try {
        res.status(200).json(await listUploads(db, await mustEdit(req)));
      } catch (cause) {
        next(cause);
      }
    })();
  });

  /**
   * `multipart/form-data`, field `file`, **20 MB** (F9) — a different parser
   * and a different limit from the 1 MB `express.json()` in `index.ts`, and
   * deliberately so: that cap is for an article's Markdown.
   *
   * The parser is mounted on this one route and never with `router.use`, so no
   * other route in this file grows a multipart body.
   *
   * ponytail: `memoryStorage` buffers the whole 20 MB before it is written.
   * One file at a time from a handful of teachers is nothing; move to
   * `diskStorage` if that stops being true.
   */
  router.post(
    "/:subjectId/uploads",
    multipart.single("file"),
    (req, res, next) => {
      void (async () => {
        try {
          const subjectId = await mustEdit(req);
          const file = req.file;
          if (!file) {
            throw new ApiError(
              400,
              "invalid_upload",
              "Falta el archivo — mandalo en el campo «file».",
            );
          }
          const { record } = req.session!;
          res.status(201).json(
            await saveUpload(db, uploadsDir, subjectId, record.userId, {
              filename: checkFilename(file.originalname),
              mediaType: checkMediaType(file.mimetype),
              bytes: file.buffer,
            }),
          );
        } catch (cause) {
          next(cause);
        }
      })();
    },
  );

  return router;
}
