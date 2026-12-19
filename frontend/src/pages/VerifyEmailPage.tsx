import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { BadgeCheck, CircleAlert, Loader2 } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../i18n/LanguageContext'
import { authApi } from '../services/api'
import AuthLayout from '../components/AuthLayout'

/** The link from the confirmation e-mail: the address is confirmed and the person is signed in (on any device). */
export default function VerifyEmailPage() {
  const [params] = useSearchParams()
  const { loginWithToken, user } = useAuth()
  const { t, tError } = useLanguage()
  const navigate = useNavigate()
  const [state, setState] = useState<{ ok?: boolean; error?: string } | null>(null)
  const once = useRef(false)
  useEffect(() => {
    if (once.current) return
    once.current = true
    authApi.verifyEmail(params.get('token') ?? '')
      .then(async (r) => { await loginWithToken(r.access_token); setState({ ok: true }) })
      .catch((err) => setState({ error: tError(err.response?.data?.detail, 'verify.failed') }))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <AuthLayout>
      {!state && <p className="flex items-center gap-2 text-ink-muted"><Loader2 size={16} className="animate-spin" /> {t('verify.checking')}</p>}
      {state?.error && (
        <>
          <h2 className="text-2xl font-bold tracking-tight inline-flex items-center gap-2"><CircleAlert className="text-bad" /> {t('verify.badTitle')}</h2>
          <p className="mt-2 text-sm text-ink-muted">{state.error}</p>
          <Link to={user ? '/confirm' : '/login'} className="btn-primary mt-6 inline-flex">{t(user ? 'verify.toConfirm' : 'forgot.back')}</Link>
        </>
      )}
      {state?.ok && (
        <>
          <h2 className="text-2xl font-bold tracking-tight inline-flex items-center gap-2"><BadgeCheck className="text-ok" /> {t('verify.okTitle')}</h2>
          <p className="mt-2 text-sm text-ink-muted">{t('verify.okText')}</p>
          <button className="btn-primary mt-6" onClick={() => navigate('/')}>{t('verify.continue')}</button>
        </>
      )}
    </AuthLayout>
  )
}
