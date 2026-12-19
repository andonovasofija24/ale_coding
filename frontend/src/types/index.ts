/** account types: student | teacher | admin ('assistant' / 'professor' are old names of a teacher account) */
export type UserRole = 'student' | 'teacher' | 'admin'
export interface User {
  id: string
  email: string
  name: string
  role: UserRole
  auth_provider?: 'password' | 'microsoft'
  created_at: string
  avatar_url?: string | null
  /** the basics are there: name, picture, and the year of study (students) or the title (teachers) */
  profile_complete?: boolean
  study_year?: number | null  // students
  title?: string              // teachers
  subjects_chosen?: boolean   // a FINKI student chose the subjects they take part in
  /** who they are and what is confirmed (backend core/verification.py) */
  category?: Category
  staff_position?: '' | 'professor' | 'assistant' | 'lab'
  institution?: string
  verification?: 'verified' | 'pending' | 'rejected' | 'unverified'
  /** a password account has chosen its secret word (a forgotten password) */
  recovery_set?: boolean
  /** the address still waits for the link in the confirmation e-mail */
  email_pending?: boolean
  verification_reason?: string
  document_pending?: boolean
}

export type Category = 'finki_staff' | 'finki_student' | 'external_student' | 'learner' | 'admin'

/** What is written in an index (or an academy's course). The ЕМБГ is only compared with the picture, never kept. */
export interface IndexData {
  index_no?: string; embg?: string; parent_name?: string; birth_date?: string; birth_place?: string
  citizenship?: string; program?: string; enrolled?: string; course?: string
}

export interface SignupConfig {
  turnstile_site_key: string
  personal_domains: string[]
  student_domains: string[]
  staff_domains: string[]
  programmes: { code: string; name: string }[]
  /** the platform sends e-mail: confirming the address, a forgotten password by link */
  mail_enabled?: boolean
}

export interface VerificationItem {
  id: string
  kind: 'finki_index' | 'staff_doc' | 'other_index' | 'academy_doc'
  status: 'pending' | 'approved' | 'rejected' | 'replaced'
  reason: string
  created_at: string
  decided_at: string | null
  claimed: Record<string, any>
  ai_check: {
    status?: string; error?: string; document_type?: string; institution?: string; is_finki?: boolean
    has_stamp?: boolean; stamp_text?: string; has_photo?: boolean; has_signature?: boolean
    tampering_signs?: string[]; fields?: Record<string, 'match' | 'mismatch' | 'unread'>; read?: Record<string, string>
    problems?: string[]; recommendation?: 'approve' | 'review' | 'reject'; notes?: string
  }
  has_document: boolean
  user: { id: string; name: string; email: string; category: Category; staff_position: string; institution: string }
}

export interface Profile {
  id: string
  name: string
  role: UserRole
  avatar_url: string | null
  email: string | null
  bio: string
  title?: string               // teachers: their title (звање)
  study_year?: number | null   // students: year of study (only for themselves and teachers)
  subjects?: { id: string; name: string; code: string }[]  // teachers: the subjects they teach
  // own profile only
  show_email?: boolean
  auth_provider?: 'password' | 'microsoft'
}

/** Assistants, professors and admins author tasks. */
export const isStaff = (u?: User | null) => !!u && u.role !== 'student'
export type AIMode = 'full' | 'hints' | 'off'
export type TaskKind = 'code'   // every task is solved in the editor with automatic tests
export type ResultsVisibility = 'full' | 'summary' | 'none'
export interface SubmitResult {
  submission_id: string
  status: 'pending' | 'running' | 'done' | 'error'
  queue_position?: number
  more_points: boolean
  visibility: ResultsVisibility
  passed: number | null
  total: number | null
  score: number | null
  max_points: number
  late: boolean
  late_penalty: number
  best_score: number | null
  submitted_at: string
  results: TestResult[]
}

/** Today's AI requests on the platform's key (a rolling 24 h). With my own key: no limit (limit = null). */
export interface AIUsage { used: number; limit: number | null; left: number | null; resets_at: string | null; own_key: boolean }

export interface AIPolicy {
  mode: AIMode
  editor_checks?: boolean  // compiler errors underlined while typing
  usage?: AIUsage
}

