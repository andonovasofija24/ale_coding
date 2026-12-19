import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Award, ChevronDown, Eye, Loader2, Lock, PencilLine, RotateCcw, Save, Sparkles, Users } from 'lucide-react'
import AppHeader from '../components/AppHeader'
import LangChip from '../components/LangChip'
import EmptyState from '../components/EmptyState'
import { solutionsApi } from '../services/api'
import { useLanguage } from '../i18n/LanguageContext'
import { SolutionRow, SolutionsView } from '../types'
import { langClass } from '../lib/languages'

const fmt = (n: number | null | undefined) => (n == null ? '—' : Number.isInteger(n) ? String(n) : n.toFixed(1))

/** A teacher of the subject: every student's solution of one task — the points (automatic, or changed by the teacher),
 *  the tests passed, how close it is to the model solution, how much the AI tutor helped, whether the visualizations
 *  were opened — and the code next to the model solution. The teacher may change the points, with a note. */
export default function SolutionsPage() {
  const { subjectId, taskId } = useParams<{ subjectId: string; taskId: string }>()
  const { t, tError } = useLanguage()
  const { data, isLoading, error } = useQuery<SolutionsView>({ queryKey: ['solutions', taskId], queryFn: () => solutionsApi.forTask(taskId!), retry: 0 })
  const [open, setOpen] = useState<string | null>(null)
  const back = `/subjects/${subjectId}`

  if (isLoading) return <Page back={back}><div className="flex justify-center py-20 text-ink-muted"><Loader2 className="animate-spin" /></div></Page>
  if (error || !data) {
    const detail = (error as any)?.response?.data?.detail
    return (
      <Page back={back}>
        <div className="mt-6 card px-6 py-10 text-center max-w-xl mx-auto">
          <Lock size={26} className="mx-auto text-ink-muted" />
          <p className="mt-3 font-bold">{t('sol.noAccessTitle')}</p>
          <p className="mt-1 text-sm text-ink-muted">{detail === 'solutions.notYours' ? t('sol.notYoursHint') : tError(detail, 'sol.loadFailed')}</p>
        </div>
      </Page>
    )
  }
  const { task, rules, solutions, summary } = data
  return (
    <Page back={back}>
      <div className={`${langClass(task.language)} mt-3`}>
        <p className="text-[13px] text-ink-muted flex items-center gap-2">
          {task.subject && <><span className="font-mono text-ink">{task.subject.code}</span> {task.subject.name}</>}
          {task.week ? <span>· {t('bank.week')} {task.week}</span> : null}
        </p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight flex flex-wrap items-center gap-3">{task.title} <LangChip lang={task.language} /></h1>
        <p className="mt-1 text-ink-muted">{t('sol.lead')}</p>
      </div>

      <div className="mt-6 grid sm:grid-cols-4 gap-3">
        <Stat label={t('sol.sumFinal')} value={String(summary.final)} />
        <Stat label={t('sol.sumAverage')} value={summary.average == null ? '—' : fmt(summary.average)} />
        <Stat label={t('sol.sumDrafts')} value={String(summary.drafts)} />
        <Stat label={t('sol.sumWorking')} value={String(summary.working)} />
      </div>

      <details className="mt-4 card px-4 py-3 text-[13px]" data-tour="grading-rules">
        <summary className="cursor-pointer font-semibold flex items-center gap-2"><Award size={15} className="text-marker-deep" /> {t('sol.rulesTitle')}</summary>
        <ul className="mt-2 space-y-1 text-ink-soft">
          <li><b className="tabular-nums">{rules.tests}</b> — {t('final.ruleTests')}</li>
          <li><b className="tabular-nums">{rules.similarity}</b> — {t('final.ruleSimilarity')}</li>
          <li><b className="tabular-nums">{rules.independence}</b> — {t('final.ruleIndependence')}</li>
        </ul>
        <p className="mt-2 text-ink-muted">{t('sol.rulesNote')}</p>
      </details>

      <div className="mt-6">
        {solutions.length === 0 ? (
          <EmptyState icon={<Users size={24} />} tone="cobalt" title={t('sol.none')} text={t('sol.noneHint')} />
        ) : (
          <ul className="card divide-y divide-line-soft overflow-hidden">
            {solutions.map((x) => (
              <Row key={x.student.id} x={x} model={task.model_solution} open={open === x.student.id}
                onToggle={() => setOpen(open === x.student.id ? null : x.student.id)} taskId={task.id} />
            ))}
          </ul>
        )}
      </div>
    </Page>
  )
}

