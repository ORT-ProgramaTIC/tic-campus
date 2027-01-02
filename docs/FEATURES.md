# tic-campus — feature list

The living checklist for the new tic-campus, ORT's course site: subject pages, articles,
activities and marks. Nothing here is a commitment to build. An item resolved as
**dropped** counts as completed, not as a failure. Each item records the _reasoning_ behind
its decision, so a later session doesn't re-argue a settled question.

tic-campus is one repository: a Node/TypeScript API and a React frontend in one pnpm
workspace (`api/` + `web/`), specified by this document. It replaces the old campus
(Astro on GitHub Pages, Express on Vercel, Google Sheets as the datastore). **It is a
rebuild, not a port**: nothing from the old repos is carried over as code.

Decisions already locked in before this list existed (recorded here so they aren't
re-argued per item):

| Question          | Answer                                                                                                                                                                                                                          |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What it is        | Per-offering course sites: articles, activities, a gradebook, marks for students                                                                                                                                                |
| Surface           | **Standalone** at `tic-campus.ort.edu.ar`. No campus.ort.edu.ar embed, no shadow DOM, no `loadFromLink.html`. campus.ort at most links here                                                                                     |
| Web               | React 19 + Vite + Tailwind 4 + TanStack Query + React Router. A static SPA served by `tic-campus-web` (nginx), the same stack as BurocraTIC, MEV and tic-host                                                                   |
| API               | Express 5 + Drizzle + pg + jose + pino, SQL migrations checked in. **Mirrors MEV.** No Prisma                                                                                                                                   |
| Identity          | **tic-auth**, as a confidential backend client (`tic-auth/docs/CLIENTS.md`). Campus mints no tokens. The campus.ort PHPSESSID relay is gone, and login is whatever tic-auth offers (Google or AD)                               |
| Roster            | **Read live from the `directory.*` views.** Campus owns no users, courses, subjects, offerings, enrollments, time slots or teacher assignments                                                                                  |
| Datastore         | The `campus` schema in the shared `tic-db`. **No Google Sheets anywhere**                                                                                                                                                       |
| Hosting           | Co-tenant stack at `/opt/tic-campus` (M14), `tic-campus-edge` + `tic-db` (api only)                                                                                                                                             |
| Launch            | **School year 2027**, except F45 and Group M (F46–F50), which ship ahead for 2026 Proyecto: its presentations and its grades. The old campus finishes 2026 untouched. No data migration, no marks import, no article conversion |
| Document language | This document is in English. **All user-facing copy is in Spanish (rioplatense)**                                                                                                                                               |
| Sequencing        | Items are grouped by area, not by delivery phase. Sequencing lives in each item's **Status**                                                                                                                                    |

## How this file works

This file follows the family's record rules, `../../tic-platform/RECORD-CONVENTIONS.md`
(adopted 2026-11-08), whose reference implementation is `tic-host`. In short:

- An **index of every item**, then the full text of the open ones. Closed items move verbatim
  to `docs/features/M<n>-*.md`, and the index row says which. A citation like
  `FEATURES.md F22` resolves through the index. IDs are never reused.
- **Status** is one of `open`, `decided`, `building` (text below), `built`, `done`, `dropped`,
  `deprecated` (text archived). `built` means verified locally while a `DEPLOY-DAY.md` entry
  is still open. **Notes** carries the rest: deferrals, what a closed item left unbuilt, and
  the entries it waits on (`waits on D1`). **The index wins** over an archived Status line,
  which records what the item was when it moved.
- A `decided` or `building` item leads with `- **Decision, in short:**`. A later slice that
  revisits a closed item is a new item whose title says `amends F<n>`, never a reopening.