export interface AdminUser {
  id: string
  name: string
  email: string
  role: UserRole
  auth_provider: string
  created_at: string
  category: Category
  staff_position: string
  institution: string
  verification: 'verified' | 'pending' | 'rejected' | 'unverified'
}

export interface TestCase {
  id: string
  type: 'code_sample' | 'stdin_stdout' | 'diagram'
  test_code: string
  stdin: string
  expected_output: string
  order: number
  is_hidden?: boolean
}

export interface Task {
  id: string
  title: string
  description: string
  starter_code: string
  language: string
  created_at: string
  test_cases: TestCase[]
  hidden_tests?: number
  model_solution?: string
  is_public?: boolean
  kind?: TaskKind
  // task bank (staff)
  content_lang?: 'mk' | 'en'
  translations?: Partial<Record<'mk' | 'en', { title: string; description: string }>>
  subject_id?: string | null
  /** an AI practice task made for this student */
  generated?: boolean
  can_edit?: boolean   // the reader may edit it (its author, a teacher of its subject, the admin)
  origin?: TaskOrigin           // staff: where it came from
  replaced?: ReplacedTask[]     // staff: the duplicates it replaced
}

/** Where a task in the bank came from: written in the form / AI studio, imported from Moodle, or built into ALE. */
export type TaskOrigin = 'created' | 'imported' | 'builtin'

/** An older duplicate that was deleted when this task was added in its place. */
export interface ReplacedTask { title: string; created_at: string | null; origin: TaskOrigin; replaced_at?: string }

export interface TaskListItem {
  id: string
  title: string
  language: string
  kind?: TaskKind
  is_public?: boolean
  created_at: string
  subject_id?: string | null
  origin?: TaskOrigin
  replaced?: ReplacedTask[]
  can_edit?: boolean   // the reader may change it (the admin, its author, a teacher of its subject)
  /** a draft that is not finished: what it still lacks */
  missing?: ('text' | 'solution' | 'tests' | 'viz')[]
}

/** A task in the bank with the same title or the same text as the one being added. */
export interface DuplicateTask {
  id: string
  title: string
  reason: 'title' | 'text'
  language: string
  subject_id: string | null
  week: number | null
  created_at: string | null
  origin: TaskOrigin
  can_delete: boolean   // the reader may delete it, to put the new task in its place
}

export interface SessionStep {
  id: string
  step_number: number
  title: string
  description: string
  step_type: 'correctness' | 'optimization'
  status: 'pending' | 'active' | 'completed'
  agent_feedback: string
  /** why this step: its purpose / the idea behind it */
  why?: string
  /** one extra useful fact */
  tip?: string
}

/** Another way to solve a finished task ("write another solution"). */
export interface Alternative { title: string; idea: string }

export interface Session {
  id: string
  task_id: string
  status: 'in_progress' | 'completed'
  current_step: number
  current_code: string
  steps: SessionStep[]
  /** several solutions of one task: which one this is, its approach ("" = the first), what else is possible */
  solution_no?: number
  approach?: string
  alternatives?: Alternative[]
  created_at: string
  updated_at: string
}

export interface TestResult {
  test_number: number
  type: string
  test_code: string
  stdin: string
  expected_output: string
  actual_output: string
  passed: boolean
  error?: string
  hidden?: boolean
  /** web visual tests: screenshots of the student's page and of the model solution (data URLs) */
  images?: { actual: string; expected: string; viewport?: string } | null
}

export interface RunTestsResponse {
  results: TestResult[]
  total: number
  passed: number
  failed: number
}

export type AIProvider = 'openai' | 'anthropic' | 'openai_compatible'

export interface AISettings {
  provider: AIProvider
  model: string
  base_url: string
  has_key: boolean
  key_hint: string
  source: 'env' | 'database'
  key_unreadable: boolean
}

export interface AITestResult {
  ok: boolean
  latency_ms: number
  reply?: string
  error?: string
}

