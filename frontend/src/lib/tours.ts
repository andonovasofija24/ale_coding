/**
 * Guided tours ("демо") for newcomers. A tour is a list of steps; each step points at an element marked with
 * data-tour="…" (and, if needed, first goes to a page). Without a target the step is a centred card (the welcome).
 * Texts: tour.<step>.title / tour.<step>.body in i18n/translations.ts.
 *
 * The main tour of a role starts by itself only right after someone signs up (and fills in their profile); then the
 * task tour the first time they open a task. After any later sign-in a small card only offers the tour. The "Водич"
 * button in the top bar plays the tour of the page you are on, any time.
 */
import type { UserRole } from '../types'

export interface TourStep {
  /** the i18n key part: tour.<key>.title / tour.<key>.body */
  key: string
  /** data-tour value of the element to show; none = a card in the middle */
  target?: string
  /** go to this page first */
  path?: string
  /** a lucide icon name for the card */
  icon?: string
  /** a picture of how it looks (public/tour/…), for what the person can't see yet — e.g. a FocusLab session before
   *  they have opened one. The card is then wider and in the middle. */
  image?: string
  /** the line under the picture (i18n key); default: tour.example */
  caption?: string
}

const profileSteps = (staff: boolean): TourStep[] => [
  { key: 'profile', target: 'profile-avatar', path: '/profile', icon: 'user' },
  { key: staff ? 'profileFactsStaff' : 'profileFacts', target: 'profile-facts', path: '/profile', icon: 'id' },
  { key: 'ownKey', target: 'own-key', path: '/profile', icon: 'key' },
]

export const TOURS: Record<string, TourStep[]> = {
  student: [
    { key: 'welcomeStudent', icon: 'sparkles' },
    { key: 'navSubjects', target: 'nav-courses', path: '/', icon: 'cap' },
    { key: 'console', target: 'home-console', path: '/', icon: 'terminal' },
    { key: 'catalog', target: 'subjects', path: '/', icon: 'library' },
    { key: 'focusStudentHome', icon: 'radio', image: '/tour/focus-student-home.webp', caption: 'tour.exampleStudent' },
    { key: 'focusStudentSession', icon: 'radio', image: '/tour/focus-student-session.webp', caption: 'tour.exampleStudent' },
    { key: 'aiAllowance', icon: 'sparkles' },
    { key: 'finishStudent', icon: 'flag' },
    ...profileSteps(false),
    { key: 'language', target: 'lang-switch', icon: 'languages' },
    { key: 'help', target: 'help', icon: 'compass' },
    { key: 'doneStudent', icon: 'flag' },
  ],
  professor: [
    { key: 'welcomeStaff', icon: 'sparkles' },
    { key: 'navSubjects', target: 'nav-courses', path: '/', icon: 'cap' },
    { key: 'consoleStaff', target: 'home-console', path: '/', icon: 'terminal' },
    { key: 'chooseSubjects', target: 'choose-subjects', path: '/', icon: 'book' },
    { key: 'catalogStaff', target: 'subjects', path: '/', icon: 'library' },
    { key: 'planWeeks', icon: 'route' },
    // writing a task: the AI studio, its three steps, and the student's view before posting
    { key: 'studio', target: 'ai-studio', path: '/admin/tasks/new', icon: 'sparkles' },
    { key: 'studioSteps', target: 'studio-steps', path: '/admin/tasks/new', icon: 'route' },
    { key: 'studentView', target: 'task-preview', path: '/admin/tasks/new', icon: 'eye' },
    { key: 'bank', target: 'nav-bank', icon: 'book' },
    // two ways to a task: Subjects -> the students' solutions; the task bank -> changing the task (own subjects only)
    { key: 'subjectsVsBank', icon: 'route' },
    { key: 'bankEdit', icon: 'settings' },
    { key: 'solutions', icon: 'clipboard' },
    { key: 'grading', icon: 'flag' },
    // FocusLab: a session in class, shown with pictures (a new teacher has no subject or session yet)
    { key: 'focusIntro', path: '/', icon: 'radio', image: '/tour/focus-tab.webp' },
    { key: 'focusNew', icon: 'radio', image: '/tour/focus-new.webp' },
    { key: 'focusLive', icon: 'radio', image: '/tour/focus-live.webp' },
    { key: 'focusAfter', icon: 'radio', image: '/tour/focus-after.webp' },
    ...profileSteps(true),
    { key: 'help', target: 'help', icon: 'compass' },
    { key: 'doneStaff', icon: 'flag' },
  ],
  admin: [
    { key: 'welcomeAdmin', icon: 'sparkles' },
    { key: 'navSubjects', target: 'nav-courses', path: '/', icon: 'cap' },
    { key: 'consoleAdmin', target: 'home-console', path: '/', icon: 'terminal' },
    { key: 'bank', target: 'nav-bank', icon: 'book' },
    { key: 'adminArea', target: 'admin-link', icon: 'settings' },
    { key: 'subjectsVsBank', icon: 'route' },
    { key: 'solutions', icon: 'clipboard' },
    { key: 'grading', icon: 'flag' },
    ...profileSteps(true),
    { key: 'help', target: 'help', icon: 'compass' },
    { key: 'doneStaff', icon: 'flag' },
  ],
  task: [
    { key: 'taskDescription', target: 'task-description', icon: 'file' },
    { key: 'taskExamples', target: 'task-examples', icon: 'eye' },
    { key: 'taskEditor', target: 'task-editor', icon: 'code' },
    { key: 'taskRun', target: 'task-run', icon: 'terminal' },
    { key: 'taskTests', target: 'task-tests', icon: 'flask' },
    { key: 'taskTutor', target: 'task-tabs', icon: 'route' },
    { key: 'taskStart', target: 'task-start', icon: 'play' },
    { key: 'taskFinish', target: 'task-finish', icon: 'flag' },
  ],
}

// teacher accounts (and the old professor / assistant names) share the staff tour
export const mainTour = (role: UserRole) => (role === 'student' ? 'student' : role === 'admin' ? 'admin' : 'professor')

const KEY = (tour: string, uid: string) => `ale-tour:${tour}:${uid}`
export function tourDone(tour: string, uid: string): boolean {
  try { return localStorage.getItem(KEY(tour, uid)) === 'done' } catch { return true }
}
export function markTourDone(tour: string, uid: string) {
  try { localStorage.setItem(KEY(tour, uid), 'done') } catch { /* ignore */ }
}

// set at sign-up / sign-in, read once by the tour provider
export const START_KEY = 'ale-tour-start'   // just signed up: start the main tour
export const OFFER_KEY = 'ale-tour-offer'   // just signed in: offer the tour
const NEW_KEY = (uid: string) => `ale-newcomer:${uid}`
export function setFlag(key: string) { try { sessionStorage.setItem(key, '1') } catch { /* ignore */ } }
export function takeFlag(key: string): boolean {
  try { const v = sessionStorage.getItem(key) === '1'; sessionStorage.removeItem(key); return v } catch { return false }
}
/** someone who signed up in this browser: their page tours (e.g. the task's) start by themselves once */
export function markNewcomer(uid: string) { try { localStorage.setItem(NEW_KEY(uid), '1') } catch { /* ignore */ } }
export function isNewcomer(uid: string): boolean { try { return localStorage.getItem(NEW_KEY(uid)) === '1' } catch { return false } }
