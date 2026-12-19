import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft, ArrowRight, CheckCircle2, CircleDashed, CircleStop, Clock, Loader2, LogIn, Radio, RotateCcw, Users, UsersRound,
} from 'lucide-react'
import { focusApi } from '../services/api'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../i18n/LanguageContext'
import AppHeader from '../components/AppHeader'
import SubjectIcon from '../components/SubjectIcon'
import LangChip from '../components/LangChip'
import { ProblemPanel } from '../components/Problem'
import { FocusDetail } from '../types'

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

/**
 * One FocusLab session. A student joins it and opens its tasks (a solution handed in from there belongs to the
 * session, and may be the group's: the teammates' e-mails go with it). The teacher follows who joined and how far
 * each one is, task by task, and ends the session when it is over (its end is said in class).
 */
export default function FocusSessionPage() {
  const { subjectId, sessionId } = useParams<{ subjectId: string; sessionId: string }>()
  const { user } = useAuth()
  const { t, lang } = useLanguage()
  const loc = lang === 'mk' ? 'mk-MK' : 'en-GB'
  const qc = useQueryClient()
  const { data: f, isLoading, error } = useQuery<FocusDetail>({
    queryKey: ['focus', sessionId], queryFn: () => focusApi.get(sessionId!), refetchInterval: 10_000, retry: false,
  })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['focus', sessionId] }); qc.invalidateQueries({ queryKey: ['focus-active'] })
    qc.invalidateQueries({ queryKey: ['focus-subject', subjectId] }); qc.invalidateQueries({ queryKey: ['subject', subjectId] })
  }
  // deleted (here or by another teacher): forget it everywhere, so it doesn't show anywhere any more
  const gone = (error as any)?.response?.status === 404
  useEffect(() => {
    if (!gone) return
    qc.removeQueries({ queryKey: ['focus', sessionId] })
    qc.invalidateQueries({ queryKey: ['focus-active'] }); qc.invalidateQueries({ queryKey: ['focus-subject', subjectId] })
    qc.invalidateQueries({ queryKey: ['subject', subjectId] })
  }, [gone, qc, sessionId, subjectId])
  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true); setErr('')
    try { await fn(); refresh() } catch (e: any) { setErr(e.response?.data?.detail ?? 'error') } finally { setBusy(false) }
  }

  if (gone) return <Navigate to={`/subjects/${subjectId}?tab=focus`} replace />
  if (isLoading) return <Shell><div className="py-20 flex justify-center text-ink-muted"><Loader2 className="animate-spin" /></div></Shell>
  if (error || !f) {
    const notMine = (error as any)?.response?.status === 403
    return (
      <Shell>
        <div className="mt-6 max-w-xl mx-auto">
          <ProblemPanel problem={{
            kind: notMine ? 'locked' : 'notFound',
            title: notMine ? t('focus.notMineTitle') : t('focus.goneTitle'),
            text: notMine ? t('focus.notMineShort') : t('focus.goneText'),
            actions: [{ label: t('focus.toSubject'), to: `/subjects/${subjectId}?tab=focus` }],
          }} />
        </div>
      </Shell>
    )
  }
  const student = user?.role === 'student'
  const solved = f.task_list.filter((x) => x.status === 'final').length

  return (
    <Shell>
      <Link to={`/subjects/${subjectId}?tab=focus`} className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink">
        <ArrowLeft size={15} /> {f.subject?.name ?? t('focus.toSubject')}
      </Link>

      <header className="mt-3 card-stamp p-5 sm:p-6 flex flex-wrap items-start gap-4">
        {f.subject && <SubjectIcon icon={f.subject.icon} color={f.subject.color} size={52} />}
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-bold flex flex-wrap items-center gap-x-2 gap-y-1">
            {f.active
              ? <span className="inline-flex items-center gap-1.5 text-bad"><span className="relative inline-flex w-2 h-2"><span className="absolute inset-0 rounded-full bg-bad animate-ping opacity-60" /><span className="relative w-2 h-2 rounded-full bg-bad" /></span> {t('focus.live')}</span>
              : <span className="inline-flex items-center gap-1 text-ink-muted"><CircleStop size={12} /> {t('focus.ended', { time: f.ended_at ? hhmm(f.ended_at) : '' })}</span>}
            <span className="text-ink-muted inline-flex items-center gap-1"><Clock size={12} /> {t('focus.startedAt', { date: new Date(f.created_at).toLocaleDateString(loc), time: hhmm(f.created_at) })}</span>
            {f.teacher && <span className="text-ink-muted">· {f.teacher}</span>}
          </p>
          <h1 className="mt-1 text-[26px] font-extrabold tracking-tight leading-tight">{f.title || t('focus.untitled')}</h1>
          {f.note && <p className="mt-1.5 text-[14px] text-ink-soft whitespace-pre-wrap">{f.note}</p>}
          <p className="mt-2 text-[12.5px] text-ink-muted flex flex-wrap gap-x-3">
            <span>{t('focus.tasksN', { n: f.tasks })}</span>
            <span className="inline-flex items-center gap-1"><Users size={12} /> {t('focus.peopleN', { n: f.participants })}</span>
            {student && f.joined && <span className="font-semibold text-ink">{t('focus.solvedOf', { n: solved, total: f.task_list.length })}</span>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 self-center">
          {f.staff && (f.active
            ? <button className="btn-secondary" disabled={busy} onClick={() => confirm(t('focus.endConfirm')) && act(() => focusApi.end(f.id))}><CircleStop size={15} /> {t('focus.end')}</button>
            : <button className="btn-secondary" disabled={busy} onClick={() => act(() => focusApi.reopen(f.id))}><RotateCcw size={15} /> {t('focus.reopen')}</button>)}
          {student && f.active && !f.joined && (
            <button className="btn-primary btn-lg" disabled={busy} onClick={() => act(() => focusApi.join(f.id))}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <LogIn size={16} />} {t('focus.join')}
            </button>
          )}
        </div>
      </header>
      {err && <p role="alert" className="mt-3 text-sm text-bad bg-bad-soft rounded-lg px-3 py-2">{t(`err.${err}` as any) === `err.${err}` ? t('focus.failed') : t(`err.${err}` as any)}</p>}

      {!f.active && (
        <p role="status" className="mt-4 rounded-xl border-2 border-line bg-surface px-4 py-3 text-[13.5px] text-ink-soft inline-flex items-start gap-2">
          <CircleStop size={16} className="shrink-0 mt-0.5" /> {student ? t('focus.endedStudent', { title: f.title }) : t('focus.endedTeacher', { title: f.title })}
        </p>
      )}
      {student && (
        <section className="mt-6" aria-labelledby="fs-tasks">
          <div className="flex flex-wrap items-end gap-3">
            <h2 id="fs-tasks" className="text-xl font-extrabold mr-auto">{t('focus.tasksTitle')}</h2>
            {f.active && f.joined && <p className="text-[12.5px] text-ink-muted inline-flex items-center gap-1.5 max-w-md"><UsersRound size={14} className="shrink-0" /> {t('focus.groupHint')}</p>}
          </div>
          {!f.joined && f.active && <p className="mt-2 text-[13px] text-ink-muted">{t('focus.joinFirst')}</p>}
          <ol className="mt-3 card divide-y divide-line-soft">
            {f.task_list.map((x, i) => {
              const open = f.joined || !f.active
              const row = (
                <>
                  <span className="w-7 h-7 shrink-0 rounded-full border-2 border-ink inline-flex items-center justify-center text-[12px] font-extrabold">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold truncate">{x.title}</span>
                    <span className="text-[12px] text-ink-muted inline-flex items-center gap-2"><LangChip lang={x.language} />
                      {x.status === 'final' && x.group.length > 1 && <span className="inline-flex items-center gap-1"><UsersRound size={12} /> {x.group.join(', ')}</span>}
                    </span>
                  </span>
                  {x.status === 'final'
                    ? <span className="text-[12.5px] font-bold text-ok inline-flex items-center gap-1"><CheckCircle2 size={14} /> {t('focus.handedIn', { score: x.score ?? 0 })}</span>
                    : x.status === 'draft' ? <span className="text-[12.5px] font-semibold text-ink-soft inline-flex items-center gap-1"><CircleDashed size={14} /> {t('focus.inProgress')}</span>
                    : <span className="text-[12.5px] text-ink-muted">{t('focus.notStarted')}</span>}
                  {open && <ArrowRight size={15} className="text-ink-muted" />}
                </>
              )
              return (
                <li key={x.id}>
                  {open
                    ? <Link to={`/tasks/${x.id}${f.active ? `?focus=${f.id}` : ''}`} className="px-4 py-3 flex items-center gap-3 hover:bg-paper">{row}</Link>
                    : <div className="px-4 py-3 flex items-center gap-3 opacity-60">{row}</div>}
                </li>
              )
            })}
          </ol>
        </section>
      )}

      {f.staff && <Progress f={f} subjectId={subjectId!} />}
    </Shell>
  )
}

