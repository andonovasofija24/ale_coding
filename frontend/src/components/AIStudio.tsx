import { ReactNode, useEffect, useState } from 'react'
import { Check, ChevronRight, Eye, FlaskConical, Languages, Loader2, PenLine, Plus, Sparkles, Trash2, Wand2 } from 'lucide-react'
import { adminApi } from '../services/api'
import { useLanguage } from '../i18n/LanguageContext'
import { langClass, langInfo, LANG_ORDER } from '../lib/languages'
import AIKeyChoice from './AIKeyChoice'
import { Problem, ProblemPanel, useProblems } from './Problem'
import { dialogOpen, isTyping } from '../lib/keys'

export interface TaskDraft {
  title: string; description: string; starter_code: string; model_solution: string
  style: string
  translation: { lang: 'mk' | 'en'; title: string; description: string } | null
}

type Step = 1 | 2 | 3
type Style = 'program' | 'function'

interface Props {
  language: string
  onLanguage: (l: string) => void
  subjectLanguages: string[]          // the chosen subject's languages, offered first
  isInstalled: (l: string) => boolean
  subjectId: string
  week: number | ''
  contentLang: 'mk' | 'en'
  hasContent: boolean                 // the form already has a description / code (generating replaces it)
  hasSolution: boolean
  onDraft: (d: TaskDraft) => void
  tests: number
  checkedTests: number
  suggesting: boolean
  onSuggest: (instructions: string, count: number, style: string) => void
  testItems: { key: string; n: number; label: string; hidden: boolean }[]   // the task's tests, for step 2's list
  onEditTest: (n: number) => void
  onDeleteTest: (n: number) => void
  onAddTest: () => void
  vizNote: string
  onVizNote: (v: string) => void
  vizStatus?: ReactNode               // a published task: how many visualizations are ready
  diagram: boolean
  initialStep?: 1 | 2 | 3            // e.g. back on the edit page to go on visualizing
  finish?: ReactNode                  // the phases and draft / publish, under every step
  problem: Problem | null             // the form's last problem (any step): told here, as a panel
  onProblemClose: () => void
  onProblem: (p: Problem) => void
}

const IDEAS: Record<'mk' | 'en', string[]> = {
  mk: [
    'Прочитај n цели броеви и испечати колку од нив се парни. Само со for јамка.',
    'Функција што проверува дали даден стринг е палиндром, без да ги брои празните места.',
    'Матрица m×n: испечати го збирот на секоја колона. Влезот е димензиите, па елементите.',
    'Рекурзивна функција за n-тиот Фибоначиев број, и објасни зошто е бавна за големи n.',
  ],
  en: [
    'Read n integers and print how many of them are even. Use only a for loop.',
    'A function that checks whether a string is a palindrome, ignoring spaces.',
    'An m×n matrix: print the sum of each column. Input: the sizes, then the elements.',
    'A recursive function for the n-th Fibonacci number; explain why it is slow for large n.',
  ],
}
const TEST_IDEAS: Record<'mk' | 'en', string[]> = {
  mk: ['граничен случај: n = 0', 'негативни броеви', 'најголеми дозволени вредности', 'сите елементи еднакви'],
  en: ['edge case: n = 0', 'negative numbers', 'the largest allowed values', 'all elements equal'],
}
const VIZ_IDEAS: Record<'mk' | 'en', string[]> = {
  mk: ['Следи ја променливата што го чува резултатот', 'Покажи го условот на јамката во секоја итерација',
    'Нагласи ги индексите i и j над низата', 'Објасни зошто јамката завршува'],
  en: ['Follow the variable that holds the result', "Show the loop's condition in every iteration",
    'Mark the indexes i and j over the array', 'Explain why the loop stops'],
}

/** The teacher's AI studio on top of the task form, in three steps:
 *  1. short instructions → the AI writes the title, description, starter code and model solution (and the translation);
 *  2. tests — added by hand, or suggested by the AI following the teacher's wishes (each one run on the solution);
 *  3. the visualization — what it should show and stress; made by itself when the task is published.
 *  Nothing here counts in anyone's daily AI allowance; the key is the teacher's choice (their own or the platform's). */
