import { Link } from 'react-router-dom'
import { ArrowLeft, BookOpen, Lock } from 'lucide-react'
import { useLanguage } from '../i18n/LanguageContext'
import { SubjectSummary } from '../types'

/** A teacher opened (or tried to save) a task of a subject they don't teach: say plainly why it can't be changed,
 *  who can change it, and where to go instead. */
export default function NotYourTask({ title, subject }: { title: string; subject?: SubjectSummary | null }) {
  const { t } = useLanguage()
  return (
    <div className="mt-10 mx-auto max-w-xl card-stamp p-6 sm:p-7" role="alert" aria-labelledby="locked-title">
      <span className="inline-flex w-12 h-12 rounded-xl bg-marker-soft border-2 border-ink items-center justify-center"><Lock size={22} /></span>
      <h2 id="locked-title" className="mt-4 text-xl font-extrabold">{t('lock.title')}</h2>
      <p className="mt-2 text-[14px] text-ink-soft">
        {subject ? t('lock.lead', { title, code: subject.code, name: subject.name }) : t('lock.leadNoSubject', { title })}
      </p>
      <p className="mt-2 text-[13px] text-ink-muted">{t('lock.who')}</p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Link to="/admin/tasks" className="btn-primary btn-sm"><ArrowLeft size={14} /> {t('lock.toBank')}</Link>
        <Link to="/" className="btn-secondary btn-sm"><BookOpen size={14} /> {t('lock.mySubjects')}</Link>
      </div>
    </div>
  )
}