- Anything only the box can show (tic-auth, the directory's real data, the doctor, backups)
  gets a `DEPLOY-DAY.md` entry, and the item is `built` until it closes.
- `bin/check-docs.py` checks all of this, and runs in `pnpm test`.

## Index

Every item, in order.

| Item                                                                                                 | Status   | Notes                                                       | Where                                                           |
| ---------------------------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------- | --------------------------------------------------------------- |
| F1 · What tic-campus is for                                                                          | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F2 · Explicit non-goals                                                                              | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F3 · Login, through tic-auth                                                                         | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F4 · Anonymous read                                                                                  | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F5 · Roles and permissions, derived from the directory                                               | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F6 · "Mis materias"                                                                                  | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F7 · Articles are Markdown, stored in the database                                                   | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F8 · Subject library, used by offerings                                                              | done     | articles per school year since 2026-12-31                   | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F9 · Uploads                                                                                         | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F10 · Embeds                                                                                         | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F11 · Drafts and revision history                                                                    | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F12 · Several teachers editing                                                                       | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F13 · Units                                                                                          | done     | an article names its unit since 2026-12-31                  | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F14 · One configured home per offering                                                               | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F15 · Program                                                                                        | done     | one per school year since 2026-12-31                        | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F16 · Calendar                                                                                       | decided  | due dates built in Inicio; events after launch              | below                                                           |
| F17 · No special page types                                                                          | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F18 · An activity is an article                                                                      | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F19 · Value types                                                                                    | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F20 · The mark formula                                                                               | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F21 · Terms and the final                                                                            | done     | term dates arrive with F16                                  | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F22 · Official term grade                                                                            | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F23 · Redos                                                                                          | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F24 · Publishing and what students see                                                               | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F25 · Due dates and grading                                                                          | decided  | deferred with F16                                           | below                                                           |
| F26 · Grid editor                                                                                    | building | API built (slice 7); the grid screen is for the 2027 launch | below                                                           |
| F27 · CSV / XLSX import and export                                                                   | done     | CSV only, no XLSX                                           | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F28 · Results API                                                                                    | decided  | deferred until after launch                                 | below                                                           |
| F29 · Revision requests                                                                              | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F30 · In-app notifications                                                                           | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F31 · tic-platform compliance                                                                        | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F32 · Public URLs                                                                                    | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F33 · Mobile-first student views                                                                     | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F34 · An admin activates offerings                                                                   | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F35 · Past years: public and read-only                                                               | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F36 · Keys and conventions                                                                           | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F37 · The tables                                                                                     | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F38 · A result is a record of what a student did                                                     | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F39 · Groups, terms and scales are rows                                                              | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F40 · Formulas are text, validated on save                                                           | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F41 · Campus keeps its own audit log                                                                 | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F42 · Admin-level values live in code, not a settings table                                          | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F43 · A brand redesign, not today's identity                                                         | open     |                                                             | below                                                           |
| F44 · The interface is built by hand                                                                 | done     |                                                             | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F45 · Presentation schedule                                                                          | done     | in use for 2026 Proyecto                                    | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F46 · The Proyecto grade table                                                                       | done     | in use for 2026 Proyecto                                    | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F47 · Notas: the staff tab                                                                           | done     | in use for 2026 Proyecto                                    | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F48 · Notas: search                                                                                  | done     | in use for 2026 Proyecto                                    | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F49 · Track colours                                                                                  | done     | in use for 2026 Proyecto                                    | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F50 · Nota: the student tab                                                                          | done     | in use for 2026 Proyecto                                    | [`docs/features/M1-the-rebuild.md`](features/M1-the-rebuild.md) |
| F51 · URL segments come from the registry's slugs, amends F32                                        | decided  | waits on tic-registry F2                                    | below                                                           |
| F52 · Activities are tic-registry's, articles stay campus's, amends F18, amends F38                  | building | on the box, waits on D3                                     | below                                                           |
| F53 · A student accepts an activity here, and accepting sets it up step by step                      | building | on the box, waits on D3                                     | below                                                           |
| F54 · Proyecto is its own global section, hung from the project, amends F17                          | decided  | June 2027 (v1.5); an empty page until then                  | below                                                           |
| F55 · One marking rule for every subject, amends F20, amends F21, amends F23, amends F26, amends F29 | building | waits on D3                                                 | below                                                           |
| F56 · Announcements                                                                                  | building | waits on D3                                                 | below                                                           |
| F57 · Search                                                                                         | building | waits on D3                                                 | below                                                           |
| F58 · Exams                                                                                          | building | waits on D3; the room, on IT                                | below                                                           |
| F59 · A file repository per subject                                                                  | decided  | for March 2027                                              | below                                                           |
| F61 · The week's timetable                                                                           | building | waits on D3                                                 | below                                                           |
| F60 · An activity's tutor, in MEV                                                                    | decided  | for March 2027                                              | below                                                           |

---

## Item format

```markdown
### F<n> · <title>

- [ ] **Status:** <status> (<date>)
- **Decision, in short:** at most ten lines, once anything is decided
- **Prior art:** ... (only where a sibling or the old campus already answered this)
- **To settle:** the actual open question(s)
- **Decision:** _(filled in when made, with the reasoning — not just the answer)_
```

---

## Group D — Homes

**Built 2026-09-20.** `offering_article.program_unit_id` points at the **library's** unit
directly. See F15 for why there is no per-offering copy of the units yet.

### F16 · Calendar

- [ ] **Status:** deferred until after launch
- **Decision, in short:** A campus-wide calendar of activity due dates (F18) and teacher-added events;
  school-wide events come from a directory view proposed to tic-auth. Deferred until after
  launch, when it becomes the only reader of `due_at` (F25).
- **Amended 2026-12-31:** a first one is built, a tile in Inicio with the due dates of the
  caller's activities (tic-registry's, F52), by month; a day pressed lists its own. No events
  and none per course yet, which is what stays deferred.
