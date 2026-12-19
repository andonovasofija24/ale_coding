import axios from 'axios'
import { getStoredLang } from '../i18n/LanguageContext'
import { getKeyChoice } from '../lib/aiKey'
import type { Submission, SolutionsView, FocusSummary, FocusDetail, Teammate, SignupSubject, SignupConfig, IndexData, User, VerificationItem } from '../types'

/** A task's visualizations: how many are made, per example test and language. */
export interface VizStatus { total: number; made: number; public: boolean; tests: { id: string; n: number; made: { mk: boolean; en: boolean } }[] }

export const API_BASE = import.meta.env.VITE_API_URL || ''

export const api = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('ale_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  // Tells the backend which language the AI agent should answer in
  config.headers['Accept-Language'] = getStoredLang()
  // Uploads: with the default JSON type axios would turn a FormData into JSON — let the browser set multipart + boundary
  if (config.data instanceof FormData) config.headers.setContentType(null)
  // A teacher who chose the platform's AI key over their own (lib/aiKey.ts)
  if (getKeyChoice() === 'platform') config.headers['X-AI-Key'] = 'platform'
  return config
})

api.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('ale_token')
      localStorage.removeItem('ale_user')
      window.location.href = '/login'
    }
    return Promise.reject(err)
  }
)

// Auth
export const authApi = {
  /** sign-up: the form as JSON, plus the document (a picture / PDF) when it is the proof */
  register: (data: object, document?: File | null) => {
    const form = new FormData()
    form.append('data', JSON.stringify(data))
    if (document) form.append('document', document)
    return api.post('/auth/register', form).then((r) => r.data)
  },
  config: (): Promise<SignupConfig> => api.get('/auth/config').then((r) => r.data),
  /** the catalogue for the sign-up form (no account yet) */
  subjects: (): Promise<{ subjects: SignupSubject[] }> => api.get('/auth/subjects').then((r) => r.data),
  uploadDocument: (data: IndexData, document: File): Promise<User> => {
    const form = new FormData()
    form.append('data', JSON.stringify(data))
    form.append('document', document)
    return api.post('/auth/verification/document', form).then((r) => r.data)
  },
  /** the link from the confirmation e-mail (signs in); a new confirmation e-mail */
  verifyEmail: (token: string): Promise<{ access_token: string }> => api.post('/auth/email/verify', { token }).then((r) => r.data),
  resendEmail: () => api.post('/auth/email/resend'),
  /** a forgotten password by e-mail: a link, then a new password (signs in) */
  forgot: (email: string) => api.post('/auth/password/forgot', { email }).then((r) => r.data),
  resetWithLink: (token: string, new_password: string) => api.post('/auth/password/reset', { token, new_password }).then((r) => r.data),
  /** a forgotten password: the question this e-mail chose, then the secret word + a new password (signs in) */
  recoveryQuestion: (email: string): Promise<{ question: string }> => api.post('/auth/recovery/question', { email }).then((r) => r.data),
  recoveryReset: (email: string, answer: string, new_password: string) =>
    api.post('/auth/recovery/reset', { email, answer, new_password }).then((r) => r.data),
  login: (data: { email: string; password: string }) =>
    api.post('/auth/login', data).then((r) => r.data),
  me: () => api.get('/auth/me').then((r) => r.data),
}

// Tasks (student)
export const tasksApi = {
  list: () => api.get('/tasks').then((r) => r.data),
  get: (id: string) => api.get(`/tasks/${id}`).then((r) => r.data),
  visualize: (taskId: string, tcId: string) =>
    api.post(`/tasks/${taskId}/test-cases/${tcId}/visualize`).then((r) => r.data),
  /** How much the AI tutor may help right now (an assignment can limit it to hints or turn it off). */
  aiPolicy: (id: string) => api.get(`/tasks/${id}/ai-policy`).then((r) => r.data),
  /** A hint for the whole task; counted when the assignment allows only a few. */
  hint: (id: string, code: string): Promise<{ hint: string; hints_left: number | null }> =>
    api.post(`/tasks/${id}/hint`, { code }).then((r) => r.data),
  /** AI suggestions for a solution that already passes every test. */
  improve: (id: string, code: string): Promise<{ suggestions: string; improve_left: number | null }> =>
    api.post(`/tasks/${id}/improve`, { code }).then((r) => r.data),
  /** Diagram tasks: a picture / PDF of the student's own drawing, read into the editor by AI (exactly as drawn). */
  readDiagram: (id: string, file: File): Promise<{ upload_id: string; file_name: string; diagram: string; nodes: number; edges: number }> => {
    const form = new FormData(); form.append('file', file)
    return api.post(`/tasks/${id}/diagram/read`, form).then((r) => r.data)
  },
  diagramUploadUrl: async (uploadId: string) => {
    const r = await api.get(`/diagram-uploads/${uploadId}`, { responseType: 'blob' })
    return URL.createObjectURL(r.data)
  },
  /** Compiler errors / warnings for the editor (compiled on the server, never run). */
  check: (id: string, code: string) => api.post(`/tasks/${id}/check`, { code }).then((r) => r.data),
}

