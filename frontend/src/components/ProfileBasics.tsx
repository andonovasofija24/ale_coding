import { useEffect, useRef, useState } from 'react'
import { Camera, ImagePlus } from 'lucide-react'
import { useLanguage } from '../i18n/LanguageContext'
import { TITLES_EN, TITLES_MK } from '../lib/avatar'

/** The basics every account gives at sign-up: a picture, and a student's year of study or a teacher's title. */
export default function ProfileBasics({ kind, photo, onPhoto, currentPhoto, year, onYear, title, onTitle }: {
  kind: 'student' | 'teacher' | null
  photo: File | null; onPhoto: (f: File | null) => void; currentPhoto?: string | null
  year: number | null; onYear: (n: number) => void
  title: string; onTitle: (s: string) => void
}) {
  const { t, lang } = useLanguage()
  const input = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<string | null>(null)
  useEffect(() => {
    if (!photo) { setPreview(null); return }
    const url = URL.createObjectURL(photo)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [photo])
  const shown = preview ?? currentPhoto ?? null
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <button type="button" onClick={() => input.current?.click()}
          className={`relative w-20 h-20 shrink-0 rounded-full overflow-hidden border-2 ${shown ? 'border-ink' : 'border-dashed border-line-strong'} bg-paper inline-flex items-center justify-center hover:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-cobalt`}
          aria-label={t('reg.photo')}>
          {shown ? <img src={shown} alt="" className="w-full h-full object-cover" /> : <ImagePlus size={24} className="text-ink-faint" />}
          {shown && <span className="absolute bottom-0 inset-x-0 bg-ink/60 text-white text-[10px] font-semibold py-0.5 inline-flex justify-center"><Camera size={11} /></span>}
        </button>
        <div className="min-w-0">
          <p className="field-label mb-0.5">{t('reg.photo')} <span className="text-bad">*</span></p>
          <p className="text-[12.5px] text-ink-muted">{t('reg.photoHint')}</p>
          <button type="button" className="mt-1.5 text-[13px] font-semibold text-cobalt hover:underline" onClick={() => input.current?.click()}>
            {shown ? t('reg.photoChange') : t('reg.photoPick')}
          </button>
        </div>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1}
          onChange={(e) => onPhoto(e.target.files?.[0] ?? null)} />
      </div>

      {kind === 'student' && (
        <fieldset>
          <legend className="field-label">{t('reg.year')} <span className="text-bad">*</span></legend>
          <div className="grid grid-cols-4 gap-2">
            {[1, 2, 3, 4].map((n) => (
              <button key={n} type="button" onClick={() => onYear(n)} aria-pressed={year === n}
                className={`h-11 px-1 rounded-lg border-2 text-[13px] font-extrabold whitespace-nowrap transition-colors ${year === n ? 'bg-marker border-ink' : 'border-line-strong hover:border-ink'}`}>
                {t('reg.yearN', { n })}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {kind === 'teacher' && (
        <div>
          <label htmlFor="title" className="field-label">{t('reg.title')} <span className="text-bad">*</span></label>
          <input id="title" className="input" list="titles" value={title} onChange={(e) => onTitle(e.target.value)} maxLength={120}
            placeholder={lang === 'mk' ? TITLES_MK[2] : TITLES_EN[2]} required />
          <datalist id="titles">{(lang === 'mk' ? TITLES_MK : TITLES_EN).map((x) => <option key={x} value={x} />)}</datalist>
        </div>
      )}
    </div>
  )
}