function Page({ back, children }: { back: string; children: React.ReactNode }) {
  const { t } = useLanguage()
  return (
    <div className="min-h-screen bg-paper">
      <AppHeader />
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
        <Link to={back} className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"><ArrowLeft size={15} /> {t('sol.back')}</Link>
        {children}
      </main>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card px-4 py-3">
      <p className="text-[12px] text-ink-muted">{label}</p>
      <p className="text-2xl font-extrabold tabular-nums">{value}</p>
    </div>
  )
}

const HELP_KEYS = ['plan', 'check', 'hint', 'explain', 'improve', 'alternatives'] as const

function Row({ x, model, open, onToggle, taskId }: { x: SolutionRow; model: string; open: boolean; onToggle: () => void; taskId: string }) {
  const { t, formatDate } = useLanguage()
  const final = x.status === 'final'
  const help = HELP_KEYS.filter((k) => x.help?.[k]).map((k) => t(`sol.help.${k}` as any, { n: x.help![k]! })).join(' · ')
  return (
    <li>
      <button className="w-full text-left px-4 sm:px-5 py-3.5 flex flex-wrap items-center gap-x-4 gap-y-2 hover:bg-paper/60" onClick={onToggle} aria-expanded={open}>
        <span className="min-w-[10rem] flex-1">
          <span className="block font-semibold">{x.student.name}</span>
          <span className="block text-[12px] text-ink-muted">{x.student.email}</span>
          {(x.group?.length ?? 0) > 1 && (
            <span className="mt-0.5 inline-flex items-center gap-1 text-[11.5px] font-semibold text-ink-soft" title={x.shared ? t('focus.byGroup') : undefined}>
              <Users size={12} /> {x.shared ? t('team.fromGroup', { names: x.group!.join(', ') }) : t('team.withGroup', { names: x.group!.join(', ') })}
            </span>
          )}
        </span>
        <span className={`text-[11.5px] font-bold rounded-full px-2 py-0.5 ${final ? 'bg-ok-soft text-ok' : x.status === 'draft' ? 'bg-marker-soft text-marker-deep' : 'bg-paper border border-line text-ink-muted'}`}>
          {t(`sol.status.${x.status}` as any)}
        </span>
        {final && (
          <>
            <span className="text-[12.5px] text-ink-soft tabular-nums">{t('sol.tests', { passed: x.passed ?? 0, total: x.total ?? 0 })}</span>
            <span className="text-[12.5px] text-ink-soft tabular-nums">{t('sol.similar', { p: Math.round((x.similarity ?? 0) * 100) })}</span>
          </>
        )}
        {x.status !== 'working' && (
          <span className="text-[12.5px] text-ink-soft tabular-nums inline-flex items-center gap-1"><Sparkles size={12} /> {t('sol.aiUses', { n: x.ai_uses ?? 0 })}</span>
        )}
        {x.status !== 'working' && (
          <span className={`text-[12.5px] inline-flex items-center gap-1 ${x.viz_views ? 'text-ink-soft' : 'text-ink-faint'}`}><Eye size={12} /> {x.viz_views ? t('sol.vizYes', { n: x.viz_views }) : t('sol.vizNo')}</span>
        )}
        {final && (
          <span className="ml-auto text-right">
            <span className="text-xl font-extrabold tabular-nums">{fmt(x.score)}</span><span className="text-ink-muted text-[13px]">/100</span>
            {x.changed_by_teacher && <span className="block text-[11px] text-marker-deep font-semibold">{t('sol.changed', { auto: fmt(x.auto_score) })}</span>}
          </span>
        )}
        <ChevronDown size={16} className={`shrink-0 text-ink-faint transition-transform ${open ? 'rotate-180' : ''} ${final ? '' : 'ml-auto'}`} />
      </button>
      {open && (
        <div className="px-4 sm:px-5 pb-5 space-y-4">
          <p className="text-[12.5px] text-ink-muted">
            {final && x.submitted_at ? t('sol.submittedAt', { date: formatDate(x.submitted_at) }) : x.updated_at ? t('sol.updatedAt', { date: formatDate(x.updated_at) }) : null}
            {help && <> · {t('sol.helpBy')}: {help}</>}
            {(x.steps_total ?? 0) > 0 && <> · {t('sol.steps', { done: x.steps_done ?? 0, total: x.steps_total ?? 0 })}</>}
          </p>
          {final && x.parts && (
            <p className="text-[12.5px] text-ink-soft">
              {t('sol.parts', { tests: fmt(x.parts.tests ?? 0), similarity: fmt(x.parts.similarity ?? 0), independence: fmt(x.parts.independence ?? 0) })}
            </p>
          )}
          <div className="grid md:grid-cols-2 gap-3">
            <div className="min-w-0">
              <p className="text-[12px] font-semibold text-ink-muted mb-1">{final ? t('sol.finalCode') : t('sol.currentCode')}</p>
              <pre className="code-block max-h-80 overflow-auto text-[12px]">{x.code || '—'}</pre>
            </div>
            <div className="min-w-0">
              <p className="text-[12px] font-semibold text-ink-muted mb-1">{t('final.modelLabel')}</p>
              <pre className="code-block max-h-80 overflow-auto text-[12px]">{model}</pre>
            </div>
          </div>
          {final && x.id && <ScoreForm x={x} taskId={taskId} />}
        </div>
      )}
    </li>
  )
}