// Sessions
export const sessionsApi = {
  /** `code` = what is already in the editor; a new session starts from it instead of the starter code. */
  start: (taskId: string, code?: string) => api.post('/sessions', { task_id: taskId, code }).then((r) => r.data),
  mine: () => api.get('/sessions/mine').then((r) => r.data),
  overview: () => api.get('/sessions/overview').then((r) => r.data),
  getForTask: (taskId: string) => api.get(`/sessions/task/${taskId}`).then((r) => r.data),
  get: (id: string) => api.get(`/sessions/${id}`).then((r) => r.data),
  saveCode: (sessionId: string, code: string) =>
    api.patch(`/sessions/${sessionId}/code`, { code }).then((r) => r.data),
  checkStep: (sessionId: string, code: string) =>
    api.post(`/sessions/${sessionId}/check-step`, { code }).then((r) => r.data),
  getHint: (sessionId: string, code: string) =>
    api.post(`/sessions/${sessionId}/hint`, { code }).then((r) => r.data),
  runTests: (taskId: string, code: string) =>
    api.post(`/sessions/run-tests/${taskId}`, { code }).then((r) => r.data),
  freeRun: (taskId: string, code: string, stdin: string): Promise<{ output: string; error: string | null }> =>
    api.post(`/sessions/run/${taskId}`, { code, stdin }).then((r) => r.data),
  explainErrors: (taskId: string, code: string, errors: string[]) =>
    api.post(`/sessions/run-tests/${taskId}/explain`, { code, errors }).then((r) => r.data),
  startNew: (taskId: string, code?: string) =>
    api.post('/sessions', { task_id: taskId, force_new: true, code }).then((r) => r.data),
  /** "Write another solution" following one of the offered approaches (from the starter code). */
  startApproach: (taskId: string, approach: string) =>
    api.post('/sessions', { task_id: taskId, force_new: true, approach }).then((r) => r.data),
}

// Subjects (предмети) and AI practice
export const subjectsApi = {
  list: () => api.get('/subjects').then((r) => r.data),
  get: (id: string) => api.get(`/subjects/${id}`).then((r) => r.data),
  practice: (id: string, data: { language: string; level: string; topic: string }): Promise<{ task_id: string; title: string }> =>
    api.post(`/subjects/${id}/practice`, data, { timeout: 300_000 }).then((r) => r.data),
  deletePractice: (taskId: string) => api.delete(`/practice/${taskId}`),
  create: (data: object) => api.post('/admin/subjects', data).then((r) => r.data),
  update: (id: string, data: object) => api.put(`/admin/subjects/${id}`, data).then((r) => r.data),
  remove: (id: string) => api.delete(`/admin/subjects/${id}`),
  studentPractice: (id: string) => api.get(`/subjects/${id}/student-practice`).then((r) => r.data),
  practiceWork: (taskId: string) => api.get(`/practice/${taskId}/work`).then((r) => r.data),
  savePlan: (id: string, data: object) => api.put(`/subjects/${id}/plan`, data).then((r) => r.data),
  mine: (): Promise<{ subject_ids: string[] }> => api.get('/me/subjects').then((r) => r.data),
  setMine: (subject_ids: string[]): Promise<{ subject_ids: string[] }> => api.put('/me/subjects', { subject_ids }).then((r) => r.data),
}

// A person's own AI key (students too)
export const ownKeyApi = {
  get: () => api.get('/me/ai-key').then((r) => r.data),
  test: (data: object) => api.post('/me/ai-key/test', data).then((r) => r.data),
  save: (data: object) => api.put('/me/ai-key', data).then((r) => r.data),
  remove: () => api.delete('/me/ai-key').then((r) => r.data),
  reveal: (): Promise<string> => api.post('/me/ai-key/reveal').then((r) => r.data.api_key),
}

