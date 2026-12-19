import { useEffect, useRef } from 'react'
import { useLanguage } from '../i18n/LanguageContext'

declare global {
  interface Window { turnstile?: { render: (el: HTMLElement, opts: object) => string; remove: (id: string) => void; reset: (id: string) => void } }
}

let loading: Promise<void> | null = null
function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve()
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const s = document.createElement('script')
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      s.async = true
      s.onload = () => resolve()
      s.onerror = () => { loading = null; reject(new Error('turnstile')) }
      document.head.appendChild(s)
    })
  }
  return loading
}

/** "I am not a robot" (Cloudflare Turnstile): usually just a tick, without puzzles. Nothing is shown when the
 *  platform has no Turnstile key (local development) — the backend doesn't ask for it then either. */
export default function Turnstile({ siteKey, onToken }: { siteKey: string; onToken: (token: string) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const { lang } = useLanguage()
  useEffect(() => {
    if (!siteKey || !box.current) return
    let id: string | null = null
    let gone = false
    loadScript().then(() => {
      if (gone || !box.current || !window.turnstile) return
      id = window.turnstile.render(box.current, {
        sitekey: siteKey, language: lang === 'mk' ? 'mk' : 'en', theme: 'light',
        callback: (t: string) => onToken(t), 'expired-callback': () => onToken(''), 'error-callback': () => onToken(''),
      })
    }).catch(() => onToken(''))
    return () => { gone = true; if (id && window.turnstile) window.turnstile.remove(id) }
  }, [siteKey, lang]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!siteKey) return null
  return <div ref={box} className="min-h-[65px]" />
}
