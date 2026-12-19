import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft, BookOpen, CalendarRange, CheckCircle2, ChevronRight, CircleDot, ExternalLink, FilePlus2, KeyRound, Loader2, Pencil, PenLine,
  Save, Sparkles, Users, Wand2, X,
  Radio,
} from 'lucide-react'
import FocusSubject from '../components/FocusSubject'
import { subjectsApi } from '../services/api'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../i18n/LanguageContext'
import { PracticeWork, StudentPractice, SubjectDetail, SubjectPlan, SubjectTask } from '../types'
import AppHeader from '../components/AppHeader'
import SubjectIcon from '../components/SubjectIcon'
import TaskRows from '../components/TaskRows'
import Avatar from '../components/Avatar'
import SemesterBar from '../components/SemesterBar'
import { langClass, langInfo } from '../lib/languages'
import { useDialogKeys } from '../lib/keys'
import EmptyState, { IconTile } from '../components/EmptyState'

type Tab = 'tasks' | 'plan' | 'focus'

/** One subject: its practice tasks week by week (the current week marked), its 12-week plan (what is taught when —
 *  the AI tutor follows it), its teachers, and practice with AI. A teacher of the subject keeps the plan and posts
 *  tasks here. */
export default function SubjectPage() {
  const { subjectId } = useParams<{ subjectId: string }>()
  const { t } = useLanguage()
  const { user } = useAuth()
  const qc = useQueryClient()
  const { data: s, isLoading } = useQuery<SubjectDetail>({ queryKey: ['subject', subjectId], queryFn: () => subjectsApi.get(subjectId!),
    refetchInterval: 30_000 })   // sessions opened / ended / deleted meanwhile show up (or go) by themselves
  const [filter, setFilter] = useState('all')
  const [tab, setTab] = useState<Tab>(() => { const v = new URLSearchParams(window.location.search).get('tab'); return v === 'plan' || v === 'focus' ? v : 'tasks' })
  const savedForLater = !!(useLocation().state as { savedForLater?: boolean } | null)?.savedForLater

  if (isLoading || !s) {
    return <Shell><div className="flex justify-center py-20 text-ink-muted"><Loader2 className="animate-spin" /></div></Shell>
  }
  const langs = [...new Set(s.tasks.map((x) => x.language))]
  const fromSessions = s.tasks.filter((x) => x.sessions?.length).length
  const shown = filter === 'all' ? s.tasks : filter === 'focus' ? s.tasks.filter((x) => x.sessions?.length) : s.tasks.filter((x) => x.language === filter)
  const done = s.tasks.filter((x) => x.status === 'completed').length
  const week = s.plan.week
  const nowWeek = week != null && week >= 1 && week <= 12 ? s.plan.weeks[week - 1] : null
  const remove = async (task: SubjectTask) => {
    if (!confirm(t('subj.deleteConfirm', { title: task.title }))) return
    await subjectsApi.deletePractice(task.id)
    qc.invalidateQueries({ queryKey: ['subject', subjectId] })
    qc.invalidateQueries({ queryKey: ['subjects'] })
  }

  return (
    <Shell>
      <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink">
        <ArrowLeft size={15} /> {t('subj.all')}
      </Link>
      {savedForLater && (
        <p role="status" className="mt-3 text-sm font-semibold text-ok bg-ok-soft rounded-lg px-4 py-2.5">{t('final.savedForLater')}</p>
      )}

      {/* hero in the subject's colour */}
      <header className="mt-3 relative overflow-hidden rounded-2xl border-2 border-ink/90 shadow-[4px_4px_0_rgba(26,34,51,.9)]" style={{ background: s.color }}>
        <div className="absolute inset-0 opacity-[.13]" aria-hidden
          style={{ backgroundImage: 'repeating-linear-gradient(135deg, #fff 0 2px, transparent 2px 14px)' }} />
        <div className="relative px-6 py-7 sm:px-8 flex flex-wrap items-center gap-5 text-white">
          <span className="rounded-2xl bg-white/15 p-2 ring-2 ring-white/30"><SubjectIcon icon={s.icon} color="transparent" size={56} /></span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-[12px] font-bold">
              <span className="font-mono rounded bg-white text-ink px-1.5 py-0.5">{s.finki_code || s.code}</span>
              {s.semester && <span className="rounded-full bg-black/20 px-2 py-0.5">{t('subj.semester', { n: s.semester })}</span>}
              {s.elective && <span className="rounded-full bg-black/20 px-2 py-0.5">{t('subj.elective')}</span>}
            </div>
            <h1 className="mt-2 text-[28px] sm:text-[32px] font-extrabold tracking-tight leading-tight">{s.name}</h1>
            {week != null && (
              <div className="mt-3 max-w-md">
                <SemesterBar week={week} titles={s.plan.weeks.map((w) => w.title)} onDark />
                <p className="mt-1 text-[11.5px] font-semibold text-white/80">
                  {week === 0 ? t('plan.notStartedShort') : week > 12 ? t('plan.over') : t('plan.semesterAt', { n: week })}
                </p>
              </div>
            )}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {s.languages.map((l) => (
                <span key={l} className={`${langClass(l)} text-[12px] font-bold rounded-full px-2.5 py-0.5 bg-marker text-ink border border-black/10`}>{langInfo(l).label}</span>
              ))}
            </div>
          </div>
          <div className="flex items-stretch gap-3">
            {nowWeek && (
              <button onClick={() => setTab('plan')} className="text-left rounded-xl bg-black/20 hover:bg-black/30 px-3.5 py-2.5 max-w-[14rem]">
                <p className="text-[11px] font-bold text-white/80 inline-flex items-center gap-1"><CalendarRange size={12} /> {t('plan.weekNow', { n: week! })}</p>
                <p className="mt-0.5 text-[15px] font-extrabold leading-snug truncate">{nowWeek.title || t('plan.untitled')}</p>
              </button>
            )}
            <div className="text-right self-center">
              <p className="text-[34px] font-extrabold leading-none tabular-nums">{done}<span className="text-white/60 text-xl">/{s.tasks.length}</span></p>
              <p className="text-[12px] text-white/80 mt-1">{t('subj.solved')}</p>
            </div>
          </div>
        </div>
      </header>

      <div role="tablist" className="mt-6 flex gap-1 border-b-2 border-line">
        {(['tasks', 'plan', 'focus'] as Tab[]).map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`h-10 px-3.5 -mb-[2px] border-b-[3px] text-sm font-bold inline-flex items-center gap-1.5 ${tab === k ? 'border-ink text-ink' : 'border-transparent text-ink-muted hover:text-ink'}`}>
            {k === 'tasks' ? <BookOpen size={15} /> : k === 'plan' ? <CalendarRange size={15} /> : <Radio size={15} />} {t(k === 'tasks' ? 'subj.tasks' : k === 'plan' ? 'plan.tab' : 'focus.tab')}
            {k === 'tasks' && <span className="text-[11px] tabular-nums rounded-full bg-paper border border-line px-1.5">{s.tasks.length}</span>}
          </button>
        ))}
      </div>

      <div className="mt-6 grid lg:grid-cols-[minmax(0,1fr)_21rem] gap-6 items-start">
        <section>
          {tab === 'focus' ? <FocusSubject s={s} /> : tab === 'plan' ? <PlanView s={s} /> : <>
            <div className="flex flex-wrap items-center gap-2">
              {user && user.role !== 'student' ? (
                <p className="text-[13px] text-ink-muted mr-auto max-w-lg" data-tour="subject-staff">
                  {s.teaches ? t('sol.subjectHint') : t('sol.subjectHintNotYours')}{' '}
                  {s.teaches && <Link to={`/admin/tasks?subject=${s.id}`} className="font-semibold text-cobalt hover:underline">{t('sol.toBank')}</Link>}
                </p>
              ) : <p className="text-[13px] text-ink-muted mr-auto max-w-lg">{s.plan.weeks.some((w) => w.title || w.topics) ? t('subj.byWeekHint') : t('subj.tasksHint')}</p>}
              {fromSessions > 0 && (
                <button onClick={() => setFilter(filter === 'focus' ? 'all' : 'focus')} aria-pressed={filter === 'focus'}
                  className={`h-7 px-2.5 rounded-full border text-[12.5px] font-semibold inline-flex items-center gap-1.5 ${
                    filter === 'focus' ? 'bg-ink border-ink text-white' : 'bg-surface border-line text-ink-muted hover:text-ink'}`}>
                  <Radio size={12} /> {t('focus.filter', { n: fromSessions })}
                </button>
              )}
              {langs.length > 1 && ['all', ...langs].map((l) => (
                <button key={l} onClick={() => setFilter(l)} aria-pressed={filter === l}
                  className={`${l === 'all' ? '' : langClass(l)} h-7 px-2.5 rounded-full border text-[12.5px] font-semibold flex items-center gap-1.5 ${
                    filter === l ? 'bg-ink border-ink text-white' : 'bg-surface border-line text-ink-muted hover:text-ink'}`}>
                  {l !== 'all' && <span className="w-2 h-2 rounded-full bg-marker" />}
                  {l === 'all' ? t('tasks.filterAll') : langInfo(l).label}
                </button>
              ))}
            </div>
            <div className="mt-3">
              {s.tasks.length === 0 ? (
                <EmptyState icon={<BookOpen size={24} />} tone="cobalt" title={t('subj.noTasks')} text={s.teaches ? t('subj.noTasksTeacher') : t('subj.noTasksAi')} />
              ) : <TasksByWeek tasks={shown} plan={s.plan}
                    staff={user && user.role !== 'student' ? { subjectId: s.id, teaches: !!s.teaches } : undefined} />}
            </div>

            {s.teaches && <StudentPracticeSection subjectId={s.id} />}

            {s.generated.length > 0 && (
              <div className="mt-8">
                <h2 className="font-extrabold text-lg flex items-center gap-2.5"><IconTile size="sm" tone="marker"><Sparkles size={15} /></IconTile> {t('subj.myAi')}</h2>
                <p className="text-[13px] text-ink-muted mt-0.5">{t('subj.myAiHint')}</p>
                <div className="mt-3"><TaskRows tasks={s.generated} numbered={false} onDelete={remove} /></div>
              </div>
            )}
          </>}
        </section>

        <aside className="space-y-4">
          {s.teaches && (
            <section className="rounded-xl border-2 border-ink bg-marker-soft/60 p-4">
              <h2 className="font-bold flex items-center gap-2.5"><IconTile size="sm" tone="marker"><FilePlus2 size={15} /></IconTile> {t('subj.teachTitle')}</h2>
              <p className="mt-1 text-[12.5px] text-ink-soft">{t('subj.teachHint')}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link to={`/admin/tasks/new?subject=${s.id}${week && week <= 12 ? `&week=${week}` : ''}`} className="btn-primary btn-sm"><FilePlus2 size={14} /> {t('subj.newTask')}</Link>
                <button className="btn-secondary btn-sm" onClick={() => setTab('plan')}><CalendarRange size={14} /> {t('plan.edit')}</button>
                <button className="btn-secondary btn-sm" onClick={() => setTab('focus')}><Radio size={14} /> {t('focus.new')}</button>
              </div>
            </section>
          )}
          {/* practice with AI: students only (teachers write tasks in the AI studio of the task form) */}
          {user?.role === 'student' && <PracticeCard s={s} />}
          <TeachersCard s={s} />
        </aside>
      </div>
    </Shell>
  )
}