export const profileApi = {
  mine: () => api.get('/profile').then((r) => r.data),
  update: (data: object) => api.put('/profile', data).then((r) => r.data),
  uploadAvatar: (blob: Blob) => {
    const form = new FormData()
    form.append('file', blob, 'avatar.jpg')
    return api.put('/profile/avatar', form).then((r) => r.data)
  },
  removeAvatar: () => api.delete('/profile/avatar'),
  /** other sessions are signed out; this one gets a new token */
  changePassword: (current: string, next: string) => api.post('/profile/password', { current, new: next }).then((r) => {
    if (r.data?.access_token) localStorage.setItem('ale_token', r.data.access_token)
    return r.data
  }),
  /** the secret word for a forgotten password (changing it asks for the password) */
  setRecovery: (question: string, answer: string, current_password = '') =>
    api.put('/profile/recovery', { question, answer, current_password }),
  of: (userId: string) => api.get(`/users/${userId}/profile`).then((r) => r.data),
}

export const usersApi = {
  list: (params: { q?: string; role?: string; category?: string; verification?: string }) => api.get('/admin/users', { params }).then((r) => r.data),
  setRole: (id: string, role: string) => api.patch(`/admin/users/${id}`, { role }).then((r) => r.data),
}

/** Admin: documents that wait for a decision (the picture is deleted once decided). */
export const verificationsApi = {
  list: (status = 'pending'): Promise<{ requests: VerificationItem[]; pending: number }> =>
    api.get('/admin/verifications', { params: { status } }).then((r) => r.data),
  /** the picture as an object URL (the request needs the login token) */
  documentUrl: async (id: string) => URL.createObjectURL((await api.get(`/admin/verifications/${id}/document`, { responseType: 'blob' })).data),
  decide: (id: string, approve: boolean, reason = ''): Promise<VerificationItem> =>
    api.post(`/admin/verifications/${id}/decide`, { approve, reason }).then((r) => r.data),
}

export const ssoApi = {
  config: (): Promise<{ enabled: boolean }> => api.get('/auth/microsoft/config').then((r) => r.data),
  /** Full-page redirect to Microsoft; it comes back to /auth/callback#token=... */
  loginUrl: () => `${API_BASE}/auth/microsoft/login`,
}

// Admin
/** Save a blob from an authenticated request as a file (the browser can't add the login token to a plain link). */
export async function saveBlob(url: string, name: string) {
  const r = await api.get(url, { responseType: 'blob' })
  const href = URL.createObjectURL(r.data)
  const link = document.createElement('a')
  link.href = href; link.download = name; link.click()
  setTimeout(() => URL.revokeObjectURL(href), 10_000)
}

/** A student's solution of a task: a draft ("finish later") or the final one (scored); the teachers see them all. */
export const solutionsApi = {
  mine: (taskId: string): Promise<Submission | null> => api.get(`/tasks/${taskId}/submission`).then((r) => r.data),
  saveDraft: (taskId: string, code: string): Promise<Submission> => api.put(`/tasks/${taskId}/submission/draft`, { code }).then((r) => r.data),
  confirm: (taskId: string, code: string, focus?: { session_id: string; teammates: string[] }): Promise<Submission> =>
    api.post(`/tasks/${taskId}/submission`, { code, ...(focus ?? {}) }).then((r) => r.data),
  compare: (taskId: string): Promise<Submission> => api.post(`/tasks/${taskId}/submission/compare`).then((r) => r.data),
  forTask: (taskId: string): Promise<SolutionsView> => api.get(`/admin/tasks/${taskId}/solutions`).then((r) => r.data),
  setScore: (submissionId: string, score: number | null, note = ''): Promise<Submission> =>
    api.put(`/admin/submissions/${submissionId}/score`, { score, note }).then((r) => r.data),
}

