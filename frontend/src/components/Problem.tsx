import { ReactNode, useCallback } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle, CloudOff, Copy, FileWarning, KeyRound, Lock, RotateCcw, ServerCrash, Sparkles, Timer, Type, X,
} from 'lucide-react'
import { useLanguage } from '../i18n/LanguageContext'
import { useAuth } from '../contexts/AuthContext'

/**
 * Every problem while making a task (in the AI studio or the form) is told the same way as the locked-task panel:
 * an icon, what happened, why / what to do, and the buttons that fix it — never only red words at the top.
 */
export type ProblemKind =
  | 'title' | 'empty' | 'duplicate' | 'locked' | 'missing'
  | 'aiKey' | 'aiLimit' | 'aiFailed' | 'viz' | 'runner'
  | 'network' | 'invalid' | 'tooLarge' | 'notFound' | 'save'

export type ProblemAction = { label: string; onClick?: () => void; to?: string; icon?: ReactNode; primary?: boolean }

export interface Problem {
  kind: ProblemKind
  title: string
  text: string
  hint?: string
  items?: string[]           // e.g. the fields that are not valid
  actions?: ProblemAction[]
}

/** What was being done when it went wrong: the words of the failure depend on it. */
export type ProblemContext = 'save' | 'viz' | 'suggest' | 'fill' | 'translate' | 'draw' | 'read' | 'write' | 'tests'

const ICONS: Record<ProblemKind, ReactNode> = {
  title: <Type size={22} />, empty: <FileWarning size={22} />, duplicate: <Copy size={22} />, locked: <Lock size={22} />,
  missing: <FileWarning size={22} />, aiKey: <KeyRound size={22} />, aiLimit: <Timer size={22} />,
  aiFailed: <Sparkles size={22} />, viz: <Sparkles size={22} />, runner: <ServerCrash size={22} />,
  network: <CloudOff size={22} />, invalid: <AlertTriangle size={22} />, tooLarge: <FileWarning size={22} />,
  notFound: <FileWarning size={22} />, save: <AlertTriangle size={22} />,
}
// the teacher can fix these right here (yellow); the others failed on the way (red)
const FIXABLE: ProblemKind[] = ['title', 'empty', 'duplicate', 'missing', 'invalid', 'tooLarge', 'aiLimit']