/** The teacher's view: one row per student who joined, one column per task. */
function Progress({ f, subjectId }: { f: FocusDetail; subjectId: string }) {
  const { t } = useLanguage()
  const people = f.people ?? []
  return (
    <section className="mt-6" aria-labelledby="fs-progress">
      <div className="flex flex-wrap items-end gap-3">
        <h2 id="fs-progress" className="text-xl font-extrabold mr-auto">{t('focus.progressTitle')}</h2>
        <p className="text-[12.5px] text-ink-muted inline-flex items-center gap-1.5"><Radio size={13} /> {t('focus.refreshes')}</p>
      </div>
      {people.length === 0 ? <p className="mt-3 card px-4 py-6 text-center text-ink-muted">{f.active ? t('focus.nobodyYet') : t('focus.nobody')}</p> : (
        <div className="mt-3 card overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b-2 border-line text-left">
                <th className="px-4 py-2.5 font-bold">{t('focus.student')}</th>
                {f.task_list.map((x, i) => (
                  <th key={x.id} className="px-3 py-2.5 font-bold whitespace-nowrap">
                    <Link to={`/subjects/${subjectId}/tasks/${x.id}/solutions`} className="hover:text-cobalt" title={x.title}>{i + 1}. {x.title.length > 22 ? `${x.title.slice(0, 22)}…` : x.title}</Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft">
              {people.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-2.5">
                    <span className="block font-semibold">{p.name}</span>
                    <span className="text-[11.5px] text-ink-muted">{p.via ? t('focus.addedBy', { name: p.via }) : t('focus.joinedAt', { time: hhmm(p.joined_at) })}</span>
                  </td>
                  {p.tasks.map((c) => (
                    <td key={c.task_id} className="px-3 py-2.5 whitespace-nowrap">
                      {c.status === 'final'
                        ? <span className="inline-flex items-center gap-1 font-bold text-ok" title={t('focus.testsOf', { n: c.passed, total: c.total })}>
                            <CheckCircle2 size={14} /> {c.score} {c.shared && <UsersRound size={13} className="text-ink-muted" aria-label={t('focus.byGroup')} />}
                          </span>
                        : c.status === 'draft' ? <span className="text-ink-soft inline-flex items-center gap-1"><CircleDashed size={13} /> {t('focus.inProgress')}</span>
                        : <span className="text-ink-faint">—</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-[12px] text-ink-muted inline-flex items-center gap-1.5"><UsersRound size={13} /> {t('focus.groupLegend')}</p>
    </section>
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
