import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Radio, Users } from 'lucide-react'
import { focusApi } from '../services/api'
import { useLanguage } from '../i18n/LanguageContext'
import SubjectIcon from './SubjectIcon'
import { FocusSummary } from '../types'

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

/** FocusLab sessions going on now in my subjects: joined in one click (the session page). Nothing when there are none. */
export default function FocusActive({ staff = false }: { staff?: boolean }) {
  const { t } = useLanguage()
  const { data } = useQuery({ queryKey: ['focus-active'], queryFn: focusApi.active, refetchInterval: 30_000 })
  const list = data?.sessions ?? []
  if (!list.length) return null
  return (
    <section className="mt-8" aria-labelledby="focus-now">
      <h2 id="focus-now" className="text-xl font-extrabold tracking-tight inline-flex items-center gap-2">
        <span className="relative inline-flex w-2.5 h-2.5"><span className="absolute inset-0 rounded-full bg-bad animate-ping opacity-60" /><span className="relative w-2.5 h-2.5 rounded-full bg-bad" /></span>
        {t('focus.now')}
      </h2>
      <ul className="mt-3 grid md:grid-cols-2 gap-3">
        {list.map((s) => <li key={s.id}><FocusCard s={s} staff={staff} /></li>)}
      </ul>
    </section>
  )
}

export function FocusCard({ s, staff = false }: { s: FocusSummary; staff?: boolean }) {
  const { t } = useLanguage()
  return (
    <Link to={`/subjects/${s.subject_id}/focus/${s.id}`} className="group card-stamp p-4 flex gap-3 items-start hover:-translate-y-0.5 transition-transform">
      {s.subject ? <SubjectIcon icon={s.subject.icon} color={s.subject.color} size={42} /> : <span className="w-[42px] h-[42px] rounded-xl bg-marker-soft border-2 border-ink inline-flex items-center justify-center"><Radio size={18} /></span>}
      <div className="min-w-0 flex-1">
        <p className="text-[11.5px] font-bold text-ink-muted flex flex-wrap gap-x-1.5">
          <span className="text-bad inline-flex items-center gap-1"><Radio size={12} /> FocusLab</span>
          {s.subject && <span className="font-mono">· {s.subject.code}</span>}
          <span>· {t('focus.since', { time: hhmm(s.created_at) })}</span>
        </p>
        <h3 className="mt-0.5 font-extrabold text-[16px] leading-snug group-hover:text-cobalt">{s.title || t('focus.untitled')}</h3>
        <p className="mt-1 text-[12.5px] text-ink-muted flex flex-wrap gap-x-3">
          <span>{t('focus.tasksN', { n: s.tasks })}</span>
          <span className="inline-flex items-center gap-1"><Users size={12} /> {t('focus.peopleN', { n: s.participants })}</span>
          {s.teacher && <span>{s.teacher}</span>}
        </p>
      </div>
      <span className={`shrink-0 self-center ${s.joined || staff ? 'btn-secondary btn-sm' : 'btn-primary btn-sm'}`}>
        {staff ? t('focus.follow') : s.joined ? t('focus.continue') : t('focus.join')} <ArrowRight size={14} />
      </span>
    </Link>
  )
}