export function ProblemPanel({ problem, onClose, compact = false, id }: {
  problem: Problem; onClose?: () => void; compact?: boolean; id?: string
}) {
  const { t } = useLanguage()
  const fix = FIXABLE.includes(problem.kind)
  return (
    <div id={id} role="alert" aria-labelledby={`${id ?? 'pb'}-title`}
      className={`relative card-stamp ${compact ? 'p-4' : 'p-5 sm:p-6'} ${fix ? '' : 'border-bad'}`}>
      {onClose && (
        <button type="button" onClick={onClose} className="absolute top-3 right-3 p-1 rounded-md text-ink-muted hover:text-ink hover:bg-paper"
          aria-label={t('pb.close')} title={t('pb.close')}><X size={16} /></button>
      )}
      <div className="flex gap-4">
        <span className={`shrink-0 inline-flex ${compact ? 'w-10 h-10' : 'w-12 h-12'} rounded-xl border-2 border-ink items-center justify-center ${fix ? 'bg-marker-soft' : 'bg-bad-soft text-bad'}`}>
          {ICONS[problem.kind]}
        </span>
        <div className="min-w-0 pr-6">
          <h2 id={`${id ?? 'pb'}-title`} className={`${compact ? 'text-base' : 'text-lg'} font-extrabold leading-tight`}>{problem.title}</h2>
          <p className="mt-1.5 text-[14px] text-ink-soft">{problem.text}</p>
          {!!problem.items?.length && (
            <ul className="mt-2 text-[13px] text-ink-soft list-disc pl-5 space-y-0.5">
              {problem.items.map((x) => <li key={x}>{x}</li>)}
            </ul>
          )}
          {problem.hint && <p className="mt-1.5 text-[13px] text-ink-muted">{problem.hint}</p>}
          {!!problem.actions?.length && (
            <div className="mt-4 flex flex-wrap gap-2">
              {problem.actions.map((a, i) => {
                const cls = a.primary || i === 0 ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'
                return a.to
                  ? <Link key={a.label} to={a.to} className={cls}>{a.icon} {a.label}</Link>
                  : <button key={a.label} type="button" className={cls} onClick={a.onClick}>{a.icon} {a.label}</button>
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/** A short chip (in the sticky save bar) that points to the panel. */
export function ProblemChip({ problem, target }: { problem: Problem; target: string }) {
  return (
    <button type="button" role="alert"
      onClick={() => document.getElementById(target)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
      className={`hidden md:inline-flex items-center gap-1.5 max-w-[18rem] truncate rounded-full border-2 border-ink px-3 py-1 text-[12.5px] font-bold ${FIXABLE.includes(problem.kind) ? 'bg-marker-soft' : 'bg-bad-soft text-bad'}`}>
      <AlertTriangle size={13} className="shrink-0" /> <span className="truncate">{problem.title}</span>
    </button>
  )
}

/** Turns an error (from the server, the network, or a check here) into a Problem; retry = do it again. */
export function useProblems() {
  const { t, tError } = useLanguage()
  const { user } = useAuth()

  const simple = useCallback((kind: ProblemKind, extra: Partial<Problem> = {}): Problem => ({
    kind, title: t(`pb.${kind}.title` as any), text: t(`pb.${kind}.text` as any), ...extra,
  }), [t])

  const describe = useCallback((err: any, ctx: ProblemContext, retry?: () => void): Problem => {
    const again: ProblemAction[] = retry ? [{ label: t('pb.retry'), onClick: retry, icon: <RotateCcw size={14} /> }] : []
    const status: number | undefined = err?.response?.status
    const detail = err?.response?.data?.detail
    if (!err?.response) {
      // no answer at all: the network or the server is down
      if (err?.request || err?.code === 'ERR_NETWORK' || err?.message === 'Network Error') return simple('network', { actions: again })
      return simple('save', { text: t(`pb.ctx.${ctx}` as any), actions: again })
    }
    if (status === 503 && typeof detail === 'string' && detail.includes('AI provider')) {
      return simple('aiKey', {
        text: user?.role === 'admin' ? t('pb.aiKey.textAdmin') : t('pb.aiKey.text'),
        actions: [
          { label: t('pb.aiKey.own'), to: '/profile', icon: <KeyRound size={14} /> },
          ...(user?.role === 'admin' ? [{ label: t('pb.aiKey.platform'), to: '/admin/ai' }] : []),
        ],
      })
    }
    if (status === 503) return simple('runner', { actions: again })
    if (status === 429) return simple('aiLimit', { text: tError(detail, 'pb.aiLimit.text'), actions: [] })
    if (status === 413) return simple('tooLarge')
    if (status === 404) return simple('notFound', { actions: [{ label: t('lock.toBank'), to: '/admin/tasks' }] })
    if (status === 422 && Array.isArray(detail)) {
      const items = detail.map((d: any) => {
        const field = Array.isArray(d?.loc) ? d.loc.filter((x: any) => typeof x === 'string' && x !== 'body').join(' → ') : ''
        return field ? `${t(`pb.field.${field}` as any) === `pb.field.${field}` ? field : t(`pb.field.${field}` as any)}: ${d.msg}` : String(d?.msg ?? '')
      })
      return simple('invalid', { items })
    }
    if (status === 502 || (status && status >= 500)) {
      if (ctx === 'viz') return simple('viz', { actions: again })
      return simple('aiFailed', {
        title: t(`pb.fail.${ctx}` as any),
        text: typeof detail === 'string' && !detail.includes(' ') ? tError(detail, `pb.ctx.${ctx}` as any) : t(`pb.ctx.${ctx}` as any),
        hint: t('pb.aiFailed.hint'), actions: again,
      })
    }
    return simple('save', {
      title: t(`pb.fail.${ctx}` as any), text: tError(detail, `pb.ctx.${ctx}` as any), actions: again,
    })
  }, [simple, t, tError, user])

  return { describe, simple }
}