- **Decision:** Upcoming activity due dates (from F18) plus teacher-added events (exams,
  field trips).
  **School-wide events (holidays, school events) belong to the directory**, not campus.
  They are proposed to tic-auth as a directory item with its own `directory.*` view and an
  editing screen in BurocraTIC, and campus shows them on every offering's calendar. Campus
  would otherwise be the one app holding school-wide data that the others (MEV, tic-host)
  could also use.
  **Dependency:** until that view exists, calendars show only offering events.
  **Amended 2026-09-21 (slice 13):** the calendar is a campus-wide view, not one of an
  offering home's sections (F14).
  **Deferred 2026-09-21, after slice 15:** not built for launch. When it is un-deferred it
  becomes the only reader of `offering_article.due_at` (F25), and F21's optional term dates
  arrive with it. Still to settle then: the read shape (campus-wide, per offering, or both),
  the teacher-event table (not in F37), and Buenos Aires time for all-day events.

## Group E — Activities and grading

### F25 · Due dates and grading

- [x] **Status:** decided
- **Decision, in short:** Due dates are display only: the calendar and "vence en N días". No 48 h
  notification and no late flag, since campus has no submissions. `due_at` exists since slice 7;
  nothing reads it until F16.
- **Decision:** **Display only**: calendar and "vence en N días". ~~and the 48 h
  notification (F30).~~ **The 48 h notification was dropped from F30 (slice 15).** Without
  submissions (F2), campus has no way of knowing when something was turned in, so a late
  flag would be a guess entered by hand.

  **`due_at` exists since slice 7** (F18), on the offering's use of the article.
  Nothing reads it yet; F16's calendar is what it is for.

### F52 · Activities are tic-registry's, articles stay campus's, amends F18, amends F38

- [ ] **Status:** building since 2026-12-30: campus reaches tic-registry; the screens are next.
      On the box since 2027-01-01 (D2).
- **Decision, in short:** an activity and an article are separate things. **Every activity is
  keyed by tic-registry** (its run for the offering), created or picked through its API, and
  its deadline is the run's `due_at`. Campus keeps, per run it grades, only what grading
  needs (group, term, value type, scale, published-at); results hang off that. **An article
  is campus's alone**: ungraded content, no repo, no MEV. It may point at an activity as
  material for it (a statement, hints, a rubric), which is how its page still shows the
  student's deadline and result.
- **Why:** F18 made an activity an article's offering use, when campus was the only place
  that defined one. tic-registry is now that place (its F1): giTIC's repo per group and
  `entrega` tag (giTIC F6) and tic-host's groups (tic-host F148) hang off its runs, and MEV
  expected campus to grade around them. Keeping F18's shape would give one activity two
  identities, the article's use and the run. Feedback goes with the mark (`result.feedback`,
  F38; giTIC F6 holds none), so a mark has to reach the run to reach the repo.
- **Decision (user, 2026-11-24), Claude's questions:**
  1. **Every activity is tic-registry's**, not an optional link.
  2. **tic-registry's `due_at` wins.** Campus shows the run's deadline and edits it through
     tic-registry; F18's `offering_article.due_at` stops being a deadline.
  3. **Activities and articles are separate.** The pointer runs from the article to the
     activity: an activity may have no article (a class check, an oral exam, a TP whose
     statement is its template repo) or several.
- **A consequence, not a case anyone named (user: "I don't see where it could happen, but I
  like the separation"):** a tic-registry run campus does not grade has no grading row, and
  campus can still list it on the offering's page without a mark.
- **What it amends:** F18's six columns leave `offering_article` (`due_at` goes to
  tic-registry, the other five to the grading row), and F38's `result` is keyed by the
  activity, not by `offering_article_id`. F18's "creating an activity and writing its
  statement is one act" becomes a screen: one form creates the run in tic-registry and the
  statement article here. Before the 2027 launch, while there is little data to move.
- **The token (user, 2026-12-30):** campus's own client credentials, with the one scope
  `activities:act`, naming the signed-in person on each call. tic-registry decides what they may
  do (its F5). `api/src/registry.ts` relays `/api/registry/<path>` to its `/campus/<path>`.
- **Every activity has instructions (user, 2026-12-31), amends decision 3's "may have no
  article".** They are one article tied to it (`article.activity_id`, unique): subtitle,
  image, unit and text, any of them empty, written in the wizard's second step and copied by a
  new version. Its title, courses, dates and archive are tic-registry's, read live from
  `directory.activity` and `directory.activity_run`. They have no draft of their own: a course
  sees them from its run's date. The activity is created first, so a failed second save leaves
  one with none, which the wizard retries and the activity's page can write later. One made in
  BurocraTIC starts from its description. One of a past year takes no new course here: a new
  version does.
