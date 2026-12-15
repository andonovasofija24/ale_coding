import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown, Languages } from 'lucide-react'
import { useLanguage } from '../i18n/LanguageContext'

type Lang = 'mk' | 'en'

/** Each language by its flag and its own alphabet: the button (a language icon, the current one's flag and name)
 *  opens a small card titled "Избери јазик / Choose language", with both: flag, name in itself, its alphabet. */
const LANGS: { id: Lang; name: string; script: string; sample: string; glyph: string }[] = [
  { id: 'mk', name: 'Македонски', script: 'кирилица', sample: 'Аа Бб Вв Гг Ѓѓ Жж Ѕѕ', glyph: 'Аа' },
  { id: 'en', name: 'English', script: 'Latin', sample: 'Aa Bb Cc Dd Ee Ff Gg', glyph: 'Aa' },
]

const TITLE = 'Избери јазик / Choose language'

/** The flags in their official designs (both 1:2): North Macedonia's sun with eight rays on red, and the United
 *  Kingdom's Union Jack for English. */
function Flag({ lang, className = '' }: { lang: Lang; className?: string }) {
  const id = useId().replace(/:/g, '')
  if (lang === 'mk') {
    return (
      <svg viewBox="-140 -70 280 140" className={className} aria-hidden fill="#f8e92e">
        <path fill="#d82126" d="M-140-70h280V70h-280z" />
        <path d="m-140 14v-28l280 28v-28zm126-84h28L0-15zM14 70h-28L0 15zM-140-70h42L0-7zm0 140h42L0 7zM140-70H98L0-7zm0 140H98L0 7z" />
        <circle r="25" stroke="#d82126" strokeWidth="5" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 60 30" className={className} aria-hidden>
      <clipPath id={`${id}s`}><path d="M0,0 v30 h60 v-30 z" /></clipPath>
      <clipPath id={`${id}t`}><path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" /></clipPath>
      <g clipPath={`url(#${id}s)`}>
        <path d="M0,0 v30 h60 v-30 z" fill="#012169" />
        <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6" />
        <path d="M0,0 L60,30 M60,0 L0,30" clipPath={`url(#${id}t)`} stroke="#C8102E" strokeWidth="4" />
        <path d="M30,0 v30 M0,15 h60" stroke="#fff" strokeWidth="10" />
        <path d="M30,0 v30 M0,15 h60" stroke="#C8102E" strokeWidth="6" />
      </g>
    </svg>
  )
}

export default function LanguageSwitcher({ className = '', onDark = false }: { className?: string; onDark?: boolean }) {
  const { lang, setLang } = useLanguage()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const items = useRef<(HTMLButtonElement | null)[]>([])
  const cur = LANGS.find((l) => l.id === lang) ?? LANGS[0]

  // close on a click outside or Escape; focus the current choice when it opens
  useEffect(() => {
    if (!open) return
    const out = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); (root.current?.querySelector('button') as HTMLButtonElement)?.focus() } }
    document.addEventListener('mousedown', out)
    document.addEventListener('keydown', key)
    items.current[LANGS.findIndex((l) => l.id === lang)]?.focus()
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('keydown', key) }
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (l: Lang) => { setLang(l); setOpen(false) }
  const move = (e: React.KeyboardEvent, i: number) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      items.current[(i + (e.key === 'ArrowDown' ? 1 : LANGS.length - 1)) % LANGS.length]?.focus()
    }
  }

  return (
    <div ref={root} className={`relative inline-flex ${className}`}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}
        aria-label={`${TITLE}: ${cur.name}`} title={TITLE}
        className={`group h-9 pl-2.5 pr-2 rounded-full border inline-flex items-center gap-2 text-[13px] font-semibold transition-colors
          focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt
          ${onDark ? 'border-white/30 text-white hover:bg-white/10' : 'border-line bg-surface text-ink hover:border-ink-faint'}`}>
        <Languages size={15} className={onDark ? 'text-white/80' : 'text-ink-muted'} aria-hidden />
        <Flag lang={cur.id} className={`h-[15px] w-[30px] rounded-[3px] shadow-[0_0_0_1px_rgba(26,34,51,.18)] ${onDark ? 'ring-1 ring-white/40' : ''}`} />
        <span className="hidden sm:inline">{cur.name}</span>
        <ChevronDown size={14} className={`transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''} ${onDark ? 'text-white/70' : 'text-ink-muted'}`} aria-hidden />
      </button>

      {open && (
        <div role="menu" aria-label={TITLE}
          className="absolute right-0 top-[calc(100%+8px)] z-50 w-[17.5rem] rounded-2xl border border-line bg-surface p-1.5 text-ink
            shadow-[0_18px_40px_-12px_rgba(26,34,51,.35)] origin-top-right animate-[menuIn_.14s_ease-out] motion-reduce:animate-none">
          <p className="px-3 pt-1.5 pb-2 flex items-center gap-1.5 text-[12px] font-bold text-ink-muted" aria-hidden>
            <Languages size={14} /> Избери јазик <span className="text-ink-faint font-semibold">/ Choose language</span>
          </p>
          {LANGS.map((l, i) => {
            const on = l.id === lang
            return (
              <button key={l.id} ref={(el) => { items.current[i] = el }} type="button" role="menuitemradio" aria-checked={on}
                onClick={() => pick(l.id)} onKeyDown={(e) => move(e, i)}
                className={`w-full text-left rounded-xl px-3 py-2.5 flex items-center gap-3 outline-none transition-colors
                  focus-visible:ring-2 focus-visible:ring-cobalt ${on ? 'bg-paper' : 'hover:bg-paper/70'}`}>
                <Flag lang={l.id} className={`h-6 w-12 shrink-0 rounded-[4px] shadow-[0_0_0_1px_rgba(26,34,51,.18)] ${on ? 'ring-2 ring-ink ring-offset-2 ring-offset-paper' : ''}`} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2">
                    <span className="text-[14px] font-bold">{l.name}</span>
                    <span className="text-[11px] text-ink-muted">{l.script}</span>
                  </span>
                  <span className="block text-[12px] text-ink-faint tracking-wide truncate" aria-hidden>{l.sample}</span>
                </span>
                {on && <Check size={16} strokeWidth={2.5} className="text-cobalt shrink-0" aria-hidden />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