/** FocusLab sessions (routers/focus.py) */
export const focusApi = {
  active: (): Promise<{ sessions: FocusSummary[] }> => api.get('/focus/active').then((r) => r.data),
  ofSubject: (subjectId: string): Promise<{ sessions: FocusSummary[]; staff: boolean; takes_part: boolean }> =>
    api.get(`/subjects/${subjectId}/focus`).then((r) => r.data),
  open: (subjectId: string, data: { title: string; note: string; task_ids: string[] }): Promise<FocusSummary> =>
    api.post(`/subjects/${subjectId}/focus`, data).then((r) => r.data),
  get: (id: string): Promise<FocusDetail> => api.get(`/focus/${id}`).then((r) => r.data),
  update: (id: string, data: { title: string; note: string; task_ids: string[] }): Promise<FocusSummary> =>
    api.put(`/focus/${id}`, data).then((r) => r.data),
  end: (id: string): Promise<FocusSummary> => api.post(`/focus/${id}/end`).then((r) => r.data),
  reopen: (id: string): Promise<FocusSummary> => api.post(`/focus/${id}/reopen`).then((r) => r.data),
  remove: (id: string) => api.delete(`/focus/${id}`),
  join: (id: string): Promise<FocusSummary> => api.post(`/focus/${id}/join`).then((r) => r.data),
  teammates: (id: string, emails: string[], task_id?: string): Promise<{ teammates: Teammate[] }> =>
    api.post(`/focus/${id}/teammates`, { emails, task_id }).then((r) => r.data),
}

