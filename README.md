# ALE — Adaptive Learning Environment

**English** | [Македонски](README.mk.md)

An AI-guided practice platform for FINKI's programming subjects: tasks with automatic tests, an AI tutor that guides
step by step and follows each subject's weekly plan, visualisations of how the code runs, and FocusLab sessions for
practising in class. Open to FINKI and, after verification, to other faculties, academies and self-learners.

## Services

| Service | Port | Description |
|---|---|---|
| `frontend` | 3000 | React UI (students, teachers, admin), served by Nginx; `/api` is proxied to the backend |
| `backend` | 8000 | FastAPI REST API; runs the migrations and the seed at start-up |
| `code-runner` | internal | sandboxed execution (C, C++, Java, C#, Kotlin, Python, JS/TS, SQL, web, DevOps…), no internet |
| `db` | 5432 | PostgreSQL (the platform's data) |
| `sql-sandbox` | internal | a separate PostgreSQL for students' SQL tasks |
| `tunnel` | — | Cloudflare quick tunnel: a public `https://….trycloudflare.com` address (profile `public` only) |

## Quick start

```bash
cp .env.example .env
# fill in OPENAI_API_KEY (and, for e-mail, the SMTP_* lines below)

docker compose --profile public up --build   # with a public address and e-mail links that work on any device
# or, only on this computer:
docker compose up --build
```

Then open http://localhost:3000 (with the `public` profile also the `https://….trycloudflare.com` address that the
`tunnel` service prints in its log: `docker compose logs tunnel`). The tunnel's address changes on every start.

Default admin: `admin@example.com` / `adminpassword` (`FIRST_ADMIN_EMAIL`, `FIRST_ADMIN_PASSWORD` in `.env`).

Never commit `.env` (it holds the keys) or database backups (`*.sql`).

### E-mail (optional)

With SMTP set, ALE sends from its own account: the link that confirms the e-mail at sign-up, a link for a forgotten
password, and the admin's decision on a verification. In `.env` (Gmail needs 2-Step Verification and an **App
password**, 16 characters, not the account's password):

```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURITY=starttls
SMTP_USER=alecodingadmin@gmail.com
SMTP_PASSWORD=<app password>
MAIL_FROM=alecodingadmin@gmail.com
MAIL_FROM_NAME=ALE Admin
```

The links lead to `FRONTEND_URL` when it is a real address; on a laptop the backend takes the tunnel's address by
itself (`TUNNEL_METRICS_URL`, set in `docker-compose.yml`), so start with `--profile public`. Links are single-use
(only a hash is kept): confirming the e-mail is valid 48 h, a new password 30 min. Mail from a new Gmail account to a
temporary address often lands in **Spam**: mark it *Not spam*; there the button may not work, the link under it does.
Without `SMTP_HOST` no e-mail is sent: accounts are confirmed at once and a forgotten password is reset with the
secret word only.

## Architecture

```
browser ──► frontend (React + Monaco, Nginx) ──/api──► backend (FastAPI)
  ▲                                                     ├── /auth        sign-up, sign-in, e-mail links, secret word
  │ https://….trycloudflare.com                          ├── /subjects    subjects, 12-week plans, AI practice
tunnel (Cloudflare, profile public)                     ├── /tasks, /sessions   solving with the AI tutor
                                                        ├── /focus       FocusLab sessions in class
                                                        ├── /admin       task bank, AI studio, Moodle import, users, logs
                                                        ├── /verifications   documents for non-faculty accounts
                                                        │
                                                        ├──HTTP──► code-runner ──► sql-sandbox
                                                        ├──SQL───► db (PostgreSQL)
                                                        ├──HTTPS─► AI provider (OpenAI / Anthropic / …)
                                                        └──SMTP──► Gmail (ALE Admin)
```

## AI agent (Strands Agents SDK)

The tutor uses **GPT-4o** by default (the admin can pick another provider / model) and:

1. **Plan** — on starting a task, splits it into ordered steps (correctness first, optimisation last);
2. **Step check** — on *Check step*, judges the student's code against the step's criterion: pass / fail + feedback;
3. **Hints and explanations** — guidance without revealing the answer;
4. **Visualisations** — the run of an example test, frame by frame (the prompt: `backend/app/services/viz_prompt.py`).

## Accounts

Sign-up has three steps: **where you come from** (FINKI, another faculty or academy, or learning on your own), the
**role** (professor, assistant, lab assistant or student at FINKI; student elsewhere; academy attendee) with how such
an account is verified, and the **form**: name, picture, year of study or title, a **secret word** for a forgotten
password, and the **subjects** — teachers choose the subjects they teach, everyone else the subjects they take or want
to practise (at least one).

- **Verification.** A faculty e-mail (`@students.finki.ukim.mk`, `@finki.ukim.mk` — `STUDENT_EMAIL_DOMAINS`,
  `TEACHER_EMAIL_DOMAINS`) is a FINKI account at once (staff get teacher rights). With Gmail / Yahoo, FINKI
  membership is proven with a picture of the index (staff: a document), checked by AI and decided by the admin; the
  ЕМБГ is checked but never stored. Self-learners only pass Cloudflare Turnstile. Until verified, an account works as
  a plain student account.
- **E-mail confirmation.** With e-mail on, a new account first confirms its address with the link it gets
  (*/confirm*); until then only signing in, the profile and confirming work.
- **Forgotten password** — two ways: a link by e-mail, or the secret word (stored as a bcrypt hash; case and spaces
  don't matter; 5 wrong tries in 15 min lock it). Either way, all other sessions are signed out.
- **Strong passwords** for everyone but the admin: at least 12 characters with lower- and upper-case letters, a digit
  and a symbol, without the name or e-mail, not a well-known password with a few characters added
  (`app/core/passwords.py`). Passwords are normalised before hashing (smart dashes / quotes from phones → plain ASCII,
  outer spaces removed), so a password typed on a phone works on a laptop.
- **Microsoft sign-in** (OpenID Connect + PKCE) for faculty accounts when `MS_CLIENT_ID` is set.

| Who | What they do |
|---|---|
| **Admin** | Adds subjects to the catalogue; AI provider and key, users, verifications, logs, monitoring. |
| **Teacher** | For the subjects they teach: posts tasks (by hand, with the AI studio, or imported from Moodle), keeps the 12-week plan, runs FocusLab sessions, sees what students practise with AI. |
| **Student** | Practises every subject: the teachers' tasks, their own AI tasks, the tutor, hints, other solutions, visualisations; joins FocusLab sessions. |

## FocusLab (in class)

A teacher opens a **session** in a subject during class: a name, a note, and tasks from the bank. Students who chose
the subject see it on the home page and join with one button. Students working together on one computer submit
once, with their teammates' e-mails (up to 5, each checked at once: an account, a student, the subject — a verified
FINKI student who hasn't chosen it gets it added); every teammate gets the same solution and points, in one
transaction. The teacher follows a student × task table (refreshed every 10 s). When the session ends, its tasks stay
in the subject, marked with its name, for practice. A deleted session disappears everywhere at once.

## Importing from Moodle (CodeRunner)

*Task bank → Import* reads a Moodle XML export of CodeRunner questions: a preview first (nothing saved), duplicates
of tasks already in the bank marked, then the chosen questions go to one subject and the week the AI suggests. A
teacher sees and may import only into **the subjects they teach**; the admin into any.

## Editor and keyboard

The Monaco editor **indents automatically for each language** (`frontend/src/lib/autoIndent.ts`): braces in C-like
languages and Dart, `:` and `return` / `pass` in Python, and rules for YAML, Bash, Dockerfile, HTML / CSS,
Terraform, SQL, Lisp, Prolog and assembler. **↑ / ↓** scroll whatever is under the pointer or open
(`lib/keys.ts`), **← / →** move through the tour and the AI studio's steps, and dialogs close with **Esc**, the
× or a click on the backdrop.

## AI allowance

Students' AI runs on the platform's key (the admin's), up to **`RATE_AI_PER_DAY` requests per student per 24 h**
(default **100**). When they are used up, solving stops with a message: wait (the time it frees up is shown) or add
your own key in *Profile → Your own AI key*. With their own key a student has no daily limit — also on the teachers'
tasks, which saves the platform's key. The teachers' visualizations don't count. **Teachers and admins have no daily
limit** (only the per-minute one). *Practise with AI* (an AI task of one's own) is for students; teachers write tasks
for everyone in the AI studio of the task form.

**Teachers preparing tasks** — the AI studio (writing the task, suggesting tests, translating, a diagram) and the
visualizations — run on the key the teacher picks: **their own** (the platform pays nothing) or **the platform's**.
The choice is sent as the header `X-AI-Key: platform`; without it a saved own key is used.

## Subjects and the 12-week plan

Each subject is organised in **12 weeks** (one semester). Its teachers write what is taught each week (title + topics)
and set the semester's **start date**; the current week follows from the date (or a teacher sets it by hand when the
class is ahead or behind). Tasks can belong to a week, and the subject page groups them by week with the current week
marked.

**The tutor follows the plan.** Every AI prompt for a task of the subject (steps, checks, hints, explanations, better
solution, practice tasks) carries the course progress: the weeks taught so far and the rest. The **first solution uses
only material taught so far**; later material may be mentioned, but only as a second solution (*Other solutions*).
AI practice tasks are written to be solvable with the material covered.

## Writing tasks with AI (teachers)

At the top of the task form the **AI studio** works in three steps:

1. **Task and code** — the teacher writes short instructions (what to practise, constraints), picks the language,
   level and how the solution is checked (a whole program reading input, or functions / classes); the AI writes the
   **title, description (Markdown), starter code and model solution**, and the translation into the other language.
   It uses only the subject's material up to the chosen week of the plan. Nothing is saved until the teacher saves.
2. **Tests** — added by hand, or suggested by the AI following the teacher's wishes ("n = 0, negative numbers");
   each suggestion is run on the model solution at once.
3. **Visualization** — the teacher's instructions for what the visualization should show and stress ("follow the
   variable sum"); stored with the task and used when its visualizations are made (changing them makes them again).

None of it counts in anyone's daily AI allowance; it runs on the key the teacher chose (their own or the platform's).

## Visualisations

The teacher makes the visualisations of a task's visible (example) tests **once, in Macedonian and English** — in the
task form (also for a draft), or by publishing (the missing ones are made then) — on the key they chose. They are
stored in the database (`test_visualizations`, one per test and language) and every student sees the same ones at
once, free; students never make one (until it is made they see "not prepared yet"). A visualisation is made again
only when the test, the task or the teacher's instructions change. Each one can be downloaded as **one
self-contained HTML file** (`/admin/tasks/{id}/test-cases/{tc}/visualization.html?lang=mk|en`) that opens in any
browser, offline, without ALE.

**Draft or published.** A new task is a draft (only teachers see it). The form has two ways out: *Save as draft*
and *Publish for students* — publishing opens once all three phases are done (task and code; at least one test; every
example visualised). The AI waits for the teacher's instructions: tests are suggested only after they say what the
tests should cover, and the examples are visualised only after they write the instructions for the visualisation.
In step 3 the teacher sees the examples, visualises them all with one button (a new task is saved as a draft first),
looks at each one and downloads it as HTML. One example's visualisation can be changed with its own instruction (e.g.
something forgotten; kept with the test, `test_cases.viz_note`) and made again; tests can be edited and deleted —
before and after publishing. A published task
can go back to a draft.

**See as a student.** Before publishing, the teacher opens the whole task exactly as students will see it (text,
starter code, examples and their visualisations); a new task is saved as a draft for that. Frames show the line, an explanation and *why*, the **phase** (e.g.
"loop: iteration 2 of 5"), the **condition** just evaluated (true / false), the **call stack**, the **variables**
(changed ones marked) and the data structures: arrays / queues / stacks with **index pointers** (i, j, lo, hi), linked
lists, **matrices** (cells read / written), **maps**, **trees**, objects and SQL tables.

## Logs

*Administration → Logs* shows everything the platform records, newest first: **AI calls** (tutor steps and checks,
hints, explanations, visualisations, generated tasks — with model, tokens, duration), **test runs**
(passed / total, language), and **activity** — sign-ins (also failed ones; an unknown e-mail is masked), tutor
sessions, steps checked, finished tasks, subjects chosen, plans saved, subject and role changes.
Filter by kind, period, operation or person; *Live* refreshes every 5 s; *CSV* exports up to 20 000 lines; a line opens
its details. Everyone sees their own in *Profile → My activity*. Logs older than
`LOG_RETENTION_DAYS` (default 180, `0` = keep) are deleted at start-up.

## Subjects

The subjects of FINKI's 2023 study programmes that have a programming language or programming logic — 78 of them
(`backend/app/data/finki_subjects.csv`: code, name, recommended semester, mandatory / elective) — are added once by
`seed.py`; the admin adds new subjects to the catalogue when they appear. Subjects without programming (mathematics,
business, pedagogy, networks theory…) were removed by the migration `20261104_programming_only` — except those that
already had tasks, so nothing anyone made is lost.

## Possible future improvements

Removed in the simplification (December 2026) to keep ALE a plain practice platform; each can come back on top of it:

- **Courses / subject spaces** with labs, colloquia, homework and exams (deadlines, exam mode with IP checks and a
  submission queue), points, attendance, comments and review of submissions.
- **Grading**: grading rules (weights and thresholds), the **estimated grade** and final grades, the grading tutor
  (AI suggestion of points and comments), plagiarism (similarity) checks.
- **courses.finki (Moodle) integration** via LTI 1.3: sign-in from Moodle, roles, grades sent back to the gradebook
  (today Moodle is only a source of tasks, through the import).
- **Own domain and server** (e.g. Kubernetes): a permanent address instead of the quick tunnel, and e-mail from the
  domain (SPF, DKIM) that doesn't land in Spam.
- **Lower AI costs**: a local open-weights model for the tutor, caching, a cheaper model for simple requests.
- **Electives and study plans**: students placing electives in their semesters, with requests approved by the admin.
- **Per-subject permissions** for teachers (like Moodle's capabilities: professor / assistant / лаборант).
- **Materials and notifications**: course materials, announcements, deadline reminders and FocusLab start notices by
  e-mail or push (e-mail itself is in place: sign-up confirmation and password reset).
- **Profile extras**: consultation hours, office, website; index number and study programme.
- **Other kinds of tasks**, handed in and graded by teachers: documents (PDF, Word, a picture of a diagram), projects
  (several files in a zip, read in the browser) and work done on site or elsewhere — with grading criteria (rubric)
  and the teacher's reference files. Today every task is solved in the editor with automatic tests.
- **Tasks made with the tutor for assignments.**

## DevOps tasks

"Континуирана интеграција и испорака (DevOps)" has tasks in **Git** (a script of git commands, run in a fresh
folder; the tests inspect the repository), **Bash**, **Dockerfile**, **YAML** (GitHub Actions, docker-compose,
Kubernetes) and **Terraform**. Dockerfile / YAML / Terraform files are parsed (nothing is built or deployed) and
the tests are Python asserts with helpers — see `code-runner/app/devops.py`.
