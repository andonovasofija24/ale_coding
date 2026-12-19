import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, BookMarked, CalendarRange, Check, ChevronDown, Library, Pencil, Plus, Search, Sparkles, Users, X } from 'lucide-react'
import { sessionsApi, subjectsApi } from '../services/api'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../i18n/LanguageContext'
import { SubjectSummary } from '../types'
import VerificationBanner from '../components/VerificationBanner'
import AppHeader from '../components/AppHeader'
import SubjectIcon from '../components/SubjectIcon'
import AccessCard from '../components/AccessCard'
import SubjectForm from '../components/SubjectForm'
import { langClass } from '../lib/languages'
import Modal from '../components/Modal'
import DailyQuiz from '../components/DailyQuiz'
import ThisWeek from '../components/ThisWeek'
import SemesterBar from '../components/SemesterBar'
import FocusActive from '../components/FocusActive'

interface Overview {
  continue: { task_id: string; title: string; language: string; completed_steps: number; total_steps: number; updated_at: string } | null
  completed: number
  in_progress: number
}
type Mode = 'mine' | 'tasks' | 'all' | 'elective' | string  // a semester: '1'…'8'
const SEMS = ['1', '2', '3', '4', '5', '6', '7', '8']

/**
 * Home: the person's access card and console (where they stopped, today's AI), then the FINKI catalogue along the
 * eight semesters. Every student practises every subject the same; a teacher marks the subjects they teach (there they
 * post tasks and keep the weekly plan); the admin adds subjects.
 */