export const adminApi = {
  /** The teacher's short instructions -> title, description, starter code, model solution (+ translation). */
  aiDraft: (data: { instructions: string; language: string; level: string; style: string; subject_id: string | null;
    week: number | null; lang: 'mk' | 'en'; translate: boolean }): Promise<import('../components/AIStudio').TaskDraft> =>
    api.post('/admin/tasks/ai-draft', data).then((r) => r.data),
  vizHtml: (taskId: string, tcId: string, lang: 'mk' | 'en'): Promise<Blob> =>
    api.get(`/admin/tasks/${taskId}/test-cases/${tcId}/visualization.html`, { params: { lang }, responseType: 'blob' }).then((r) => r.data),
  /** (Re)make one example's visualization; `note`: its own instruction (kept with the test), else as it is. */
  vizOne: (taskId: string, tcId: string, note?: string): Promise<{ test_case_id: string; made: { mk: boolean; en: boolean } }> =>
    api.post(`/admin/tasks/${taskId}/test-cases/${tcId}/visualize`, note === undefined ? {} : { note }).then((r) => r.data),
  vizStatus: (taskId: string): Promise<VizStatus> =>
    api.get(`/admin/tasks/${taskId}/visualizations`).then((r) => r.data),
  makeViz: (taskId: string): Promise<VizStatus> =>
    api.post(`/admin/tasks/${taskId}/visualizations`).then((r) => r.data),
  translate: (data: { title: string; description: string; source: 'mk' | 'en'; target: 'mk' | 'en' }): Promise<{ title: string; description: string }> =>
    api.post('/admin/tasks/translate', data).then((r) => r.data),
  listTasks: () => api.get('/admin/tasks').then((r) => r.data),
  getTask: (id: string) => api.get(`/admin/tasks/${id}`).then((r) => r.data),
  createTask: (data: object) => api.post('/admin/tasks', data).then((r) => r.data),
  /** viz = false: a posted task's missing visualizations are not made in the background (the teacher makes them) */
  updateTask: (id: string, data: object, viz = true) => api.put(`/admin/tasks/${id}`, data, { params: viz ? {} : { viz: 0 } }).then((r) => r.data),
  deleteTask: (id: string) => api.delete(`/admin/tasks/${id}`),
  /** the tasks in the bank with the same title or text as the task in the form */
  duplicates: (body: { title: string; description: string; translations?: object; exclude_id?: string }) =>
    api.post('/admin/tasks/duplicates', body).then((r) => r.data),
  /** several tasks at once: what deleting them removes, and the delete itself (all or none) */
  tasksUsage: (ids: string[]): Promise<{ tasks: number; sessions: number; students: number }> =>
    api.post('/admin/tasks/bulk-usage', { ids }).then((r) => r.data),
  deleteTasks: (ids: string[]): Promise<{ deleted: number }> =>
    api.post('/admin/tasks/bulk-delete', { ids }).then((r) => r.data),
  taskUsage: (id: string): Promise<{ sessions: number; students: number }> =>
    api.get(`/admin/tasks/${id}/usage`).then((r) => r.data),
  /** Languages the code runner has installed. */
  languages: (): Promise<{ languages: string[]; runner: boolean }> => api.get('/admin/languages').then((r) => r.data),
  /** Run code (the model solution) on tests from the form — used to fill in expected outputs. */
  runPreview: (language: string, code: string, test_cases: object[]):
    Promise<{ results: { actual_output: string; error: string | null; passed: boolean }[] }> =>
    api.post('/admin/run-preview', { language, code, test_cases }).then((r) => r.data),
  /** Diagrams: AI draws the model solution from the task text / a PDF or picture of the task; tests made from it. */
  diagramDraft: (d: { kind: string; description: string; lang: string; file?: File | null }):
    Promise<{ model_solution: string; tests: { type: string; test_code: string; expected_output: string; is_hidden: boolean }[]; used_file: boolean }> => {
    const form = new FormData()
    form.append('kind', d.kind); form.append('description', d.description); form.append('lang', d.lang)
    if (d.file) form.append('file', d.file)
    return api.post('/admin/tasks/diagram-draft', form).then((r) => r.data)
  },
  diagramTests: (d: { kind: string; model_solution: string; lang: string }):
    Promise<{ tests: { type: string; test_code: string; expected_output: string; is_hidden: boolean }[] }> =>
    api.post('/admin/tasks/diagram-tests', d).then((r) => r.data),
  /** AI drafts new tests from the description + model solution; each is already run on the model solution. */
  suggestTests: (data: { language: string; description: string; model_solution: string; test_cases: object[]; count?: number; instructions?: string; style?: string }):
    Promise<{ tests: { title: string; type: 'code_sample' | 'stdin_stdout'; test_code: string; stdin: string; expected_output: string;
      is_hidden: boolean; checked: boolean | null; error?: string }[] }> =>
    api.post('/admin/tasks/suggest-tests', data).then((r) => r.data),
  updateTestCase: (taskId: string, tcId: string, data: object, viz = true) =>
    api.put(`/admin/tasks/${taskId}/test-cases/${tcId}`, data, { params: viz ? {} : { viz: 0 } }).then((r) => r.data),
  addTestCase: (taskId: string, data: object, viz = true) =>
    api.post(`/admin/tasks/${taskId}/test-cases`, data, { params: viz ? {} : { viz: 0 } }).then((r) => r.data),
  importPreview: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return api
      .post('/admin/import/coderunner/preview', form, { headers: { 'Content-Type': 'multipart/form-data' } })
      .then((r) => r.data)
  },
  getAISettings: () => api.get('/admin/ai-settings').then((r) => r.data),
  saveAISettings: (data: object) => api.put('/admin/ai-settings', data).then((r) => r.data),
  testAISettings: (data: object) => api.post('/admin/ai-settings/test', data).then((r) => r.data),
  resetAISettings: () => api.delete('/admin/ai-settings').then((r) => r.data),
  revealAIKey: (): Promise<string> => api.post('/admin/ai-settings/reveal').then((r) => r.data.api_key),
  monitoring: (range: string) => api.get('/admin/monitoring', { params: { range } }).then((r) => r.data),
  importCommit: (tasks: object[], subject_id: string | null = null) => api.post('/admin/import/commit', { tasks, subject_id }).then((r) => r.data),
  /** The plan week each task belongs to, by the terms of its text and solution (no AI; nothing saved). */
  suggestWeeks: (subjectId: string, tasks: { title: string; description: string; model_solution: string; language: string }[]):
    Promise<{ suggestions: import('../components/WeekSuggest').WeekSuggestion[] }> =>
    api.post(`/admin/subjects/${subjectId}/suggest-weeks`, { tasks }).then((r) => r.data),
  deleteTestCase: (taskId: string, tcId: string) =>
    api.delete(`/admin/tasks/${taskId}/test-cases/${tcId}`),
}

/** LTI 1.3: ALE inside the faculty's Moodle (courses.finki). */
// Logs: AI calls, test runs and what people do
export type LogParams = Record<string, string | number | boolean | undefined>
const clean = (p: LogParams) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== ''))
export const logsApi = {
  admin: (p: LogParams) => api.get('/admin/logs', { params: clean(p) }).then((r) => r.data),
  mine: (p: LogParams) => api.get('/me/activity', { params: clean(p) }).then((r) => r.data),
  csv: async (p: LogParams) => {
    const r = await api.get('/admin/logs.csv', { params: clean(p), responseType: 'blob' })
    const url = URL.createObjectURL(r.data)
    const a = document.createElement('a')
    a.href = url; a.download = `ale-logs-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.csv`; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  },
}