/** The teacher changes the points (in halves, 0–100) with a note the student sees; or goes back to the automatic ones. */
function ScoreForm({ x, taskId }: { x: SolutionRow; taskId: string }) {
  const { t, tError } = useLanguage()
  const qc = useQueryClient()
  const [score, setScore] = useState(String(x.score ?? ''))
  const [note, setNote] = useState(x.score_note ?? '')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const save = async (value: number | null) => {
    setBusy(true); setMsg('')
    try {
      await solutionsApi.setScore(x.id!, value, value == null ? '' : note)
      await qc.invalidateQueries({ queryKey: ['solutions', taskId] })
      setMsg(t('sol.saved'))
      if (value == null) { setScore(String(x.auto_score ?? '')); setNote('') }
    } catch (e: any) { setMsg(tError(e.response?.data?.detail, 'sol.saveFailed')) } finally { setBusy(false) }
  }
  const n = Number(score.replace(',', '.'))
  const valid = score.trim() !== '' && !Number.isNaN(n) && n >= 0 && n <= 100
  return (
    <div className="rounded-xl border-2 border-ink bg-surface p-3.5" data-tour="grading-change">
      <p className="font-bold text-[13.5px] flex items-center gap-2"><PencilLine size={14} /> {t('sol.changeTitle')}</p>
      <div className="mt-2 flex flex-wrap items-end gap-3">
        <label className="text-[12px] font-semibold">{t('sol.points')}
          <input className="input mt-1 w-28 tabular-nums" inputMode="decimal" value={score} onChange={(e) => setScore(e.target.value)} aria-describedby="pts-hint" />
        </label>
        <label className="text-[12px] font-semibold flex-1 min-w-[14rem]">{t('sol.note')}
          <input className="input mt-1" value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} placeholder={t('sol.notePh')} />
        </label>
        <button className="btn-primary btn-sm" disabled={busy || !valid} onClick={() => save(n)}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} {t('sol.save')}
        </button>
        {x.changed_by_teacher && (
          <button className="btn-ghost btn-sm" disabled={busy} onClick={() => save(null)}><RotateCcw size={14} /> {t('sol.backToAuto', { auto: fmt(x.auto_score) })}</button>
        )}
      </div>
      <p id="pts-hint" className="mt-1.5 text-[11.5px] text-ink-muted">{t('sol.pointsHint')}</p>
      {msg && <p role="status" className="mt-1 text-[12px] font-semibold">{msg}</p>}
    </div>
  )
}
