import { useState } from 'react'
import { Check, Copy, KeyRound, X } from 'lucide-react'
import { useLanguage } from '../i18n/LanguageContext'
import { generate, MIN_LENGTH, problems, RULES, score } from '../lib/password'

/** Under a new-password field: a strength meter, the rules (each ticked as it holds), and "Generate a strong
 *  password" — it fills the field, shows the password and offers to copy it (for a password manager). */
export default function PasswordStrength({ password, email = '', name = '', onGenerate }: {
  password: string; email?: string; name?: string; onGenerate: (p: string) => void
}) {
  const { t } = useLanguage()
  const [made, setMade] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const bad = problems(password, email, name)
  const s = score(password, email, name)
  const label = ['pw.s0', 'pw.s1', 'pw.s2', 'pw.s3', 'pw.s4'][s]
  const color = ['bg-bad', 'bg-bad', 'bg-marker', 'bg-ok', 'bg-ok'][s]
  const make = () => { const p = generate(); setMade(p); setCopied(false); onGenerate(p) }
  const copy = async () => {
    try { await navigator.clipboard.writeText(made ?? password); setCopied(true) } catch { /* no clipboard: it's shown */ }
  }

  return (
    <div className="mt-2 space-y-2" aria-live="polite">
      <div className="flex items-center gap-2">
        <div className="flex-1 grid grid-cols-4 gap-1" aria-hidden>
          {[1, 2, 3, 4].map((i) => <span key={i} className={`h-1.5 rounded-full ${password && i <= Math.max(s, 1) ? color : 'bg-line'}`} />)}
        </div>
        <span className="text-[12px] font-semibold w-24 text-right">{password ? t(label as any) : ''}</span>
      </div>
      <ul className="grid sm:grid-cols-2 gap-x-3 gap-y-0.5">
        {RULES.map((r) => {
          const ok = !!password && !bad.includes(r)
          return (
            <li key={r} className={`flex items-center gap-1.5 text-[12px] ${ok ? 'text-ok' : 'text-ink-muted'}`}>
              {ok ? <Check size={12} strokeWidth={3} /> : <X size={12} className="text-ink-faint" />}
              {t(`auth.pw.${r}` as any, { n: MIN_LENGTH })}
            </li>
          )
        })}
      </ul>
      <button type="button" className="btn-secondary btn-sm" onClick={make}><KeyRound size={14} /> {t('pw.generate')}</button>
      {made && made === password && (
        <div className="flex items-center gap-2 rounded-lg border border-line bg-paper px-2.5 py-1.5">
          <code className="flex-1 min-w-0 truncate text-[13px] font-semibold select-all">{made}</code>
          <button type="button" className="btn-ghost btn-sm shrink-0" onClick={copy}>{copied ? <Check size={13} /> : <Copy size={13} />} {copied ? t('pw.copied') : t('pw.copy')}</button>
        </div>
      )}
      {made && made === password && <p className="text-[11.5px] text-ink-muted">{t('pw.saveIt')}</p>}
    </div>
  )
}
