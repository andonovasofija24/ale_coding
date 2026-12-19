import { Check, Users } from 'lucide-react'
import { useLanguage } from '../i18n/LanguageContext'

interface PickSubject { id: string; code: string; name: string; name_en?: string; semester: number | null; elective: boolean; color?: string }

/** A student's subjects: the ones they take part in (FocusLab sessions); a teacher's (`teacher`): the ones they teach.
 *  Shown first on the home page. Grouped by semester, electives last; a tap toggles one. */
export default function SubjectPicker({ subjects, value, onChange, year, teacher = false, learner = false }: {
  subjects: PickSubject[]; value: string[]; onChange: (ids: string[]) => void; year?: number | null; teacher?: boolean
  learner?: boolean   // not a FINKI student: the subjects they want to practise (no FocusLab)
}) {
  const { t, lang } = useLanguage()
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id])
  const groups = new Map<string, PickSubject[]>()
  for (const s of subjects) {
    const k = s.semester ? `s${s.semester}` : s.elective ? 'el' : 'other'
    groups.set(k, [...(groups.get(k) ?? []), s])
  }
  // the year of study first: its two semesters
  const keys = [...groups.keys()].sort((a, b) => {
    const rank = (k: string) => {
      if (k === 'el') return 100; if (k === 'other') return 101
      const n = Number(k.slice(1)); return year && Math.ceil(n / 2) === year ? n - 50 : n
    }
    return rank(a) - rank(b)
  })
  return (
    <fieldset>
      <legend className="field-label inline-flex items-center gap-1.5"><Users size={14} /> {t(teacher ? 'pick.titleTeacher' : learner ? 'pick.titleLearner' : 'pick.title' as any)} <span className="text-bad">*</span></legend>
      <p className="text-[12.5px] text-ink-muted -mt-1 mb-2">{t(teacher ? 'pick.leadTeacher' : learner ? 'pick.leadLearner' : 'pick.lead' as any)}</p>
      <div className="max-h-72 overflow-auto rounded-xl border-2 border-line p-3 space-y-3 bg-surface">
        {keys.map((k) => (
          <div key={k}>
            <p className="text-[11.5px] font-bold text-ink-muted mb-1.5">
              {k === 'el' ? t('pick.electives') : k === 'other' ? t('pick.other') : t('pick.semester', { n: k.slice(1) })}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {groups.get(k)!.map((s) => {
                const on = value.includes(s.id)
                return (
                  <button key={s.id} type="button" onClick={() => toggle(s.id)} aria-pressed={on}
                    className={`inline-flex items-center gap-1.5 rounded-full border-2 px-2.5 py-1 text-[12.5px] font-semibold transition-colors ${on ? 'bg-marker border-ink' : 'border-line-strong hover:border-ink'}`}>
                    {on && <Check size={12} />}
                    <span className="font-extrabold">{s.code}</span>
                    <span className="font-normal max-w-[14rem] truncate">{lang === 'en' && s.name_en ? s.name_en : s.name}</span>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-[12px] text-ink-muted" aria-live="polite">{t('pick.count', { n: value.length })}</p>
    </fieldset>
  )
}