- **On the course's page (user, 2026-12-31):** Home lists articles and activities together:
  those with no unit first, then the units from the last to the first, one open when something
  in it is `nuevo`. Anybody reads an activity's instructions and deadline there; only the
  course's own students see whether they accepted it.
- **To settle while building:** whether 2026 Proyecto's grade table (F46) touches `result` at all; and what the gradebook's
  columns are ordered by once they are runs, not articles.

### F53 · A student accepts an activity here, and accepting sets it up step by step

- [ ] **Status:** building: the student's box is built (2026-12-31). On the box it waits
      on D3.
- **Decision, in short:** a student accepts an activity in campus, never in BurocraTIC
  (students have no access to it; their actions live in student-facing apps that call
  tic-registry's API). For a team, one member's acceptance counts. Accepting records the
  acceptance in tic-registry and **starts a set-up process**: what the activity needs is
  created in order, one step at a time, each a check the student sees pass or fail. The
  repo in giTIC from the run's template, and a database in tic-host if the activity needs
  one, are the first steps named. (User, 2026-11-24.)
- **Why:** giTIC F13: a repo exists only once its group accepts, as in GitHub Classroom,
  instead of one per group the moment an activity is published (giTIC F6). Teachers see
  who has not accepted (giTIC F8).
- **To settle while building:** who runs the steps (campus calling each service, or
  tic-registry); what each service exposes for its step (giTIC today creates repos only
  from its timer sync, `sync/activities.py`; tic-host F148's groups and databases); whether
  a failed step is retried by the student, by a teacher or automatically; where "this
  activity needs a database" is declared (a run field in tic-registry seems natural).
- **Decided (user, 2026-11-24): the steps are the run's `resources` list** (tic-registry
  F10): an ordered list of what each group gets (a giTIC repo from a template, a tic-host
  database, hosting), one check each in that order; a failed step stops the rest.
  Resources are per group, never shared. Teachers choose them on a campus screen, which
  saves the list through tic-registry's API; admins do the same in BurocraTIC.
- **Decided (user, 2026-11-24): tic-registry runs the steps, not campus** (tic-registry F10).
  Campus calls its accept endpoint, then shows the group's progress as the checks. A failed
  set-up is retried by a teacher (here) or an admin (BurocraTIC), never by the student; the
  retry restarts from the failed step. Campus holds no credentials to giTIC or tic-host.
- **Amended in tic-registry F14 (user, 2026-12-30): nobody retries.** Its syncer does, every
  minute. A student sees whether the set-up is done; a teacher also sees why it is not.
- **Where (user, 2026-12-31): a box in the activity's article, above the instructions,** only
  for the course's own students. With no team, the ones with room and a form for a new one, or
  "Todavía no tenés equipo" when the teacher forms them; anybody joins freely. In a team, its
  members, _Aceptar_ and _Salir del equipo_. Once accepted, the team and its repo. The only
  resource is a repo (tic-registry F10), so the steps are one line, "Creando el repositorio…".
- **Amended (user, 2027-01-01): a team that accepted can still be joined** while it has room; it
  asks first, since only the teacher can take a student out.
- **Amended in tic-registry F11 (2026-11-28):** the list is the activity's, not each run's,
  so every offering running an activity sets up the same steps. Teachers choose them once per
  activity in Dashboard (`../../navigation-shell.md`).

## Group F — Gradebook (staff)

### F26 · Grid editor

> **Amended by F55** · Marking is not done in the grid; it can be an overview

- [x] **Status:** decided
- **Decision, in short:** A spreadsheet-like grid of students × activities per offering: keyboard
  navigation, paste from the clipboard, a bulk "mark all done". Teachers of the offering and
  admins only. The API (one read, one save) is built; the screen is still to build.
- **Decision:** A spreadsheet-like grid of students × activities per offering, with keyboard
  navigation, paste from the clipboard and a bulk "mark all done". It replaces the Sheets
  UX that teachers are used to. Only teachers of the offering and admins can open it (F5).

  **The api half is built (slice 7)**: `GET /api/homes/:oferta/gradebook` is the
  whole grid in one read — groups, terms, scales, the presets, the activities,
  the roster and the marks — and `PUT …/results` saves every touched cell in one
  call. The screen is a person's (F44); what this slice owes it is a shape.

### F55 · One marking rule for every subject, amends F20, amends F21, amends F23, amends F26, amends F29

- [ ] **Status:** building: the setting, the marking page, the switch per offering, the
      overview, recuperatorios, the student's Notas and revisions are built (2026-12-31).
- **Decision, in short:** the 2026 campus's rule, fixed, with one setting per offering: the
  weight of the marked activities. No formulas for now, and one running mark for the year.
- **The rule** (from the old campus's `markCalculations.ts`):
  1. Class activities (done / not done): done ÷ total × 10, weighing the rest.
  2. Marked activities (1–10): their average, weighing the offering's percentage (70 by default).
  3. The sum, rounded to a whole number, never below 1.
  4. Never above 4 while a marked activity is below 6 or a compulsory one is not done.
- **Decision (user, 2026-12-31):**
  1. The 6 to pass and the cap at 4 are the same for every subject, for now.
  2. **A recuperatorio always replaces** what it covers, higher or lower. F23's `max` and
     `average` policies go unused.
  3. While a revision is open the original mark keeps counting, for student and teacher alike.
  4. A class activity with nothing recorded is left out until its marks are published; from
     then on it counts as not done.
  5. The teacher chooses which activities are marked, and how. Marks are per student, never per
     team, and are published for the whole offering at once.
  6. **Marking is not done in a grid** (F26): marking one activity takes more than one cell. A
     grid can be an overview.
  7. Exams are marked too, and get a design session of their own.
- **What it fixes:** the old campus showed 10 to a student with nothing marked. With nothing
  counting yet there is no mark.
- **The setting:** `campus.run_grading`, one row per marked run: `done` or `numeric`, and
  whether a `done` one is compulsory. The wizard gives every course the same one, a new version
  copies it, and each course's form changes its own.
- **The screens (user, 2026-12-31):** an activity is marked from its page, one course at a time:
  its students, grouped by team, each with a mark and a comment. A mark corrected after
  publishing shows at once. Dashboard › Notas is an overview by course, not where one marks.
- **Recuperatorios stay as in the 2026 campus (user, 2026-12-31):** one per student, not an
  activity: a name, a mark, a comment and the activities it covers, which get a "Recuperado"
  tag. Below 6, a compulsory activity it covers stays not done. This drops F23's shape.
- **The marking page (user, 2026-12-31):** each mark and comment saves by itself. Students who
  did not accept, or have no team, are marked too. `campus.run_result` is append-only, like
  `result` (F41). Marks can be hidden again after publishing. How a course marks an activity
  cannot change while it has marks; whether it is compulsory can.
- **Marks are opted in per offering (user, 2026-12-31)**, off by default: the home's `marks`
  section (F14), switched in Dashboard › Notas. Off hides the student's Notas tab, and how the
  course marks an activity and its marking page. Marks already set are kept.
- **The overview (user, 2026-12-31):** Dashboard › Notas, one course at a time, with the 2026
  columns and the offering's percentage (`offering_home.marks_weight`). It counts every mark,
  published or not; a student's own view counts only the published ones. A student opens a page
  with each activity, in red what pulls the mark down, and there one adds a recuperatorio
  (`campus.student_redo`). The rule is `api/src/offerings/year-mark.ts`; its result is computed
  on read and never stored (F40).
- **Also from the 2026 rule:** compulsory activities stay out of the class count, a
  recuperatorio over a class activity counts as its tenth (a 7 is 0,7 of one), and with no
  marked activities the class ones are the whole mark.
- **Different from 2026 (user, 2026-12-31):** with no class activities counting, the marked ones are the whole mark. 2026 gave the class part in full, so a lone 6
  averaged 7,2.
- **The student's Notas (user, 2026-12-31):** the 2026 page as a bento: the final and what it
  takes, the average as a bar of its two parts, a circle per kind of activity, then each
  activity. The teacher's page of a student is the same one, with the recuperatorios editable.
  An activity whose marks are not out says "Sin calificar"; one still a draft is not there. A
  recuperatorio shows once an activity it covers is published, and only names those.
- **Revisions (user, 2026-12-31), amends F29:** each marked activity takes them or not, with an
  optional last date, course by course; the wizard asks. Off by default. A
  student asks from an activity whose marks are published and where they have one (2027-01-01), with one of the 2026 reasons and a
  comment that also says which extras. In a team it is one request for all of it, and the team
  is tic-registry's, never the browser's word. One open request at a time. The teacher answers
  in Dashboard › Revisiones: changes each student's mark or not, and always writes a reply.
  The tab says how many
  wait. A student asks in a popup, from Notas or the activity's own page, and has the history in
  a Revisiones tab of its own. `campus.run_revision`; F29's table goes unused.
- **Marked work also shows outside Notas (user, 2027-01-01), as in the 2026 campus:** once its
  marks are published, an activity carries its student's mark in Home and, with the teacher's
  comment, on its own page: green from 6 or done, red below, yellow while a revision is open.
  A class activity is a tick or a cross everywhere, never "Hecha": one partly done can count as
  well. In Notas each activity starts with its mark on its colour; one made up shows the new mark
  and says the old one. Home starts with the year's mark, which opens Notas; on a phone, without its details.
- **A course's page is edited on the page (user, 2026-12-31), amends F14:** no Dashboard ›
  Página. "Editar página" on Materias › Home shows each article and activity as its state, and
  opens the same menu as Dashboard › Artículos: publish, schedule, hide, nuevo,
  opcional. Arrows move one within its unit, for every course of the subject. A hidden one
  reads "Oculto", not "Borrador". Programa and Material are shown or hidden there; Notas keeps its switch in the
  Dashboard. An activity already published can be hidden too: its repos stay, and marks already
  published keep showing and counting. Units keep the program's order, so F15's order and
  hiding per course go unused.
- **From a course's page to its tools (user, 2027-01-01):** who runs a course edits Programa and
  Material on the page, with the Dashboard's own forms; an article or activity has "Editar" and, if
  marked, "Calificar"; Notas and Revisiones open the Dashboard's, on that course. Editing Home also
  starts an article, an activity or an announcement. Back, "Ver en la materia" from Dashboard ›
  Artículos and "Ver" from an activity's courses. None of it in a past year.
- **Every article is in every course, hidden where nobody published it (user, 2027-01-01):** in
  Dashboard › Artículos and in "Editar página" a course without it reads "Oculto", and publishing
  there adds it. An activity opens its course form instead, with the due date and how it is marked.
  The activity's own page can hide a published one too, or give it a later date.
- **"X de Y actividades de clase" counts what was marked done (user, 2026-12-31)**, whatever a
  recuperatorio did to the average.
- **Of two recuperatorios over the same activity**, the newest counts.
- **Download (user, 2026-12-31), instead of F27's export for these marks:** Dashboard › Notas
  gives a course's marks as a CSV, made in the browser: every activity, the recuperatorios and
  what they add up to. There is no import.

### F56 · Announcements

- [ ] **Status:** building (2026-12-31)
- **Decision, in short:** A teacher tells one or more of the courses they teach, an admin the whole
  school: a title, a short text in Markdown and, optionally, the last day it shows.
  `campus.announcement`, with the offerings in an array and null for the school.
- **Not public**, unlike the material: only the people of those courses read them, signed in.
  They show in Inicio, in each course's Home (the school's too) and in Dashboard › Anuncios, which keeps the ones
  that ended.
- Whoever wrote it and admins edit and delete it. Editing keeps its date, so it is not news
  again on the bell (F30).

### F57 · Search

- [ ] **Status:** building (2026-12-31)
- **Decision, in short:** A magnifier in the header, signed in or not, finds this year's
  articles, activities and material of every subject by title and subtitle, never by what
  their text says. It finds only what anybody may read, so drafts, scheduled and restricted ones never
  show, not even to their teacher, who has the Dashboard for that.
- An article opens in one's own course when one has it; a material, its link.
- `GET /api/offerings/findable` hands it all over and the browser searches it.

### F58 · Exams

- [ ] **Status:** built for exams on paper (2027-01-01); the room setup waits on IT.
- **Decision, in short:** exams are on paper for now. One is an individual activity with no
  repo and nothing to accept, which `campus.exam` names as an exam, with its own Dashboard tab.
  Locking a room's computers down waits on which system IT will use to switch it.
- **Decision (user, 2027-01-01):**
  1. It counts as any other marked activity, and below 6 it caps the year's mark too (F55).
  2. It is always marked from 1 to 10, with a comment: no points per question.
  3. Who was absent gets a 1.
  4. Some recuperatorios are exams with a date, not all: those are a special exam, which
     names what it replaces and does not count on its own. The whole course sits it, unless
     the teacher picks who does. Who is absent from it keeps the mark they had.
  5. It takes one school block. Students see its date and its topics in advance.
  6. What is asked ("Enunciado") is a text, for an exam read in campus, or a PDF in one. Each
     course has its own, or several, or shares one. Each course publishes its own, by hand.
     Published is public, also while the exam is on, and a course's students see all of its own.
- **How it is kept:** the run's `due_at` is when it starts; a block lasts 80 minutes, so its end
  is not stored, and one at any other hour shows only its start. Its topics are the activity's
  instructions, so it has a page in the course's Home.
- **A recuperatorio** is an exam whose `exam.covers` has activities, of the same subject and
  never another recuperatorio. `campus.exam_students` lists who sits it; no row is everybody.
  Those who do not are not told of it in Inicio, the bell or Notas; its page in Home is public,
  like the rest, and never says who sits it. One given by hand to a student (F55) stays.
- **What is asked** is `campus.exam_paper`, with the runs it is for; `exam_papers_published`
  lists the runs that can read theirs, below the topics on the exam's page in Home. Public like
  the rest once published. One added to a course already published shows at once.
- **An absence** is `run_result.absent`: with a 1, or in a recuperatorio with no mark.

### F59 · A file repository per subject

- [ ] **Status:** decided (2027-01-01), for March 2027; not built. The list and its folders were
      started and stopped, untested, in the local branch `feature/archivos`, with one level of folders.
- **Decision, in short:** a Dashboard tab, Archivos, with every file uploaded to the subject
  (F9), for its teachers only. Students still get files through what links to them.
- **Decision (user, 2027-01-01):**
  1. Teachers only: the list has the files of unpublished exams too (F58).
  2. Its own tab, "Archivos".
  3. Folders, inside one another to any depth.
  4. A file can be deleted or replaced, with a warning first.
  5. Search.
  6. Deleting a folder deletes all that is in it, after a warning that lists which files are in
     use and where.
  7. Our own, not a ready-made one: a complete app (Nextcloud, FileBrowser Quantum) brings its
     own permissions, and a React component (SVAR) only the screen. Neither knows where a file
     is used.
  8. The editor's file button also picks one already uploaded.
  9. A replaced file keeps its link, so everything that links to it shows the new one.
- **To mind:** F9 has no delete because nothing knows where a file is used: finding out means
  looking for its id in articles, activities, exam papers, announcements, and the images of
  articles and material. Files are served as never changing, cached for a year, so replacing
  one needs that to change.

### F60 · An activity's tutor, in MEV

- [ ] **Status:** decided (2027-01-01), for March 2027; not built. MEV's half is its F81 to F83.
- **Decision, in short:** a teacher turns an activity's tutor on with a toggle, off to start with,
  and its students get a link to it in MEV. One made in MEV shows here too, read-only until it is
  linked to the campus.
- **Why:** MEV's tutor should know the same instructions students read here, and some teachers will
  use MEV and never the campus.
- **Decision (user, 2027-01-01):**
  1. The toggle is in the wizard and on the activity's page. Off, the activity leaves MEV, and its
     conversations can only be read.
  2. With it on, the activity's page gives students the link, and teachers one to the tutor's
     settings, which stay in MEV.
  3. An activity made in MEV shows on the course's page, with no mark and no repo. Its instructions
     read "Se edita en MEV" and are not edited here until a teacher links it from MEV, which cannot
     be undone. One made here is always edited here.
  4. MEV reads the instructions straight from the database, files attached to them included.
  5. Exams have no toggle and do not show in MEV for now (MEV F84, undecided).
  6. Articles as the tutor's material come later (MEV F85).
- **To mind:** the page of an activity with no instructions here offers to write them from its
  description (F52), which must not happen for one that is still MEV's.

### F61 · The week's timetable

- [ ] **Status:** building (2027-01-01)
- **Decision, in short:** Horario, in the header and public, shows the week Monday to Friday by the
  school's six blocks: one's own when signed in, or any course's. Inicio says today's classes.
- **Decision (user, 2027-01-01):** teachers' names are public; every subject tic-registry has shows,
  activated here or not (F34); the current cuatrimestre by itself, with a toggle to see the other.
- It is read-only: BurocraTIC is where classes are edited. Its rules for a block with several are
  followed here: in a course's week a seminar wins over what it replaces and Proyecto always stays;
  a person's own week hides nothing.
- A class with teachers of its own shows those and not the offering's (`time_slot_teacher`).
- `GET /api/offerings/timetable`. Holidays and the school's recess are not known, so classes show then too.

### F28 · Results API

- [ ] **Status:** deferred until after launch
- **Decision, in short:** A results API for scripts, not built for launch: no caller yet. When it is, a
  tic-auth client acts for a named teacher (`manageOffering`), with `campus:results:write` and
  `campus:grades:write` scopes, through the single writers and F35's lock, and cannot publish.
- **Decision:** A public API for results, for scripts and future integrations, is wanted but
  **not built for launch**. No sibling pushes today: neither MEV nor tic-host has a caller
  waiting. When it is built, the defaults are: tic-auth client credentials with a scope such
  as `campus:results:write`, results landing as **drafts** a teacher publishes (F24),
  and activities named by their opaque campus id.
- **Settled (slice 18, re-deferred 2026-09-21):** still no caller. A generic scripted import
  is F27's job over a teacher session, so nothing was built. When it is:
  - **Recorded by:** the client acts _for_ a teacher named in the request, who must pass
    `manageOffering`. `recorded_by` stays a real `directory.user` (F41): no nullable column,
    no service user. Do not rebuild `SERVICE_USER`.
  - **Reach:** exactly the named teacher's offerings. No per-client table.
  - **Scope:** results **and** official grades, as two scopes (`campus:results:write`,
    `campus:grades:write`), through the single writers `saveResults` and
    `saveOfficialGrades`, under F35's lock. Check that tic-auth declares both scopes.
  - **Drafts:** probably free. Visibility is `offering_article.results_published_at` (F24), so
    "drafts" means the machine cannot publish. Confirm there is no per-result state to add.
  - **Tokens:** a client-credentials token's `sub` is the client id (a string) and it has no
    `roles`. Give it its own verifier entry point and middleware, not a branch in the person
    path, and refuse a token on the wrong path in both directions.
- **To settle (when un-deferred):** The first real caller, and its payload (DNI or user id
  for students).

## Group I — Structure and UX

### F51 · URL segments come from the registry's slugs, amends F32

- [ ] **Status:** decided (2026-11-08), unbuilt. Waits on `tic-registry` F2, which adds the
      stored slugs this reads.
- **Decision, in short:** URLs keep F32's segments, `/<year>/<subject>/<offering>/<article>`,
  but the subject segment becomes the registry's `subject.slug` and the offering segment the
  registry's course part (`/2026/prog2/5a5b/tp-sql`), instead of slugifying names on read.
  The registry freezes both while an activity's AD groups are on, so a shared link stops
  moving when someone fixes a name.
- **Why:** F32 derives both segments from names (`api/src/offerings/slug.ts`): a rename in the
  directory moves every URL, and an old link lands on "no encontrado". `tic-registry` F2
  (2026-11-08) gives offerings a stored slug built from subject, courses and year
  (`prog2-5a5b-26`), for tic-host's single-segment URLs. Campus has its own origin and can keep
  readable segments; it only needs the same parts (user, 2026-11-08: "can't we use more /
  segments rather than a single slug?").
- **Decision (user, 2026-11-08):**
  1. **Segments, not the registry's whole slug.** `/2026/prog2-5a5b-26/…` would repeat the year
     and the subject.
  2. **The subject segment is `directory.subject.slug`** (`tic-registry` F2 decision 4).
  3. **The offering segment is the registry's course part**, the courses joined, as in the
     middle of its offering slug. `offering.name` no longer wins over the courses.
  4. F32's other rules stand: year-scoped, an article slug set once with a redirect from an old
     one, and no redirect for a renamed offering.
- **To settle while building:** whether `directory.offering` publishes the course part on its
  own, so campus reads it rather than re-deriving it from the registry's rule; and whether links already shared in 2026 (Proyecto's tabs are in use) need a redirect from the old segments.

### F54 · Proyecto is its own global section, hung from the project, amends F17

- [ ] **Status:** decided (2026-11-28), unbuilt: June 2027, v1.5. Until then it is an empty page.
- **Comes back with it (user, 2027-01-01):** what the 2026 campus had and the first release takes
  off the site: Presentaciones, Nota and Intensificación. Their api and tables are still here.
- **Decision, in short:** Proyecto is not an ordinary offering home. It is a top-level item
  of the header (`../../navigation-shell.md`), hung from **the project (the team)**, not from
  a rotation offering: `/proyecto/…` instead of `/:year/:subject/:offering/…`. Students get
  their team, Presentaciones, Nota and forms; staff manage it in Dashboard. Regular subjects
  keep F17's rule: no special page types among them.
- **Why:** Proyecto runs the whole year, its teams mix students from different courses, and
  its flow (forms, presentations, its own marks) is unlike any subject's (user, 2026-11-28:
  "it deserves global hierarchy"). tic-registry already models it this way: a project is its
  team, scoped to a term, reaching its offerings through `ProjectOffering`
  (`tic-registry/tic_directory/models/project.py`). Hanging it from one rotation offering
  splits a team that spans two.
