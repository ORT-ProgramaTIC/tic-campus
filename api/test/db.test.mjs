import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { Pool } from "pg";
import { createDb } from "../dist/db/client.js";
import { runMigrations } from "../dist/db/migrate.js";
import {
  activate,
  deactivate,
  setUnlocked,
} from "../dist/offerings/activation.js";
import { capabilitiesFor, NONE } from "../dist/offerings/access.js";
import {
  activeHome,
  findable,
  homeContent,
  readableArticle,
  removeUse,
  useArticle,
} from "../dist/offerings/content.js";
import {
  listLibrary,
  orderArticles,
  readArticle,
  readVersion,
  saveArticle,
  saveInstructions,
  setArchived,
  changeCourse,
} from "../dist/library/articles.js";
import {
  checkRedo,
  deleteRedo,
  readCourseMarks,
  readOwnMarks,
  saveRedo,
  setMarksWeight,
} from "../dist/offerings/course-marks.js";
import {
  answerRevision,
  fileRevision,
} from "../dist/offerings/run-revisions.js";
import {
  publishRunMarks,
  readRunMarks,
  saveRunMark,
} from "../dist/offerings/run-marks.js";
import {
  excusedRuns,
  checkPaper,
  deletePaper,
  examPapers,
  publishPapers,
  readExams,
  saveExam,
  savePaper,
  setExamStudents,
} from "../dist/library/exams.js";
import { readGrading, writeGrading } from "../dist/library/grading.js";
import {
  checkMaterial,
  deleteMaterial,
  readMaterial,
  writeMaterial,
} from "../dist/library/material.js";
import {
  deleteUnit,
  readProgram,
  writeProgram,
} from "../dist/library/program.js";
import {
  checkHome,
  DEFAULT_SECTIONS,
  setSection,
  writeHome,
} from "../dist/offerings/home.js";
import {
  deleteGroup,
  deleteScale,
  deleteTerm,
  readSetup,
  SCALE_PRESETS,
  writeSetup,
} from "../dist/offerings/gradebook.js";
import {
  gradebook,
  listActivities,
  myResults,
  resultHistory,
  saveResults,
} from "../dist/offerings/results.js";
import {
  answerRequest,
  fileRequests,
  listRequests,
  myRevisions,
} from "../dist/offerings/revisions.js";
import {
  checkAnnouncement,
  deleteAnnouncement,
  listAnnouncements,
  saveAnnouncement,
} from "../dist/offerings/announcements.js";
import {
  checkSeen,
  markSeen,
  myNotifications,
} from "../dist/offerings/notifications.js";
import {
  canEditIntensification,
  createEntry,
  currentOfferings,
  deleteEntry,
  enrolledOfferingIds,
  listEntries,
  updateEntry,
} from "../dist/offerings/intensification.js";
import {
  importGradebook,
  readExport,
} from "../dist/offerings/gradebook-csv.js";
import {
  computeBothViews,
  computeMarks,
  publishedOnly,
} from "../dist/offerings/marks.js";
import {
  myProjectGrade,
  readProjectGrades,
  saveProjectGrades,
} from "../dist/offerings/project-grades.js";
import {
  myOfficialGrades,
  officialGradeHistory,
  readOfficialGrades,
  saveOfficialGrades,
} from "../dist/offerings/official-grades.js";
import {
  listUploads,
  pathFor,
  readUpload,
  saveUpload,
} from "../dist/library/uploads.js";
import {
  listActivated,
  listForAdmin,
  listMine,
  resolveBySlug,
} from "../dist/offerings/catalog.js";
import { readTimetable } from "../dist/offerings/timetable.js";
import {
  myTeams,
  offeringTeams,
  previewSchedule,
  readSchedule,
  saveSchedule,
  setState,
} from "../dist/offerings/presentations.js";
import {
  applyCampusRoles,
  applyDirectoryStandins,
  urlFor,
} from "./support/directory/apply.mjs";

/**
 * The half of slice 4 no unit test can reach: the joins, and the grants.
 *
 * Everything here is one SQL statement away from being subtly wrong in a way
 * that typechecks — `enrollment` where `student_course` was meant, a `left` join
 * where an `inner` one hides an unactivated offering, a view campus reads and
 * nobody granted. So it runs against a real Postgres carrying tic-auth's real
 * shape, as the two roles production uses.
 *
 * **Skipped when `TEST_DATABASE_URL` is unset**, which is what keeps `pnpm test`
 * a thing that needs no database. `make test-db` is what sets it, around a
 * throwaway container it removes afterwards.
 */

const BASE = process.env.TEST_DATABASE_URL;

