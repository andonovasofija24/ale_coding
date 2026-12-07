import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { useLanguage } from '../i18n/LanguageContext'

type Lang = 'mk' | 'en'

/** Each language by its own alphabet: the button shows the current one's letters and name; it opens a small card
 *  with both, each with a line of its alphabet (Cyrillic / Latin) and its name in itself. */
const LANGS: { id: Lang; name: string; script: string; sample: string; glyph: string }[] = [
  { id: 'mk', name: 'Македонски', script: 'кирилица', sample: 'Аа Бб Вв Гг Ѓѓ Жж Ѕѕ', glyph: 'Аа' },
  { id: 'en', name: 'English', script: 'Latin', sample: 'Aa Bb Cc Dd Ee Ff Gg', glyph: 'Aa' },
]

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
        aria-label={lang === 'mk' ? 'Јазик: македонски' : 'Language: English'}
        className={`group h-9 pl-1 pr-2 rounded-full border inline-flex items-center gap-2 text-[13px] font-semibold transition-colors
          focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt
          ${onDark ? 'border-white/30 text-white hover:bg-white/10' : 'border-line bg-surface text-ink hover:border-ink-faint'}`}>
        <span className={`h-7 w-7 rounded-full inline-flex items-center justify-center text-[12.5px] font-extrabold tracking-tight
          ${onDark ? 'bg-white text-ink' : 'bg-ink text-white'}`} aria-hidden>{cur.glyph}</span>
        <span className="hidden sm:inline">{cur.name}</span>
        <ChevronDown size={14} className={`transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''} ${onDark ? 'text-white/70' : 'text-ink-muted'}`} aria-hidden />
      </button>

      {open && (
        <div role="menu" aria-label={lang === 'mk' ? 'Јазик' : 'Language'}
          className="absolute right-0 top-[calc(100%+8px)] z-50 w-[17.5rem] rounded-2xl border border-line bg-surface p-1.5 text-ink
            shadow-[0_18px_40px_-12px_rgba(26,34,51,.35)] origin-top-right animate-[menuIn_.14s_ease-out] motion-reduce:animate-none">
          {LANGS.map((l, i) => {
            const on = l.id === lang
            return (
              <button key={l.id} ref={(el) => { items.current[i] = el }} type="button" role="menuitemradio" aria-checked={on}
                onClick={() => pick(l.id)} onKeyDown={(e) => move(e, i)}
                className={`w-full text-left rounded-xl px-3 py-2.5 flex items-center gap-3 outline-none transition-colors
                  focus-visible:ring-2 focus-visible:ring-cobalt ${on ? 'bg-paper' : 'hover:bg-paper/70'}`}>
                <span className={`h-10 w-10 shrink-0 rounded-xl inline-flex items-center justify-center text-[17px] font-extrabold
                  ${on ? 'bg-ink text-white' : 'bg-paper border border-line text-ink'}`} aria-hidden>{l.glyph}</span>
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