export default function HomePage() {
  const { user } = useAuth()
  const { t } = useLanguage()
  const admin = user?.role === 'admin'
  const teacher = user?.role === 'teacher'
  const student = user?.role === 'student'
  const { data: subj } = useQuery<{ subjects: SubjectSummary[] }>({ queryKey: ['subjects'], queryFn: subjectsApi.list })
  const { data: ov } = useQuery<Overview>({ queryKey: ['home-overview'], queryFn: sessionsApi.overview, enabled: student })
  const subjects = subj?.subjects ?? []
  // a teacher: the subjects they teach; a student: the subjects they chose at sign-up (FocusLab) — shown first
  const mine = useMemo(() => subjects.filter((s) => (teacher ? s.teaches : student ? s.chosen : s.practised)), [subjects, teacher, student])
  const chosen = student ? mine : []
  // a student sees only their subjects at first; the others (the whole catalogue as before) open on request
  const [others, setOthers] = useState(() => { try { return localStorage.getItem('ale_home_others') === '1' } catch { return false } })
  const toggleOthers = () => setOthers((o) => { try { localStorage.setItem('ale_home_others', o ? '0' : '1') } catch { /* private mode */ } return !o })

  const [mode, setMode] = useState<Mode | null>(null)
  const current: Mode = mode ?? (mine.length && !student ? 'mine' : 'tasks')
  const [q, setQ] = useState('')
  const [newSubject, setNewSubject] = useState(false)
  const [choosing, setChoosing] = useState(false)

  const match = (s: SubjectSummary) => !q.trim() || `${s.name} ${s.name_en} ${s.code} ${s.finki_code ?? ''}`.toLowerCase().includes(q.trim().toLowerCase())
  const inMode = (s: SubjectSummary, m: Mode) => (student && s.chosen) ? false : m === 'all' ? true : m === 'mine' ? mine.includes(s) : m === 'tasks' ? s.tasks > 0
    : m === 'elective' ? s.elective : String(s.semester) === m
  const shown = subjects.filter((s) => inMode(s, current) && match(s))
  const semView = SEMS.includes(current)
  const roleLabel = user ? t(`role.${user.role}` as any) : ''
  const firstName = user?.name?.split(' ')[0] ?? ''
  const totalTasks = subjects.reduce((a, s) => a + s.tasks, 0)
  // "this week": a teacher's subjects; a student's practised ones, or else the (required) subjects of their year
  const weekSubjects = useMemo(() => {
    if (mine.length) return mine
    const y = user?.study_year
    return y ? subjects.filter((s) => !s.elective && (s.semester === 2 * y - 1 || s.semester === 2 * y)) : []
  }, [mine, subjects, user?.study_year])

  return (
    <div className="min-h-screen bg-paper">
      <AppHeader />
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <VerificationBanner />
        {/* ---- access card + console ---- */}
        <section className="grid lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] gap-5 items-stretch">
          <AccessCard className="w-full max-w-[26rem] home-rise" name={user?.name ?? ''} role={roleLabel} avatarUrl={user?.avatar_url}
            serial={`№ ${(user?.id ?? '').slice(0, 8).toUpperCase()}`}
            lines={[teacher ? (user?.title || t('home.teachesN', { n: mine.length })) : admin ? t('home.accessAll') : user?.study_year ? t('reg.yearN', { n: user.study_year }) : t('home.practiseAll')]} />

          <div className="card-stamp p-5 sm:p-6 flex flex-col min-w-0" data-tour="home-console">
            <p className="font-mono text-[12px] text-ink-muted">ale@finki ~</p>
            <h1 className="mt-1 text-[26px] sm:text-[30px] font-extrabold tracking-tight leading-tight">{t('home.hello', { name: firstName })}</h1>
            <ul className="mt-4 space-y-2 font-mono text-[13.5px]">
              {student && (ov?.continue ? (
                <ConsoleLine i={0} label={t('home.continue')}>
                  <Link to={`/tasks/${ov.continue.task_id}`} className="font-sans font-bold text-[15px] hover:text-cobalt inline-flex items-center gap-1.5">
                    {ov.continue.title} <ArrowRight size={15} />
                  </Link>
                  <span className="ml-2 text-ink-muted">{t('home.stepOf', { n: ov.continue.completed_steps, total: Math.max(ov.continue.total_steps, ov.continue.completed_steps) })}</span>
                </ConsoleLine>
              ) : (
                <ConsoleLine i={0} label={t('home.start')}><span className="font-sans">{t('home.startHint')}</span></ConsoleLine>
              ))}
              {student && (
                <ConsoleLine i={1} label={t('home.progress')}>
                  <span className="font-sans">{t('home.progressText', { done: ov?.completed ?? 0, going: ov?.in_progress ?? 0 })}</span>
                </ConsoleLine>
              )}
              {teacher && (
                <ConsoleLine i={0} label={t('home.yourSubjects')}>
                  <span className="font-sans flex flex-wrap items-center gap-x-3 gap-y-1">
                    {mine.length ? t('home.teachesText', { n: mine.length, tasks: mine.reduce((a, s) => a + s.tasks, 0) }) : t('home.teachesNone')}
                    <button className="font-semibold text-cobalt hover:underline" data-tour="choose-subjects" onClick={() => setChoosing(true)}>{t('home.chooseSubjects')}</button>
                  </span>
                </ConsoleLine>
              )}
              {teacher && (
                <ConsoleLine i={1} label={t('home.post')}>
                  <Link to="/admin/tasks/new" className="font-sans font-semibold hover:text-cobalt inline-flex items-center gap-1.5">{t('home.newTask')} <ArrowRight size={15} /></Link>
                </ConsoleLine>
              )}
              {admin && (
                <ConsoleLine i={1} label={t('home.manage')}>
                  <span className="font-sans flex flex-wrap gap-x-3 gap-y-1">
                    <button className="font-semibold hover:text-cobalt" onClick={() => setNewSubject(true)}>{t('subjForm.new')}</button>
                    <Link to="/admin/users" className="font-semibold hover:text-cobalt">{t('adminNav.users')}</Link>
                    <Link to="/admin/tasks" className="font-semibold hover:text-cobalt">{t('nav.taskBank')}</Link>
                    <Link to="/admin/ai" className="font-semibold hover:text-cobalt">{t('adminNav.ai')}</Link>
                  </span>
                </ConsoleLine>
              )}
              <ConsoleLine i={2} label={t('home.catalog')}>
                <span className="font-sans">{t('home.catalogText', { n: subjects.length, tasks: totalTasks })}</span>
              </ConsoleLine>
            </ul>
          </div>
        </section>

        {/* ---- FocusLab sessions going on now in my subjects ---- */}
        <FocusActive staff={!student} />

        {/* ---- a student's own subjects (chosen at sign-up) ---- */}
        {student && (
          <section className="mt-8" aria-labelledby="my-subj-title" data-tour="my-subjects">
            <div className="flex flex-wrap items-end gap-3">
              <div className="mr-auto">
                <h2 id="my-subj-title" className="text-[28px] font-extrabold tracking-tight leading-tight">{t('home.mySubjects')}</h2>
                <p className="mt-1 text-sm text-ink-muted max-w-xl inline-flex items-center gap-1.5"><Users size={14} /> {t('home.mySubjectsHint')}</p>
              </div>
              <Link to="/profile" className="btn-secondary h-10"><Pencil size={14} /> {t('home.changeMine')}</Link>
            </div>
            {chosen.length === 0 ? (
              <p className="mt-4 card px-5 py-6 text-center text-ink-muted">{t('home.noneChosen')}</p>
            ) : (
              <ul className="mt-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {chosen.map((x) => <li key={x.id}><SubjectCard s={x} student /></li>)}
              </ul>
            )}
          </section>
        )}

        {/* ---- today: a question to think about, and this week in my subjects ---- */}
        <section className="mt-8 grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-5 items-stretch" aria-label={t('home.today')}>
          <DailyQuiz />
          <ThisWeek subjects={weekSubjects} />
        </section>

        {/* ---- the catalogue along the semesters (a student: the other subjects, on request) ---- */}
        {student && (
          <div className="mt-10 flex justify-center">
            <button type="button" className="btn-secondary" onClick={toggleOthers} aria-expanded={others} aria-controls="subj-title">
              <ChevronDown size={15} className={`transition-transform ${others ? 'rotate-180' : ''}`} />
              {others ? t('home.hideOthers') : t('home.showOthers', { n: subjects.length - chosen.length })}
            </button>
          </div>
        )}
        {(!student || others) && <section className="mt-10" aria-labelledby="subj-title" data-tour="subjects">
          <div className="flex flex-wrap items-end gap-3">
            <div className="mr-auto">
              <h2 id="subj-title" className="text-[28px] font-extrabold tracking-tight leading-tight">{student ? t('home.otherSubjects') : t('subj.catalog')}</h2>
              <p className="mt-1 text-sm text-ink-muted max-w-xl">{teacher ? t('subj.catalogHintTeacher') : t('subj.catalogHintAll')}</p>
            </div>
            <label className="relative w-full sm:w-72">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
              <input className="input pl-9 h-10" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('home.search')} aria-label={t('home.search')} />
            </label>
            {admin && <button className="btn-secondary h-10" onClick={() => setNewSubject(true)}><Plus size={15} /> {t('subjForm.new')}</button>}
            {teacher && <button className="btn-secondary h-10" onClick={() => setChoosing(true)}><BookMarked size={15} /> {t('home.chooseSubjects')}</button>}
          </div>

          <div className="mt-4 card p-4 sm:p-5">
            <div className="flex flex-wrap gap-1.5 mb-4" role="group" aria-label={t('subj.semesterFilter')}>
              {(['mine', 'tasks', 'all', 'elective'] as Mode[]).filter((m) => m !== 'mine' || (mine.length && !student)).map((m) => (
                <button key={m} onClick={() => setMode(m)} aria-pressed={current === m}
                  className={`h-8 px-3 rounded-full text-[13px] font-semibold border-[1.5px] ${current === m ? 'bg-ink text-white border-ink' : 'bg-surface border-line-strong text-ink-soft hover:border-ink'}`}>
                  {t(m === 'mine' ? (teacher ? 'home.mode.teach' : 'home.mode.practised') : `home.mode.${m}` as any)}{' '}
                  <span className="opacity-60 tabular-nums">{subjects.filter((s) => inMode(s, m)).length}</span>
                </button>
              ))}
            </div>
            <ol className="relative grid grid-cols-4 sm:grid-cols-8 gap-y-4" aria-label={t('home.track')}>
              <span aria-hidden className="hidden sm:block absolute left-[6.25%] right-[6.25%] top-[19px] h-[3px] bg-ink/15 rounded" />
              {SEMS.map((n) => {
                const list = subjects.filter((s) => String(s.semester) === n && !(student && s.chosen))
                const tasks = list.reduce((a, s) => a + s.tasks, 0)
                const done = list.reduce((a, s) => a + s.done, 0)
                const on = current === n
                return (
                  <li key={n} className="relative flex flex-col items-center text-center">
                    <button onClick={() => setMode(n)} aria-pressed={on}
                      className={`relative z-10 w-10 h-10 rounded-full border-[3px] font-extrabold text-[15px] transition-colors
                        ${on ? 'bg-marker border-ink text-ink shadow-stamp-sm' : 'bg-surface border-ink/25 text-ink-soft hover:border-ink'}`}>{n}</button>
                    <span className="mt-1.5 text-[12px] font-semibold text-ink-soft">{t('subj.semShort', { n })}</span>
                    <span className="text-[11px] text-ink-muted tabular-nums">{t('home.semCount', { n: list.length })}</span>
                    {student && tasks > 0 && (
                      <span className="mt-1 h-1.5 w-12 rounded-full bg-line-soft overflow-hidden" title={`${done}/${tasks}`}>
                        <span className="block h-full bg-ink" style={{ width: `${Math.round((done / tasks) * 100)}%` }} />
                      </span>
                    )}
                  </li>
                )
              })}
            </ol>
          </div>

          {semView && <h3 className="mt-8 text-xl font-extrabold">{t('subj.semester', { n: current })}</h3>}

          {shown.length === 0 ? (
            <p className="mt-6 card px-5 py-8 text-center text-ink-muted">{q ? t('home.nothingFound') : t('subj.noneInSemester')}</p>
          ) : (
            <ul className="mt-5 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {shown.map((x) => <li key={x.id}><SubjectCard s={x} student={student} /></li>)}
            </ul>
          )}
        </section>}
      </main>

      {newSubject && <SubjectForm subject={null} onClose={() => setNewSubject(false)} />}
      {choosing && <ChooseSubjects subjects={subjects} onClose={() => setChoosing(false)} />}
    </div>
  )
}