- **What it amends:** F17's "Proyecto … are ordinary offerings with ordinary homes" no longer
  holds for Proyecto. It also retires `isProyecto` in `web/src/router.tsx`, which finds
  Proyecto by subject name.
- **To settle while building:** the exact URL shape and sections (forms); how campus reads a
  caller's project (a `directory.project` view, or tic-registry's API); what F45's
  presentations and F46's grade table are keyed by once the unit is the project.

## Group K — The interface

### F43 · A brand redesign, not today's identity

- [ ] **Status:** open
- **Prior art:** `../BRAND.md` — the tic family's rules, and the committed Frontify export
  `tic-host/web/src/brand/colors.oco` that is their source of truth, with
  `tic-host/web/src/app.css` as the reference implementation. That document names campus as
  **the one member running a separate visual identity today** (Lato + Special Elite, its own
  `sh-*` ramp, its own favicon) and deliberately does not retroactively repaint it: it
  shares only the tag colours. So the rebuild is the moment to decide, rather than a
  decision already made elsewhere.
- **To settle:**
  - Does 2027 campus adopt the family palette and type, keep its own and refresh it, or land
    somewhere between — family colours, campus type?
  - Does the redesign come before the first screens, or do the screens ship in something
    plain and get repainted once?
  - The favicon, the logo and the name treatment are part of this, not a follow-up.
- **Decision:** _(not made)_
