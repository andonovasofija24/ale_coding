import { Link } from 'react-router-dom'
import { Clock, ShieldAlert } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../i18n/LanguageContext'

/** On the home page while the account is not confirmed yet (a document waits, was rejected, or nothing was sent). */
export default function VerificationBanner() {
  const { user } = useAuth()
  const { t } = useLanguage()
  const v = user?.verification
  if (!user || !v || v === 'verified' || user.role === 'admin') return null
  return (
    <Link to="/verification" className={`mb-6 flex items-start gap-3 rounded-xl border-2 p-4 hover:border-ink transition-colors ${v === 'rejected' ? 'border-bad bg-bad-soft' : 'border-line-strong bg-surface'}`}>
      {v === 'pending' ? <Clock size={20} className="mt-0.5 shrink-0" /> : <ShieldAlert size={20} className={`mt-0.5 shrink-0 ${v === 'rejected' ? 'text-bad' : ''}`} />}
      <span>
        <span className="block font-bold">{t(`vf.banner.${v}` as any)}</span>
        <span className="block text-[13px] text-ink-muted">{t(`vf.bannerText.${v}` as any)}</span>
      </span>
    </Link>
  )
}
