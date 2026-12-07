import { Link } from 'react-router-dom'
import { KeyRound, Sparkles, Hourglass } from 'lucide-react'
import { useLanguage } from '../i18n/LanguageContext'
import type { AIUsage } from '../types'

/** The AI tutor works on the platform's key up to a daily allowance per student; then the student waits, or uses their
 *  own key (never limited). A slim line under the task's top bar — a clear stop when it is used up. */
export default function UsageBar({ usage }: { usage: AIUsage }) {
  const { t, lang } = useLanguage()
  if (usage.own_key) {
    return (
      <div className="bg-surface border-b border-line px-3 sm:px-4 py-1.5 flex items-center gap-2 text-[12.5px] text-ink-soft shrink-0">
        <KeyRound size={14} className="text-ok shrink-0" /> {t('usage.ownKey')}
      </div>
    )
  }
  if (usage.limit == null || usage.left == null) return null
  if (usage.left === 0) {
    const at = usage.resets_at ? new Date(usage.resets_at).toLocaleTimeString(lang === 'mk' ? 'mk-MK' : 'en-GB', { hour: '2-digit', minute: '2-digit' }) : ''
    return (
      <div role="status" className="bg-marker-soft border-b border-marker/50 px-3 sm:px-4 py-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] shrink-0">
        <Hourglass size={15} className="text-marker-deep shrink-0" />
        <span className="font-semibold">{t('usage.outTitle', { n: usage.limit })}</span>
        <span className="text-ink-soft">{at ? t('usage.outWait', { at }) : t('usage.outWaitSoon')}</span>
        <Link to="/profile#ai-key" className="ml-auto btn-secondary btn-sm h-7"><KeyRound size={13} /> {t('usage.addKey')}</Link>
      </div>
    )
  }
  const pct = Math.round((100 * usage.used) / usage.limit)
  const low = usage.left <= Math.max(3, Math.round(usage.limit * 0.15))
  return (
    <div className="bg-surface border-b border-line px-3 sm:px-4 py-1.5 flex items-center gap-3 text-[12.5px] text-ink-soft shrink-0">
      <Sparkles size={14} className={low ? 'text-marker-deep shrink-0' : 'text-cobalt shrink-0'} />
      <span>{t('usage.left', { left: usage.left, limit: usage.limit })}</span>
      <span className="hidden sm:block w-32 h-1.5 rounded-full bg-line-soft overflow-hidden" aria-hidden>
        <span className={`block h-full rounded-full ${low ? 'bg-marker-deep' : 'bg-cobalt'}`} style={{ width: `${100 - pct}%` }} />
      </span>
      {low && <Link to="/profile#ai-key" className="ml-auto text-cobalt font-semibold hover:underline">{t('usage.addKeyShort')}</Link>}
    </div>
  )
}
