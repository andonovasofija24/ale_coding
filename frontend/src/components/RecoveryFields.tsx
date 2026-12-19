import { KeyRound } from 'lucide-react'
import { useLanguage } from '../i18n/LanguageContext'
import { RECOVERY_QUESTIONS } from '../types'

/** The secret word for a forgotten password: the kind of word (a hobby, a pet, a book…) and the word itself. */
export default function RecoveryFields({ question, onQuestion, answer, onAnswer, idPrefix = 'rec' }: {
  question: string; onQuestion: (q: string) => void; answer: string; onAnswer: (a: string) => void; idPrefix?: string
}) {
  const { t } = useLanguage()
  return (
    <fieldset className="rounded-xl border-2 border-line bg-paper/60 p-4">
      <legend className="px-1 text-[13px] font-extrabold inline-flex items-center gap-1.5"><KeyRound size={14} /> {t('rec.title')} <span className="text-bad">*</span></legend>
      <p className="text-[12.5px] text-ink-muted">{t('rec.lead')}</p>
      <div className="mt-3 grid sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor={`${idPrefix}-q`} className="field-label">{t('rec.kind')}</label>
          <select id={`${idPrefix}-q`} className="input" value={question} onChange={(e) => onQuestion(e.target.value)}>
            <option value="">{t('rec.pick')}</option>
            {RECOVERY_QUESTIONS.map((q) => <option key={q} value={q}>{t(`rec.q.${q}` as any)}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor={`${idPrefix}-a`} className="field-label">{t('rec.word')}</label>
          <input id={`${idPrefix}-a`} className="input" value={answer} onChange={(e) => onAnswer(e.target.value)} maxLength={200}
            autoComplete="off" placeholder={question ? t(`rec.ph.${question}` as any) : ''} />
        </div>
      </div>
      <p className="mt-2 text-[12px] text-ink-muted">{t('rec.hint')}</p>
    </fieldset>
  )
}

export const recoveryOk = (q: string, a: string) => !!q && a.trim().replace(/\s+/g, ' ').length >= 3