/** A subject in the catalogue: its code, the week its plan is at, how much of it I practised. */
function SubjectCard({ s, student }: { s: SubjectSummary; student: boolean }) {
  const { t } = useLanguage()
  const pct = s.tasks ? Math.round((s.done / s.tasks) * 100) : 0
  const week = s.week != null && s.week >= 1 && s.week <= 12 ? s.week : null
  return (
    <Link to={`/subjects/${s.id}`} className={`group card p-4 h-full flex flex-col border-2 hover:border-ink transition-colors ${s.teaches ? 'border-ink' : ''}`}>
      <div className="flex items-start gap-3">
        <SubjectIcon icon={s.icon} color={s.color} size={40} />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-1.5 text-[11px] font-bold text-ink-muted">
            <span className="font-mono text-ink-soft">{s.finki_code || s.code}</span>
            {s.semester && <span>· {t(s.elective ? 'el.recommended' : 'subj.semShort', { n: s.semester })}</span>}
            {s.elective && <span className="rounded-full bg-marker/40 text-ink px-1.5">{t('subj.elective')}</span>}
          </p>
          <h3 className="mt-0.5 font-bold text-[15px] leading-snug group-hover:text-cobalt">{s.name}</h3>
          {s.teaches && <p className="mt-1 text-[11.5px] font-bold text-ink inline-flex items-center gap-1"><Check size={12} strokeWidth={3} /> {t('home.iTeach')}</p>}
        </div>
      </div>
      {week && (
        <div className="mt-3 rounded-lg bg-paper/70 border border-line-soft px-2.5 py-2">
          <p className="text-[11.5px] text-ink-soft truncate">
            <CalendarRange size={11} className="inline -mt-0.5 mr-1" /><b className="tabular-nums">{t('plan.weekN', { n: week })}</b>
            {s.week_title ? ` · ${s.week_title}` : ''}
          </p>
          <SemesterBar week={week} className="mt-1.5" />
        </div>
      )}
      <div className="mt-auto pt-3 flex items-center gap-2 text-[12px] text-ink-muted">
        {s.languages.slice(0, 5).map((l) => <span key={l} className={`${langClass(l)} w-2 h-2 rounded-full bg-marker ring-1 ring-black/10`} title={l} />)}
        <span className="ml-auto tabular-nums inline-flex items-center gap-1">
          <Library size={12} /> {s.tasks ? (student ? t('subj.progress', { done: s.done, total: s.tasks }) : t('subj.tasksN', { n: s.tasks })) : t('subj.noTasksShort')}
        </span>
        {s.generated > 0 && <span className="inline-flex items-center gap-0.5" title={t('subj.myAiTasks')}><Sparkles size={11} /> {s.generated}</span>}
      </div>
      {s.tasks > 0 && student && (
        <div className="mt-2 h-1.5 rounded-full bg-line-soft overflow-hidden"><div className="h-full bg-ink" style={{ width: `${pct}%` }} /></div>
      )}
    </Link>
  )
}

