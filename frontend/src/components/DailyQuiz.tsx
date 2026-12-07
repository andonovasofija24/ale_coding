import { useState } from 'react'
import { Check, Lightbulb, RotateCcw, Shuffle, X } from 'lucide-react'
import { useLanguage } from '../i18n/LanguageContext'
import { QUIZ, quizIndexFor } from '../lib/quiz'
import { langClass, langInfo } from '../lib/languages'

/** "What does this print?" — today's question: a few lines of code, three answers, and why. One more on request. */
export default function DailyQuiz() {
  const { t, lang } = useLanguage()
  const today = quizIndexFor()
  const [i, setI] = useState(today)
  const [picked, setPicked] = useState<number | null>(null)
  const q = QUIZ[i]
  const l = lang === 'en' ? 'en' : 'mk'
  const answered = picked !== null
  const right = picked === q.answer
  const next = () => { setI((n) => (n + 1) % QUIZ.length); setPicked(null) }

  return (
    <section aria-labelledby="quiz-title" className={`${langClass(q.lang)} card border-2 border-ink shadow-stamp overflow-hidden flex flex-col`}>
      <div className="flex items-center gap-2 px-4 pt-4">
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-marker border-2 border-ink"><Lightbulb size={15} /></span>
        <div className="min-w-0">
          <h2 id="quiz-title" className="font-extrabold leading-tight">{i === today ? t('quiz.title') : t('quiz.more')}</h2>
          <p className="text-[12px] text-ink-muted">{q.concept[l]} · <span className="font-semibold">{langInfo(q.lang).label}</span></p>
        </div>
        <button type="button" onClick={next} className="ml-auto btn-ghost btn-sm" title={t('quiz.another')}><Shuffle size={14} /> <span className="hidden sm:inline">{t('quiz.another')}</span></button>
      </div>

      <pre className="mx-4 mt-3 rounded-lg bg-ink text-[#E7ECF5] px-4 py-3 font-mono text-[13px] leading-relaxed overflow-x-auto"><code>{q.code}</code></pre>

      <p className="px-4 mt-3 text-[13px] font-semibold">{t('quiz.question')}</p>
      <div role="group" aria-label={t('quiz.question')} className="px-4 mt-2 grid grid-cols-3 gap-2">
        {q.options.map((o, k) => {
          const isAnswer = k === q.answer
          const state = !answered ? '' : isAnswer ? 'border-ok bg-ok text-white' : k === picked ? 'border-bad bg-bad-soft text-bad line-through' : 'opacity-50'
          return (
            <button key={k} type="button" disabled={answered} onClick={() => setPicked(k)}
              className={`h-11 rounded-lg border-2 font-mono text-[14px] font-bold transition-colors ${state || 'border-line bg-surface hover:border-ink hover:bg-marker-soft'}`}>
              {answered && isAnswer && <Check size={14} strokeWidth={3} className="inline -mt-0.5 mr-1" />}
              {answered && k === picked && !isAnswer && <X size={14} strokeWidth={3} className="inline -mt-0.5 mr-1" />}
              {o}
            </button>
          )
        })}
      </div>

      <div className="px-4 pb-4 pt-3 mt-auto">
        {answered ? (
          <div role="status" className={`rounded-lg border px-3 py-2.5 text-[13px] leading-relaxed ${right ? 'border-ok/40 bg-ok/10' : 'border-line bg-paper'}`}>
            <p className="font-bold mb-0.5">{right ? t('quiz.right') : t('quiz.wrong', { answer: q.options[q.answer] })}</p>
            {q.why[l]}
            <button type="button" onClick={next} className="mt-2 flex items-center gap-1 text-[12.5px] font-semibold text-cobalt hover:underline"><RotateCcw size={12} /> {t('quiz.next')}</button>
          </div>
        ) : <p className="text-[12px] text-ink-muted">{t('quiz.hint')}</p>}
      </div>
    </section>
  )
}
