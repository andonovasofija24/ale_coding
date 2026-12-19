import { AlertTriangle, ExternalLink } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { subjectsApi } from '../services/api'
import { useLanguage } from '../i18n/LanguageContext'
import { DuplicateTask, SubjectSummary } from '../types'
import { OriginDate } from './TaskOrigin'

/** The tasks already in the bank with the same title or text. A duplicate is not added: for each one the teacher
 *  either ticks "delete it and put the new one in its place" (when they may delete it) or changes the new task. */
export default function DuplicateWarning({ dups, replace, onToggle, compact = false, id }: {
  dups: DuplicateTask[]
  replace: Set<string>
  onToggle: (id: string) => void
  compact?: boolean      // inside an import row
  id?: string
}) {
  const { t } = useLanguage()
  const { data: subj } = useQuery<{ subjects: SubjectSummary[] }>({ queryKey: ['subjects'], queryFn: subjectsApi.list })
  if (!dups.length) return null
  const all = dups.every((d) => replace.has(d.id))
  return (
    <div id={id} role="status" className={`rounded-xl border-2 ${all ? 'border-marker bg-marker-soft/40' : 'border-bad/50 bg-bad-soft/40'} ${compact ? 'px-3 py-2.5' : 'px-4 py-3.5'}`}>
      {!compact && (
        <>
          <p className="flex items-center gap-2 font-bold text-[14px] text-ink">
            <AlertTriangle size={16} className={all ? 'text-marker-deep' : 'text-bad'} aria-hidden />
            {t('dup.title', { n: dups.length })}
          </p>
          <p className="mt-1 text-[12.5px] text-ink-soft">{all ? t('dup.willReplace') : t('dup.lead')}</p>
        </>
      )}
      <ul className={`${compact ? '' : 'mt-2.5'} space-y-2`}>
        {dups.map((d) => {
          const s = subj?.subjects.find((x) => x.id === d.subject_id)
          return (
            <li key={d.id} className="rounded-lg bg-surface border border-line px-3 py-2">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <a href={`/admin/tasks/${d.id}/edit`} target="_blank" rel="noreferrer"
                  className="font-semibold text-[13.5px] hover:text-cobalt inline-flex items-center gap-1 min-w-0">
                  <span className="truncate">{d.title}</span> <ExternalLink size={12} className="shrink-0 text-ink-faint" aria-hidden />
                </a>
                <span className="text-[11px] font-bold rounded-full px-2 py-0.5 bg-bad-soft text-bad">{t(`dup.reason.${d.reason}` as any)}</span>
              </div>
              <p className="mt-0.5 text-[12px] text-ink-muted">
                {s ? <><span className="font-mono">{s.code}</span>{d.week ? ` · ${t('bank.week')} ${d.week}` : ''} · </> : null}
                <OriginDate origin={d.origin} createdAt={d.created_at} />
              </p>
              {d.can_delete ? (
                <label className="mt-1.5 flex items-start gap-2 text-[12.5px] font-semibold cursor-pointer">
                  <input type="checkbox" className="mt-0.5 w-4 h-4 accent-bad shrink-0" checked={replace.has(d.id)} onChange={() => onToggle(d.id)} />
                  <span>{t('dup.replace')}<span className="block font-normal text-ink-muted">{t('dup.replaceHint')}</span></span>
                </label>
              ) : (
                <p className="mt-1.5 text-[12px] text-ink-muted">{t('dup.notYours')}</p>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