/** A teacher ticks the subjects they teach: there they post tasks and keep the weekly plan. */
export function ChooseSubjects({ subjects, onClose }: { subjects: SubjectSummary[]; onClose: () => void }) {
  const { t, tError } = useLanguage()
  const qc = useQueryClient()
  const [picked, setPicked] = useState<Set<string>>(() => new Set(subjects.filter((s) => s.teaches).map((s) => s.id)))
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const list = subjects.filter((s) => !q.trim() || `${s.name} ${s.code} ${s.finki_code ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()))
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const save = async () => {
    setBusy(true); setErr('')
    try {
      await subjectsApi.setMine([...picked])
      qc.invalidateQueries({ queryKey: ['subjects'] })
      qc.invalidateQueries({ queryKey: ['profile'] })
      onClose()
    } catch (e: any) { setErr(tError(e.response?.data?.detail, 'subjForm.failed')); setBusy(false) }
  }
  return (
    <Modal title={t('home.chooseSubjects')} onClose={onClose}>
      <p className="mt-2 text-[13px] text-ink-muted">{t('home.chooseHint')}</p>
      <label className="relative mt-3 block">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
        <input className="input pl-9 h-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('home.search')} aria-label={t('home.search')} autoFocus />
      </label>
      <ul className="mt-3 max-h-[50vh] overflow-y-auto divide-y divide-line-soft rounded-lg border border-line">
        {list.map((s) => (
          <li key={s.id}>
            <label className="flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-paper">
              <input type="checkbox" checked={picked.has(s.id)} onChange={() => toggle(s.id)} className="w-4 h-4 accent-[#1A2233]" />
              <SubjectIcon icon={s.icon} color={s.color} size={26} />
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-semibold truncate">{s.name}</span>
                <span className="block text-[11.5px] font-mono text-ink-muted">{s.finki_code || s.code}{s.semester ? ` · ${t('subj.semShort', { n: s.semester })}` : ''}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      {err && <p role="alert" className="mt-2 text-[13px] text-bad">{err}</p>}
      <div className="mt-4 flex items-center gap-2">
        <span className="text-[13px] text-ink-muted">{t('home.pickedN', { n: picked.size })}</span>
        <button className="btn-secondary ml-auto" onClick={onClose}><X size={15} /> {t('mat.cancel')}</button>
        <button className="btn-primary" disabled={busy} onClick={save}><Check size={15} /> {t('common.save')}</button>
      </div>
    </Modal>
  )
}

function ConsoleLine({ i, label, children }: { i: number; label: string; children: React.ReactNode }) {
  return (
    <li className="console-line flex flex-wrap items-baseline gap-x-2 gap-y-1" style={{ animationDelay: `${150 + i * 180}ms` }}>
      <span className="text-ink-muted shrink-0">{label} ›</span>
      <span className="min-w-0">{children}</span>
    </li>
  )
}
