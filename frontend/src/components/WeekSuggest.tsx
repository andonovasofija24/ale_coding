import { useEffect, useRef, useState } from 'react'
import { Wand2 } from 'lucide-react'
import { adminApi } from '../services/api'
import { useLanguage } from '../i18n/LanguageContext'

/** The week of the plan a task belongs to, worked out on the server without AI: the last week among those where the
 *  terms of its text and of its model solution are taught. */
export interface WeekTerm { term: string; week: number }
export interface WeekSuggestion { week: number | null; title: string; terms: WeekTerm[] }

/** "низи (н. 2), хеш (н. 8)": what the suggestion rests on. */
export function termsText(s: WeekSuggestion | undefined, short: (n: number) => string): string {
  return (s?.terms ?? []).map((x) => `${x.term} (${short(x.week)})`).join(', ')
}

/**
 * Task form: the suggestion follows the task's text and model solution (after a short pause in typing) and fills the
 * week field by itself, until the teacher picks a week themselves; then it is only shown beside it, one click away.
 */
export function useWeekGuess({ subjectId, title, description, solution, language, week, setWeek, picked }: {
  subjectId: string; title: string; description: string; solution: string; language: string
  week: number | ''; setWeek: (w: number) => void; picked: boolean
}) {
  const [s, setS] = useState<WeekSuggestion | null>(null)
  const seq = useRef(0)
  useEffect(() => {
    if (!subjectId || !(title.trim() || description.trim() || solution.trim())) { setS(null); return }
    const n = ++seq.current
    const timer = setTimeout(() => {
      adminApi.suggestWeeks(subjectId, [{ title, description, model_solution: solution, language }])
        .then((r) => {
          if (n !== seq.current) return
          const x = r.suggestions[0] ?? null
          setS(x)
          if (x?.week && !picked && x.week !== week) setWeek(x.week)
        })
        .catch(() => { if (n === seq.current) setS(null) })   // no plan: the field stays as it is
    }, 600)
    return () => clearTimeout(timer)
  }, [subjectId, title, description, solution, language, picked]) // eslint-disable-line react-hooks/exhaustive-deps
  return s
}

/** Under the week field: where the week came from, and the suggestion when the teacher chose another week. */
export function WeekHint({ s, week, picked, onUse }: { s: WeekSuggestion | null; week: number | ''; picked: boolean; onUse: (w: number) => void }) {
  const { t } = useLanguage()
  if (!s?.week) return <p className="field-hint">{t('bank.weekHint')}</p>
  const why = termsText(s, (n) => t('weekGuess.short', { n }))
  if (s.week === week) {
    return (
      <p className="field-hint">
        <Wand2 size={12} className="inline -mt-0.5 mr-1 text-cobalt" aria-hidden />
        {picked ? t('weekGuess.agrees') : t('weekGuess.auto')} {why && <span className="text-ink-muted">{t('weekGuess.because', { terms: why })}</span>}
      </p>
    )
  }
  return (
    <p className="field-hint">
      <button type="button" className="font-semibold text-cobalt hover:underline" onClick={() => onUse(s.week!)} title={why}>
        <Wand2 size={12} className="inline -mt-0.5 mr-1" aria-hidden />{t('weekGuess.useSuggested', { n: s.week })}
      </button>
      {why && <span className="block text-ink-muted">{t('weekGuess.because', { terms: why })}</span>}
    </p>
  )
}

/** Import: one task's week, filled in from the suggestion; the select changes it. */
export function WeekPick({ value, onChange, suggestion, label }: {
  value: number | ''; onChange: (w: number | '') => void; suggestion?: WeekSuggestion; label: string
}) {
  const { t } = useLanguage()
  const sw = suggestion?.week ?? null
  const why = termsText(suggestion, (n) => t('weekGuess.short', { n }))
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <select className="input h-8 py-0 text-[13px] w-36" aria-label={label} value={value}
        onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}>
        <option value="">{t('subj.anyWeek')}</option>
        {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{t('plan.weekN', { n })}</option>)}
      </select>
      {sw != null && (value === sw ? (
        <span className="text-[12px] text-ink-muted"><Wand2 size={12} className="inline -mt-0.5 mr-1 text-cobalt" aria-hidden />{t('weekGuess.auto')} {why && t('weekGuess.because', { terms: why })}</span>
      ) : (
        <button type="button" onClick={() => onChange(sw)} title={why} className="text-[12px] font-semibold text-cobalt hover:underline">
          <Wand2 size={12} className="inline -mt-0.5 mr-1" aria-hidden />{t('weekGuess.useSuggested', { n: sw })}
        </button>
      ))}
    </span>
  )
}
