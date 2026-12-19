import { useEffect, useRef, useState } from 'react'
import { FileImage, ShieldCheck, Upload } from 'lucide-react'
import { useLanguage } from '../i18n/LanguageContext'
import type { IndexData } from '../types'

export type DocKind = 'finki_index' | 'other_index' | 'staff_doc' | 'academy_doc'

/** A document as the proof of who someone is: the picture (or PDF), what is written in it, and the consent. For an
 *  index every field of the index is asked — they are compared with the picture; the ЕМБГ only for that comparison. */
export default function DocumentFields({ kind, value, onChange, file, onFile, consent, onConsent, programmes, idPrefix = 'doc' }: {
  kind: DocKind
  value: IndexData; onChange: (v: IndexData) => void
  file: File | null; onFile: (f: File | null) => void
  consent: boolean; onConsent: (b: boolean) => void
  programmes: { code: string; name: string }[]
  idPrefix?: string
}) {
  const { t } = useLanguage()
  const input = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<string | null>(null)
  useEffect(() => {
    if (!file || !file.type.startsWith('image/')) { setPreview(null); return }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  const index = kind === 'finki_index' || kind === 'other_index'
  const set = (k: keyof IndexData) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => onChange({ ...value, [k]: e.target.value })
  const field = (k: keyof IndexData, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, hint?: string) => (
    <div>
      <label htmlFor={`${idPrefix}-${k}`} className="field-label">{label} {props.required !== false && <span className="text-bad">*</span>}</label>
      <input id={`${idPrefix}-${k}`} className="input" value={value[k] ?? ''} onChange={set(k)} required {...props} />
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  )
  return (
    <div className="space-y-4">
      <div>
        <p className="field-label">{t(`doc.upload.${kind}` as any)} <span className="text-bad">*</span></p>
        <p className="text-[12.5px] text-ink-muted mb-2">{t(`doc.uploadHint.${kind}` as any)}</p>
        <button type="button" onClick={() => input.current?.click()}
          className={`w-full rounded-xl border-2 ${file ? 'border-ink' : 'border-dashed border-line-strong'} bg-paper p-3 flex items-center gap-3 text-left hover:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-cobalt`}>
          {preview ? <img src={preview} alt="" className="w-20 h-20 object-cover rounded-lg border border-line" />
            : <span className="w-20 h-20 rounded-lg bg-surface border border-line inline-flex items-center justify-center text-ink-faint">{file ? <FileImage size={26} /> : <Upload size={24} />}</span>}
          <span className="min-w-0">
            <span className="block font-semibold text-[14px] truncate">{file ? file.name : t('doc.pick')}</span>
            <span className="block text-[12px] text-ink-muted">{t('doc.formats')}</span>
          </span>
        </button>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/heic,application/pdf" className="sr-only" tabIndex={-1}
          onChange={(e) => onFile(e.target.files?.[0] ?? null)} />
      </div>

      {index && (
        <fieldset className="space-y-3">
          <legend className="field-label">{t('doc.indexData')}</legend>
          <p className="text-[12.5px] text-ink-muted -mt-1">{t('doc.indexDataHint')}</p>
          <div className="grid sm:grid-cols-2 gap-3">
            {field('index_no', t('doc.indexNo'), { inputMode: 'numeric', maxLength: 30, placeholder: '221179' })}
            {field('embg', t('doc.embg'), { inputMode: 'numeric', maxLength: 13, pattern: '\\d{13}', autoComplete: 'off' }, t('doc.embgHint'))}
            {field('parent_name', t('doc.parent'), { maxLength: 120 })}
            {field('birth_date', t('doc.birthDate'), { type: 'date' })}
            {field('birth_place', t('doc.birthPlace'), { maxLength: 120, required: false })}
            {field('citizenship', t('doc.citizenship'), { maxLength: 80, required: false })}
            {kind === 'finki_index' ? (
              <div>
                <label htmlFor={`${idPrefix}-program`} className="field-label">{t('doc.program')} <span className="text-bad">*</span></label>
                <select id={`${idPrefix}-program`} className="input" value={value.program ?? ''} onChange={set('program')} required>
                  <option value="">{t('doc.programPick')}</option>
                  {programmes.map((p) => <option key={p.code} value={p.name}>{p.name} ({p.code})</option>)}
                </select>
              </div>
            ) : field('program', t('doc.program'), { maxLength: 160 })}
            {field('enrolled', t('doc.enrolled'), { type: 'date' })}
          </div>
        </fieldset>
      )}
      {kind === 'academy_doc' && field('course', t('doc.course'), { maxLength: 160 })}

      <label className="flex items-start gap-2.5 rounded-xl bg-paper border border-line p-3 text-[13px] leading-snug cursor-pointer">
        <input type="checkbox" className="mt-0.5 h-4 w-4 accent-cobalt" checked={consent} onChange={(e) => onConsent(e.target.checked)} required />
        <span><ShieldCheck size={14} className="inline -mt-0.5 mr-1 text-ok" />{t('doc.consent')}</span>
      </label>
    </div>
  )
}