export interface MonitoringData {
  range: '24h' | '7d' | '30d'
  bucket: 'hour' | 'day'
  generated_at: string
  ai_config: { provider: string; model: string; source: string; has_key: boolean }
  ai: { calls: number; errors: number; p50_ms: number; p95_ms: number; input_tokens: number; output_tokens: number }
  ai_by_operation: { operation: string; calls: number; errors: number; avg_ms: number; p95_ms: number; tokens: number }[]
  ai_by_model: { provider: string; model: string; calls: number; errors: number; p95_ms: number; input_tokens: number; output_tokens: number }[]
  timeline: { t: string; ai_ok: number; ai_errors: number; test_runs: number }[]
  tests_by_language: {
    language: string; runs: number; runner_errors: number; avg_ms: number; tests_passed: number; tests_total: number
    all_green_runs: number; runs_with_compile_errors: number
  }[]
  activity: {
    active_students: number; sessions_started: number; tasks_completed: number; step_checks: number; steps_passed: number
    rate_limited: number; rate_limited_students: number
  }
  limits: { ai_per_minute: number; ai_per_day: number; tests_per_minute: number }
  runner: { workers: number; busy: number; waiting: number; isolated: boolean } | null
  recent_errors: { created_at: string; kind: string; operation: string; provider: string; model: string; prog_language: string; error: string; request_id: string }[]
}

export interface ImportTestCase {
  type: 'code_sample' | 'stdin_stdout' | 'diagram'
  test_code: string
  stdin: string
  expected_output: string
  is_hidden: boolean
  order: number
}

export interface ImportQuestion {
  index: number
  title: string
  description: string
  starter_code: string
  model_solution: string
  language: string
  coderunner_type: string
  test_cases: ImportTestCase[]
  warnings: string[]
  duplicate: boolean
  duplicates: DuplicateTask[]       // the tasks in the bank it duplicates
  duplicate_of: number | null       // an earlier question of the same file it duplicates
}

export interface ImportPreview {
  questions: ImportQuestion[]
  skipped: { title: string; reason: string; detail: string }[]
  suggested_subject_id: string | null
}

export interface VizField {
  name: string
  value: string
}

export interface VizEntry { key: string; value: string }
/** A tree node; `parent` is the parent's id ("" for the root), `side` L / R for binary trees. */
export interface VizNode { id: string; label: string; parent: string; side: string; value?: string; state?: string; note?: string }
/** A graph edge: label = weight; state "active" (examined now) | "tree" (chosen) | "". */
export interface VizEdge { from: string; to: string; label: string; state: string }
/** A marked part of an array (inclusive). */
export interface VizRange { from: number; to: number; label: string; tone: 'done' | 'active' | 'muted' }
/** A drawn shape of a canvas. */
export interface VizShape { type: 'rect' | 'circle' | 'line' | 'point' | 'text'; x: number; y: number; w: number; h: number; r: number; x2: number; y2: number; label: string; tone: string; highlight: boolean }
/** An index variable (i, j, lo, hi…) pointing into an array-like structure. */
export interface VizPointer { name: string; index: number; axis?: '' | 'row' | 'col' }
/** Matrix cells in a lasting state (visited, the current path…). */
export interface VizGroup { label: string; tone: 'visited' | 'path' | 'blocked' | 'done'; cells: number[][] }
/** One call on the stack, with its own locals and the call it waits for. */
export interface VizCall { call: string; locals: VizField[]; waiting: string }

export interface VizStructure {
  name: string
  kind: 'stack' | 'array' | 'queue' | 'linked' | 'object' | 'value' | 'table' | 'matrix' | 'map' | 'tree' | 'buckets' | 'graph' | 'canvas'
  type: string
  items: string[]
  highlight: number[]
  fields: VizField[]
  value: string
  columns: string[] // table
  rows: string[][] // table, matrix
  cells?: number[][] // matrix: [row, col] changed now
  read?: number[][] // matrix: cells only read now
  cursor?: number[] | null // matrix: the cell being processed
  groups?: VizGroup[] // matrix: cells in a lasting state
  row_labels?: string[] // matrix
  col_labels?: string[] // matrix
  entries?: VizEntry[] // map
  nodes?: VizNode[] // tree
  marked?: string[] // tree: highlighted node ids
  pointers?: VizPointer[] // array, queue, linked
  ranges?: VizRange[] // array: sorted part, window, lo..hi
  id?: string // object: identity when references are shared
  buckets?: string[][] // hash table (cells = highlighted [bucket, position])
  directed?: boolean // graph
  edges?: VizEdge[] // graph (nodes = its nodes)
  width?: number // canvas
  height?: number
  axes?: string // canvas: 'screen' | 'math'
  shapes?: VizShape[]
}

