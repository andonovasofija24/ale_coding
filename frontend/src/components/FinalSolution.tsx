import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Award, BookmarkCheck, Check, CircleX, Clock3, GitCompareArrows, Loader2, PencilLine, Plus, Radio, Send, Sparkles, UsersRound, X } from 'lucide-react'
import { focusApi, solutionsApi } from '../services/api'
import { useLanguage } from '../i18n/LanguageContext'
import { Submission, Teammate } from '../types'
import Modal from './Modal'
import Markdown from './Markdown'

/** The student's way out of a task: "finish it another time" (the code is kept) or "confirm as my final solution"
 *  (scored at once; then the model solution can be seen and compared). Once final: the points, any time. */
export function FinishButtons({ taskId, code, sub, backTo, focusId }: {
  taskId: string; code: string; sub: Submission | null | undefined; backTo: string
  focusId?: string | null      // opened from a FocusLab session: handed in there, maybe for a group (teammates by e-mail)
}) {
  const { t, tError } = useLanguage()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [busy, setBusy] = useState<'' | 'draft' | 'final'>('')
  const [asking, setAsking] = useState(false)
  const [result, setResult] = useState(false)
  const [error, setError] = useState('')
  const [mates, setMates] = useState<Teammate[]>([])
  const matesOk = mates.every((m) => m.ok)

  const later = async () => {
    setBusy('draft'); setError('')
    try {
      const s = await solutionsApi.saveDraft(taskId, code)
      qc.setQueryData(['submission', taskId], s)
      navigate(backTo, { state: { savedForLater: true } })
    } catch (e: any) { setError(tError(e.response?.data?.detail, 'final.saveFailed')) } finally { setBusy('') }
  }
  const confirm = async () => {
    setBusy('final'); setError('')
    try {
      const s = await solutionsApi.confirm(taskId, code, focusId ? { session_id: focusId, teammates: mates.map((m) => m.email) } : undefined)
      qc.setQueryData(['submission', taskId], s)
      setAsking(false); setResult(true)
    } catch (e: any) {
      const d = e.response?.data?.detail
      if (d?.code === 'focus.teammates') {   // someone changed meanwhile: mark who
        setMates((ms) => ms.map((m) => d.teammates.find((x: Teammate) => x.email === m.email) ?? m))
        setError(t('team.fix'))
      } else setError(tError(d, 'final.confirmFailed'))
    } finally { setBusy('') }
  }

  if (sub?.status === 'final') {
    return (
      <>
        <button className="btn-secondary btn-sm" onClick={() => setResult(true)} data-tour="task-finish" title={t('final.seeResult')}>
          <Award size={14} /> <span className="tabular-nums font-extrabold">{fmt(sub.score)}</span><span className="text-ink-muted">/100</span>
        </button>
        {result && <ResultModal taskId={taskId} sub={sub} onClose={() => setResult(false)} />}
      </>
    )
  }
  return (
    <span className="flex items-center gap-1.5" data-tour="task-finish">
      <button className="btn-ghost btn-sm" onClick={later} disabled={!!busy} title={t('final.laterHint')}>
        {busy === 'draft' ? <Loader2 size={14} className="animate-spin" /> : <Clock3 size={14} />}
        <span className="hidden lg:inline">{t('final.later')}</span>
      </button>
      <button className="btn-primary btn-sm" onClick={() => { setError(''); setAsking(true) }} disabled={!!busy || !code.trim()}>
        <BookmarkCheck size={14} /> <span className="hidden sm:inline">{t('final.confirm')}</span>
      </button>
      {error && !asking && <span role="alert" className="hidden md:inline text-[12px] text-bad max-w-[14rem] truncate" title={error}>{error}</span>}
      {asking && (
        <Modal title={t('final.askTitle')} onClose={() => setAsking(false)}>
          <p className="mt-2 text-[13.5px] text-ink-soft">{t('final.askLead')}</p>
          <ul className="mt-3 space-y-1.5 text-[13px]">
            <li className="flex gap-2"><b className="w-12 shrink-0 tabular-nums text-right">60</b> {t('final.ruleTests')}</li>
            <li className="flex gap-2"><b className="w-12 shrink-0 tabular-nums text-right">30</b> {t('final.ruleSimilarity')}</li>
            <li className="flex gap-2"><b className="w-12 shrink-0 tabular-nums text-right">10</b> {t('final.ruleIndependence')}</li>
          </ul>
          <p className="mt-3 text-[12.5px] text-ink-muted">{t('final.askAfter')}</p>
          {focusId && <Teammates sessionId={focusId} taskId={taskId} mates={mates} onChange={setMates} />}
          {error && <p role="alert" className="mt-3 text-sm text-bad bg-bad-soft rounded-lg px-3 py-2">{error}</p>}
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button className="btn-ghost" onClick={() => setAsking(false)}>{t('final.notYet')}</button>
            <button className="btn-primary" onClick={confirm} disabled={busy === 'final' || !matesOk}>
              {busy === 'final' ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} {t('final.yes')}
            </button>
          </div>
        </Modal>
      )}
    </span>
  )
}

