import { History } from 'lucide-react'
import { useLanguage } from '../i18n/LanguageContext'
import { ReplacedTask, TaskOrigin as Origin } from '../types'

/** "Created 17.12.2026" / "Imported from Moodle 17.12.2026" / "Built in" — when and how a task came into the bank. */
export function OriginDate({ origin, createdAt }: { origin?: Origin; createdAt?: string | null }) {
  const { t, formatDate } = useLanguage()
  const o = origin ?? 'created'
  if (!createdAt) return <>{t(`origin.${o}Short` as any)}</>
  return <>{t(`origin.${o}` as any, { date: formatDate(createdAt) })}</>
}

/** The duplicates this task replaced: the first one was deleted and this one put in its place. */
export function ReplacedNote({ replaced, className = '' }: { replaced?: ReplacedTask[]; className?: string }) {
  const { t, formatDate } = useLanguage()
  if (!replaced?.length) return null
  return (
    <p className={`flex items-start gap-1.5 text-[12px] text-ink-muted ${className}`}>
      <History size={13} className="mt-[2px] shrink-0 text-marker-deep" aria-hidden />
      <span>
        {replaced.map((r, i) => (
          <span key={i} className="block">
            {t('origin.replaced', {
              title: r.title,
              how: t(`origin.${r.origin}Lower` as any),
              date: r.created_at ? formatDate(r.created_at) : '—',
              when: r.replaced_at ? formatDate(r.replaced_at) : '—',
            })}
          </span>
        ))}
      </span>
    </p>
  )
}