test(
  "the directory read layer, against a real database",
  { skip: BASE ? false : "set TEST_DATABASE_URL (or run `make test-db`)" },
  async (t) => {
    const root = new Pool({ connectionString: BASE });
    const owner = new Pool({ connectionString: urlFor(BASE, "campus_owner") });
    const svc = new Pool({ connectionString: urlFor(BASE, "campus_svc") });
    const db = createDb(svc);
    t.after(async () => {
      await Promise.all([root.end(), owner.end(), svc.end()]);
    });

    await applyDirectoryStandins(root);
    await applyCampusRoles(root);
    // As `campus_owner`, exactly as `make migrate` does. If a generated
    // migration ever tries to create something outside `campus`, this is where
    // it stops being a deploy-day discovery.
    await runMigrations(owner);

    const ids = await seed(root);

    await t.test("the runtime role got its DML from the migrator", async () => {
      // `grantRuntimeRole` skips itself where `campus_app` does not exist, which
      // is every laptop — so this assertion is the only thing that ever takes
      // the branch production takes.
      assert.equal(await activate(db, ids.current, ids.admin), true);
      assert.equal(
        await activate(db, ids.current, ids.admin),
        false,
        "idempotent",
      );
      assert.equal(await activate(db, ids.pastYear, ids.admin), true);
    });

    await t.test("an unactivated offering has no campus presence", async () => {
      const activated = await listActivated(db, 2027);
      assert.deepEqual(
        activated.map((o) => o.offeringId),
        [ids.current],
        "the optional offering was never activated, so it is not here",
      );
    });

    await t.test(
      "the year defaults to is_current, not to a clock",
      async () => {
        const current = await listActivated(db, undefined);
        assert.deepEqual(
          current.map((o) => o.offeringId),
          [ids.current],
          "2026 is activated too, and is not the current year",
        );
        const past = await listActivated(db, 2026);
        assert.deepEqual(
          past.map((o) => o.offeringId),
          [ids.pastYear],
        );
      },
    );

    await t.test(
      "courses come from offering_course, and make the slug",
      async () => {
        const [offering] = await listActivated(db, 2027);
        assert.deepEqual(offering.courseNames, ["NR5A", "NR5B"]);
        assert.equal(offering.path, "/2027/bases-de-datos/nr5a-nr5b");
        assert.equal(offering.subjectName, "Bases de Datos");
      },
    );

    await t.test(
      "a public URL resolves, and a wrong one does not",
      async () => {
        const found = await resolveBySlug(
          db,
          2027,
          "bases-de-datos",
          "nr5a-nr5b",
        );
        assert.equal(found?.offeringId, ids.current);
        assert.equal(
          await resolveBySlug(db, 2027, "bases-de-datos", "nr5z"),
          null,
        );
        assert.equal(
          await resolveBySlug(db, 2025, "bases-de-datos", "nr5a-nr5b"),
          null,
        );
      },
    );

    await t.test(
      "a teacher sees what teacher_offering says they teach",
      async () => {
        const mine = await listMine(db, actor(ids.teacher, ["teacher"]), 2027);
        assert.deepEqual(
          mine.map((o) => [o.offeringId, o.roles]),
          [[ids.current, ["teacher"]]],
        );
      },
    );

    await t.test(
      "a student sees what enrollment says they are taking",
      async () => {
        const mine = await listMine(db, actor(ids.student, ["student"]), 2027);
        assert.deepEqual(
          mine.map((o) => [o.offeringId, o.roles]),
          [[ids.current, ["student"]]],
        );
      },
    );

    await t.test(
      "a student whose course has no offering_course sees nothing",
      async () => {
        // tic-auth's `0006` measured this on the real roster: 129 of 356 current
        // students were in courses with no `offering_course` rows. It is a
        // directory row to add, and campus must not paper over it with a UNION
        // against `student_course`.
        const mine = await listMine(
          db,
          actor(ids.orphanStudent, ["student"]),
          2027,
        );
        assert.deepEqual(mine, []);
      },
    );

    await t.test(
      "which half runs is decided by roles[], not by the tables",
      async () => {
        // The teacher is enrolled in their own offering, as the real snapshot has
        // an admin enrolled in one. Holding no `student` role, they still see it
        // as something they teach and not as something they study.
        const mine = await listMine(db, actor(ids.teacher, ["teacher"]), 2027);
        assert.deepEqual(mine[0].roles, ["teacher"]);
        const both = await listMine(
          db,
          actor(ids.teacher, ["teacher", "student"]),
          2027,
        );
        assert.deepEqual(both[0].roles, ["teacher", "student"]);

        // The Dashboard's list (F5): an admin's is every course, a teacher's
        // is no longer than their own.
        const admin = actor(ids.admin, ["admin"]);
        assert.deepEqual(await listMine(db, admin, 2027), []);
        const managed = await listMine(db, admin, 2027, true);
        assert.deepEqual(
          managed.map((one) => one.offeringId).sort(),
          (await listActivated(db, 2027)).map((one) => one.offeringId).sort(),
        );
        assert.ok(managed.length > 0);
        assert.ok(managed.every((one) => one.roles.includes("teacher")));
        const teacher = actor(ids.teacher, ["teacher"]);
        assert.deepEqual(
          await listMine(db, teacher, 2027, true),
          await listMine(db, teacher, 2027),
        );
      },
    );

    await t.test(
      "the week's classes, and which are one's own (F61)",
      async () => {
        const slot = async (offeringId, day, block, room = null) =>
          (
            await root.query(
              `insert into offering_time_slot (offering_id, day, slot, classroom)
             values ($1, $2, $3, $4) returning id`,
              [offeringId, day, block, room],
            )
          ).rows[0].id;
        const first = await slot(ids.current, "monday", 1, "Lab 1");
        const second = await slot(ids.current, "tuesday", 2);
        // Nobody activated this one, and it shows.
        const optional = await slot(ids.optional, "monday", 1);
        const past = await slot(ids.pastYear, "monday", 1);
        // Instead of the offering's teacher, not besides.
        await root.query(
          `insert into teacher_offering (teacher_id, offering_id) values ($1, $2)`,
          [ids.otherTeacher, ids.current],
        );
        await root.query(
          `insert into time_slot_teacher (time_slot_id, offering_id, teacher_id)
         values ($1, $2, $3)`,
          [second, ids.current, ids.otherTeacher],
        );
        const week = async (who) =>
          (await readTimetable(db, who)).map((one) => [
            one.subjectName,
            one.day,
            one.block,
            one.teachers.join(", "),
            one.mine,
          ]);
        const both = "Ana Docente, Beto Docente";
        assert.deepEqual(await week(null), [
          ["Bases de Datos", "monday", 1, both, null],
          ["Bases de Datos", "tuesday", 2, "Beto Docente", null],
          ["Proyecto", "monday", 1, "", null],
        ]);
        const mine = async (who) => (await week(who)).map((one) => one[4]);
        assert.deepEqual(await mine(actor(ids.teacher, ["teacher"])), [
          "teacher",
          null,
          null,
        ]);
        assert.deepEqual(await mine(actor(ids.otherTeacher, ["teacher"])), [
          "teacher",
          "teacher",
          null,
        ]);
        assert.deepEqual(
          (await mine(actor(ids.student, ["student"]))).slice(0, 2),
          ["student", "student"],
        );
        const [one] = await readTimetable(db, null);
        assert.deepEqual(one.courseNames, ["NR5A", "NR5B"]);
        assert.equal(one.classroom, "Lab 1");

        await root.query(`delete from time_slot_teacher`);
        await root.query(`delete from offering_time_slot where id = any($1)`, [
          [first, second, optional, past],
        ]);
        await root.query(
          `delete from teacher_offering where teacher_id = $1 and offering_id = $2`,
          [ids.otherTeacher, ids.current],
        );
      },
    );

    await t.test("capabilities come from the directory (F5)", async () => {
      // This teacher is also enrolled in their own offering, and `seeOwnMarks`
      // is true for exactly that reason: it asks whether a row names them, not
      // whether the token calls them a student. `listMine` makes the opposite
      // call for the opposite question — see the note on `Capabilities`.
      const teacher = await capabilitiesFor(
        db,
        actor(ids.teacher, ["teacher"]),
        ids.current,
        ids.subject,
      );
      assert.deepEqual(teacher, {
        editLibrary: true,
        manageOffering: true,
        seeOwnMarks: true,
      });

      // The same person on an offering they neither teach nor take.
      const elsewhere = await capabilitiesFor(
        db,
        actor(ids.teacher, ["teacher"]),
        ids.optional,
        ids.proyecto,
      );
      assert.deepEqual(elsewhere, {
        editLibrary: false,
        manageOffering: false,
        seeOwnMarks: false,
      });

      // Teaches no offering of this subject, and is enrolled in one of them.
      const student = await capabilitiesFor(
        db,
        actor(ids.student, ["student"]),
        ids.current,
        ids.subject,
      );
      assert.deepEqual(student, {
        editLibrary: false,
        manageOffering: false,
        seeOwnMarks: true,
      });

      // Teaches another offering of the same subject and none of this one: the
      // library is the subject's, the gradebook is the offering's.
      const other = await capabilitiesFor(
        db,
        actor(ids.otherTeacher, ["teacher"]),
        ids.current,
        ids.subject,
      );
      assert.deepEqual(other, {
        editLibrary: true,
        manageOffering: false,
        seeOwnMarks: false,
      });

      // `admin-hosting` is tic-hosting's operators and grants nothing here.
      const hosting = await capabilitiesFor(
        db,
        actor(ids.admin, ["admin-hosting"]),
        ids.current,
        ids.subject,
      );
      assert.deepEqual(hosting, {
        editLibrary: false,
        manageOffering: false,
        seeOwnMarks: false,
      });
    });

    // --- slice 5: the library, and what an offering does with it -------------
    // A publish date already past, so `mayRead` lets an anonymous visitor in;
    // relative to now because a literal year eventually stops being the past.
    const PUBLISHED = new Date(Date.now() - 86_400_000);

    // A use with no grading metadata: a theory note, which is what every
    // article was before slice 7 (F18). `useArticle` writes the whole row, so
    // the half that is absent has to be spelled out rather than left off.
    const NOT_GRADED = {
      offeringGroupId: null,
      offeringTermId: null,
      valueType: null,
      offeringScaleId: null,
      dueAt: null,
      resultsPublishedAt: null,
      // F23, and it grew here for the reason this object exists: TypeScript
      // enforces the ten-field `UseInput` and a `.mjs` test does not, so a new
      // grading column that nobody spells out here reaches `useArticle` as
      // `undefined` and fails somewhere less obvious.
      covers: [],
    };

    // Ordered before the deactivation below, which archives `ids.current` and
    // is what every subtest above depends on not having happened yet.

    // What `checkArticle` makes of a body with nothing but a title.
    const save = async (id, input, who = ids.teacher) => {
      const saved = await saveArticle(
        db,
        ids.subject,
        id,
        actor(who, ["teacher"]),
        {
          subtitle: "",
          imageId: null,
          body: "",
          unitId: null,
          baseVersionId: null,
          publish: false,
          courses: [],
          leave: [],
          versionOf: null,
          ...input,
        },
      );
      return saved.id;
    };
    const createArticle = async (title) => ({
      id: await save(null, { title }),
    });
    const bySlug = async (slug) =>
      (await listLibrary(db, ids.subject)).find((a) => a.slug === slug);

    await t.test("a library article is written, then published", async () => {
      const id = await save(null, {
        title: "TP SQL",
        body: ":::callout\nOjo con el JOIN\n:::\n",
      });
      const created = await bySlug("tp-sql");
      assert.equal(created.id, id);
      assert.equal(created.year, 2027);
      assert.equal(created.published, false);
      assert.equal(created.hasUnpublishedDraft, true);
      const { draft } = await readArticle(db, ids.subject, id);

      // A second author saving against the draft they loaded is fine; saving
      // against the one *before* it is F12's warning, and it names the author.
      await assert.rejects(
        () => save(id, { title: "TP SQL", body: "x" }, ids.otherTeacher),
        /Ana Docente/,
      );
      const second = {
        title: "TP SQL",
        subtitle: "Consultas",
        body: "# TP SQL\n",
      };
      await save(id, { ...second, baseVersionId: draft.id }, ids.otherTeacher);

      const before = await readArticle(db, ids.subject, id);
      assert.notEqual(before.draft.id, draft.id, "every save keeps a revision");
      assert.equal(before.hasUnpublishedDraft, true);
      assert.equal(before.versions.length, 2, "the history to restore from");
      assert.equal(before.versions[0].authorName, "Beto Docente");

      const at = { baseVersionId: before.draft.id };
      await save(id, { ...second, ...at, publish: true });
      const after = await readArticle(db, ids.subject, id);
      assert.equal(after.published, true);
      assert.equal(after.hasUnpublishedDraft, false);
      assert.equal(after.versions.length, 2, "nothing new, no new revision");

      // Restoring is reading a revision and saving it again — there is no verb.
      const old = await readVersion(db, ids.subject, id, draft.id);
      assert.match(old.body, /callout/);
    });

    await t.test("an offering uses it, and a visitor reads it", async () => {
      const [unit] = await writeProgram(db, ids.subject, [
        { title: "Consultas", contents: "# SELECT" },
      ]);
      const home = await activeHome(db, ids.current);
      assert.ok(home, "activated above");
      assert.equal(home.subjectId, ids.subject);

      const article = await bySlug("tp-sql");
      // This write is the only thing that proves `campus_app` was granted DML
      // on `offering_article` — the barrel is what earns the grant, and a table
      // missing from it typechecks fine and fails here.
      await useArticle(db, home.homeId, ids.subject, article.id, {
        publishedAt: null,
        restricted: false,
        ...NOT_GRADED,
      });

      // Filed but not published *here*: the teacher sees it, nobody else does.
      const anonHidden = await homeContent(db, ids.current, ids.subject, NONE);
      assert.deepEqual(anonHidden.articles, []);
      assert.equal(anonHidden.program.length, 1, "the program is public");

      const teacherCan = await capabilitiesFor(
        db,
        actor(ids.teacher, ["teacher"]),
        ids.current,
        ids.subject,
      );
      const staffView = await homeContent(
        db,
        ids.current,
        ids.subject,
        teacherCan,
      );
      assert.equal(staffView.articles.length, 1);
      assert.equal(staffView.articles[0].public, false, "flagged, not hidden");

      await useArticle(db, home.homeId, ids.subject, article.id, {
        publishedAt: PUBLISHED,
        restricted: false,
        ...NOT_GRADED,
      });
      const open = await homeContent(db, ids.current, ids.subject, NONE);
      assert.equal(open.articles.length, 1, "idempotent on (home, article)");
      assert.equal(open.articles[0].subtitle, "Consultas");

      const read = await readableArticle(db, ids.current, "tp-sql", NONE);
      assert.match(
        read.body,
        /# TP SQL/,
        "the published version, not the draft",
      );
    });

    await t.test("staff read the draft of one never published", async () => {
      const home = await activeHome(db, ids.current);
      const teacherCan = await capabilitiesFor(
        db,
        actor(ids.teacher, ["teacher"]),
        ids.current,
        ids.subject,
      );
      const id = await save(null, {
        title: "Borrador",
        subtitle: "Sin publicar",
        body: "# Borrador",
      });
      // Dated in the past: the text not being published is what hides it.
      await useArticle(db, home.homeId, ids.subject, id, {
        publishedAt: PUBLISHED,
        restricted: false,
        ...NOT_GRADED,
      });
      const read = (can) => readableArticle(db, ids.current, "borrador", can);
      const seen = await read(teacherCan);
      assert.equal(seen.body, "# Borrador");
      assert.equal(seen.subtitle, "Sin publicar");
      assert.equal(seen.public, false);
      assert.equal(await read(NONE), null);
      assert.equal(await read({ ...NONE, seeOwnMarks: true }), null);
      assert.ok(!(await findable(db)).some((one) => one.slug === "borrador"));
      await removeUse(db, home.homeId, id);
      await setArchived(db, ids.subject, id, true);
    });

    await t.test("restricted is the enrolled and the staff", async () => {
      const home = await activeHome(db, ids.current);
      const article = await bySlug("tp-sql");
      await useArticle(db, home.homeId, ids.subject, article.id, {
        publishedAt: PUBLISHED,
        restricted: true,
        ...NOT_GRADED,
      });

      // Absent, not forbidden: a 403 would confirm the solution is there.
      assert.equal(
        await readableArticle(db, ids.current, "tp-sql", NONE),
        null,
      );

      const studentCan = await capabilitiesFor(
        db,
        actor(ids.student, ["student"]),
        ids.current,
        ids.subject,
      );
      assert.equal(studentCan.seeOwnMarks, true, "enrolment, not roles[]");
      const forClass = await readableArticle(
        db,
        ids.current,
        "tp-sql",
        studentCan,
      );
      assert.match(forClass.body, /# TP SQL/);

      // The student of no offering: enrolled in a course nothing is served to.
      const orphanCan = await capabilitiesFor(
        db,
        actor(ids.orphanStudent, ["student"]),
        ids.current,
        ids.subject,
      );
      assert.equal(
        await readableArticle(db, ids.current, "tp-sql", orphanCan),
        null,
      );
    });

    await t.test(
      "a unit in use cannot be deleted out from under it",
      async () => {
        const [unit] = await readProgram(db, ids.subject);
        const home = await activeHome(db, ids.current);
        const article = await bySlug("tp-sql");
        const { draft } = await readArticle(db, ids.subject, article.id);
        await save(article.id, {
          title: article.title,
          subtitle: article.subtitle,
          body: draft.body,
          baseVersionId: draft.id,
          unitId: unit.id,
          courses: [{ offeringId: ids.current, publishedAt: PUBLISHED }],
        });
        assert.equal(
          (await homeContent(db, ids.current, ids.subject, NONE)).articles
            .length,
          0,
          "it was restricted, and a save leaves that alone",
        );
        await useArticle(db, home.homeId, ids.subject, article.id, {
          publishedAt: PUBLISHED,
          restricted: false,
          ...NOT_GRADED,
        });
        const { articles } = await homeContent(
          db,
          ids.current,
          ids.subject,
          NONE,
        );
        assert.deepEqual(
          articles.map((one) => one.unitId),
          [unit.id],
        );
        // A foreign-key violation would be a 500 about nothing the teacher did.
        await assert.rejects(
          () => deleteUnit(db, ids.subject, unit.id),
          /artículos/,
        );

        // And the whole-list PUT does not delete: a colleague's unit added after
        // this teacher loaded the page survives being left out of their save.
        const kept = await writeProgram(db, ids.subject, [
          { id: unit.id, title: "Consultas", contents: "# SELECT" },
        ]);
        assert.equal(kept.length, 1);
        const another = await writeProgram(db, ids.subject, [
          { id: unit.id, title: "Consultas", contents: "# SELECT" },
          { title: "Índices", contents: "" },
        ]);
        assert.equal(another.length, 2);
        assert.deepEqual(
          (await writeProgram(db, ids.subject, [])).map((u) => u.title),
          ["Consultas", "Índices"],
          "an empty save removes nothing",
        );
      },
    );

    await t.test("a program is one year's, and a past one stays", async () => {
      const {
        rows: [old],
      } = await owner.query(
        `insert into campus.program_unit (subject_id, year, title, contents, position)
         values ($1, 2026, 'Archivos', '', 0) returning id`,
        [ids.subject],
      );
      const titles = async (offering) =>
        (await homeContent(db, offering, ids.subject, NONE)).program.map(
          (unit) => unit.title,
        );
      assert.deepEqual(await titles(ids.pastYear), ["Archivos"]);
      assert.deepEqual(await titles(ids.current), ["Consultas", "Índices"]);
      assert.deepEqual(
        (await readProgram(db, ids.subject)).map((unit) => unit.year),
        [2027, 2027, 2026],
      );

      await assert.rejects(
        writeProgram(db, ids.subject, [
          { id: old.id, title: "Otro", contents: "" },
        ]),
        { status: 400, code: "unknown_unit" },
      );
      await assert.rejects(deleteUnit(db, ids.subject, old.id), {
        status: 404,
      });
      const home = await activeHome(db, ids.current);
      await assert.rejects(
        writeHome(
          db,
          home.homeId,
          checkHome({ sections: [], links: [], unitOrder: [old.id] }),
        ),
        { status: 400, code: "unknown_unit" },
      );
      await owner.query("delete from campus.program_unit where id = $1", [
        old.id,
      ]);
    });

    await t.test(
      "an archived article stops being served everywhere",
      async () => {
        const { id } = await bySlug("tp-sql");
        await setArchived(db, ids.subject, id, true);
        assert.equal(
          await readableArticle(db, ids.current, "tp-sql", NONE),
          null,
        );
        assert.ok((await bySlug("tp-sql")).archivedAt);
        await assert.rejects(() => save(id, { title: "Otro" }), {
          status: 404,
        });

        await setArchived(db, ids.subject, id, false);
        assert.ok(await readableArticle(db, ids.current, "tp-sql", NONE));

        // A second one by the same title gets an address of its own.
        const twin = await createArticle("TP SQL");
        assert.equal((await bySlug("tp-sql-2")).id, twin.id);
        await setArchived(db, ids.subject, twin.id, true);
      },
    );

    await t.test("an article is one year's, copied to the next", async () => {
      const {
        rows: [old],
      } = await owner.query(
        `insert into campus.article (subject_id, year, slug, title)
         values ($1, 2026, 'indices', 'Índices') returning id`,
        [ids.subject],
      );
      await assert.rejects(save(old.id, { title: "Otro" }), {
        code: "past_year",
      });
      await assert.rejects(setArchived(db, ids.subject, old.id, true), {
        status: 404,
      });
      const home = await activeHome(db, ids.current);
      await assert.rejects(
        useArticle(db, home.homeId, ids.subject, old.id, {
          publishedAt: PUBLISHED,
          restricted: false,
          ...NOT_GRADED,
        }),
        { status: 404 },
      );

      const id = await save(null, {
        title: "Índices y claves",
        versionOf: old.id,
        publish: true,
        courses: [{ offeringId: ids.current, publishedAt: PUBLISHED }],
      });
      const copy = await readArticle(db, ids.subject, id);
      assert.equal(copy.slug, "indices", "the same address, another year");
      assert.equal(copy.family, old.id);
      assert.deepEqual(
        copy.courses.map((one) => one.offeringId),
        [ids.current],
      );
      await assert.rejects(
        save(null, { title: "Otra", versionOf: id }),
        /ya tiene su versión 2027/,
      );

      const read = () => readableArticle(db, ids.current, "indices", NONE);
      const base = { baseVersionId: copy.draft.id };
      assert.equal((await read()).title, "Índices y claves");
      // Neither the unpublished title nor its text shows.
      await save(id, { ...base, title: "Índices B", body: "nuevo" });
      assert.equal((await read()).title, "Índices y claves");
      assert.equal((await read()).body, "");

      // Refused whole: the second course is not this teacher's.
      const now = (await readArticle(db, ids.subject, id)).draft.id;
      await assert.rejects(
        save(id, {
          baseVersionId: now,
          title: "Índices C",
          publish: true,
          courses: [{ offeringId: ids.pastYear, publishedAt: null }],
        }),
      );
      assert.equal((await read()).title, "Índices y claves");

      const tp = await bySlug("tp-sql");
      const order = async () =>
        (await listLibrary(db, ids.subject))
          .filter((one) => [id, tp.id].includes(one.id))
          .map((one) => one.slug);
      await orderArticles(db, ids.subject, [id, tp.id]);
      assert.deepEqual(await order(), ["indices", "tp-sql"]);
      await orderArticles(db, ids.subject, [tp.id, id]);
      assert.deepEqual(await order(), ["tp-sql", "indices"]);

      await save(id, {
        baseVersionId: now,
        title: "Índices B",
        leave: [ids.current],
      });
      assert.equal(await read(), null, "out of the course");
      await setArchived(db, ids.subject, id, true);
    });

    await t.test(
      "Material is a list per year, in the teacher's order",
      async () => {
        const card = (title, more = {}) => ({
          type: "Tutorial",
          title,
          description: "",
          url: "https://example.test/",
          imageId: null,
          ...more,
        });
        const write = (list) =>
          writeMaterial(db, ids.subject, checkMaterial(list));
        const [one, two] = await write([card("Uno"), card("Dos")]);
        await write([two, { ...one, description: "x" }]);
        const page = await homeContent(db, ids.current, ids.subject, NONE);
        assert.deepEqual(
          page.material.map((m) => [m.title, m.description]),
          [
            ["Dos", ""],
            ["Uno", "x"],
          ],
        );
        await write([]);
        assert.equal(
          (await readMaterial(db, ids.subject)).length,
          2,
          "a save never deletes",
        );

        // Another year's is only read, and is not on this year's page.
        const {
          rows: [{ id: past }],
        } = await owner.query(
          `insert into campus.material (subject_id, year, type, title, description, url, position)
         select subject_id, year - 1, type, title, description, url, 0
         from campus.material where id = $1 returning id`,
          [one.id],
        );
        const cards = async () =>
          (await findable(db))
            .filter((row) => row.kind === "material")
            .map((row) => [row.title, row.offerings])
            .sort();
        assert.deepEqual(await cards(), [
          ["Dos", [ids.current]],
          ["Uno", [ids.current]],
        ]);
        const { homeId } = await activeHome(db, ids.current);
        await setSection(db, homeId, "links", false);
        assert.deepEqual(await cards(), [], "its tab is hidden");
        await setSection(db, homeId, "links", true);
        await assert.rejects(write([{ ...one, id: past }]), { status: 400 });
        await assert.rejects(deleteMaterial(db, ids.subject, past), {
          status: 404,
        });
        await assert.rejects(write([card("Tres", { imageId: randomUUID() })]), {
          status: 400,
        });
        for (const { id } of [one, two])
          await deleteMaterial(db, ids.subject, id);
        assert.deepEqual(
          (await homeContent(db, ids.current, ids.subject, NONE)).material,
          [],
        );
      },
    );

    await t.test("a course's date is changed from the list", async () => {
      const id = await save(null, {
        title: "Vistas",
        body: "uno",
        courses: [{ offeringId: ids.current, publishedAt: null }],
      });
      const { slug, draft } = await readArticle(db, ids.subject, id);
      const at = (publishedAt) =>
        changeCourse(
          db,
          ids.subject,
          id,
          ids.current,
          actor(ids.teacher, ["teacher"]),
          { publishedAt },
        );
      const read = () => readableArticle(db, ids.current, slug, NONE);
      assert.equal(await read(), null);
      await at(PUBLISHED);
      assert.equal((await read()).body, "uno", "its first text went out too");
      const marks = async (course) => {
        await save(id, {
          title: "Vistas",
          body: "uno",
          baseVersionId: draft.id,
          courses: [
            { offeringId: ids.current, publishedAt: PUBLISHED, ...course },
          ],
        });
        const { isNew, optional } = await read();
        return [isNew, optional];
      };
      assert.deepEqual(await marks({ isNew: true, optional: true }), [
        true,
        true,
      ]);
      assert.deepEqual(await marks({ isNew: false }), [false, true]);
      assert.deepEqual(await marks({}), [false, true], "unnamed: kept");
      await save(id, {
        title: "Vistas",
        body: "dos",
        baseVersionId: draft.id,
        courses: [{ offeringId: ids.current, publishedAt: PUBLISHED }],
      });
      await at(new Date(Date.now() + 86_400_000));
      assert.equal(await read(), null, "scheduled: hidden until then");
      await at(PUBLISHED);
      assert.equal((await read()).body, "uno", "the draft is still a draft");
      await at(null);
      assert.equal(await read(), null);
      await save(id, {
        title: "Vistas",
        body: "dos",
        baseVersionId: (await readArticle(db, ids.subject, id)).draft.id,
        leave: [ids.current],
      });
      assert.equal(await read(), null);
      await at(PUBLISHED);
      assert.equal((await read()).body, "uno", "a course without it gets it");
      await setArchived(db, ids.subject, id, true);
      await assert.rejects(at(PUBLISHED), { status: 404 });
    });

    await t.test("an activity's instructions follow the activity", async () => {
      const one = async (sql, values) =>
        (await root.query(sql, values)).rows[0];
      const activity = await one(
        `insert into activity (subject_id, title, slug, kind)
         values ($1, 'TP 1', 'tp1', 'individual') returning id`,
        [ids.subject],
      );
      await root.query(
        `insert into activity_run (activity_id, subject_id, offering_id, published_at)
         values ($1, $2, $3, $4)`,
        [activity.id, ids.subject, ids.current, PUBLISHED],
      );
      const program = await writeProgram(
        db,
        ids.subject,
        (await readProgram(db, ids.subject))
          .filter((unit) => unit.year === 2027)
          .concat({ title: "Del TP", contents: "" }),
      );
      const unit = program.find((one) => one.title === "Del TP");
      const write = (input, subject = ids.subject) =>
        saveInstructions(
          db,
          subject,
          activity.id,
          actor(ids.teacher, ["teacher"]),
          {
            subtitle: "",
            imageId: null,
            body: "",
            unitId: unit.id,
            baseVersionId: null,
            ...input,
          },
        );
      const listed = async () =>
        (await listLibrary(db, ids.subject)).find(
          (row) => row.activityId === activity.id,
        );

      const first = await write({});
      await root.query("update activity set title = 'TP uno' where id = $1", [
        activity.id,
      ]);
      const found = await listed();
      assert.equal(found.title, "TP uno", "tic-registry's, as it is now");
      assert.equal(found.published, true);
      const course = { offeringId: ids.current, publishedAt: PUBLISHED };
      const { runId } = found.courses[0];
      assert.equal(typeof runId, "number");
      assert.deepEqual(found.courses, [
        { ...course, runId, isNew: false, optional: false },
      ]);

      const flag = (flags, offering = ids.current) =>
        changeCourse(
          db,
          ids.subject,
          first.id,
          offering,
          actor(ids.teacher, ["teacher"]),
          flags,
        );
      await flag({ isNew: true });
      await flag({ optional: true });
      await flag({ isNew: false });
      assert.deepEqual((await listed()).courses, [
        { ...course, runId, isNew: false, optional: true },
      ]);
      await assert.rejects(flag({ isNew: true }, ids.pastYear));
      await assert.rejects(flag({ publishedAt: null }), { status: 400 });

      // The search (F57) has what anybody may read, once.
      const search = async (slug) =>
        (await findable(db)).filter((one) => one.slug === slug);
      assert.deepEqual(await search(found.slug), [
        {
          kind: "activity",
          title: "TP uno",
          subtitle: "",
          offerings: [ids.current],
          slug: found.slug,
          url: null,
        },
      ]);

      // On the course's page for anybody, once its run is out.
      const shown = async () =>
        (await homeContent(db, ids.current, ids.subject, NONE)).articles.find(
          (row) => row.activityId === activity.id,
        );
      assert.equal((await shown()).title, "TP uno");
      assert.equal((await shown()).optional, true);
      const read = () => readableArticle(db, ids.current, found.slug, NONE);
      assert.equal((await read()).body, "");
      await root.query(
        "update activity_run set published_at = now() + interval '1 day' where activity_id = $1",
        [activity.id],
      );
      assert.equal(await shown(), undefined);
      assert.deepEqual(await search(found.slug), [], "not out yet");
      assert.equal(await read(), null);

      const second = await write({
        body: "Hacer",
        baseVersionId: first.draftId,
      });
      assert.equal(second.id, first.id, "one per activity");
      await assert.rejects(write({ body: "Otra" }), { code: "stale_draft" });
      await assert.rejects(write({}, 999999), {
        status: 404,
      });

      // Its title, courses and archive are not the library's to change.
      await assert.rejects(
        save(first.id, { title: "Mío", baseVersionId: second.draftId }),
        { status: 404 },
      );
      await assert.rejects(setArchived(db, ids.subject, first.id, true), {
        status: 404,
      });

      await assert.rejects(deleteUnit(db, ids.subject, unit.id), {
        code: "unit_in_use",
      });
      // F55: how its one course marks it.
      const {
        rows: [run],
      } = await root.query(
        "select id from activity_run where activity_id = $1",
        [activity.id],
      );
      const grade = (more, subject = ids.subject) =>
        writeGrading(db, subject, [
          {
            runId: run.id,
            type: "done",
            compulsory: true,
            revisions: true,
            revisionsUntil: null,
            ...more,
          },
        ]);
      await grade();
      await grade({ type: "numeric", compulsory: false });
      assert.deepEqual(await readGrading(db, ids.subject), [
        {
          runId: run.id,
          type: "numeric",
          compulsory: false,
          revisions: true,
          revisionsUntil: null,
        },
      ]);
      await assert.rejects(grade({}, 999999), { code: "not_found" });
      await assert.rejects(grade({ runId: 999999 }), { code: "not_found" });
      // Its marks: the last one counts, and the type waits for them to go.
      const mark = (value, who = ids.student, offering = ids.current) =>
        saveRunMark(db, offering, run.id, who, ids.teacher, {
          value,
          feedback: "Bien",
        });
      await mark(4);
      await mark(8.2);
      await publishRunMarks(db, ids.current, run.id, true);
      const marked = await readRunMarks(db, ids.current, run.id);
      assert.ok(marked.publishedAt);
      assert.deepEqual(marked.marks, [
        {
          studentId: ids.student,
          value: 8.2,
          absent: false,
          feedback: "Bien",
        },
      ]);
      await assert.rejects(mark(7, 999999), { code: "not_found" });
      await assert.rejects(mark(7, ids.student, 999999), { code: "not_found" });
      await assert.rejects(grade(), { code: "has_marks" });

      // The course's: that mark, and then the recuperatorio over it.
      const { homeId } = await activeHome(db, ids.current);
      const mine = async () => {
        const course = await readCourseMarks(db, homeId, ids.current);
        return course.students.find((one) => one.id === ids.student);
      };
      assert.equal((await mine()).year.final, 8);
      const redo = (id, more) =>
        saveRedo(
          db,
          homeId,
          ids.current,
          ids.student,
          id,
          ids.teacher,
          checkRedo({
            title: "Recu",
            value: 5.5,
            feedback: "",
            covers: [run.id],
            ...more,
          }),
        );
      await redo(null);
      const again = await mine();
      assert.deepEqual([again.redos.length, again.year.final], [1, 4]);
      await publishRunMarks(db, ids.current, run.id, false);
      // Nothing is out now, so neither the mark nor its recuperatorio is theirs.
      const own = async () =>
        (await readOwnMarks(db, homeId, ids.current, ids.student)).student;
      await setSection(db, homeId, "marks", true);
      assert.deepEqual(
        [(await own()).marks, (await own()).redos, (await own()).year.final],
        [[], [], null],
      );
      await publishRunMarks(db, ids.current, run.id, true);
      assert.deepEqual(
        [(await own()).redos.length, (await own()).year.final],
        [1, 4],
      );
      assert.equal(
        (await readOwnMarks(db, homeId, ids.current, 999999)).student,
        null,
      );
      // Asking for it to be looked at again.
      const until = (revisionsUntil, revisions = true) =>
        grade({
          type: "numeric",
          compulsory: false,
          revisions,
          revisionsUntil,
        });
      const ask = (offering = ids.current, who = ids.student) =>
        fileRevision(db, offering, run.id, [who], who, {
          reason: "Para aprobar",
          comment: "",
        });
      await until(null, false);
      await assert.rejects(ask(), { code: "revisions_closed" });
      await until(new Date(Date.now() - 1000));
      await assert.rejects(ask(), { code: "revisions_closed" });
      await until(new Date(Date.now() + 60_000));
      await assert.rejects(ask(999999), { code: "not_found" });
      await assert.rejects(ask(ids.current, ids.orphanStudent), {
        code: "not_marked",
      });
      const both = await Promise.allSettled([ask(), ask()]);
      assert.deepEqual(both.map((one) => one.status).sort(), [
        "fulfilled",
        "rejected",
      ]);
      const asked = async (who) =>
        (await readOwnMarks(db, homeId, ids.current, who)).revisions;
      assert.deepEqual(await asked(999999), []);
      const [{ id: revision }] = await asked(ids.student);
      const answer = (offering) =>
        answerRevision(db, offering, revision, ids.teacher, "Va de nuevo");
      await assert.rejects(answer(999999), { code: "not_found" });
      const waiting = async () =>
        (await listMine(db, actor(ids.teacher, ["teacher"]), 2027)).find(
          (one) => one.offeringId === ids.current,
        ).openRevisions;
      assert.equal(await waiting(), 1);
      await answer(ids.current);
      assert.equal(await waiting(), 0);
      await ask();
      assert.deepEqual(
        (await asked(ids.student)).map((one) => one.answer),
        ["Va de nuevo", null],
      );

      // The bell (F30). A second ahead: Postgres's clock is not this one.
      const bell = (who = ids.student, now = new Date(Date.now() + 1000)) =>
        myNotifications(db, actor(who, []), now);
      const kinds = async (who) =>
        (await bell(who)).items.map((one) => one.kind).sort();
      assert.deepEqual(await kinds(), [], "its run is for tomorrow");
      const scheduled = await bell(
        ids.student,
        new Date(Date.now() + 2 * 86_400_000),
      );
      assert.equal(
        scheduled.items.find((one) => one.kind === "activity").slug,
        found.slug,
        "it rings the day it comes out",
      );
      await root.query(
        "update activity_run set published_at = now() where activity_id = $1",
        [activity.id],
      );
      const tell = (who, roles, title, offerings) =>
        saveAnnouncement(
          db,
          actor(who, roles),
          null,
          checkAnnouncement({ title, body: "x", offerings, endsOn: null }),
        );
      await tell(ids.teacher, ["teacher"], "Aula", [ids.current]);
      const four = ["activity", "announcement", "marks", "revision"];
      assert.deepEqual(await kinds(), four);
      assert.deepEqual(await kinds(ids.orphanStudent), []);
      assert.ok(!(await kinds(ids.teacher)).includes("announcement"), "theirs");
      const admin = await myNotifications(
        db,
        actor(ids.admin, ["admin"]),
        new Date(Date.now() + 1000),
      );
      assert.deepEqual(admin.items, [], "an admin is of no course");

      // An exam (F58) is an activity somebody said is one.
      await assert.rejects(saveExam(db, ids.subject + 9999, activity.id, []), {
        status: 404,
      });
      await saveExam(db, ids.subject, activity.id, []);
      await saveExam(db, ids.subject, activity.id, []);
      assert.deepEqual(await readExams(db), [
        { activityId: activity.id, covers: [] },
      ]);
      assert.deepEqual(await kinds(), [
        "announcement",
        "exam",
        ...four.slice(2),
      ]);
      assert.equal((await search(found.slug))[0].kind, "exam");

      // What is asked stays out of a course's page until published in it.
      const papersSeen = async () =>
        (await readableArticle(db, ids.current, found.slug, NONE)).papers.map(
          (one) => one.title,
        );
      const {
        rows: [taken],
      } = await root.query(
        "select id from activity_run where activity_id = $1 and offering_id = $2",
        [activity.id, ids.current],
      );
      const paper = (title, runs = [taken.id]) =>
        checkPaper({ title, body: "¿Qué es una tabla?", runs });
      const exam = [db, ids.subject, activity.id];
      await savePaper(...exam, null, paper("Tema 1"));
      await savePaper(...exam, null, paper("Tema 2"));
      assert.deepEqual(await papersSeen(), [], "hidden");
      await publishPapers(...exam, taken.id, true);
      await publishPapers(...exam, taken.id, true);
      assert.deepEqual(await papersSeen(), ["Tema 1", "Tema 2"]);
      const { papers, published } = await examPapers(...exam);
      assert.deepEqual(published, [taken.id]);
      await savePaper(...exam, papers[0].id, paper("Tema A"));
      await deletePaper(...exam, papers[1].id);
      assert.deepEqual(await papersSeen(), ["Tema A"]);
      await svc.query("update campus.exam_paper set runs = '{999999}'");
      assert.deepEqual(await papersSeen(), [], "another course's");
      await svc.query("update campus.exam_paper set runs = $1", [[taken.id]]);
      await publishPapers(...exam, taken.id, false);
      assert.deepEqual(await papersSeen(), []);
      await assert.rejects(savePaper(...exam, null, paper("x", [999999])), {
        status: 400,
      });
      await assert.rejects(examPapers(db, ids.subject + 9999, activity.id), {
        status: 404,
      });
      await assert.rejects(publishPapers(...exam, 999999, true), {
        status: 404,
      });
      assert.throws(() => paper("x", []), { status: 400 });

      const { asOf, unread } = await bell();
      assert.equal(unread, 4);
      await markSeen(db, ids.student, asOf);
      await markSeen(db, ids.student, new Date(0));
      assert.equal((await bell()).unread, 0, "an older one takes nothing back");
      assert.equal((await bell()).items.length, 4);
      await svc.query(
        "update campus.announcement set created_at = $1 where title = 'Aula'",
        [new Date(asOf.getTime() + 500)],
      );
      const news = await bell(ids.student, new Date(asOf.getTime() + 1000));
      assert.equal(news.unread, 1);
      const ahead = new Date(Date.now() + 86_400_000).toISOString();
      assert.ok(checkSeen({ until: ahead }) <= new Date());
      assert.throws(() => checkSeen({ until: "ayer" }), { status: 400 });
      assert.throws(() => checkSeen(null), { status: 400 });
      await svc.query("delete from campus.announcement");

      await setSection(db, homeId, "marks", false);
      assert.deepEqual(await kinds(), ["exam"], "marks are off here");
      await assert.rejects(own(), { code: "not_found" });
      await redo(again.redos[0].id, { value: 9 });
      assert.equal((await mine()).year.final, 9);
      await assert.rejects(redo(null, { covers: [999999] }), {
        code: "invalid_body",
      });
      await assert.rejects(redo(randomUUID()), { code: "not_found" });
      await assert.rejects(
        deleteRedo(db, homeId, ids.teacher, again.redos[0].id),
        { code: "not_found" },
      );
      await deleteRedo(db, homeId, ids.student, again.redos[0].id);
      assert.equal((await mine()).year.final, 8);

      // A recuperatorio that is an exam: its mark stands for what it covers.
      const retake = await one(
        `insert into activity (subject_id, title, slug, kind)
         values ($1, 'Recuperatorio', 'recu', 'individual') returning id`,
        [ids.subject],
      );
      const rerun = await one(
        `insert into activity_run (activity_id, subject_id, offering_id, published_at)
         values ($1, $2, $3, now()) returning id`,
        [retake.id, ids.subject, ids.current],
      );
      await grade({ runId: rerun.id, type: "numeric", compulsory: false });
      await saveExam(db, ids.subject, retake.id, [activity.id]);
      await assert.rejects(
        saveExam(db, ids.subject, activity.id, [retake.id]),
        { code: "invalid_body" },
        "no chains",
      );
      const sit = (more, runId = rerun.id) =>
        saveRunMark(db, ids.current, runId, ids.student, ids.teacher, {
          value: null,
          feedback: "",
          ...more,
        });
      assert.equal((await mine()).year.final, 8, "not sat yet");
      await sit({ value: 3 });
      const sat = await mine();
      assert.deepEqual(
        [sat.year.final, sat.year.passed.total, sat.redos[0].covers],
        [3, 1, [run.id]],
        "replaced, and not one more",
      );
      await setSection(db, homeId, "marks", true);
      assert.equal((await own()).year.final, 8, "its mark is not out");
      await publishRunMarks(db, ids.current, rerun.id, true);
      assert.equal((await own()).year.final, 3);
      await sit({ absent: true });
      const away = await mine();
      assert.equal(away.year.final, 8, "who was absent keeps what they had");
      assert.equal(
        away.marks.find((one) => one.runId === rerun.id).absent,
        true,
      );
      await sit({ absent: true }, run.id);
      assert.equal((await mine()).year.final, 1, "absent from an exam is a 1");
      await sit({ value: 8.2 }, run.id);

      const sitters = (students, runId = rerun.id) =>
        setExamStudents(db, ids.current, runId, students);
      await assert.rejects(sitters([ids.student], run.id), { status: 404 });
      await assert.rejects(sitters([999999]), { code: "invalid_body" });
      await sitters([ids.student]);
      assert.deepEqual(await excusedRuns(db, ids.student), []);
      await svc.query("update campus.exam_students set students = '{999999}'");
      assert.deepEqual(await excusedRuns(db, ids.student), [rerun.id]);
      await sitters(null);
      assert.deepEqual(await excusedRuns(db, ids.student), []);
      await sit({});
      await grade({ runId: rerun.id, type: null, compulsory: false });
      await setSection(db, homeId, "marks", false);
      await root.query("delete from activity_run where id = $1", [rerun.id]);
      await root.query("delete from activity where id = $1", [retake.id]);

      await setMarksWeight(db, homeId, 100);
      await assert.rejects(setMarksWeight(db, homeId, 101), /porcentaje/);
      await mark(null);
      await grade({ type: null, compulsory: false });
      assert.deepEqual(await readGrading(db, ids.subject), []);
      await root.query("delete from activity_run where activity_id = $1", [
        activity.id,
      ]);
      await root.query("delete from activity where id = $1", [activity.id]);
      assert.equal(await listed(), undefined, "gone with it");
      await deleteUnit(db, ids.subject, unit.id);
    });

    // F9. The only place the new table's GRANT is exercised at all: every call
    // below goes through `campus_svc`, and a table missing from the schema
    // barrel fails here with `permission denied` rather than at typecheck.
    await t.test("a file is written to the volume and indexed", async () => {
      const dir = await mkdtemp(join(tmpdir(), "campus-uploads-"));
      t.after(() => rm(dir, { recursive: true, force: true }));
      const bytes = Buffer.from("%PDF-1.4 no es un PDF, pero alcanza\n");

      const saved = await saveUpload(db, dir, ids.subject, ids.teacher, {
        filename: "Guía de TPs.pdf",
        mediaType: "application/pdf",
        bytes,
      });
      assert.equal(saved.size, bytes.byteLength);
      assert.equal(
        saved.sha256,
        createHash("sha256").update(bytes).digest("hex"),
      );
      assert.deepEqual(await readFile(pathFor(dir, saved.id)), bytes);
      assert.deepEqual(
        await readdir(dir),
        [saved.id],
        "the staging file is renamed, not left beside it",
      );

      assert.deepEqual(await readUpload(db, saved.id), {
        filename: "Guía de TPs.pdf",
        mediaType: "application/pdf",
      });
      assert.equal(
        await readUpload(db, "00000000-0000-4000-8000-000000000000"),
        null,
      );

      // Subject-scoped (F9): another subject's library does not list it.
      assert.deepEqual(
        (await listUploads(db, ids.subject)).map((u) => u.id),
        [saved.id],
      );
      assert.deepEqual(await listUploads(db, ids.proyecto), []);
    });

    // --- slice 7: the gradebook floor ----------------------------------------
    // What the slices above left here: `tp-sql` exists (archived and revived,
    // so it is published), the offering uses it under the "Consultas" unit with
    // `publishedAt` in the past, and it is not an activity — no `valueType`.
    //
    // Every call below writes through `campus_svc`, which is the only thing
    // that proves `campus_app` was granted DML on the five new tables: the
    // schema barrel is what earns the grant, and a table missing from it
    // typechecks fine and fails here with `permission denied`.
    //
    // Still ordered before the deactivation below.

    /** The offering's own setup, re-read fresh, since most subtests want it. */
    const setupNow = async () => {
      const home = await activeHome(db, ids.current);
      return { home, setup: await readSetup(db, home.homeId) };
    };

    await t.test("an offering names its groups, terms and scales", async () => {
      const home = await activeHome(db, ids.current);
      const written = await writeSetup(db, home.homeId, {
        groups: [{ name: "tps" }, { name: "clase" }],
        terms: [{ name: "Primer trimestre" }],
        scales: [SCALE_PRESETS[0]],
      });

      assert.deepEqual(
        written.groups.map((g) => [g.name, g.position]),
        [
          ["tps", 0],
          ["clase", 1],
        ],
        "array order is position, and it is never client-supplied",
      );
      assert.equal(written.scales[0].name, "B / MB / E");
      assert.deepEqual(
        written.scales[0].levels.map((l) => l.name),
        ["B", "MB", "E"],
      );
      // `numeric` comes back from node-postgres as a string unless the column
      // says otherwise. This is the assertion that catches losing `mode`.
      assert.equal(typeof written.scales[0].levels[0].value, "number");
      assert.equal(written.scales[0].levels[1].value, 8.5);

      // It never deletes (F15's rule): a teacher who loaded the panel before a
      // colleague added the term saves without it, and it survives.
      const after = await writeSetup(db, home.homeId, {
        groups: [{ id: written.groups[0].id, name: "trabajos prácticos" }],
        terms: [],
        scales: [],
      });
      assert.equal(after.terms.length, 1, "the term nobody sent is still here");
      assert.equal(after.scales.length, 1);
      assert.equal(
        after.groups.find((g) => g.id === written.groups[0].id).name,
        "trabajos prácticos",
        "renamed in place: the id an activity points at does not move",
      );
      assert.equal(after.groups.length, 2);

      // An id from another offering would otherwise be reparented by the
      // update, which is how a teacher renames somebody else's group.
      await assert.rejects(
        () =>
          writeSetup(db, home.homeId, {
            groups: [
              { id: "00000000-0000-4000-8000-000000000000", name: "ajeno" },
            ],
            terms: [],
            scales: [],
          }),
        /no es de esta materia/,
      );
    });

    await t.test("two names cannot be swapped in one save", async () => {
      // `(offering_home_id, name)` is unique, and the database checks each
      // UPDATE as it lands — so a swap raises on the first of the two. The
      // answer is a 409 that says what to do, not a rename through a temporary
      // name campus invented.
      const { home, setup } = await setupNow();
      const [first, second] = setup.groups;
      await assert.rejects(
        () =>
          writeSetup(db, home.homeId, {
            groups: [
              { id: first.id, name: second.name },
              { id: second.id, name: first.name },
            ],
            terms: [],
            scales: [],
          }),
        /en dos pasos/,
      );
      const rolled = await readSetup(db, home.homeId);
      assert.deepEqual(
        rolled.groups.map((g) => g.name),
        setup.groups.map((g) => g.name),
        "the whole save is one transaction, so a refusal changes nothing",
      );
    });

    await t.test(
      "an activity is an article with grading metadata",
      async () => {
        const { home, setup } = await setupNow();
        const article = await bySlug("tp-sql");

        // A theory note is an article without the metadata (F18), so a half-filled
        // row is refused rather than stored as a third thing.
        await assert.rejects(
          () =>
            useArticle(db, home.homeId, ids.subject, article.id, {
              publishedAt: PUBLISHED,
              restricted: false,
              ...NOT_GRADED,
              valueType: "numeric",
            }),
          /trimestre/,
          "every activity belongs to a term (F21)",
        );
        await assert.rejects(
          () =>
            useArticle(db, home.homeId, ids.subject, article.id, {
              publishedAt: PUBLISHED,
              restricted: false,
              ...NOT_GRADED,
              valueType: "scale",
              offeringTermId: setup.terms[0].id,
            }),
          /escala/,
          "a scaled activity needs its scale",
        );

        await useArticle(db, home.homeId, ids.subject, article.id, {
          publishedAt: PUBLISHED,
          restricted: false,
          ...NOT_GRADED,
          offeringGroupId: setup.groups[0].id,
          offeringTermId: setup.terms[0].id,
          valueType: "numeric",
          dueAt: PUBLISHED,
        });

        const grid = await gradebook(db, home.homeId, ids.current);
        assert.equal(grid.activities.length, 1);
        assert.equal(grid.activities[0].valueType, "numeric");
        assert.equal(grid.activities[0].articleId, article.id);
        assert.equal(
          grid.activities[0].resultsPublishedAt,
          null,
          "the statement is out; the marks are a separate date (F24)",
        );
        // The enrolled, and only them, until somebody leaves.
        assert.deepEqual(
          grid.students.map((s) => [s.surname, s.enrolled]),
          [
            ["Alumne", true],
            ["Docente", true],
          ],
          "the teacher is enrolled in their own offering too",
        );
        assert.deepEqual(grid.results, []);
      },
    );

    await t.test(
      "a group, term or scale in use cannot be deleted",
      async () => {
        const { home, setup } = await setupNow();
        // A foreign-key violation would be a 500 about nothing the teacher did.
        await assert.rejects(
          () => deleteGroup(db, home.homeId, setup.groups[0].id),
          /actividades/,
        );
        await assert.rejects(
          () => deleteTerm(db, home.homeId, setup.terms[0].id),
          /actividades/,
        );

        // One nothing points at goes, which is also the DELETE grant.
        const spare = setup.groups.find((g) => g.name === "clase");
        await deleteGroup(db, home.homeId, spare.id);
        const left = await readSetup(db, home.homeId);
        assert.equal(left.groups.length, 1);
        await assert.rejects(
          () => deleteGroup(db, home.homeId, spare.id),
          /No encontramos/,
        );
      },
    );

    await t.test("a result is one row per student and activity", async () => {
      const { home, setup } = await setupNow();
      const grid = await gradebook(db, home.homeId, ids.current);
      const activity = grid.activities[0].id;
      const cell = { studentId: ids.student, activityId: activity };

      await saveResults(
        db,
        home.homeId,
        [{ ...cell, clear: false, value: 8.5, feedback: "muy bien" }],
        ids.teacher,
      );
      let marks = (await gradebook(db, home.homeId, ids.current)).results;
      assert.equal(marks.length, 1);
      assert.equal(typeof marks[0].value, "number", "numeric mode again");
      assert.equal(marks[0].value, 8.5);
      assert.equal(marks[0].recordedBy, ids.teacher);

      // Unique on (activity, student): saving again overwrites, it does not
      // accumulate, and the marker becomes whoever set it last.
      await saveResults(
        db,
        home.homeId,
        [{ ...cell, clear: false, value: 9, feedback: null }],
        ids.admin,
      );
      marks = (await gradebook(db, home.homeId, ids.current)).results;
      assert.equal(marks.length, 1);
      assert.equal(marks[0].value, 9);
      assert.equal(marks[0].feedback, null);
      assert.equal(marks[0].recordedBy, ids.admin);

      // A cleared cell is a row that is not there (F20's "blank"), not a row
      // with a null in it.
      await saveResults(
        db,
        home.homeId,
        [{ ...cell, clear: true, feedback: null }],
        ids.teacher,
      );
      assert.deepEqual(
        (await gradebook(db, home.homeId, ids.current)).results,
        [],
      );

      // Put it back for the subtests below.
      await saveResults(
        db,
        home.homeId,
        [{ ...cell, clear: false, value: 9, feedback: "muy bien" }],
        ids.teacher,
      );
      assert.ok(setup.terms[0]);
    });

    await t.test("a result refuses what is not this offering's", async () => {
      const { home } = await setupNow();
      const grid = await gradebook(db, home.homeId, ids.current);
      const activity = grid.activities[0].id;

      // Enrolment is checked when a result is created (F38). NR5E is served by
      // no offering, so this student is enrolled in nothing at all.
      await assert.rejects(
        () =>
          saveResults(
            db,
            home.homeId,
            [
              {
                studentId: ids.orphanStudent,
                activityId: activity,
                clear: false,
                value: 8,
                feedback: null,
              },
            ],
            ids.teacher,
          ),
        /no cursa/,
      );

      // The route gates the offering in the path; the activity ids come from
      // the body. Without this a teacher writes marks onto another offering's
      // activity.
      await assert.rejects(
        () =>
          saveResults(
            db,
            home.homeId,
            [
              {
                studentId: ids.student,
                activityId: "00000000-0000-4000-8000-000000000000",
                clear: false,
                value: 8,
                feedback: null,
              },
            ],
            ids.teacher,
          ),
        /no es de esta materia/,
      );

      // And the value has to be the kind the activity asks for.
      await assert.rejects(
        () =>
          saveResults(
            db,
            home.homeId,
            [
              {
                studentId: ids.student,
                activityId: activity,
                clear: false,
                done: true,
                feedback: null,
              },
            ],
            ids.teacher,
          ),
        /1 a 10/,
      );
    });

    await t.test(
      "done and a scale land in the same numeric column",
      async () => {
        const { home, setup } = await setupNow();
        const scale = setup.scales[0];
        const term = setup.terms[0];

        const asistencia = await createArticle("Clase 3");
        const oral = await createArticle("Oral");
        const use = (articleId, extra) =>
          useArticle(db, home.homeId, ids.subject, articleId, {
            publishedAt: PUBLISHED,
            restricted: false,
            ...NOT_GRADED,
            offeringTermId: term.id,
            ...extra,
          });
        await use(asistencia.id, { valueType: "done" });
        await use(oral.id, { valueType: "scale", offeringScaleId: scale.id });

        const grid = await gradebook(db, home.homeId, ids.current);
        const bySlug = new Map(grid.activities.map((a) => [a.slug, a]));
        const mb = scale.levels.find((l) => l.name === "MB");

        await saveResults(
          db,
          home.homeId,
          [
            {
              studentId: ids.student,
              activityId: bySlug.get("clase-3").id,
              clear: false,
              done: false,
              feedback: null,
            },
            {
              studentId: ids.student,
              activityId: bySlug.get("oral").id,
              clear: false,
              scaleLevelId: mb.id,
              feedback: null,
            },
          ],
          ids.teacher,
        );

        const marks = new Map(
          (await gradebook(db, home.homeId, ids.current)).results.map((r) => [
            r.activityId,
            r,
          ]),
        );
        assert.equal(
          marks.get(bySlug.get("clase-3").id).value,
          0,
          "not done is 0, and a 0 is a row: the falsy reading would delete it",
        );
        assert.equal(marks.get(bySlug.get("oral").id).value, 8.5);
        assert.equal(
          marks.get(bySlug.get("oral").id).scaleLevelId,
          mb.id,
          "the level is kept for display; the number is what aggregates (F38)",
        );

        // A level from another scale is not a level of this activity's scale.
        await assert.rejects(
          () =>
            saveResults(
              db,
              home.homeId,
              [
                {
                  studentId: ids.student,
                  activityId: bySlug.get("oral").id,
                  clear: false,
                  scaleLevelId: "00000000-0000-4000-8000-000000000000",
                  feedback: null,
                },
              ],
              ids.teacher,
            ),
          /no es de la escala/,
        );

        // Moving what a level is worth moves the marks given on it. Without this
        // the display changes and the mark does not, because a result stores the
        // number and not the level.
        await writeSetup(db, home.homeId, {
          groups: [],
          terms: [],
          scales: [
            {
              id: scale.id,
              name: scale.name,
              levels: scale.levels.map((l) =>
                l.id === mb.id ? { ...l, value: 9.5 } : l,
              ),
            },
          ],
        });
        const moved = (
          await gradebook(db, home.homeId, ids.current)
        ).results.find((r) => r.activityId === bySlug.get("oral").id);
        assert.equal(moved.value, 9.5);
        assert.equal(moved.scaleLevelId, mb.id, "still the same level");
      },
    );

    await t.test("a class sees its marks only once published", async () => {
      const { home, setup } = await setupNow();
      const grid = await gradebook(db, home.homeId, ids.current);
      const tp = grid.activities.find((a) => a.slug === "tp-sql");

      assert.deepEqual(
        await myResults(db, home.homeId, ids.student),
        [],
        "the statement is out and the marks are not (F24)",
      );

      const publish = (resultsPublishedAt) =>
        useArticle(db, home.homeId, ids.subject, tp.articleId, {
          publishedAt: PUBLISHED,
          restricted: false,
          ...NOT_GRADED,
          offeringGroupId: setup.groups[0].id,
          offeringTermId: setup.terms[0].id,
          valueType: "numeric",
          dueAt: PUBLISHED,
          resultsPublishedAt,
        });

      await publish(new Date(Date.now() + 86_400_000));
      assert.deepEqual(
        await myResults(db, home.homeId, ids.student),
        [],
        "a date that has not arrived has not arrived",
      );

      await publish(PUBLISHED);
      const mine = await myResults(db, home.homeId, ids.student);
      const tpMine = mine.find((r) => r.slug === "tp-sql");
      assert.equal(tpMine.value, 9);
      assert.equal(tpMine.feedback, "muy bien");
      assert.equal(tpMine.scaleLevel, null, "a numeric mark names no level");
      assert.deepEqual(
        await myResults(db, home.homeId, ids.orphanStudent),
        [],
        "these are one student's own marks and nobody else's",
      );

      // Hiding the statement again does not take back the marks (F24). A
      // student watching them vanish could not tell that from a mistake.
      await useArticle(db, home.homeId, ids.subject, tp.articleId, {
        publishedAt: null,
        restricted: false,
        ...NOT_GRADED,
        offeringGroupId: setup.groups[0].id,
        offeringTermId: setup.terms[0].id,
        valueType: "numeric",
        dueAt: PUBLISHED,
        resultsPublishedAt: PUBLISHED,
      });
      assert.equal(
        (await myResults(db, home.homeId, ids.student)).length,
        mine.length,
      );
      assert.equal(
        await readableArticle(db, ids.current, "tp-sql", NONE),
        null,
        "and the statement really is hidden",
      );
    });

    await t.test("an activity with marks cannot be un-graded", async () => {
      const { home, setup } = await setupNow();
      const tp = (
        await gradebook(db, home.homeId, ids.current)
      ).activities.find((a) => a.slug === "tp-sql");
      const theoryNote = {
        publishedAt: PUBLISHED,
        restricted: false,
        ...NOT_GRADED,
      };

      // The article editor saves the panel it knows about and leaves the
      // grading half off. The row is written whole, so this would strand the
      // marks on something that is no longer an activity — and unlike an
      // article (F11) there is no version history to bring them back.
      await assert.rejects(
        () =>
          useArticle(db, home.homeId, ids.subject, tp.articleId, theoryNote),
        /ya tiene notas/,
      );
      await assert.rejects(
        () =>
          useArticle(db, home.homeId, ids.subject, tp.articleId, {
            ...theoryNote,
            offeringTermId: setup.terms[0].id,
            valueType: "done",
          }),
        /ya tiene notas/,
        "changing the type is the same problem",
      );

      // Nor can it be removed from the offering: that is a real DELETE, and the
      // foreign key would surface as a 500 about nothing the teacher did.
      await assert.rejects(
        () => removeUse(db, home.homeId, tp.articleId),
        /tiene notas/,
      );

      // An activity nobody has marked is still a teacher's to change.
      const oral = (
        await gradebook(db, home.homeId, ids.current)
      ).activities.find((a) => a.slug === "oral");
      await saveResults(
        db,
        home.homeId,
        [
          {
            studentId: ids.student,
            activityId: oral.id,
            clear: true,
            feedback: null,
          },
        ],
        ids.teacher,
      );
      await useArticle(db, home.homeId, ids.subject, oral.articleId, {
        ...theoryNote,
        position: 1,
      });
      assert.equal(
        (await gradebook(db, home.homeId, ids.current)).activities.some(
          (a) => a.slug === "oral",
        ),
        false,
        "no value type, no activity (F18)",
      );
    });

    await t.test("a student who left still has their marks", async () => {
      // F38 says a result carries no course and a later unenrolment leaves it
      // standing. The grid has to keep showing them, or the teacher cannot see
      // — let alone fix — the mark of somebody who transferred out in April.
      // Last of this block: it changes the roster for everything after it.
      const { home } = await setupNow();
      const tp = (
        await gradebook(db, home.homeId, ids.current)
      ).activities.find((a) => a.slug === "tp-sql");
      await saveResults(
        db,
        home.homeId,
        [
          {
            studentId: ids.teacher,
            activityId: tp.id,
            clear: false,
            value: 7,
            feedback: null,
          },
        ],
        ids.admin,
      );

      await root.query(
        `delete from student_course where student_id = $1 and course_id = $2`,
        [ids.teacher, ids.nr5a],
      );

      const grid = await gradebook(db, home.homeId, ids.current);
      assert.deepEqual(
        grid.students.map((s) => [s.surname, s.enrolled]),
        [
          ["Alumne", true],
          ["Docente", false],
        ],
        "flagged, not hidden",
      );
      assert.equal(
        grid.results.filter((r) => r.studentId === ids.teacher).length,
        1,
      );

      // And the mark is still writable, which is the half a plain enrolment
      // gate would have refused.
      await saveResults(
        db,
        home.homeId,
        [
          {
            studentId: ids.teacher,
            activityId: tp.id,
            clear: false,
            value: 8,
            feedback: null,
          },
        ],
        ids.admin,
      );
      assert.equal(
        (await gradebook(db, home.homeId, ids.current)).results.find(
          (r) => r.studentId === ids.teacher,
        ).value,
        8,
      );
    });

    // --- slice 8: a mark is computed (F20, F40) ------------------------------
    //
    // The group here is called `trabajos prácticos` by now, renamed by the
    // first subtest of slice 7 — a space and an accent, which is exactly the
    // name F39's settled answer has to survive, and the reason a formula can
    // quote a name instead of carrying a key column for it.
    //
    // Still ordered before the deactivation below. The roster is already down
    // to one enrolled student, because the subtest above un-enrolled the other.

    await t.test(
      "a formula is text on the term, and it survives a save",
      async () => {
        const { home, setup } = await setupNow();
        const written = await writeSetup(db, home.homeId, {
          groups: [],
          terms: [
            {
              id: setup.terms[0].id,
              name: setup.terms[0].name,
              formula: 'avg("trabajos prácticos")',
            },
          ],
          scales: [],
          finalFormula: 'round(avg("Primer trimestre"), 2)',
        });
        assert.equal(written.terms[0].formula, 'avg("trabajos prácticos")');
        assert.equal(written.finalFormula, 'round(avg("Primer trimestre"), 2)');

        // The whole-list save never deletes, and a formula is no exception: a
        // client that does not know about formulas must not wipe one by saving
        // the panel it does know about.
        const after = await writeSetup(db, home.homeId, {
          groups: [],
          terms: [{ id: setup.terms[0].id, name: setup.terms[0].name }],
          scales: [],
        });
        assert.equal(after.terms[0].formula, 'avg("trabajos prácticos")');
        assert.equal(after.finalFormula, 'round(avg("Primer trimestre"), 2)');
      },
    );

    await t.test("the grid computes a mark, and two of them", async () => {
      const { home, setup } = await setupNow();
      const grid = await gradebook(db, home.homeId, ids.current);
      const [student] = computeBothViews(setup, grid.activities, grid.results, [
        ids.student,
      ]);
      // `numeric` mode again, one level up: a string 9 would make this "99".
      assert.equal(student.terms[setup.terms[0].id].all.value, 9);
      assert.equal(student.final.all.value, 9);

      // Nothing was stored (F40). The mark is gone the moment nobody computes
      // it, which is what keeps a publish from having to invalidate anything.
      // `marks_weight` is a setting (F55), not a mark.
      const columns = await svc.query(
        `select column_name from information_schema.columns
         where table_schema = 'campus' and column_name like '%mark%'
           and column_name <> 'marks_weight'`,
      );
      assert.deepEqual(columns.rows, [], "no hay columna de nota calculada");
    });

    await t.test(
      "the student's mark counts published activities only",
      async () => {
        const { home, setup } = await setupNow();
        const tp = (
          await gradebook(db, home.homeId, ids.current)
        ).activities.find((a) => a.slug === "tp-sql");
        const publish = (resultsPublishedAt) =>
          useArticle(db, home.homeId, ids.subject, tp.articleId, {
            publishedAt: PUBLISHED,
            restricted: false,
            ...NOT_GRADED,
            offeringGroupId: setup.groups[0].id,
            offeringTermId: setup.terms[0].id,
            valueType: "numeric",
            dueAt: PUBLISHED,
            resultsPublishedAt,
          });

        await publish(null);
        const grid = await gradebook(db, home.homeId, ids.current);
        const [student] = computeBothViews(
          setup,
          grid.activities,
          grid.results,
          [ids.student],
        );
        // The leak this prevents: one evaluator over one activity list would show
        // the student a mark for a TP whose results are not out yet.
        assert.equal(student.terms[setup.terms[0].id].all.value, 9);
        assert.deepEqual(student.terms[setup.terms[0].id].published, {
          value: null,
        });

        // And the student's own page agrees, because it is the same evaluator
        // over the same filter rather than a second rule.
        const activities = await listActivities(db, home.homeId);
        assert.deepEqual(publishedOnly(activities), []);

        await publish(PUBLISHED);
        const mine = await myResults(db, home.homeId, ids.student);
        const computed = computeMarks(
          setup,
          publishedOnly(await listActivities(db, home.homeId)),
          mine.map((row) => ({
            activityId: row.activityId,
            studentId: ids.student,
            value: row.value,
          })),
          [ids.student],
        ).get(ids.student);
        assert.equal(computed.terms[setup.terms[0].id].value, 9);
      },
    );

    await t.test("a rename that orphans a formula is refused", async () => {
      // **F39's open half, closed.** A formula names a group, so a rename can
      // strand one — and the answer is a refusal rather than a mark that turns
      // into an error message on somebody's boletín.
      const { home, setup } = await setupNow();
      await assert.rejects(
        () =>
          writeSetup(db, home.homeId, {
            groups: [{ id: setup.groups[0].id, name: "tps" }],
            terms: [],
            scales: [],
          }),
        /ya no existe/,
      );
      const rolled = await readSetup(db, home.homeId);
      assert.equal(
        rolled.groups[0].name,
        "trabajos prácticos",
        "the whole save is one transaction, so a refusal changes nothing",
      );

      // Renaming the term the final names is the same rule, one level up.
      await assert.rejects(
        () =>
          writeSetup(db, home.homeId, {
            groups: [],
            terms: [{ id: setup.terms[0].id, name: "Trimestre 1" }],
            scales: [],
          }),
        /ya no existe/,
      );

      // And the 409 is avoidable in one save, which is the whole reason the
      // formulas travel in this body: rename the group and fix the formula
      // together.
      const fixed = await writeSetup(db, home.homeId, {
        groups: [{ id: setup.groups[0].id, name: "tps" }],
        terms: [
          {
            id: setup.terms[0].id,
            name: "Primer trimestre",
            formula: "avg(tps)",
          },
        ],
        scales: [],
      });
      assert.equal(fixed.groups[0].name, "tps");
      assert.equal(fixed.terms[0].formula, "avg(tps)");
    });

    await t.test(
      "a formula that does not parse never reaches a row",
      async () => {
        const { home, setup } = await setupNow();
        await assert.rejects(
          () =>
            writeSetup(db, home.homeId, {
              groups: [],
              terms: [
                {
                  id: setup.terms[0].id,
                  name: setup.terms[0].name,
                  formula: "avg(tps",
                },
              ],
              scales: [],
            }),
          /posición/,
        );
        assert.equal(
          (await readSetup(db, home.homeId)).terms[0].formula,
          "avg(tps)",
          "the stored formula is untouched",
        );
      },
    );

    await t.test("a group a formula names cannot be deleted", async () => {
      // The delete's half of the same rule. Without it a teacher could remove
      // the group from the panel and leave the formula pointing at nothing.
      const { home } = await setupNow();
      const withExtra = await writeSetup(db, home.homeId, {
        groups: [],
        terms: [],
        scales: [],
      });
      const created = await writeSetup(db, home.homeId, {
        groups: [
          ...withExtra.groups.map((g) => ({ id: g.id, name: g.name })),
          { name: "orales" },
        ],
        terms: [],
        scales: [],
      });
      const extra = created.groups.find((g) => g.name === "orales");

      // Nothing uses it yet, so it is deletable — that is the control.
      await writeSetup(db, home.homeId, {
        groups: [],
        terms: [
          {
            id: created.terms[0].id,
            name: created.terms[0].name,
            formula: "0.8*avg(tps) + 0.2*avg(orales)",
          },
        ],
        scales: [],
      });
      await assert.rejects(
        () => deleteGroup(db, home.homeId, extra.id),
        /fórmula/,
      );

      // Out of the formula, and now it goes.
      await writeSetup(db, home.homeId, {
        groups: [],
        terms: [
          {
            id: created.terms[0].id,
            name: created.terms[0].name,
            formula: "avg(tps)",
          },
        ],
        scales: [],
      });
      await deleteGroup(db, home.homeId, extra.id);
      assert.equal(
        (await readSetup(db, home.homeId)).groups.find(
          (g) => g.name === "orales",
        ),
        undefined,
      );
    });

    // --- slice 9: the other number on the boletín (F22) ---------------------
    //
    // Still ordered before the deactivation below. `ids.teacher` is the
    // departed student by now, carrying a result and no enrolment.

    await t.test(
      "an official grade is typed, changed and cleared",
      async () => {
        // **Insert, update and delete as `campus_svc`** — a subtest that only
        // read would prove nothing about the grant a new table needs, and the
        // symptom of a missing one is `permission denied` here and a green
        // typecheck everywhere else.
        const { home, setup } = await setupNow();
        const term = setup.terms[0].id;
        const grade = (value, extra = {}) => ({
          studentId: ids.student,
          termId: term,
          clear: value === null,
          ...(value === null ? {} : { value }),
          observation: null,
          suggestion: null,
          ...extra,
        });

        await saveOfficialGrades(
          db,
          home.homeId,
          [
            grade(7, {
              observation: "Mejoró mucho en el segundo tramo.",
              suggestion: "Repasar consultas anidadas.",
            }),
          ],
          ids.admin,
        );
        const [written] = await readOfficialGrades(db, home.homeId);
        // `numeric` mode again: a string 7 would compare equal to nothing useful
        // and would reach a boletín quoted.
        assert.equal(typeof written.value, "number");
        assert.equal(written.value, 7);
        assert.equal(written.suggestion, "Repasar consultas anidadas.");
        assert.equal(written.recordedBy, ids.admin);

        // The student sees it at once, and that is the whole visibility rule
        // (F22): there is no third publish date, and `resultsVisible` is not
        // consulted here. The computed mark for the same term is 9.
        const mine = await myOfficialGrades(db, home.homeId, ids.student);
        assert.deepEqual(
          mine.map((row) => [row.termId, row.value]),
          [[term, 7]],
        );

        // Update: a second row since slice 17 (F41), and still one per student
        // per term on the grid.
        await saveOfficialGrades(db, home.homeId, [grade(8.5)], ids.admin);
        const after = await readOfficialGrades(db, home.homeId);
        assert.equal(after.length, 1, "one row per student per term");
        assert.equal(after[0].value, 8.5);
        assert.equal(
          after[0].suggestion,
          null,
          "the texts are the cell's, so a save without them clears them",
        );

        // A term of another offering — or of none — never reaches a row, the
        // same hole `saveResults` closes for activity ids.
        await assert.rejects(
          () =>
            saveOfficialGrades(
              db,
              home.homeId,
              [{ ...grade(6), termId: "99999999-9999-4999-8999-999999999999" }],
              ids.admin,
            ),
          /trimestre/,
        );

        // Somebody who does not cursa this materia, and never did: F38's writable
        // set, shared with `saveResults` rather than restated.
        await assert.rejects(
          () =>
            saveOfficialGrades(
              db,
              home.homeId,
              [{ ...grade(6), studentId: ids.orphanStudent }],
              ids.admin,
            ),
          /cursa/,
        );

        // The departed student is still writable, which is the half a plain
        // enrolment gate would refuse — and the grid has a row for them.
        await saveOfficialGrades(
          db,
          home.homeId,
          [{ ...grade(6), studentId: ids.teacher }],
          ids.admin,
        );
        assert.equal((await readOfficialGrades(db, home.homeId)).length, 2);

        // Delete: `value: null`, and the row goes rather than turning blank.
        await saveOfficialGrades(
          db,
          home.homeId,
          [grade(null), { ...grade(null), studentId: ids.teacher }],
          ids.admin,
        );
        assert.deepEqual(await readOfficialGrades(db, home.homeId), []);
        assert.deepEqual(
          await myOfficialGrades(db, home.homeId, ids.student),
          [],
        );
      },
    );

    // --- slice 10: a redo replaces what it covers (F23) ----------------------
    //
    // Still ordered before the deactivation below. `tp-sql` is a published
    // numeric activity by now, worth 9 for `ids.student` and 8 for the departed
    // `ids.teacher`, and `official_grade` is empty again — slice 9 cleaned up
    // after itself. This block does too, so the archive subtest still sees what
    // it expects.

    await t.test(
      "a redo covers an activity and replaces its mark",
      async () => {
        // **Insert, update and delete as `campus_svc`**, the rule every new table
        // gets: a subtest that only read would prove nothing about the grant, and
        // the symptom of a missing one is `permission denied` here and a green
        // typecheck everywhere else.
        const { home, setup } = await setupNow();
        const tp = (await listActivities(db, home.homeId)).find(
          (a) => a.slug === "tp-sql",
        );

        /** The mark the grid computes for the student, both ways. */
        const marks = async () => {
          const fresh = await readSetup(db, home.homeId);
          const grid = await gradebook(db, home.homeId, ids.current);
          const [student] = computeBothViews(
            fresh,
            grid.activities,
            grid.results,
            [ids.student],
          );
          return student.terms[fresh.terms[0].id];
        };
        assert.equal((await marks()).all.value, 9, "el punto de partida");

        const recu = await createArticle("Recuperatorio SQL");
        const useRedo = (extra) =>
          useArticle(db, home.homeId, ids.subject, recu.id, {
            publishedAt: PUBLISHED,
            restricted: false,
            ...NOT_GRADED,
            offeringGroupId: setup.groups[0].id,
            offeringTermId: setup.terms[0].id,
            valueType: "numeric",
            covers: [tp.id],
            ...extra,
          });

        // The refusals first, while nothing is written: the ids come from a body,
        // so each of these is a trust boundary and not tidiness.
        await assert.rejects(
          () => useRedo({ covers: ["99999999-9999-4999-8999-999999999999"] }),
          /no es de esta materia/,
          "another offering's activity is not coverable",
        );
        await assert.rejects(
          () => useRedo({ valueType: "done", covers: [tp.id] }),
          /mismo tipo de nota/,
          "a numeric TP is not recovered by a done redo",
        );
        await assert.rejects(
          () =>
            useArticle(db, home.homeId, ids.subject, recu.id, {
              publishedAt: PUBLISHED,
              restricted: false,
              ...NOT_GRADED,
              covers: [tp.id],
            }),
          /no recupera nada/,
          "without a value type it is not an activity, so it recovers nothing",
        );

        // Written, and unmarked: the original stands (F38's blank rule), and the
        // redo is not a second TP in the average either.
        await useRedo({ resultsPublishedAt: null });
        const activities = await listActivities(db, home.homeId);
        const redo = activities.find((a) => a.slug === "recuperatorio-sql");
        assert.deepEqual(redo.covers, [tp.id]);
        assert.deepEqual(
          activities.find((a) => a.slug === "tp-sql").covers,
          [],
          "covers is the redo's, not the covered one's",
        );
        assert.equal((await marks()).all.value, 9, "un recuperatorio sin nota");

        // Marked, and lower than the original. The default policy is `max`, so it
        // does not pull the mark down — and the redo's marks are not published,
        // so the student's own number does not move at all.
        await saveResults(
          db,
          home.homeId,
          [
            {
              studentId: ids.student,
              activityId: redo.id,
              clear: false,
              value: 4,
              feedback: null,
            },
          ],
          ids.admin,
        );
        const underMax = await marks();
        assert.equal(underMax.all.value, 9, "max: un recuperatorio sólo sube");
        assert.equal(underMax.published.value, 9);

        // The same rows under `replace`, which is the behaviour `max` refuses.
        await writeSetup(db, home.homeId, {
          groups: [],
          terms: [],
          scales: [],
          redoPolicy: "replace",
        });
        const underReplace = await marks();
        assert.equal(underReplace.all.value, 4, "replace: sí baja");
        assert.equal(
          underReplace.published.value,
          9,
          "y el estudiante sigue viendo el 9 hasta que se publique (F24)",
        );

        // Published, and now it is the student's number too — and their own read
        // carries what the mark replaces, or the screen cannot say so (F44).
        await useRedo({ resultsPublishedAt: PUBLISHED });
        assert.equal((await marks()).published.value, 4);
        const mine = await myResults(db, home.homeId, ids.student);
        assert.deepEqual(
          mine.find((r) => r.slug === "recuperatorio-sql").covers,
          [tp.id],
        );

        // A redo of a redo is refused, which is what keeps resolution one pass.
        const second = await createArticle("Segundo recuperatorio");
        await assert.rejects(
          () =>
            useArticle(db, home.homeId, ids.subject, second.id, {
              publishedAt: PUBLISHED,
              restricted: false,
              ...NOT_GRADED,
              offeringTermId: setup.terms[0].id,
              valueType: "numeric",
              covers: [redo.id],
            }),
          /No se recupera un recuperatorio/,
        );
        await assert.rejects(
          () => useRedo({ covers: [tp.id, redo.id] }),
          /sí misma/,
          "nor itself",
        );

        // The update: the coverage is written whole, so an empty list is a use
        // that has stopped being a redo — and the mark goes back up by itself.
        await useRedo({ covers: [] });
        assert.deepEqual(
          (await listActivities(db, home.homeId)).find(
            (a) => a.slug === "recuperatorio-sql",
          ).covers,
          [],
        );
        assert.equal(
          (await marks()).all.value,
          6.5,
          "ya no reemplaza: el 4 es una nota más del grupo",
        );

        // The delete, and the cleanup this block owes the subtests after it: the
        // coverage rows go with the use on both sides, or the foreign key turns
        // `removeUse` into a 500.
        await useRedo({ covers: [tp.id] });
        await saveResults(
          db,
          home.homeId,
          [
            {
              studentId: ids.student,
              activityId: redo.id,
              clear: true,
              feedback: null,
            },
          ],
          ids.admin,
        );
        assert.equal(await removeUse(db, home.homeId, recu.id), true);
        assert.equal(
          (await listActivities(db, home.homeId)).some(
            (a) => a.slug === "recuperatorio-sql",
          ),
          false,
        );
        await writeSetup(db, home.homeId, {
          groups: [],
          terms: [],
          scales: [],
          redoPolicy: "max",
        });
        assert.equal((await marks()).all.value, 9, "todo como estaba");
      },
    );

    // --- slice 11: a mark is disputed, and somebody answers (F29) -----------
    //
    // Still ordered before the deactivation below. By here `tp-sql` is a
    // published numeric activity worth 9 for `ids.student`, `ids.teacher` is
    // un-enrolled from NR5A but still carries an 8 on it, and slice 10 has put
    // its redo away again. This block cleans up after itself too, so the archive
    // subtest still sees what it expects.

    await t.test(
      "a student disputes a mark, and a teacher answers",
      async () => {
        // **Insert, update and delete as `campus_svc`**, the rule every new table
        // gets: a subtest that only read would prove nothing about the grant, and
        // the symptom of a missing one is `permission denied` here and a green
        // typecheck everywhere else.
        const home = await activeHome(db, ids.current);
        const tp = (await listActivities(db, home.homeId)).find(
          (a) => a.slug === "tp-sql",
        );

        const file = (extra) =>
          fileRequests(
            db,
            ids.current,
            home.homeId,
            {
              activityId: tp.id,
              studentIds: [ids.student],
              reason: "Entregué la segunda parte.",
              bonusTasks: null,
              ...extra,
            },
            ids.student,
          );

        // The refusals first, while nothing is written. Each is a trust boundary:
        // this is the first row a *student* writes, so every id in the body is
        // somebody's keyboard.
        await assert.rejects(
          () => file({ activityId: "99999999-9999-4999-8999-999999999999" }),
          /no es de esta materia/,
          "another offering's activity is not disputable",
        );
        await assert.rejects(
          () => file({ studentIds: [ids.orphanStudent, ids.student] }),
          /no cursa esta materia/,
          "you may not file for somebody who is not in the class",
        );
        await assert.rejects(
          () => file({ studentIds: [ids.teacher] }),
          /sea tuya/,
          "and not for somebody else alone, even a classmate",
        );

        // INSERT. One row per student named, and the filer is on it.
        await file({});
        const [open] = await listRequests(db, home.homeId);
        assert.equal(open.studentId, ids.student);
        assert.equal(open.requestedBy, ids.student);
        assert.equal(open.slug, "tp-sql");
        assert.equal(
          open.answeredAt,
          null,
          "sin responder es answered_at null",
        );
        assert.deepEqual(
          (await myRevisions(db, home.homeId, ids.student)).map((r) => r.id),
          [open.id],
        );

        // The **partial** unique index, which is the whole of "one open request
        // per result" and the only thing in this schema that is partial.
        await assert.rejects(
          () => file({}),
          /sin responder/,
          "one open at a time",
        );

        // UPDATE.
        await answerRequest(
          db,
          home.homeId,
          open.id,
          "Mirado de nuevo: la segunda parte no estaba. Queda.",
          ids.admin,
        );
        const [answered] = await listRequests(db, home.homeId);
        assert.notEqual(answered.answeredAt, null);
        assert.equal(answered.answeredBy, ids.admin);
        assert.match(answered.answer, /Queda/);

        // Answered unblocks the next one — that is what makes the index partial
        // rather than total.
        await file({ reason: "Encontré el commit." });
        assert.equal((await listRequests(db, home.homeId)).length, 2);

        // Another offering's teacher cannot answer by id: the home is in the
        // UPDATE's `where`, not in a read before it.
        const elsewhere = await activeHome(db, ids.pastYear);
        await assert.rejects(
          () =>
            answerRequest(
              db,
              elsewhere.homeId,
              open.id,
              "mío ahora",
              ids.teacher,
            ),
          /No encontramos/,
        );

        // A mark this request argues with can still be emptied: nothing points at
        // the `result` row, which is why the key is `(activity, student)`.
        await saveResults(
          db,
          home.homeId,
          [
            {
              studentId: ids.student,
              activityId: tp.id,
              clear: true,
              feedback: null,
            },
          ],
          ids.admin,
        );
        assert.equal(
          (await listRequests(db, home.homeId)).length,
          2,
          "borrar la nota no se lleva la conversación",
        );

        // DELETE, and the cleanup this block owes the subtests after it — the
        // mark included, which slice 10 left at 9.
        await svc.query("delete from campus.revision_request");
        assert.deepEqual(await listRequests(db, home.homeId), []);
        await saveResults(
          db,
          home.homeId,
          [
            {
              studentId: ids.student,
              activityId: tp.id,
              clear: false,
              value: 9,
              feedback: null,
            },
          ],
          ids.admin,
        );
        assert.equal(
          (await myResults(db, home.homeId, ids.student)).find(
            (r) => r.activityId === tp.id,
          ).value,
          9,
          "todo como estaba",
        );
      },
    );

    await t.test(
      "a changed mark keeps the one it replaced, and a clear keeps nothing",
      async () => {
        // F41, slice 12: `result` is append-only. Every subtest before this one
        // already wrote through the plain insert, so start from a clear rather
        // than from whatever history they left.
        const { home, setup } = await setupNow();
        const tp = (await listActivities(db, home.homeId)).find(
          (a) => a.slug === "tp-sql",
        );
        const save = (activityId, fields, by) =>
          saveResults(
            db,
            home.homeId,
            [
              {
                studentId: ids.student,
                activityId,
                clear: false,
                feedback: null,
                ...fields,
              },
            ],
            by,
          );
        const clear = (activityId) =>
          saveResults(
            db,
            home.homeId,
            [
              {
                studentId: ids.student,
                activityId,
                clear: true,
                feedback: null,
              },
            ],
            ids.teacher,
          );
        /** Every row of the pair, oldest first — the history, raw. */
        const history = async (activityId) =>
          (
            await svc.query(
              `select value::float8 as value, scale_level_id, recorded_by, recorded_at
                 from campus.result
                where offering_article_id = $1 and student_id = $2
                order by recorded_at, id`,
              [activityId, ids.student],
            )
          ).rows;
        /** What both readers say the mark is now. */
        const reads = async (activityId) => ({
          grid: (await gradebook(db, home.homeId, ids.current)).results.filter(
            (r) => r.activityId === activityId && r.studentId === ids.student,
          ),
          mine: (await myResults(db, home.homeId, ids.student)).filter(
            (r) => r.activityId === activityId,
          ),
        });

        await clear(tp.id);
        await save(tp.id, { value: 4 }, ids.teacher);
        const [first] = await history(tp.id);
        await save(tp.id, { value: 7 }, ids.admin);

        const rows = await history(tp.id);
        assert.equal(rows.length, 2, "the 4 is still there");
        assert.deepEqual(
          rows[0],
          first,
          "and still says who set it, and when — the whole slice",
        );
        assert.equal(first.recorded_by, ids.teacher);
        assert.equal(rows[1].recorded_by, ids.admin);
        assert.ok(rows[1].recorded_at > first.recorded_at);

        const now = await reads(tp.id);
        assert.equal(now.grid.length, 1, "one mark per cell on the grid");
        assert.equal(now.grid[0].value, 7, "the newest row wins");
        assert.equal(now.grid[0].recordedBy, ids.admin);
        assert.equal(
          now.mine.length,
          1,
          "one mark per activity for the student",
        );
        assert.equal(now.mine[0].value, 7);
        // A `DISTINCT ON` subquery is a new path for the numeric to travel.
        assert.equal(typeof now.grid[0].value, "number");
        assert.equal(typeof now.mine[0].value, "number");

        // A clear withdraws the mark and its history with it (F38's blank).
        await clear(tp.id);
        assert.deepEqual(await history(tp.id), []);
        assert.deepEqual(await reads(tp.id), { grid: [], mine: [] });

        // And history starts over from one row — which is also the 9 by the
        // admin that the subtest after this one, and slice 11's cleanup, expect.
        await save(tp.id, { value: 9 }, ids.admin);
        assert.equal((await history(tp.id)).length, 1);
        assert.equal((await reads(tp.id)).mine[0].value, 9);

        // Moving what a level is worth moves every row given on it — the
        // superseded ones included — and adds none: it is not a mark (F38).
        // The oral left the gradebook two subtests ago; grade it again.
        const scale = setup.scales[0];
        const mb = scale.levels.find((l) => l.name === "MB");
        const other = scale.levels.find((l) => l.id !== mb.id);
        const [{ id: oralArticle }] = (
          await svc.query(
            "select id from campus.article where subject_id = $1 and slug = 'oral'",
            [ids.subject],
          )
        ).rows;
        const useOral = (grading) =>
          useArticle(db, home.homeId, ids.subject, oralArticle, {
            publishedAt: PUBLISHED,
            restricted: false,
            ...NOT_GRADED,
            ...grading,
          });
        await useOral({
          valueType: "scale",
          offeringScaleId: scale.id,
          offeringTermId: setup.terms[0].id,
        });
        const oral = (await listActivities(db, home.homeId)).find(
          (a) => a.slug === "oral",
        );
        await save(oral.id, { scaleLevelId: mb.id }, ids.teacher);
        await save(oral.id, { scaleLevelId: other.id }, ids.admin);

        const remap = (value) =>
          writeSetup(db, home.homeId, {
            groups: [],
            terms: [],
            scales: [
              {
                id: scale.id,
                name: scale.name,
                levels: scale.levels.map((l) =>
                  l.id === mb.id ? { ...l, value } : l,
                ),
              },
            ],
          });
        await remap(6);
        const remapped = await history(oral.id);
        assert.equal(remapped.length, 2, "a remap adds no row");
        assert.equal(remapped[0].scale_level_id, mb.id);
        assert.equal(remapped[0].value, 6, "the superseded MB moved with it");
        assert.equal(
          remapped[0].recorded_by,
          ids.teacher,
          "and kept its marker",
        );
        assert.equal(
          (await reads(oral.id)).grid[0].value,
          other.value,
          "the current mark is not on MB, so it did not move",
        );

        // Put back what the subtests after this one found.
        await remap(mb.value);
        await clear(oral.id);
        await useOral({});
      },
    );

    await t.test(
      "a home is configured whole, and the program keeps following the library",
      async () => {
        const home = await activeHome(db, ids.current);
        const teacherCan = await capabilitiesFor(
          db,
          actor(ids.teacher, ["teacher"]),
          ids.current,
          ids.subject,
        );

        // Never configured: null reads as the default, and no links.
        const untouched = await homeContent(db, ids.current, ids.subject, NONE);
        assert.deepEqual(untouched.sections, [...DEFAULT_SECTIONS]);
        assert.deepEqual(untouched.links, []);

        const before = await readProgram(db, ids.subject);
        const [first] = before;
        const program = await writeProgram(db, ids.subject, [
          ...before.map(({ id, title, contents }) => ({ id, title, contents })),
          { title: "Normalización", contents: "" },
        ]);
        const added = program.at(-1);

        // As `campus_svc`, which is what proves the new columns are writable
        // at runtime and not just by the migration's owner.
        await writeHome(
          db,
          home.homeId,
          checkHome({
            sections: ["links", "program"],
            links: [{ title: "Grupo", url: "https://chat.whatsapp.com/x" }],
            unitOrder: [added.id],
            hiddenUnits: [first.id],
          }),
        );

        const anon = await homeContent(db, ids.current, ids.subject, NONE);
        assert.deepEqual(anon.sections, ["links", "program"]);
        assert.deepEqual(anon.links, [
          { title: "Grupo", url: "https://chat.whatsapp.com/x" },
        ]);
        assert.equal(anon.program[0].id, added.id, "the offering's order");
        assert.ok(
          !anon.program.some((unit) => unit.id === first.id),
          "a hidden unit is not sent to a visitor",
        );
        const staff = await homeContent(
          db,
          ids.current,
          ids.subject,
          teacherCan,
        );
        assert.equal(
          staff.program.find((unit) => unit.id === first.id).hidden,
          true,
        );
        // A library rename still reaches the offering: there is no copy.
        await writeProgram(db, ids.subject, [
          { id: added.id, title: "Formas normales", contents: "" },
        ]);
        assert.equal(
          (await homeContent(db, ids.current, ids.subject, NONE)).program[0]
            .title,
          "Formas normales",
        );

        await assert.rejects(
          writeHome(
            db,
            home.homeId,
            checkHome({ sections: [], links: [], unitOrder: [randomUUID()] }),
          ),
          { status: 400, code: "unknown_unit" },
        );

        // A deleted unit leaves its id in the array, and it matches nothing.
        await deleteUnit(db, ids.subject, added.id);
        const after = await homeContent(db, ids.current, ids.subject, NONE);
        assert.ok(!after.program.some((unit) => unit.id === added.id));

        // Marks are opted into (F55), and nothing else moves.
        const uses = async () =>
          (await listMine(db, actor(ids.teacher, ["teacher"]), 2027))[0].marks;
        const sections = async () =>
          (await homeContent(db, ids.current, ids.subject, NONE)).sections;
        assert.equal(await uses(), false);
        await setSection(db, home.homeId, "marks", true);
        await setSection(db, home.homeId, "marks", true);
        assert.equal(await uses(), true);
        assert.deepEqual(await sections(), ["links", "program", "marks"]);
        await setSection(db, home.homeId, "marks", false);
        assert.equal(await uses(), false);
        assert.deepEqual(await sections(), ["links", "program"]);

        // A page tab, off and on, with the marks left alone.
        await setSection(db, home.homeId, "program", false);
        assert.deepEqual(await sections(), ["links"]);
        await setSection(db, home.homeId, "program", true);
        assert.deepEqual(await sections(), ["links", "program"]);

        // Put back what the subtest after this one found.
        await writeHome(
          db,
          home.homeId,
          checkHome({ sections: [...DEFAULT_SECTIONS], links: [] }),
        );
      },
    );

    await t.test("announcements reach who they are for (F56)", async () => {
      const teacher = actor(ids.teacher, ["teacher"]);
      const other = actor(ids.otherTeacher, ["teacher"]);
      const admin = actor(ids.admin, ["admin"]);
      const input = (title, offerings, endsOn = null) =>
        checkAnnouncement({ title, body: "Texto", offerings, endsOn });
      const titles = async (who) =>
        (await listAnnouncements(db, who)).map((one) => one.title);

      await saveAnnouncement(db, teacher, null, input("Aula", [ids.current]));
      await saveAnnouncement(db, admin, null, input("Escuela", null));
      await saveAnnouncement(
        db,
        teacher,
        null,
        input("Vencido", [ids.current], "2020-01-01"),
      );
      await assert.rejects(
        saveAnnouncement(db, teacher, null, input("No", null)),
        { status: 403 },
      );
      await assert.rejects(
        saveAnnouncement(db, other, null, input("No", [ids.current])),
        { status: 403 },
      );
      await assert.rejects(
        saveAnnouncement(db, other, null, input("No", [ids.pastYear])),
        { status: 400 },
      );
      assert.throws(() => input("Sin curso", []), /al menos un curso/);
      assert.throws(() => input("Fecha", null, "2027-02-30"), /fecha/);

      const student = actor(ids.student, ["student"]);
      assert.deepEqual(await titles(student), ["Escuela", "Aula"]);
      // Somebody of another course, and a teacher of another year's.
      assert.deepEqual(await titles(actor(ids.orphanStudent, ["student"])), [
        "Escuela",
      ]);
      assert.deepEqual(await titles(other), ["Escuela"]);
      assert.deepEqual(await titles(teacher), ["Vencido", "Escuela", "Aula"]);
      assert.deepEqual(await titles(admin), ["Vencido", "Escuela", "Aula"]);

      const all = await listAnnouncements(db, teacher);
      const [past, school, room] = all;
      assert.deepEqual(
        all.map((one) => [one.ended, one.canEdit]),
        [
          [true, true],
          [false, false],
          [false, true],
        ],
      );
      await assert.rejects(deleteAnnouncement(db, teacher, school.id), {
        status: 403,
      });
      await saveAnnouncement(
        db,
        teacher,
        room.id,
        input("Aula 2", [ids.current]),
      );
      const [, changed] = await listAnnouncements(db, student);
      assert.equal(changed.title, "Aula 2");
      assert.deepEqual(changed.createdAt, room.createdAt);
      for (const one of [past, school, room]) {
        await deleteAnnouncement(db, admin, one.id);
      }
      assert.deepEqual(await titles(admin), []);
    });

    await t.test(
      "an admin unlocks a past year, and relocks it (F35)",
      async () => {
        const home = await activeHome(db, ids.pastYear);
        assert.equal(home.year, 2026);
        assert.equal(home.unlockedAt, null);
        assert.equal(await setUnlocked(db, ids.pastYear, true), true);
        const opened = await activeHome(db, ids.pastYear);
        assert.ok(opened.unlockedAt instanceof Date);
        assert.equal(
          await setUnlocked(db, ids.pastYear, true),
          false,
          "idempotent",
        );
        assert.equal(
          (await activeHome(db, ids.pastYear)).unlockedAt.getTime(),
          opened.unlockedAt.getTime(),
          "a second unlock keeps when the exception started",
        );
        assert.equal(await setUnlocked(db, ids.pastYear, false), true);
        assert.equal(await setUnlocked(db, ids.pastYear, false), false);
        assert.equal((await activeHome(db, ids.pastYear)).unlockedAt, null);
        // Not activated is nothing to unlock.
        assert.equal(await setUnlocked(db, ids.optional, true), null);
      },
    );

    // --- slice 16: the gradebook as a CSV file (F27) -------------------------

    await t.test(
      "a gradebook goes out as CSV and comes back only where it changed",
      async () => {
        const { home, setup } = await setupNow();
        const tp = (
          await gradebook(db, home.homeId, ids.current)
        ).activities.find((a) => a.slug === "tp-sql");
        const [term] = setup.terms;
        assert.ok(tp && term, "slice 7's activity and term are still here");
        const { rows: priorResults } = await svc.query(
          "select id from campus.result",
        );
        const { rows: priorGrades } = await svc.query(
          "select * from campus.official_grade where offering_term_id = $1 and student_id = $2",
          [term.id, ids.student],
        );
        await root.query(`update "user" set dni = '30111222' where id = $1`, [
          ids.student,
        ]);

        // A mark with feedback and a grade with an observation, which the file
        // does not carry and a changed cell must not lose.
        await saveResults(
          db,
          home.homeId,
          [
            {
              studentId: ids.student,
              activityId: tp.id,
              clear: false,
              value: 6,
              feedback: "revisá el join",
            },
          ],
          ids.admin,
        );
        await saveOfficialGrades(
          db,
          home.homeId,
          [
            {
              studentId: ids.student,
              termId: term.id,
              clear: false,
              value: 7,
              observation: "atenta",
              suggestion: null,
            },
          ],
          ids.admin,
        );
        const rowsNow = async () =>
          (await svc.query("select count(*)::int as n from campus.result"))
            .rows[0].n;
        const current = async () => {
          const grid = await gradebook(db, home.homeId, ids.current);
          const official = await readOfficialGrades(db, home.homeId);
          return {
            mark: grid.results.find(
              (r) => r.studentId === ids.student && r.activityId === tp.id,
            ),
            grade: official.find(
              (g) => g.studentId === ids.student && g.termId === term.id,
            ),
          };
        };

        const csv = await readExport(db, home.homeId, ids.current);
        assert.match(csv, /30111222/, "the DNI rides in the export");
        assert.doesNotMatch(csv, /Docente/, "somebody who left does not");

        // The export back in, untouched, is no write at all (F41).
        const before = await rowsNow();
        const roundTrip = await importGradebook(
          db,
          home.homeId,
          ids.current,
          Buffer.from(csv),
          ids.admin,
        );
        assert.deepEqual(roundTrip.problems, []);
        assert.deepEqual(roundTrip.changes, []);
        assert.equal(await rowsNow(), before);

        // Matched by DNI, as Excel formats one. A dry run writes nothing.
        const file = Buffer.from(
          `DNI;TP [tp-sql];${term.name} [nota oficial]\n30.111.222;8,5;9\n`,
        );
        const dry = await importGradebook(
          db,
          home.homeId,
          ids.current,
          file,
          null,
        );
        assert.equal(dry.applied, false);
        assert.deepEqual(
          dry.changes.map((c) => [c.from, c.to]),
          [
            ["6", "8,5"],
            ["7", "9"],
          ],
        );
        assert.equal(await rowsNow(), before);
        assert.equal((await current()).mark.value, 6);

        const applied = await importGradebook(
          db,
          home.homeId,
          ids.current,
          file,
          ids.admin,
        );
        assert.equal(applied.applied, true);
        assert.equal(await rowsNow(), before + 1, "one changed mark, one row");
        const after = await current();
        assert.equal(after.mark.value, 8.5);
        assert.equal(after.mark.feedback, "revisá el join", "carried over");
        assert.equal(after.grade.value, 9);
        assert.equal(after.grade.observation, "atenta", "carried over");

        // One bad cell and nothing lands — not even the good one beside it.
        const refused = await importGradebook(
          db,
          home.homeId,
          ids.current,
          Buffer.from(
            `Id;TP [tp-sql];${term.name} [nota oficial]\n${ids.student};4;11\n${ids.orphanStudent};5;\n`,
          ),
          ids.admin,
        );
        assert.equal(refused.applied, false);
        assert.deepEqual(
          refused.problems.map((p) => p.code),
          ["bad_value", "not_writable"],
        );
        assert.equal(await rowsNow(), before + 1);
        assert.equal((await current()).mark.value, 8.5);

        // Put back what the subtests after this one found.
        await svc.query("delete from campus.result where id <> all($1)", [
          priorResults.map((row) => row.id),
        ]);
        await svc.query(
          "delete from campus.official_grade where offering_term_id = $1 and student_id = $2",
          [term.id, ids.student],
        );
        for (const row of priorGrades) {
          await svc.query(
            `insert into campus.official_grade
               (id, student_id, offering_term_id, value, observation,
                suggestion, recorded_by, recorded_at)
             values ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [
              row.id,
              row.student_id,
              row.offering_term_id,
              row.value,
              row.observation,
              row.suggestion,
              row.recorded_by,
              row.recorded_at,
            ],
          );
        }
        await root.query(`update "user" set dni = null where id = $1`, [
          ids.student,
        ]);
      },
    );

    await t.test(
      "a changed boletín grade keeps the one it replaced, and both histories read",
      async () => {
        // F41, slice 17: `official_grade` is append-only, the way `result` has
        // been since slice 12, and both histories are readable through the api.
        const { home, setup } = await setupNow();
        const [term] = setup.terms;
        const tp = (await listActivities(db, home.homeId)).find(
          (a) => a.slug === "tp-sql",
        );
        assert.ok(tp && term, "slice 7's activity and term are still here");
        const { rows: priorResults } = await svc.query(
          "select id from campus.result",
        );
        const { rows: priorGrades } = await svc.query(
          "select * from campus.official_grade where offering_term_id = $1 and student_id = $2",
          [term.id, ids.student],
        );
        const name = async (id) =>
          (
            await root.query(`select name, surname from "user" where id = $1`, [
              id,
            ])
          ).rows[0];
        const grade = (value, observation, by) =>
          saveOfficialGrades(
            db,
            home.homeId,
            [
              {
                studentId: ids.student,
                termId: term.id,
                clear: value === null,
                ...(value === null ? {} : { value }),
                observation,
                suggestion: null,
              },
            ],
            by,
          );
        const raw = async () =>
          (
            await svc.query(
              `select value::float8 as value, observation, recorded_by, recorded_at
                 from campus.official_grade
                where offering_term_id = $1 and student_id = $2
                order by recorded_at, id`,
              [term.id, ids.student],
            )
          ).rows;
        const current = async () => ({
          grid: (await readOfficialGrades(db, home.homeId)).filter(
            (g) => g.termId === term.id && g.studentId === ids.student,
          ),
          mine: (await myOfficialGrades(db, home.homeId, ids.student)).filter(
            (g) => g.termId === term.id,
          ),
        });

        await grade(null, null, ids.teacher);
        await grade(4, null, ids.teacher);
        const [first] = await raw();
        // Same number, new words: the row is the whole record, so a new row.
        await grade(4, "Faltó a la integradora.", ids.admin);

        const rows = await raw();
        assert.equal(rows.length, 2, "the first 4 is still there");
        assert.deepEqual(rows[0], first, "and still says who set it");
        assert.equal(first.recorded_by, ids.teacher);

        const now = await current();
        assert.equal(now.grid.length, 1, "one grade per cell on the grid");
        assert.equal(now.grid[0].observation, "Faltó a la integradora.");
        assert.equal(now.grid[0].recordedBy, ids.admin);
        assert.equal(now.mine.length, 1);
        assert.equal(now.mine[0].observation, "Faltó a la integradora.");
        assert.equal(typeof now.grid[0].value, "number");
        assert.equal(typeof now.mine[0].value, "number");

        // The history, newest first — so its head is what the grid shows —
        // with the marker's name, which nothing else on the boletín carries.
        const history = await officialGradeHistory(
          db,
          home.homeId,
          term.id,
          ids.student,
        );
        const admin = await name(ids.admin);
        const teacher = await name(ids.teacher);
        assert.deepEqual(
          history.map((h) => [
            h.value,
            h.observation,
            h.recordedBy,
            h.recordedByName,
            h.recordedBySurname,
          ]),
          [
            [
              4,
              "Faltó a la integradora.",
              ids.admin,
              admin.name,
              admin.surname,
            ],
            [4, null, ids.teacher, teacher.name, teacher.surname],
          ],
        );
        assert.equal(typeof history[0].value, "number");
        assert.deepEqual(
          await officialGradeHistory(
            db,
            home.homeId,
            "99999999-9999-4999-8999-999999999999",
            ids.student,
          ),
          [],
          "a term that is not this home's is an empty list",
        );

        // A mark's history reads the same way.
        await saveResults(
          db,
          home.homeId,
          [
            {
              studentId: ids.student,
              activityId: tp.id,
              clear: false,
              value: 5,
              feedback: "otra vez",
            },
          ],
          ids.teacher,
        );
        const marks = await resultHistory(db, home.homeId, tp.id, ids.student);
        assert.ok(marks.length >= 2, "the new mark and what it replaced");
        assert.deepEqual(
          [marks[0].value, marks[0].feedback, marks[0].recordedBy],
          [5, "otra vez", ids.teacher],
        );
        assert.equal(marks[0].recordedByName, teacher.name);
        assert.equal(
          (await gradebook(db, home.homeId, ids.current)).results.find(
            (r) => r.activityId === tp.id && r.studentId === ids.student,
          ).value,
          marks[0].value,
          "the history's head is the grid's cell",
        );
        assert.ok(marks[0].recordedAt >= marks[1].recordedAt);

        // A clear withdraws the grade and its history with it (F38's blank).
        await grade(null, null, ids.admin);
        assert.deepEqual(await raw(), []);
        assert.deepEqual(
          await officialGradeHistory(db, home.homeId, term.id, ids.student),
          [],
        );

        // Put back what the subtest after this one found.
        await svc.query("delete from campus.result where id <> all($1)", [
          priorResults.map((row) => row.id),
        ]);
        for (const row of priorGrades) {
          await svc.query(
            `insert into campus.official_grade
               (id, student_id, offering_term_id, value, observation,
                suggestion, recorded_by, recorded_at)
             values ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [
              row.id,
              row.student_id,
              row.offering_term_id,
              row.value,
              row.observation,
              row.suggestion,
              row.recorded_by,
              row.recorded_at,
            ],
          );
        }
      },
    );

    await t.test(
      "a presentation schedule: teams from the directory, one save, states apart (F45)",
      async () => {
        // On the Proyecto offering, activated here and archived at the end so
        // the admin listing below still sees it as never activated.
        assert.equal(await activate(db, ids.optional, ids.admin), true);
        const home = await activeHome(db, ids.optional);

        const one = async (sql, values) =>
          (await root.query(sql, values)).rows[0];
        const project = async (name, slug, adGroup, archived = false) =>
          (
            await one(
              `insert into project (term_id, name, slug, ad_group_name, archived_at)
               select o.term_id, $2, $3, $4, case when $5 then now() end
                 from offering o where o.id = $1 returning id`,
              [ids.optional, name, slug, adGroup, archived],
            )
          ).id;
        const joins = async (projectId, userId) => {
          await root.query(
            `insert into project_offering (project_id, term_id, offering_id)
             select $1, o.term_id, o.id from offering o where o.id = $2
             on conflict do nothing`,
            [projectId, ids.optional],
          );
          await root.query(
            `insert into project_member (project_id, offering_id, user_id, course_id, track)
             values ($1, $2, $3, $4, 'backend')`,
            [projectId, ids.optional, userId, ids.nr5a],
          );
        };
        const alpha = await project("Alfa", "alfa", "proj-a");
        const beta = await project("Beta", "beta", "proj-b");
        const gone = await project("Viejo", "viejo", "proj-c", true);
        await joins(alpha, ids.student);
        // Beta's member is somebody of its own: earlier subtests move the seeded
        // teacher out of NR5A, and tic-registry's `enrolled_via` key wants the
        // course row.
        const partner = (
          await one(
            `insert into "user" (email, name, surname) values ('fede@ort.edu.ar', 'Fede', 'Alumne') returning id`,
          )
        ).id;
        await root.query(
          `insert into student_course (student_id, course_id) values ($1, $2)`,
          [partner, ids.nr5a],
        );
        await joins(beta, partner);
        await joins(gone, ids.student);
        // The class meets on Fridays, block 3. 2027-11-12 is a Friday.
        await root.query(
          `insert into offering_time_slot (offering_id, day, slot) values ($1, 'friday', 3)`,
          [ids.optional],
        );

        const teams = await offeringTeams(db, ids.optional);
        assert.deepEqual(
          teams.map((team) => team.name),
          ["Alfa", "Beta"],
          "an archived project is not a team",
        );
        assert.deepEqual(
          teams[1].members,
          [{ name: "Fede", surname: "Alumne", track: "backend" }],
          "members by name, through directory.user, and nothing else of theirs",
        );
        assert.deepEqual(
          (await myTeams(db, ids.optional, ids.student)).sort(),
          [alpha, gone].sort(),
        );

        const fri = randomUUID();
        const body = (
          base,
          presentations,
          blocks = [
            {
              id: fri,
              round: 1,
              date: "2027-11-12",
              block: 3,
              slotCount: 3,
              slotStarts: null,
              skippedSlots: [],
            },
          ],
          queueStarts = [],
        ) => ({ base, blocks, presentations, queueStarts });

        const first = await saveSchedule(
          db,
          home.homeId,
          ids.optional,
          2027,
          body(null, [
            { projectId: alpha, round: 1, pin: { blockId: fri, slot: 1 } },
            { projectId: beta, round: 1, pin: { blockId: fri, slot: 2 } },
          ]),
        );
        let rows = await readSchedule(db, home.homeId);
        assert.equal(rows.blocks.length, 1);
        assert.deepEqual(
          rows.queue.map((entry) => [
            entry.projectId,
            entry.position,
            entry.state,
          ]),
          [
            [alpha, 0, "pending"],
            [beta, 1, "pending"],
          ],
        );
        assert.equal(
          rows.savedAt.getTime(),
          first.getTime(),
          "the token round-trips exactly",
        );

        await assert.rejects(
          saveSchedule(db, home.homeId, ids.optional, 2027, body(null, [])),
          { code: "stale_schedule" },
        );
        await assert.rejects(
          saveSchedule(
            db,
            home.homeId,
            ids.optional,
            2027,
            body(
              first,
              [],
              [
                {
                  id: randomUUID(),
                  round: 1,
                  date: "2027-11-11",
                  block: 3,
                  slotCount: 3,
                  slotStarts: null,
                },
              ],
            ),
          ),
          { code: "not_a_class_block" },
          "Thursday is not a day this class meets",
        );
        await assert.rejects(
          saveSchedule(
            db,
            home.homeId,
            ids.optional,
            2027,
            body(first, [{ projectId: gone, round: 1, pin: null }]),
          ),
          { code: "unknown_team" },
        );

        // The preview places an unsaved body — here the order swapped and the
        // pins dropped — keeps the saved rows' ids, and writes nothing.
        const preview = await previewSchedule(
          db,
          home.homeId,
          ids.optional,
          2027,
          body(first, [
            { projectId: beta, round: 1, pin: null },
            { projectId: alpha, round: 1, pin: null },
          ]),
          new Date("2027-01-01T00:00:00-03:00"),
        );
        assert.deepEqual(
          preview.map((row) => [
            row.projectId,
            row.position,
            row.estimate?.start,
            row.estimate?.pinned,
            row.id === rows.queue.find((q) => q.projectId === row.projectId).id,
          ]),
          [
            [beta, 0, "10:55", false, true],
            [alpha, 1, "11:15", false, true],
          ],
        );
        assert.equal(
          (await readSchedule(db, home.homeId)).savedAt.getTime(),
          first.getTime(),
          "a preview saves nothing",
        );
        await assert.rejects(
          previewSchedule(
            db,
            home.homeId,
            ids.optional,
            2027,
            body(first, [{ projectId: gone, round: 1, pin: null }]),
          ),
          { code: "unknown_team" },
          "refused as the save would be",
        );

        // A state flipped on the day survives a save from an older tab, and
        // does not stale it. Swapping the two pins in that save is the case
        // the clear-first step exists for.
        const alphaRow = rows.queue.find(
          (entry) => entry.projectId === alpha,
        ).id;
        await setState(db, home.homeId, alphaRow, "presenting");
        const second = await saveSchedule(
          db,
          home.homeId,
          ids.optional,
          2027,
          body(first, [
            { projectId: beta, round: 1, pin: { blockId: fri, slot: 1 } },
            { projectId: alpha, round: 1, pin: { blockId: fri, slot: 2 } },
          ]),
        );
        rows = await readSchedule(db, home.homeId);
        assert.deepEqual(
          rows.queue.map((entry) => [
            entry.projectId,
            entry.pinnedSlot,
            entry.state,
          ]),
          [
            [beta, 1, "pending"],
            [alpha, 2, "presenting"],
          ],
        );
        await assert.rejects(
          setState(db, home.homeId, randomUUID(), "passed"),
          { code: "not_found" },
        );

        // The database refuses two pins on one slot even from a writer that
        // skipped the api's check.
        await assert.rejects(
          svc.query(
            `update campus.presentation set pinned_slot = 1 where id = $1`,
            [alphaRow],
          ),
          { code: "23505" },
        );

        // A struck slot and a round's start round-trip; a pin on the struck
        // slot, or a struck number past the count, is refused.
        const struck = (extra = {}) => [
          {
            id: fri,
            round: 1,
            date: "2027-11-12",
            block: 3,
            slotCount: 3,
            slotStarts: null,
            skippedSlots: [2],
            ...extra,
          },
        ];
        const start = [{ round: 1, blockId: fri, slot: 2 }];
        const third = await saveSchedule(
          db,
          home.homeId,
          ids.optional,
          2027,
          body(
            second,
            [{ projectId: beta, round: 1, pin: { blockId: fri, slot: 1 } }],
            struck(),
            start,
          ),
        );
        rows = await readSchedule(db, home.homeId);
        assert.deepEqual(rows.blocks[0].skippedSlots, [2]);
        assert.deepEqual(rows.queueStarts, start);
        await assert.rejects(
          saveSchedule(
            db,
            home.homeId,
            ids.optional,
            2027,
            body(
              third,
              [{ projectId: beta, round: 1, pin: { blockId: fri, slot: 2 } }],
              struck(),
            ),
          ),
          { code: "invalid_body" },
          "a pin on a struck slot",
        );
        await assert.rejects(
          saveSchedule(
            db,
            home.homeId,
            ids.optional,
            2027,
            body(third, [], struck({ slotCount: 2, skippedSlots: [3] })),
          ),
          { code: "invalid_body" },
          "a struck number past the count",
        );

        // A block removed and added back on the same date and module comes
        // with a fresh client id; the old row goes before the new one lands.
        const again = randomUUID();
        const fourth = await saveSchedule(
          db,
          home.homeId,
          ids.optional,
          2027,
          body(third, [], struck({ id: again, skippedSlots: [] })),
        );
        rows = await readSchedule(db, home.homeId);
        assert.deepEqual(
          rows.blocks.map((block) => block.id),
          [again],
        );

        // Leaving everything out deletes it, through the runtime role's grants
        // — the start included, since an absent `queueStarts` is "from now".
        await saveSchedule(
          db,
          home.homeId,
          ids.optional,
          2027,
          body(fourth, [], []),
        );
        rows = await readSchedule(db, home.homeId);
        assert.deepEqual([rows.blocks.length, rows.queue.length], [0, 0]);
        assert.deepEqual(rows.queueStarts, []);

        assert.equal(await deactivate(db, ids.optional), true);
      },
    );

    await t.test(
      "Proyecto grades: roster, append-only, visible only to the student (F46)",
      async () => {
        // The Proyecto offering again; its teams Alfa (Cami, plus an archived
        // project) and Beta (Fede) come from the presentations subtest.
        await activate(db, ids.optional, ids.admin);
        const home = await activeHome(db, ids.optional);
        const one = async (sql, values) =>
          (await root.query(sql, values)).rows[0];
        const fede = (
          await one(`select id from "user" where email = 'fede@ort.edu.ar'`)
        ).id;
        const gabi = (
          await one(
            `insert into "user" (email, name, surname) values ('gabi@ort.edu.ar', 'Gabi', 'Sinproyecto') returning id`,
          )
        ).id;
        await root.query(
          `insert into student_course (student_id, course_id) values ($1, $2)`,
          [gabi, ids.nr5a],
        );
        // An optional offering's roster is `student_offering`, not the course.
        for (const id of [ids.student, fede, gabi]) {
          await root.query(
            `insert into student_offering (student_id, course_id, offering_id) values ($1, $2, $3)`,
            [id, ids.nr5a, ids.optional],
          );
        }

        let rows = await readProjectGrades(db, ids.optional, home.homeId);
        assert.deepEqual(
          rows.map((row) => [
            row.surname,
            row.name,
            row.course,
            row.projects.map((project) => project.name),
            row.enrolled,
            row.grade,
          ]),
          [
            ["Alumne", "Cami", "NR5A", ["Alfa"], true, null],
            ["Alumne", "Fede", "NR5A", ["Beta"], true, null],
            ["Sinproyecto", "Gabi", "NR5A", [], true, null],
          ],
          "an archived project is not listed; no project is an empty list",
        );
        assert.deepEqual(rows[0].projects, [
          { name: "Alfa", track: "backend" },
        ]);

        const save = (entries) =>
          saveProjectGrades(
            db,
            ids.optional,
            home.homeId,
            entries,
            ids.teacher,
          );
        const mine = (id) => myProjectGrade(db, ids.optional, home.homeId, id);

        await save([
          { studentId: ids.student, clear: false, value: "9", visible: false },
        ]);
        assert.deepEqual(
          await mine(ids.student),
          { grade: null, projects: [{ name: "Alfa", track: "backend" }] },
          "a hidden grade reads as no grade",
        );
        await save([
          { studentId: ids.student, clear: false, value: "9", visible: true },
          { studentId: fede, clear: false, value: "pia", visible: true },
        ]);
        assert.equal((await mine(ids.student)).grade, "9");
        await save([
          { studentId: ids.student, clear: false, value: "10", visible: true },
        ]);
        assert.equal((await mine(ids.student)).grade, "10", "newest row wins");
        const history = await one(
          `select count(*)::int as n from campus.project_grade where student_id = $1`,
          [ids.student],
        );
        assert.equal(history.n, 3, "every change, visibility too, is a row");

        rows = await readProjectGrades(db, ids.optional, home.homeId);
        assert.deepEqual(
          rows.map((row) => row.grade),
          [
            { value: "10", visible: true },
            { value: "pia", visible: true },
            null,
          ],
        );

        await save([{ studentId: ids.student, clear: true }]);
        assert.equal(
          (
            await one(
              `select count(*)::int as n from campus.project_grade where student_id = $1`,
              [ids.student],
            )
          ).n,
          0,
          "a clear takes the whole history",
        );
        assert.equal((await mine(ids.student)).grade, null);

        await assert.rejects(
          save([
            {
              studentId: ids.orphanStudent,
              clear: false,
              value: "8",
              visible: false,
            },
          ]),
          { code: "not_enrolled" },
        );

        // Gabi gets a grade, then leaves: still listed, flagged, still writable.
        await save([
          { studentId: gabi, clear: false, value: "7", visible: false },
        ]);
        await root.query(
          `delete from student_offering where student_id = $1 and offering_id = $2`,
          [gabi, ids.optional],
        );
        rows = await readProjectGrades(db, ids.optional, home.homeId);
        const left = rows.find((row) => row.studentId === gabi);
        assert.deepEqual(
          [left.enrolled, left.course, left.grade],
          [false, null, { value: "7", visible: false }],
        );
        await save([
          { studentId: gabi, clear: false, value: "6", visible: false },
        ]);

        assert.equal(await deactivate(db, ids.optional), true);
      },
    );

    await t.test(
      "intensificación: teachers edit any offering, everybody reads all of it",
      async () => {
        assert.equal(
          await canEditIntensification(db, actor(ids.teacher, ["teacher"])),
          true,
        );
        assert.equal(
          await canEditIntensification(db, actor(ids.admin, ["admin"])),
          true,
        );
        assert.equal(
          await canEditIntensification(
            db,
            actor(ids.otherTeacher, ["teacher"]),
          ),
          false,
          "teaching only a past year's offering is not teaching now",
        );
        assert.equal(
          await canEditIntensification(db, actor(ids.student, ["student"])),
          false,
        );

        // A Monday ahead of any clock this suite runs on.
        const entry = {
          date: "2099-02-16",
          block: 2,
          offeringId: ids.current,
          teacherIds: [ids.teacher],
          ambito: "Lab 3",
          note: null,
        };
        const id = await createEntry(db, entry, ids.teacher);
        await assert.rejects(createEntry(db, entry, ids.admin), {
          status: 409,
        });
        // The optional offering, a teacher who does not teach it: any teacher
        // can be put on any offering.
        const other = await createEntry(
          db,
          { ...entry, offeringId: ids.optional, ambito: null },
          ids.admin,
        );
        await assert.rejects(
          createEntry(db, { ...entry, offeringId: ids.pastYear }, ids.admin),
          { status: 400 },
          "last year's offering",
        );
        await assert.rejects(
          updateEntry(db, id, { teacherIds: [ids.otherTeacher] }),
          { status: 400 },
          "somebody not teaching this year",
        );
        // Already over: never listed.
        await root.query(
          `insert into campus.intensification_slot
             (date, block, offering_id, teacher_ids, created_by)
           values ('2020-01-06', 1, $1, $2, $3)`,
          [ids.current, [ids.teacher], ids.teacher],
        );

        const offerings = await currentOfferings(db);
        const all = await listEntries(db, offerings);
        assert.deepEqual(
          all.map((e) => [e.offering.offeringId, e.ambito]).sort(),
          [
            [ids.current, "Lab 3"],
            [ids.optional, null],
          ].sort(),
        );
        assert.deepEqual(all[0].teachers, [
          { id: ids.teacher, name: "Docente, Ana" },
        ]);

        // "Mis materias": the current offerings a student is enrolled in.
        const mine = await enrolledOfferingIds(db, ids.student);
        assert.deepEqual(mine.sort(), [ids.current, ids.optional].sort());
        assert.deepEqual(
          await enrolledOfferingIds(db, ids.orphanStudent),
          [],
          "enrolled in nothing current",
        );

        await updateEntry(db, id, { note: "Traer la carpeta", ambito: null });
        const edited = (await listEntries(db, offerings)).find(
          (e) => e.id === id,
        );
        assert.deepEqual(
          [edited.note, edited.ambito],
          ["Traer la carpeta", null],
        );

        await deleteEntry(db, id);
        await deleteEntry(db, other);
        await assert.rejects(deleteEntry(db, id), { status: 404 });
        await root.query(`delete from campus.intensification_slot`);
      },
    );

    await t.test(
      "the admin listing shows what is not activated yet",
      async () => {
        const all = await listForAdmin(db, 2027);
        assert.deepEqual(
          all
            .map((o) => [o.offeringId, o.activated])
            .sort((a, b) => a[0] - b[0]),
          [
            [ids.current, true],
            [ids.optional, false],
          ].sort((a, b) => a[0] - b[0]),
        );
        assert.equal(await deactivate(db, ids.current), true);
        assert.equal(await deactivate(db, ids.current), false, "idempotent");
        assert.deepEqual(await listActivated(db, 2027), []);
        // Archiving, not deleting (F36): the article the offering was using is
        // still filed, and the home is still there to come back to. Nothing
        // else exercises `listForAdmin`'s archived-is-not-activated expression,
        // because every other read joins the home inner.
        assert.deepEqual(
          (await listForAdmin(db, 2027))
            .map((o) => [o.offeringId, o.activated])
            .sort((a, b) => a[0] - b[0]),
          [
            [ids.current, false],
            [ids.optional, false],
          ].sort((a, b) => a[0] - b[0]),
        );
        assert.equal(
          await readableArticle(db, ids.current, "tp-sql", NONE),
          null,
          "an archived home serves nothing",
        );

        assert.equal(await activate(db, ids.current, ids.admin), true);
        assert.deepEqual(
          (await listActivated(db, 2027)).map((o) => o.offeringId),
          [ids.current],
          "re-activating brings the same home back",
        );
      },
    );
  },
);

function actor(userId, roles) {
  return { userId, roles, isAdmin: roles.includes("admin") };
}

/**
 * One subject taught to two courses in 2027 and one in 2026, a teacher of each,
 * a student in one of the courses, and a student in a course no offering is
 * served to. Small on purpose: every row here exists to make one assertion
 * above possible.
 */
async function seed(root) {
  const one = async (sql, values) => (await root.query(sql, values)).rows[0];

  const y2027 = await one(
    `insert into academic_year (year, starts_on, ends_on, is_current)
     values (2027, '2027-03-01', '2027-12-15', true) returning id`,
  );
  const y2026 = await one(
    `insert into academic_year (year, starts_on, ends_on, is_current)
     values (2026, '2026-03-01', '2026-12-15', false) returning id`,
  );
  const term = async (yearId, kind) =>
    (
      await one(
        `insert into term (academic_year_id, kind, starts_on, ends_on)
         values ($1, $2, '2027-03-01', '2027-12-15') returning id`,
        [yearId, kind],
      )
    ).id;

  const subject = await one(
    `insert into subject (name, marks) values ('Bases de Datos', true) returning id`,
  );
  const proyecto = await one(
    `insert into subject (name, marks) values ('Proyecto', false) returning id`,
  );

  const course = async (name, yearId) =>
    (
      await one(
        `insert into course (name, specialty, academic_year_id)
         values ($1, 'Informática', $2) returning id`,
        [name, yearId],
      )
    ).id;
  const nr5a = await course("NR5A", y2027.id);
  const nr5b = await course("NR5B", y2027.id);
  // The course tic-auth's `0006` is about: real students, no offering serves it.
  const nr5e = await course("NR5E", y2027.id);
  const old = await course("NR4A", y2026.id);

  const user = async (email, name, surname) =>
    (
      await one(
        `insert into "user" (email, name, surname) values ($1, $2, $3) returning id`,
        [email, name, surname],
      )
    ).id;
  const teacher = await user("profe@ort.edu.ar", "Ana", "Docente");
  const otherTeacher = await user("otro@ort.edu.ar", "Beto", "Docente");
  const student = await user("alu@ort.edu.ar", "Cami", "Alumne");
  const orphanStudent = await user("huerfane@ort.edu.ar", "Dani", "Alumne");
  const admin = await user("admin@ort.edu.ar", "Eve", "Admin");

  const offering = async (subjectId, termId, kind, name = null) =>
    (
      await one(
        `insert into offering (subject_id, term_id, kind, name)
         values ($1, $2, $3, $4) returning id`,
        [subjectId, termId, kind, name],
      )
    ).id;
  const t2027 = await term(y2027.id, "full");
  const t2026 = await term(y2026.id, "full");
  const current = await offering(subject.id, t2027, "mandatory");
  const optional = await offering(proyecto.id, t2027, "optional");
  const pastYear = await offering(subject.id, t2026, "mandatory");

  const serves = (offeringId, courseId) =>
    root.query(
      `insert into offering_course (offering_id, course_id) values ($1, $2)`,
      [offeringId, courseId],
    );
  await serves(current, nr5a);
  await serves(current, nr5b);
  await serves(optional, nr5a);
  await serves(pastYear, old);

  const teaches = (teacherId, offeringId) =>
    root.query(
      `insert into teacher_offering (teacher_id, offering_id) values ($1, $2)`,
      [teacherId, offeringId],
    );
  await teaches(teacher, current);
  // Another offering of the SAME subject: enough for the library, not for the
  // gradebook.
  await teaches(otherTeacher, pastYear);

  const enrolls = (studentId, courseId) =>
    root.query(
      `insert into student_course (student_id, course_id) values ($1, $2)`,
      [studentId, courseId],
    );
  await enrolls(student, nr5a);
  await enrolls(orphanStudent, nr5e);
  // The teacher is in the course too, which is what makes the roles[] gate
  // observable: `enrollment` will report them and `listMine` must not.
  await enrolls(teacher, nr5a);

  return {
    subject: subject.id,
    proyecto: proyecto.id,
    nr5a,
    current,
    optional,
    pastYear,
    teacher,
    otherTeacher,
    student,
    orphanStudent,
    admin,
  };
}