/** A group on one computer: the teammates' e-mails; each is checked at once (who it is, whether they can get it). */
function Teammates({ sessionId, taskId, mates, onChange }: {
  sessionId: string; taskId: string; mates: Teammate[]; onChange: (m: Teammate[]) => void
}) {
  const { t } = useLanguage()
  const [email, setEmail] = useState('')
  const [checking, setChecking] = useState(false)
  const add = async () => {
    const e = email.trim().toLowerCase()
    if (!e || mates.some((m) => m.email === e) || mates.length >= 5) return
    setChecking(true)
    try {
      const r = await focusApi.teammates(sessionId, [e], taskId)
      onChange([...mates, ...r.teammates]); setEmail('')
    } finally { setChecking(false) }
  }
  return (
    <div className="mt-4 rounded-xl border-2 border-line p-3.5">
      <p className="text-[13px] font-bold inline-flex items-center gap-1.5"><Radio size={13} className="text-bad" /> FocusLab · <UsersRound size={14} /> {t('team.title')}</p>
      <p className="mt-1 text-[12.5px] text-ink-muted">{t('team.lead')}</p>
      <div className="mt-2 flex gap-2">
        <label htmlFor="mate-email" className="sr-only">{t('team.email')}</label>
        <input id="mate-email" type="email" className="input h-9 flex-1" value={email} onChange={(e) => setEmail(e.target.value)}
          placeholder={t('team.placeholder')} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} disabled={mates.length >= 5} />
        <button type="button" className="btn-secondary btn-sm h-9" onClick={add} disabled={checking || !email.trim() || mates.length >= 5}>
          {checking ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} {t('team.add')}
        </button>
      </div>
      {mates.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {mates.map((m) => (
            <li key={m.email} className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] ${m.ok ? 'bg-ok-soft' : 'bg-bad-soft'}`}>
              {m.ok ? <Check size={14} className="text-ok shrink-0" /> : <CircleX size={14} className="text-bad shrink-0" />}
              <span className="min-w-0 flex-1">
                <span className="font-semibold">{m.name || m.email}</span>{m.name && <span className="text-ink-muted"> · {m.email}</span>}
                {!m.ok && <span className="block text-[12px] text-bad">{t(`team.why.${m.reason}` as any)}</span>}
              </span>
              <button type="button" className="p-1 text-ink-muted hover:text-ink" onClick={() => onChange(mates.filter((x) => x.email !== m.email))}
                aria-label={t('team.remove')}><X size={14} /></button>
            </li>
          ))}
        </ul>
      )}
      {mates.some((m) => m.ok) && <p className="mt-2 text-[12px] text-ink-soft">{t('team.same', { n: mates.filter((m) => m.ok).length })}</p>}
    </div>
  )
}

const fmt = (n: number | null | undefined) => (n == null ? '—' : Number.isInteger(n) ? String(n) : n.toFixed(1))

/** The points, how they were made up, the teacher's change (if any), and the model solution with the comparison. */
export function ResultModal({ taskId, sub, onClose }: { taskId: string; sub: Submission; onClose: () => void }) {
  const { t, tError } = useLanguage()
  const qc = useQueryClient()
  const [comparing, setComparing] = useState(false)
  const [error, setError] = useState('')
  const compare = async () => {
    setComparing(true); setError('')
    try { qc.setQueryData(['submission', taskId], await solutionsApi.compare(taskId)) }
    catch (e: any) { setError(tError(e.response?.data?.detail, 'final.compareFailed')) }
    finally { setComparing(false) }
  }
  const rows: [string, number | undefined, number, string][] = [
    ['tests', sub.parts.tests, 60, t('final.partTests', { passed: sub.passed, total: sub.total })],
    ['similarity', sub.parts.similarity, 30, t('final.partSimilarity', { p: Math.round(sub.similarity * 100) })],
    ['independence', sub.parts.independence, 10, sub.passed === 0 ? t('final.partIndependenceNone') : t('final.partIndependence', { n: sub.ai_uses })],
  ]
  return (
    <Modal title={t('final.resultTitle')} onClose={onClose} wide>
      <div className="mt-3 flex flex-wrap items-end gap-x-6 gap-y-3">
        <p className="leading-none">
          <span className="text-5xl font-extrabold tabular-nums">{fmt(sub.score)}</span>
          <span className="text-xl font-bold text-ink-muted"> / 100</span>
        </p>
        {sub.changed_by_teacher && (
          <p className="text-[13px] rounded-lg bg-marker-soft px-3 py-2 max-w-md">
            <PencilLine size={13} className="inline -mt-0.5 mr-1" />
            {t('final.byTeacher', { auto: fmt(sub.auto_score) })}
            {sub.score_note && <span className="block mt-1 text-ink-soft">„{sub.score_note}“</span>}
          </p>
        )}
      </div>
      <ul className="mt-4 space-y-2.5">
        {rows.map(([k, got, max, label]) => (
          <li key={k}>
            <div className="flex items-baseline gap-2 text-[13px]">
              <span className="font-semibold flex-1">{label}</span>
              <span className="tabular-nums font-bold">{fmt(got ?? 0)}</span><span className="text-ink-muted tabular-nums">/ {max}</span>
            </div>
            <div className="mt-1 h-2 rounded-full bg-paper border border-line-soft overflow-hidden">
              <div className="h-full bg-cobalt" style={{ width: `${Math.min(100, ((got ?? 0) / max) * 100)}%` }} />
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[12px] text-ink-muted">{t('final.tutorStillOpen')}</p>
      {!!sub.shared_with?.length && (
        <p role="status" className="mt-3 text-[13px] rounded-lg bg-ok-soft px-3 py-2 inline-flex items-start gap-2">
          <UsersRound size={15} className="text-ok shrink-0 mt-0.5" /> {t('team.sent', { names: sub.shared_with.map((m) => m.name).join(', ') })}
        </p>
      )}
      {!sub.shared_with?.length && (sub.group?.length ?? 0) > 1 && (
        <p className="mt-3 text-[13px] rounded-lg bg-paper border border-line-soft px-3 py-2 inline-flex items-start gap-2">
          <UsersRound size={15} className="shrink-0 mt-0.5" /> {sub.shared ? t('team.fromGroup', { names: sub.group!.join(', ') }) : t('team.withGroup', { names: sub.group!.join(', ') })}
        </p>
      )}

      <h3 className="mt-6 font-bold flex items-center gap-2"><Check size={16} className="text-ok" /> {t('final.model')}</h3>
      <div className="mt-2 grid md:grid-cols-2 gap-3">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold text-ink-muted mb-1">{t('final.yours')}</p>
          <pre className="code-block max-h-72 overflow-auto text-[12px]">{sub.code}</pre>
        </div>
        <div className="min-w-0">
          <p className="text-[12px] font-semibold text-ink-muted mb-1">{t('final.modelLabel')}</p>
          <pre className="code-block max-h-72 overflow-auto text-[12px]">{sub.model_solution ?? ''}</pre>
        </div>
      </div>
      <p className="mt-2 text-[12px] text-ink-muted">{t('final.vizHint')}</p>

      <div className="mt-4 rounded-xl border-2 border-line p-3.5">
        {sub.comparison ? (
          <div className="task-description text-[13.5px]"><Markdown>{sub.comparison}</Markdown></div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-[13px] text-ink-soft flex-1 min-w-[14rem]">{t('final.compareLead')}</p>
            <button className="btn-secondary btn-sm" onClick={compare} disabled={comparing}>
              {comparing ? <Loader2 size={14} className="animate-spin" /> : <GitCompareArrows size={14} />} {t('final.compare')}
            </button>
          </div>
        )}
        {error && <p role="alert" className="mt-2 text-[12.5px] text-bad">{error}</p>}
        {!sub.comparison && <p className="mt-2 text-[11.5px] text-ink-muted flex items-center gap-1"><Sparkles size={11} /> {t('final.compareCost')}</p>}
      </div>
    </Modal>
  )
}