/** The subject's tasks in the weeks of its plan: taught weeks, this week (marked), later weeks, and tasks for any time. */
function TasksByWeek({ tasks, plan, staff }: { tasks: SubjectTask[]; plan: SubjectPlan; staff?: { subjectId: string; teaches: boolean } }) {
  const { t } = useLanguage()
  const groups = useMemo(() => {
    const m = new Map<number | null, SubjectTask[]>()
    for (const x of tasks) m.set(x.week ?? null, [...(m.get(x.week ?? null) ?? []), x])
    return [...m.entries()].sort((a, b) => (a[0] ?? 99) - (b[0] ?? 99))
  }, [tasks])
  if (groups.length === 1 && groups[0][0] === null) return <TaskRows tasks={tasks} staff={staff} />
  return (
    <div className="space-y-5">
      {groups.map(([w, list]) => {
        const info = w ? plan.weeks[w - 1] : null
        const state = info?.state
        return (
          <div key={w ?? 'any'}>
            <h3 className="mb-2 flex items-center gap-2 text-[13px] font-bold">
              {w ? <span className={`inline-flex items-center justify-center min-w-[2rem] h-6 px-1.5 rounded-md tabular-nums ${
                state === 'now' ? 'bg-marker border-2 border-ink' : state === 'done' ? 'bg-ink text-white' : 'bg-paper border border-line text-ink-muted'}`}>{w}</span> : null}
              <span>{w ? (info?.title || t('plan.weekN', { n: w })) : t('subj.anyWeek')}</span>
              {state === 'now' && <span className="text-[11px] font-bold rounded-full bg-marker px-2">{t('plan.thisWeek')}</span>}
              {state === 'later' && <span className="text-[11px] font-semibold text-ink-muted">{t('plan.later')}</span>}
            </h3>
            <TaskRows tasks={list} staff={staff} />
          </div>
        )
      })}
    </div>
  )
}