export default function AIStudio(p: Props) {
  const { t, lang } = useLanguage()
  const [step, setStep] = useState<Step>(p.initialStep ?? (p.hasSolution ? 2 : 1))
  // ← / → move between the three steps (not while typing in a field or the code editor, nor under a dialog)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || isTyping(e) || dialogOpen() || e.altKey || e.ctrlKey || e.metaKey) return
      if (e.key === 'ArrowRight') { e.preventDefault(); setStep((s) => (s < 3 ? ((s + 1) as Step) : s)) }
      if (e.key === 'ArrowLeft') { e.preventDefault(); setStep((s) => (s > 1 ? ((s - 1) as Step) : s)) }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const [instructions, setInstructions] = useState('')
  const [level, setLevel] = useState<'easy' | 'medium' | 'hard'>('medium')
  const info = langInfo(p.language)
  const styleFixed = !!info.tables || !!info.web || !!info.diagram
  const [style, setStyle] = useState<Style>(['c', 'bash'].includes(p.language) ? 'program' : 'function')
  useEffect(() => { setStyle(['c', 'bash'].includes(p.language) ? 'program' : 'function') }, [p.language])
  const [translate, setTranslate] = useState(true)
  const [busy, setBusy] = useState(false)
  const [phase, setPhase] = useState(0)
  const { describe } = useProblems()
  const [done, setDone] = useState<string | null>(null)
  const [testWish, setTestWish] = useState('')
  const [count, setCount] = useState(5)
  const other = p.contentLang === 'mk' ? 'en' : 'mk'
  const ideas = IDEAS[lang as 'mk' | 'en'] ?? IDEAS.en

  // while the AI writes: the stages, one after another
  useEffect(() => {
    if (!busy) return
    setPhase(0)
    const id = setInterval(() => setPhase((n) => Math.min(n + 1, 3)), 2600)
    return () => clearInterval(id)
  }, [busy])

  const write = async () => {
    if (p.hasContent && !confirm(t('studio.overwrite'))) return
    setBusy(true); p.onProblemClose(); setDone(null)
    try {
      const d = await adminApi.aiDraft({
        instructions, language: p.language, level, style: styleFixed ? '' : style,
        subject_id: p.subjectId || null, week: p.week === '' ? null : p.week, lang: p.contentLang, translate,
      })
      p.onDraft(d)
      setDone(d.title)
    } catch (e: any) {
      p.onProblem(describe(e, 'write', write))
    } finally { setBusy(false) }
  }
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  const steps: { n: Step; title: string; sub: string; ok: boolean; icon: ReactNode }[] = [
    { n: 1, title: t('studio.s1'), sub: p.hasSolution ? t('studio.s1Done') : t('studio.s1Sub'), ok: p.hasSolution, icon: <PenLine size={16} /> },
    { n: 2, title: t('studio.s2'), sub: p.tests ? t('studio.s2Done', { n: p.tests }) : t('studio.s2Sub'), ok: p.tests > 0, icon: <FlaskConical size={16} /> },
    { n: 3, title: t('studio.s3'), sub: p.vizNote ? t('studio.s3Done') : t('studio.s3Sub'), ok: !!p.vizNote, icon: <Eye size={16} /> },
  ]
  const langs = [...new Set([...p.subjectLanguages, p.language])]

  return (
    <section aria-labelledby="studio-title" data-tour="ai-studio" className="mt-6 rounded-2xl border-2 border-ink bg-surface shadow-[5px_5px_0_rgba(26,34,51,.9)] overflow-hidden">
      {/* header: a blueprint band — the studio "draws" the task */}
      <div className="relative bg-cobalt text-white px-5 sm:px-6 pt-5 pb-4">
        <div aria-hidden className="absolute inset-0 opacity-[.14]"
          style={{ backgroundImage: 'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)', backgroundSize: '22px 22px' }} />
        <div className="relative flex flex-wrap items-start gap-3">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-marker text-ink border-2 border-ink shadow-[2px_2px_0_#1A2233]"><Sparkles size={20} /></span>
          <div className="min-w-0 flex-1">
            <h2 id="studio-title" className="text-xl font-extrabold tracking-tight">{t('studio.title')}</h2>
            <p className="text-[13px] text-white/80 max-w-xl">{t('studio.lead')}</p>
          </div>
        </div>
        {/* the three steps */}
        <ol data-tour="studio-steps" className="relative mt-4 grid sm:grid-cols-3 gap-2">
          {steps.map((s) => (
            <li key={s.n}>
              <button type="button" onClick={() => setStep(s.n)} aria-current={step === s.n ? 'step' : undefined}
                className={`w-full text-left rounded-xl px-3 py-2.5 border-2 flex items-center gap-3 transition-colors ${
                  step === s.n ? 'bg-white text-ink border-ink' : 'bg-white/10 border-white/25 hover:bg-white/20'}`}>
                <span className={`shrink-0 h-8 w-8 rounded-full inline-flex items-center justify-center font-extrabold text-sm border-2 ${
                  s.ok ? 'bg-ok border-ok text-white' : step === s.n ? 'bg-marker border-ink text-ink' : 'border-white/60'}`}>
                  {s.ok ? <Check size={15} strokeWidth={3} /> : s.n}
                </span>
                <span className="min-w-0">
                  <span className="block text-[14px] font-bold leading-tight">{s.title}</span>
                  <span className={`block text-[11.5px] truncate ${step === s.n ? 'text-ink-muted' : 'text-white/70'}`}>{s.sub}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>

      <div className="p-5 sm:p-6">
        {step === 1 && (
          <div className="grid lg:grid-cols-[minmax(0,1fr)_17rem] gap-6">
            <div>
              <label htmlFor="studio-instr" className="field-label">{t('studio.instrLabel')}</label>
              <textarea id="studio-instr" value={instructions} onChange={(e) => setInstructions(e.target.value)} maxLength={4000}
                className="input min-h-[7.5rem] text-[14.5px] leading-relaxed" placeholder={t('studio.instrPh')} />
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-[12px] text-ink-muted mr-1">{t('studio.ideas')}</span>
                {ideas.map((x) => (
                  <button key={x} type="button" onClick={() => setInstructions(x)}
                    className="text-[12px] rounded-full border border-line bg-paper px-2.5 py-1 hover:border-ink text-left max-w-[22rem] truncate" title={x}>
                    {x}
                  </button>
                ))}
              </div>

              <div className="mt-5">
                <p className="field-label">{t('form.language')}</p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {langs.map((l) => (
                    <button key={l} type="button" onClick={() => p.onLanguage(l)} aria-pressed={p.language === l} disabled={!p.isInstalled(l)}
                      className={`${langClass(l)} h-8 px-3 rounded-lg border-2 text-[13px] font-bold inline-flex items-center gap-1.5 disabled:opacity-40 ${
                        p.language === l ? 'bg-marker border-ink text-ink' : 'bg-surface border-line text-ink-soft hover:border-ink-faint'}`}>
                      <span className="h-2 w-2 rounded-full bg-marker border border-black/20" /> {langInfo(l).label}
                    </button>
                  ))}
                  <select aria-label={t('studio.otherLang')} className="input h-8 w-auto text-[13px]" value=""
                    onChange={(e) => e.target.value && p.onLanguage(e.target.value)}>
                    <option value="">{t('studio.otherLang')}</option>
                    {LANG_ORDER.filter((l) => !langs.includes(l)).map((l) => (
                      <option key={l} value={l} disabled={!p.isInstalled(l)}>{langInfo(l).label}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <fieldset>
                <legend className="field-label">{t('studio.level')}</legend>
                <div className="grid grid-cols-3 rounded-lg border-2 border-line overflow-hidden">
                  {(['easy', 'medium', 'hard'] as const).map((l) => (
                    <button key={l} type="button" aria-pressed={level === l} onClick={() => setLevel(l)}
                      className={`h-9 text-[13px] font-semibold ${level === l ? 'bg-ink text-white' : 'bg-surface text-ink-soft hover:bg-paper'}`}>
                      {t(`subj.level.${l}` as any)}
                    </button>
                  ))}
                </div>
              </fieldset>
              {!styleFixed && (
                <fieldset>
                  <legend className="field-label">{t('studio.style')}</legend>
                  <div className="space-y-1.5">
                    {(['program', 'function'] as Style[]).map((s) => (
                      <label key={s} className={`flex items-start gap-2 rounded-lg border-2 px-2.5 py-2 cursor-pointer text-[12.5px] ${style === s ? 'border-ink bg-paper' : 'border-line'}`}>
                        <input type="radio" name="studio-style" className="mt-0.5 accent-[#1A2233]" checked={style === s} onChange={() => setStyle(s)} />
                        <span><b className="block text-[13px]">{t(`studio.style.${s}` as any)}</b>{t(`studio.style.${s}Hint` as any)}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              <p className="text-[12px] text-ink-muted leading-snug">
                {p.subjectId ? (p.week ? t('studio.planWeek', { n: p.week }) : t('studio.planNow')) : t('studio.noSubject')}
              </p>
              <label className="flex items-center gap-2 text-[12.5px] cursor-pointer">
                <input type="checkbox" className="accent-[#1A2233]" checked={translate} onChange={(e) => setTranslate(e.target.checked)} />
                <Languages size={14} /> {t('studio.translate', { lang: other === 'en' ? 'English' : 'македонски' })}
              </label>
            </div>

            <div className="lg:col-span-2 flex flex-wrap items-center gap-3 border-t-2 border-dashed border-line pt-4">
              <button type="button" className="btn-primary btn-lg" onClick={write} disabled={busy || instructions.trim().length < 3}>
                {busy ? <Loader2 size={17} className="animate-spin" /> : <Wand2 size={17} />}
                {busy ? t(`studio.phase${phase}` as any) : t('studio.write')}
              </button>
              {busy && (
                <span className="flex gap-1" aria-hidden>
                  {[0, 1, 2, 3].map((i) => <span key={i} className={`h-1.5 w-6 rounded-full ${i <= phase ? 'bg-cobalt' : 'bg-line'}`} />)}
                </span>
              )}
              {done && !busy && (
                <div role="status" className="flex flex-wrap items-center gap-2 rounded-lg bg-ok/10 border border-ok/40 px-3 py-2 text-[13px]">
                  <Check size={15} className="text-ok" /> {t('studio.done', { title: done })}
                  <button type="button" className="font-semibold text-cobalt hover:underline" onClick={() => jump('sec-details')}>{t('studio.check')}</button>
                  <button type="button" className="btn-secondary btn-sm" onClick={() => setStep(2)}>{t('studio.next')} <ChevronRight size={14} /></button>
                </div>
              )}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="grid lg:grid-cols-[minmax(0,1fr)_17rem] gap-6">
            <div>
              <p className="text-[13.5px] text-ink-soft">{t('studio.testsLead')}</p>
              <label htmlFor="studio-tests" className="field-label mt-4">{t('studio.testsWish')} <span className="text-bad">*</span></label>
              <textarea id="studio-tests" className="input min-h-[4.5rem]" value={testWish} onChange={(e) => setTestWish(e.target.value)} maxLength={2000}
                placeholder={t('studio.testsPh')} aria-describedby="studio-tests-need" />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(TEST_IDEAS[lang as 'mk' | 'en'] ?? TEST_IDEAS.en).map((x) => (
                  <button key={x} type="button" onClick={() => setTestWish((w) => (w ? `${w}; ${x}` : x))}
                    className="text-[12px] rounded-full border border-line bg-paper px-2.5 py-1 hover:border-ink inline-flex items-center gap-1"><Plus size={11} /> {x}</button>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button type="button" className="btn-primary" disabled={p.suggesting || !p.hasContent || p.diagram || !testWish.trim()}
                  title={!testWish.trim() ? t('studio.testsNeedWish') : undefined}
                  onClick={() => p.onSuggest(testWish, count, styleFixed ? '' : style)}>
                  {p.suggesting ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />} {p.suggesting ? t('form.suggesting') : t('studio.suggest')}
                </button>
                <select aria-label={t('studio.count')} className="input h-10 w-auto" value={count} onChange={(e) => setCount(Number(e.target.value))}>
                  {[3, 5, 8, 10].map((n) => <option key={n} value={n}>{t('studio.countN', { n })}</option>)}
                </select>
                <span className="text-[12.5px] text-ink-muted">{t('studio.or')}</span>
                <button type="button" className="btn-secondary" onClick={() => { p.onAddTest(); jump('sec-tests') }}><Plus size={15} /> {t('studio.byHand')}</button>
              </div>
              {p.diagram && <p className="mt-2 text-[12.5px] text-ink-muted">{t('studio.diagramTests')}</p>}
              {!testWish.trim() && !p.diagram && <p id="studio-tests-need" className="mt-2 text-[12px] text-ink-muted">{t('studio.testsNeedWish')}</p>}
              {p.testItems.length > 0 && (
                <div className="mt-5">
                  <p className="field-label">{t('studio.testsList')}</p>
                  <ul className="rounded-xl border-2 border-line divide-y divide-line-soft">
                    {p.testItems.map((x) => (
                      <li key={x.key} className="px-3 py-2 flex items-center gap-2 text-[12.5px]">
                        <span className="font-bold w-16 shrink-0">{t('form.test', { n: x.n })}</span>
                        <code className="flex-1 min-w-0 truncate text-ink-soft">{x.label}</code>
                        {x.hidden && <span className="text-[11px] font-semibold rounded-full bg-line-soft px-2">{t('form.hidden')}</span>}
                        <button type="button" className="btn-ghost btn-sm" onClick={() => p.onEditTest(x.n)}><PenLine size={13} /> {t('studio.editTest')}</button>
                        <button type="button" className="btn-ghost btn-sm text-bad hover:bg-bad-soft" onClick={() => p.onDeleteTest(x.n)} aria-label={t('form.deleteTest')}><Trash2 size={13} /></button>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1.5 text-[11.5px] text-ink-muted">{t('studio.testsEditHint')}</p>
                </div>
              )}
            </div>
            <aside className="rounded-xl bg-paper border border-line-soft p-4 self-start">
              <p className="text-[32px] font-extrabold leading-none tabular-nums">{p.tests}</p>
              <p className="text-[12.5px] text-ink-muted mt-1">{t('studio.testsNow')}</p>
              {p.checkedTests > 0 && <p className="mt-2 text-[12.5px] text-ok font-semibold inline-flex items-center gap-1"><Check size={13} /> {t('studio.checked', { n: p.checkedTests })}</p>}
              <p className="mt-3 text-[12px] text-ink-muted leading-snug">{t('studio.testsHint')}</p>
              {p.tests > 0 && <button type="button" className="mt-3 btn-ghost btn-sm" onClick={() => jump('sec-tests')}>{t('studio.seeTests')}</button>}
            </aside>
          </div>
        )}

        {step === 3 && (
          <div className="grid lg:grid-cols-[minmax(0,1fr)_17rem] gap-6">
            <div>
              <p className="text-[13.5px] text-ink-soft">{t('studio.vizLead')}</p>
              <label htmlFor="studio-viz" className="field-label mt-4">{t('studio.vizLabel')} <span className="text-bad">*</span></label>
              <textarea id="studio-viz" className="input min-h-[5.5rem]" value={p.vizNote} maxLength={2000}
                onChange={(e) => p.onVizNote(e.target.value)} placeholder={t('studio.vizPh')} />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(VIZ_IDEAS[lang as 'mk' | 'en'] ?? VIZ_IDEAS.en).map((x) => (
                  <button key={x} type="button" onClick={() => p.onVizNote(p.vizNote ? `${p.vizNote}\n${x}` : x)}
                    className="text-[12px] rounded-full border border-line bg-paper px-2.5 py-1 hover:border-ink inline-flex items-center gap-1"><Plus size={11} /> {x}</button>
                ))}
              </div>
              <div className="mt-4">{p.vizStatus ?? <p className="text-[12.5px] text-ink-muted">{t('studio.vizSaveFirst')}</p>}</div>
            </div>
            <aside className="rounded-xl bg-paper border border-line-soft p-4 self-start text-[12.5px] text-ink-soft leading-relaxed">
              <p className="font-bold text-ink mb-1">{t('studio.vizWhatTitle')}</p>
              {t('studio.vizWhat')}
            </aside>
          </div>
        )}
      </div>

      {p.problem && (
        <div className="px-5 sm:px-6 pb-5"><ProblemPanel id="form-problem" problem={p.problem} onClose={p.onProblemClose} /></div>
      )}
      {p.finish}
      <div className="border-t-2 border-line bg-paper/60 px-5 sm:px-6 py-3">
        <AIKeyChoice compact />
      </div>
    </section>
  )
}