export interface VizVariable { name: string; value: string; changed: boolean }
export interface VizCondition { expr: string; value: boolean }

export interface VizFrame {
  line: number
  code: string
  explanation: string
  /** why this moment matters */
  why?: string
  /** an extra informative fact */
  tip?: string
  /** the structure being processed right now, and the item / field in it */
  focus?: string
  focus_index?: number
  focus_field?: string
  structures: VizStructure[]
  output: string
  exception: string
  /** the part of the run ("loop: iteration 2 of 5") */
  phase?: string
  /** simple local variables in scope (changed = changed in this moment) */
  variables?: VizVariable[]
  /** call stack, outermost first (plain strings in visualizations made before calls had locals) */
  calls?: (VizCall | string)[]
  /** the call that just finished, and its value */
  returned?: { call: string; value: string } | null
  /** the condition evaluated in this moment */
  condition?: VizCondition | null
}

export interface TestVisualization {
  test_case_id: string
  frames: VizFrame[]
}

export type AgentMessageKind = 'action' | 'pass' | 'fail' | 'hint' | 'step' | 'done' | 'error' | 'note'

export interface AgentMessage {
  role: 'user' | 'assistant'
  kind?: AgentMessageKind
  title?: string
  content: string
  timestamp: Date
}

// ---------------------------------------------------------------------------
// Sprint 7: e-mail, materials, grading scheme and standing
// ---------------------------------------------------------------------------

/** A FINKI subject (предмет). */
export interface Subject {
  id: string
  code: string
  name: string
  name_mk: string
  name_en: string
  semester: number | null
  elective: boolean
  finki_code: string | null
  languages: string[]
  icon: string
  color: string
  description: string
  week?: number | null   // the current week of its 12-week plan (0 = not started, 13 = over), null = no date
  week_title?: string    // what its plan teaches this week
}
export interface SubjectSummary extends Subject {
  tasks: number; done: number; generated: number
  teaches: boolean    // I teach it (teachers)
  practised: boolean  // I have practised in it
  chosen?: boolean    // a student takes part in it (chosen at sign-up): shown first; FocusLab sessions
}
export interface SubjectTask { id: string; title: string; language: string; created_at: string; status: 'in_progress' | 'completed' | null; current_step: number | null; is_public: boolean; week: number | null
  /** the FocusLab sessions it was given in (it stays in the subject after they end, for practice) */
  sessions?: { id: string; title: string; active: boolean; subject_id: string }[] }
/** One week of a subject's plan; state from today's date: done (taught), now, later. */
export interface PlanWeek { week: number; title: string; topics: string; state: 'done' | 'now' | 'later' | null }
/** The plan: 12 weeks in two parts, one per колоквиум (1–6: start_date … part1_end; 7–12: part2_start … part2_end). */
export interface SubjectPlan {
  start_date: string | null; part1_end: string | null; part2_start: string | null; part2_end: string | null
  phase: 'before' | 'part1' | 'break' | 'part2' | 'after' | null
  week_override: number | null; week: number | null; weeks: PlanWeek[]
}
export interface SubjectTeacherInfo { user_id: string; name: string; title: string; avatar_version: number | null; avatar_url: string | null }
export interface SubjectDetail extends Subject {
  tasks: SubjectTask[]; generated: SubjectTask[]; can_practice: boolean; staff?: boolean; teaches: boolean
  plan: SubjectPlan; teachers: SubjectTeacherInfo[]; usage: AIUsage
}

export interface StudentPractice {
  students: { user_id: string; name: string; email: string; done: number; tasks: SubjectTask[] }[]; tasks: number
}
export interface PracticeWork {
  task_id: string; title: string; language: string; student: { user_id: string; name: string; email: string }
  status: 'in_progress' | 'completed' | null; code: string; updated_at: string | null; steps: { n: number; title: string; status: string }[]
}