/** The usual calendar from part 1's first day (as the server's curriculum.default_parts): week 1 starts on that
 *  Monday (a Wednesday–Sunday start: the next Monday); part 1 ends on the Friday of week 6, part 2 runs from the Monday
 *  after the колоквиумска недела to the Friday 6 weeks later. */
function defaultParts(start: string): [string, string, string] {
  const d = new Date(start + 'T12:00:00')
  const wd = (d.getDay() + 6) % 7                      // Monday = 0
  const monday = new Date(d); monday.setDate(d.getDate() + (wd <= 1 ? -wd : 7 - wd))
  const at = (n: number) => { const x = new Date(monday); x.setDate(monday.getDate() + n); return x.toISOString().slice(0, 10) }
  return [at(39), at(49), at(88)]
}

/** The 12 weeks: what is taught when. Everyone sees it; the subject's teachers edit it (and the semester's start). */
function PlanView({ s }: { s: SubjectDetail }) {
  const { t, tError, formatDate } = useLanguage()
  const qc = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [start, setStart] = useState(s.plan.start_date ?? '')
  const [p1End, setP1End] = useState(s.plan.part1_end ?? '')
  const [p2Start, setP2Start] = useState(s.plan.part2_start ?? '')
  const [p2End, setP2End] = useState(s.plan.part2_end ?? '')
  // a new start date fills the usual calendar (6 weeks, the колоквиумска недела, 6 weeks) where nothing is set yet
  const pickStart = (v: string) => {
    setStart(v)
    if (!v || (p1End && p2Start && p2End)) return
    const [a, b, c] = defaultParts(v)
    if (!p1End) setP1End(a)
    if (!p2Start) setP2Start(b)
    if (!p2End) setP2End(c)
  }
  const [override, setOverride] = useState<number | ''>(s.plan.week_override ?? '')
  const [weeks, setWeeks] = useState(s.plan.weeks.map((w) => ({ week: w.week, title: w.title, topics: w.topics })))
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const week = s.plan.week
  const save = async () => {
    setBusy(true); setMsg(null)
    try {
      await subjectsApi.savePlan(s.id, { start_date: start || null, part1_end: p1End || null, part2_start: p2Start || null,
        part2_end: p2End || null, week_override: override === '' ? null : override, weeks })
      qc.invalidateQueries({ queryKey: ['subject', s.id] })
      qc.invalidateQueries({ queryKey: ['subjects'] })
      setEditing(false); setMsg({ ok: true, text: t('plan.saved') })
    } catch (e: any) { setMsg({ ok: false, text: tError(e.response?.data?.detail, 'subjForm.failed') }) }
    finally { setBusy(false) }
  }
  const set = (i: number, k: 'title' | 'topics', v: string) => setWeeks((ws) => ws.map((w, j) => (j === i ? { ...w, [k]: v } : w)))

  return (
    <div>
      <div className="card p-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="text-[13px] text-ink-soft flex-1 min-w-[16rem]">
          {week == null ? t('plan.noDate') : week === 0 ? t('plan.notStarted', { date: formatDate(s.plan.start_date!) })
            : week > 12 ? t('plan.over')
            : s.plan.phase === 'break' ? t('plan.nowBreak', { date: s.plan.part2_start ? formatDate(s.plan.part2_start) : '—' })
            : t(s.plan.week_override ? 'plan.nowOverride' : 'plan.nowFromDate', { n: week })}
          {' '}{t('plan.tutorHint')}
        </p>
        {s.teaches && !editing && <button className="btn-secondary btn-sm" onClick={() => setEditing(true)}><Pencil size={14} /> {t('plan.edit')}</button>}
      </div>
      {msg && <p role="status" className={`mt-2 text-[13px] font-semibold ${msg.ok ? 'text-ok' : 'text-bad'}`}>{msg.text}</p>}

      {editing && (
        <div className="mt-3 card p-4 grid sm:grid-cols-2 gap-x-4 gap-y-3">
          {([[1, start, pickStart, p1End, setP1End], [2, p2Start, setP2Start, p2End, setP2End]] as const).map(([n, a, setA, b, setB]) => (
            <fieldset key={n} className="rounded-lg border-2 border-line p-3">
              <legend className="px-1 font-bold text-[14px]">{t(n === 1 ? 'plan.part1' : 'plan.part2')}</legend>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="field-label">{t('plan.partStart')}</span>
                  <input type="date" className="input" value={a} onChange={(e) => setA(e.target.value)} />
                </label>
                <label className="block">
                  <span className="field-label">{t('plan.partEnd')}</span>
                  <input type="date" className="input" value={b} min={a || undefined} onChange={(e) => setB(e.target.value)} />
                </label>
              </div>
            </fieldset>
          ))}
          <p className="sm:col-span-2 rounded-lg bg-marker-soft border border-marker/40 px-3 py-2 text-[13px] text-ink-soft">
            <b>{t('plan.midweekTitle')}</b> {t('plan.midweekHint')}
          </p>
          <label className="block">
            <span className="field-label">{t('plan.override')}</span>
            <select className="input" value={override} onChange={(e) => setOverride(e.target.value === '' ? '' : Number(e.target.value))}>
              <option value="">{t('plan.byDate')}</option>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{t('plan.weekN', { n })}</option>)}
            </select>
            <span className="field-hint">{t('plan.overrideHint')}</span>
          </label>
        </div>
      )}

      <ol className="mt-4 relative">
        <span aria-hidden className="absolute left-[19px] top-2 bottom-2 w-[3px] bg-ink/10 rounded" />
        {s.plan.weeks.map((w, i) => {
          const st = w.state
          return (
            <Fragment key={w.week}>
            {(w.week === 1 || w.week === 7) && (
              <li className="relative flex gap-4 pb-2">
                <span className="w-10 shrink-0" />
                <p className="text-[12px] font-bold uppercase tracking-wide text-ink-muted">
                  {t(w.week === 1 ? 'plan.part1' : 'plan.part2')}
                  {(() => { const [a, b] = w.week === 1 ? [s.plan.start_date, s.plan.part1_end] : [s.plan.part2_start, s.plan.part2_end]
                    return a && b ? <span className="ml-1.5 font-semibold normal-case tracking-normal">{formatDate(a)} – {formatDate(b)}</span> : null })()}
                </p>
              </li>
            )}
            {w.week === 7 && (
              <li className="relative flex gap-4 pb-3 -mt-1">
                <span className={`relative z-10 shrink-0 w-10 h-10 rounded-full border-[3px] border-dashed inline-flex items-center justify-center ${s.plan.phase === 'break' ? 'bg-marker border-ink' : 'bg-paper border-ink/25 text-ink-muted'}`}>
                  <PenLine size={15} />
                </span>
                <div className={`flex-1 rounded-xl border-2 border-dashed px-4 py-2.5 text-[13px] ${s.plan.phase === 'break' ? 'border-ink bg-marker-soft' : 'border-line text-ink-muted'}`}>
                  <b>{t('plan.breakWeek')}</b> {t('plan.breakHint')}
                  {s.plan.phase === 'break' && <span className="ml-2 text-[11px] font-bold rounded-full bg-marker px-2">{t('plan.thisWeek')}</span>}
                </div>
              </li>
            )}
            <li className="relative flex gap-4 pb-3">
              <span className={`relative z-10 shrink-0 w-10 h-10 rounded-full border-[3px] inline-flex items-center justify-center font-extrabold tabular-nums ${
                st === 'now' ? 'bg-marker border-ink shadow-stamp-sm' : st === 'done' ? 'bg-ink border-ink text-white' : 'bg-surface border-ink/25 text-ink-soft'}`}>{w.week}</span>
              <div className={`flex-1 min-w-0 rounded-xl border-2 px-4 py-3 ${st === 'now' ? 'border-ink bg-surface' : 'border-line bg-surface/70'}`}>
                {editing ? (
                  <div className="grid gap-2">
                    <input className="input h-9 font-semibold" value={weeks[i].title} maxLength={200} onChange={(e) => set(i, 'title', e.target.value)}
                      placeholder={t('plan.titlePh')} aria-label={t('plan.weekN', { n: w.week })} />
                    <textarea className="input min-h-[3.5rem] text-[13px]" value={weeks[i].topics} maxLength={3000} onChange={(e) => set(i, 'topics', e.target.value)}
                      placeholder={t('plan.topicsPh')} aria-label={t('plan.topics')} />
                  </div>
                ) : (
                  <>
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-bold">{w.title || <span className="text-ink-faint font-semibold">{t('plan.untitled')}</span>}</span>
                      {st === 'now' && <span className="text-[11px] font-bold rounded-full bg-marker px-2">{t('plan.thisWeek')}</span>}
                      {st === 'done' && <span className="text-[11px] font-semibold text-ok inline-flex items-center gap-0.5"><CheckCircle2 size={12} /> {t('plan.taught')}</span>}
                    </p>
                    {w.topics && (
                      <ul className="mt-1.5 flex flex-wrap gap-1.5">
                        {w.topics.split('\n').map((x) => x.trim()).filter(Boolean).map((x) => (
                          <li key={x} className="text-[12px] rounded-md bg-paper border border-line-soft px-2 py-0.5">{x}</li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </div>
            </li>
            </Fragment>
          )
        })}
      </ol>
      {editing && (
        <div className="sticky bottom-3 mt-2 flex justify-end gap-2">
          <button className="btn-secondary" onClick={() => setEditing(false)}><X size={15} /> {t('mat.cancel')}</button>
          <button className="btn-primary" disabled={busy} onClick={save}>{busy ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} {t('plan.save')}</button>
        </div>
      )}
    </div>
  )
}

function TeachersCard({ s }: { s: SubjectDetail }) {
  const { t } = useLanguage()
  return (
    <section className="card p-4">
      <h2 className="font-bold flex items-center gap-2.5"><IconTile size="sm" tone="ok"><Users size={15} /></IconTile> {t('subj.teachers')}</h2>
      {s.teachers.length === 0 ? <p className="mt-1.5 text-[13px] text-ink-muted">{t('subj.noTeachers')}</p> : (
        <ul className="mt-2.5 space-y-2">
          {s.teachers.map((x) => (
            <li key={x.user_id}>
              <Link to={`/users/${x.user_id}`} className="flex items-center gap-2.5 rounded-lg px-1.5 py-1 -mx-1.5 hover:bg-paper">
                <Avatar name={x.name} url={x.avatar_url} />
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-semibold truncate">{x.name}</span>
                  {x.title && <span className="block text-[12px] text-ink-muted truncate">{x.title}</span>}
                </span>
                <ChevronRight size={14} className="ml-auto text-ink-faint" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

const STAGES = ['subj.genTask', 'subj.genSolution', 'subj.genTests', 'subj.genCheck'] as const

/** "Practise with AI": choose the language, the level and (optionally) a topic; AI writes a whole new task. */
function PracticeCard({ s }: { s: SubjectDetail }) {
  const { t, tError } = useLanguage()
  const navigate = useNavigate()
  const [language, setLanguage] = useState(s.languages[0] ?? '')
  const [level, setLevel] = useState<'easy' | 'medium' | 'hard'>('medium')
  const [topic, setTopic] = useState('')
  const [busy, setBusy] = useState(false)
  const [stage, setStage] = useState(0)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!busy) return
    setStage(0)
    const id = setInterval(() => setStage((x) => Math.min(x + 1, STAGES.length - 1)), 9000)
    return () => clearInterval(id)
  }, [busy])

  const out = !s.usage.own_key && s.usage.left === 0
  const go = async () => {
    setBusy(true); setError('')
    try {
      const r = await subjectsApi.practice(s.id, { language, level, topic })
      navigate(`/tasks/${r.task_id}`)
    } catch (err: any) {
      setError(tError(err.response?.data?.detail, 'subj.genFailed'))
    } finally { setBusy(false) }
  }
  return (
    <section className="rounded-xl border-2 border-ink bg-surface p-4 shadow-[3px_3px_0_rgba(26,34,51,.9)]">
      <h2 className="font-bold flex items-center gap-2.5"><IconTile size="sm" tone="marker"><Wand2 size={15} /></IconTile> {t('subj.aiTitle')}</h2>
      <p className="mt-1 text-[12.5px] text-ink-muted">{t('subj.aiHintPlan')}</p>
      <fieldset className="mt-3" disabled={busy}>
        <legend className="field-label">{t('subj.language')}</legend>
        <div className="flex flex-wrap gap-1.5">
          {s.languages.map((l) => (
            <button key={l} type="button" onClick={() => setLanguage(l)} aria-pressed={language === l}
              className={`${langClass(l)} h-8 px-2.5 rounded-lg border text-[12.5px] font-bold flex items-center gap-1.5 ${
                language === l ? 'bg-marker border-marker-deep/40 text-ink ring-2 ring-marker/40' : 'bg-surface border-line text-ink-muted hover:text-ink'}`}>
              {langInfo(l).label}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="mt-3" disabled={busy}>
        <legend className="field-label">{t('subj.level')}</legend>
        <div className="grid grid-cols-3 rounded-lg border border-line overflow-hidden text-[12.5px] font-semibold">
          {(['easy', 'medium', 'hard'] as const).map((x) => (
            <button key={x} type="button" onClick={() => setLevel(x)} aria-pressed={level === x}
              className={`h-8 ${level === x ? 'bg-ink text-white' : 'bg-surface text-ink-muted hover:text-ink'} ${x !== 'easy' ? 'border-l border-line' : ''}`}>
              {t(`subj.level.${x}` as any)}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="mt-3">
        <label htmlFor="topic" className="field-label">{t('subj.topic')}</label>
        <input id="topic" className="input h-9" value={topic} maxLength={300} disabled={busy} onChange={(e) => setTopic(e.target.value)}
          placeholder={t('subj.topicPh')} />
      </div>
      {error && <p role="alert" className="mt-3 text-[13px] text-bad bg-bad-soft rounded-lg px-3 py-2">{error}</p>}
      {out ? (
        <p className="mt-3 text-[12.5px] rounded-lg bg-marker-soft border border-marker/50 px-3 py-2">
          {t('usage.outShort')} <Link to="/profile#ai-key" className="font-semibold text-cobalt hover:underline">{t('usage.addKeyShort')}</Link>
        </p>
      ) : s.usage.limit != null && !s.usage.own_key ? (
        <p className="mt-3 text-[12px] text-ink-muted inline-flex items-center gap-1"><Sparkles size={12} /> {t('usage.left', { left: s.usage.left ?? 0, limit: s.usage.limit })}</p>
      ) : s.usage.own_key ? <p className="mt-3 text-[12px] text-ink-muted inline-flex items-center gap-1"><KeyRound size={12} /> {t('usage.ownKey')}</p> : null}
      <button className="btn-primary w-full mt-3" onClick={go} disabled={busy || !language || out}>
        {busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />} {busy ? t(STAGES[stage]) : t('subj.generate')}
      </button>
      {busy && <p className="mt-2 text-[12px] text-ink-muted text-center" aria-live="polite">{t('subj.genWait')}</p>}
    </section>
  )
}

/** Teachers of the subject: what the students practise here with AI (their own practice tasks). */
function StudentPracticeSection({ subjectId }: { subjectId: string }) {
  const { t } = useLanguage()
  const { data, isLoading } = useQuery<StudentPractice>({ queryKey: ['student-practice', subjectId], queryFn: () => subjectsApi.studentPractice(subjectId) })
  const [open, setOpen] = useState<string | null>(null)
  const [work, setWork] = useState<string | null>(null)
  return (
    <div className="mt-8">
      <h2 className="font-extrabold text-lg flex items-center gap-2.5"><IconTile size="sm" tone="ok"><Users size={15} /></IconTile> {t('sp.title')}</h2>
      <p className="text-[13px] text-ink-muted mt-0.5">{t('sp.hint')}</p>
      {isLoading || !data ? <div className="mt-4 text-ink-muted"><Loader2 className="animate-spin" size={18} /></div>
        : data.students.length === 0 ? <p className="mt-3 card px-4 py-6 text-center text-[13px] text-ink-muted">{t('sp.none')}</p> : (
          <ul className="mt-3 card divide-y divide-line-soft overflow-hidden">
            {data.students.map((st) => (
              <li key={st.user_id}>
                <button className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-paper/60" aria-expanded={open === st.user_id}
                  onClick={() => setOpen(open === st.user_id ? null : st.user_id)}>
                  <span className="min-w-0 flex-1"><span className="block font-semibold text-[14px] truncate">{st.name}</span>
                    <span className="block text-[12px] text-ink-muted truncate">{st.email}</span></span>
                  <span className="text-[12.5px] tabular-nums text-ink-soft">{t('sp.count', { n: st.tasks.length, done: st.done })}</span>
                  <ChevronRight size={15} className={`text-ink-faint transition-transform ${open === st.user_id ? 'rotate-90' : ''}`} />
                </button>
                {open === st.user_id && (
                  <ul className="px-4 pb-3 space-y-1">
                    {st.tasks.map((x) => (
                      <li key={x.id}>
                        <button className="w-full flex items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-left hover:border-ink-faint" onClick={() => setWork(x.id)}>
                          {x.status === 'completed' ? <CheckCircle2 size={14} className="text-ok shrink-0" /> : <CircleDot size={14} className={x.status ? 'text-marker-deep shrink-0' : 'text-ink-faint shrink-0'} />}
                          <span className="min-w-0 flex-1 text-[13px] font-medium truncate">{x.title}</span>
                          <span className={`${langClass(x.language)} text-[11px] font-bold rounded-full px-2 bg-marker`}>{langInfo(x.language).label}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      {work && <WorkModal taskId={work} onClose={() => setWork(null)} />}
    </div>
  )
}

function WorkModal({ taskId, onClose }: { taskId: string; onClose: () => void }) {
  const { t } = useLanguage()
  const { data } = useQuery<PracticeWork>({ queryKey: ['practice-work', taskId], queryFn: () => subjectsApi.practiceWork(taskId) })
  const codeBox = useRef<HTMLPreElement>(null)
  const backdrop = useDialogKeys(onClose)
  return (
    <div className="fixed inset-0 z-50 bg-ink/50 flex items-start sm:items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={data?.title ?? ''}
      {...backdrop}>
      <div className="card-stamp w-full max-w-3xl p-5 max-h-[90vh] flex flex-col">
        <div className="flex items-start gap-2">
          <div className="flex-1 min-w-0">
            <p className="text-[12px] text-ink-muted">{data?.student.name} · {data?.student.email}</p>
            <h2 className="font-extrabold text-lg truncate">{data?.title ?? '…'}</h2>
          </div>
          <Link to={`/tasks/${taskId}`} className="btn-ghost btn-sm"><ExternalLink size={14} /> {t('sp.openTask')}</Link>
          <button className="btn-ghost btn-sm px-1.5" onClick={onClose} aria-label={t('form.cancel')}><X size={16} /></button>
        </div>
        {!data ? <div className="py-10 flex justify-center text-ink-muted"><Loader2 className="animate-spin" /></div> : (
          <div className="mt-3 grid sm:grid-cols-[13rem_minmax(0,1fr)] gap-3 min-h-0 overflow-hidden">
            <ol className="space-y-1 text-[12.5px] overflow-y-auto">
              {data.steps.length === 0 && <li className="text-ink-muted">{t('sp.noSteps')}</li>}
              {data.steps.map((x) => (
                <li key={x.n} className="flex gap-1.5">
                  {x.status === 'completed' ? <CheckCircle2 size={13} className="text-ok mt-0.5 shrink-0" /> : <CircleDot size={13} className="text-ink-faint mt-0.5 shrink-0" />}
                  <span>{x.n}. {x.title}</span>
                </li>
              ))}
            </ol>
            <pre ref={codeBox} className="rounded-lg bg-ink text-white/90 text-[12.5px] leading-relaxed p-3 overflow-auto font-mono min-h-[12rem]">{data.code || t('sp.noCode')}</pre>
          </div>
        )}
      </div>
    </div>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-paper">
      <AppHeader />
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10">{children}</main>
    </div>
  )
}
