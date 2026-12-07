import { Link } from 'react-router-dom'
import { CalendarRange, ChevronRight } from 'lucide-react'
import { useLanguage } from '../i18n/LanguageContext'
import { SubjectSummary } from '../types'
import SubjectIcon from './SubjectIcon'
import SemesterBar from './SemesterBar'

/** This week in my subjects: each subject's current week of the plan and what is taught then (the tutor follows it).
 *  A teacher's subjects; a student's practised ones, or else those of their year of study. */
export default function ThisWeek({ subjects }: { subjects: SubjectSummary[] }) {
  const { t } = useLanguage()
  const planned = (s: SubjectSummary) => s.week != null && s.week >= 1 && s.week <= 12
  const list = subjects.filter(planned)
  return (
    <section aria-labelledby="week-title" className="card border-2 p-4 flex flex-col">
      <div className="flex items-center gap-2">
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-cobalt text-white"><CalendarRange size={15} /></span>
        <div>
          <h2 id="week-title" className="font-extrabold leading-tight">{t('week.title')}</h2>
          <p className="text-[12px] text-ink-muted">{t('week.sub')}</p>
        </div>
      </div>
      {list.length === 0 ? (
        <p className="mt-4 text-[13px] text-ink-muted leading-relaxed">{subjects.length ? t('week.noPlan') : t('week.none')}</p>
      ) : (
        <ul className="mt-3 divide-y divide-line-soft">
          {list.slice(0, 5).map((s) => (
            <li key={s.id}>
              <Link to={`/subjects/${s.id}`} className="group flex items-center gap-3 py-2.5">
                <SubjectIcon icon={s.icon} color={s.color} size={32} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13.5px] font-bold truncate group-hover:text-cobalt">{s.name}</span>
                  <span className="block text-[12px] text-ink-soft truncate">
                    <b className="tabular-nums">{t('plan.weekN', { n: s.week! })}</b>{s.week_title ? ` · ${s.week_title}` : ''}
                  </span>
                  <SemesterBar week={s.week} className="mt-1.5 max-w-[12rem]" />
                </span>
                <ChevronRight size={15} className="text-ink-faint group-hover:text-ink" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
