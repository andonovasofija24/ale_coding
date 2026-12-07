import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2, KeyRound } from 'lucide-react'
import { ownKeyApi } from '../services/api'
import { useLanguage } from '../i18n/LanguageContext'
import { getKeyChoice, KeyChoice, setKeyChoice } from '../lib/aiKey'

/** For teachers preparing tasks: which key the AI uses — their own or the platform's. Either way, preparing a task
 *  (writing it, tests, translation, diagram, visualizations) never counts in anyone's daily allowance; with their own
 *  key the platform pays nothing for it. */
export default function AIKeyChoice({ compact = false }: { compact?: boolean }) {
  const { t } = useLanguage()
  const qc = useQueryClient()
  const { data } = useQuery<{ has_key: boolean; provider?: string; model?: string }>({ queryKey: ['own-ai-key'], queryFn: ownKeyApi.get })
  const [choice, setChoice] = useState<KeyChoice>(getKeyChoice)
  useEffect(() => {
    const on = () => setChoice(getKeyChoice())
    window.addEventListener('ale-key-choice', on)
    return () => window.removeEventListener('ale-key-choice', on)
  }, [])
  const has = !!data?.has_key
  const active: KeyChoice = has ? choice : 'platform'
  // the allowance shown elsewhere depends on the key: refresh it
  const pick = (c: KeyChoice) => { setKeyChoice(c); setChoice(c); qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'own-ai-key' }) }

  return (
    <div className={compact ? '' : 'rounded-lg border-2 border-line bg-surface px-3 py-2.5'}>
      <div role="radiogroup" aria-label={t('aikey.title')} className="flex flex-wrap items-center gap-2">
        <span className="text-[12.5px] font-bold mr-1">{t('aikey.title')}</span>
        {(['own', 'platform'] as KeyChoice[]).map((c) => (
          <button key={c} type="button" role="radio" aria-checked={active === c} disabled={c === 'own' && !has} onClick={() => pick(c)}
            className={`h-8 px-2.5 rounded-lg border-2 text-[12.5px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed ${
              active === c ? 'bg-ink border-ink text-white' : 'bg-surface border-line text-ink-soft hover:border-ink-faint'}`}>
            {c === 'own' ? <KeyRound size={13} /> : <Building2 size={13} />}
            {c === 'own' ? (has && data?.model ? t('aikey.ownModel', { model: data.model }) : t('aikey.own')) : t('aikey.platform')}
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-[12px] text-ink-muted">
        {active === 'own' ? t('aikey.ownHint') : t('aikey.platformHint')}{' '}
        {!has && <Link to="/profile#ai-key" className="font-semibold text-cobalt hover:underline">{t('aikey.add')}</Link>}
      </p>
    </div>
  )
}