/** One entry of the logs (an AI call, a test run, something a person did). */
export interface LogItem {
  id: number; at: string; kind: 'ai' | 'tests' | 'activity' | 'limit' | 'audit'; operation: string; ok: boolean
  duration_ms: number; language: string | null
  user?: { id: string; name: string; email: string; role: string; course_role?: string | null } | null
  about?: string   // the other person the action was about (a student graded, a member changed)
  task: { id: string; title: string } | null; course: { id: string; code: string; name: string } | null
  session_id: string | null; extra: Record<string, any>; error: string | null
  provider?: string | null; model?: string | null; input_tokens?: number; output_tokens?: number; request_id?: string | null
}
export interface LogPage {
  items: LogItem[]; next_before: number | null
  operations?: { operation: string; kind: string; count: number; errors: number }[]
  totals?: Record<string, number>
}

/** A student's solution of a task (services/scoring.py on the server): points 0–100 = tests (60) + similarity to the
 *  model solution (30) + independence (10, −0.5 for each use of the AI tutor). */
export interface Submission {
  id: string
  status: 'draft' | 'final'
  code: string
  updated_at: string | null
  submitted_at: string | null
  passed: number
  total: number
  similarity: number            // 0..1
  ai_uses: number
  help: Partial<Record<'plan' | 'check' | 'hint' | 'explain' | 'improve' | 'alternatives', number>>
  viz_views: number
  steps_done: number
  steps_total: number
  auto_score: number
  parts: { tests?: number; similarity?: number; independence?: number }
  score: number | null          // the points that count (the teacher's when changed); null for a draft
  changed_by_teacher: boolean
  score_note: string
  scored_at: string | null
  comparison: string
  model_solution: string | null // only after confirming
  session_id?: string | null     // handed in during a FocusLab session
  shared?: boolean               // a teammate handed it in for the group
  group?: string[]               // the group's names (the one who handed in first)
  shared_with?: { name: string; email: string }[]   // right after confirming: the teammates who got it
}

export interface SolutionRow extends Partial<Omit<Submission, 'status' | 'code' | 'updated_at'>> {
  student: { id: string; name: string; email: string }
  status: 'draft' | 'final' | 'working'   // working: started with the tutor, nothing handed in
  code: string
  updated_at: string | null
}

export interface SolutionsView {
  task: { id: string; title: string; language: string; week: number | null; model_solution: string
          subject: { id: string; code: string; name: string } | null }
  rules: { tests: number; similarity: number; independence: number; per_ai_use: number }
  solutions: SolutionRow[]
  summary: { final: number; drafts: number; working: number; average: number | null }
}

/** FocusLab: a session of a subject held in class, with tasks from the bank. */
export interface FocusSummary {
  id: string; subject_id: string; title: string; note: string; created_at: string; ended_at: string | null
  active: boolean; tasks: number; participants: number; joined: boolean; teacher: string
  task_ids?: string[]
  subject?: { id: string; code: string; name: string; icon: string; color: string }
}
export interface FocusTaskItem {
  id: string; title: string; language: string; status: 'draft' | 'final' | null; score: number | null; shared: boolean; group: string[]
}
export interface FocusPersonTask { task_id: string; status: 'draft' | 'final' | null; passed: number; total: number; score: number | null; shared: boolean; solution_id: string | null }
export interface FocusDetail extends FocusSummary {
  staff: boolean; task_list: FocusTaskItem[]
  people?: { id: string; name: string; email: string; joined_at: string; via: string; tasks: FocusPersonTask[] }[]
}
export interface Teammate { email: string; name: string; ok: boolean; reason: null | 'noAccount' | 'self' | 'notStudent' | 'notRegistered' | 'handedIn' }
export const RECOVERY_QUESTIONS = ['hobby', 'pet', 'book', 'subject', 'place', 'person', 'other'] as const
export interface SignupSubject { id: string; code: string; name: string; name_en: string; semester: number | null; elective: boolean; icon: string; color: string }
