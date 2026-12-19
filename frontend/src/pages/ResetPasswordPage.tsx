import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { KeyRound, Loader2 } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../i18n/LanguageContext'
import { authApi } from '../services/api'
import AuthLayout from '../components/AuthLayout'
import PasswordInput from '../components/PasswordInput'
import PasswordStrength from '../components/PasswordStrength'
import { problems } from '../lib/password'

/** The link from the "new password" e-mail: works once, for 30 minutes; every other session is signed out. */
export default function ResetPasswordPage() {
  const [params] = useSearchParams()
  const { loginWithToken } = useAuth()
  const { t, tError } = useLanguage()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError('')
    if (problems(password, '', '').length) { setError(t('err.auth.weakPassword')); return }
    setLoading(true)
    try {
      const r = await authApi.resetWithLink(params.get('token') ?? '', password)
      await loginWithToken(r.access_token)
      navigate('/')
    } catch (err: any) { setError(tError(err.response?.data?.detail, 'forgot.failed')) }
    finally { setLoading(false) }
  }
  return (
    <AuthLayout>
      <h2 className="text-2xl font-bold tracking-tight inline-flex items-center gap-2"><KeyRound size={22} /> {t('fp.newTitle')}</h2>
      <p className="mt-1.5 text-sm text-ink-muted">{t('fp.newLead')}</p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <div>
          <label htmlFor="rp-new" className="field-label">{t('forgot.newPassword')}</label>
          <PasswordInput id="rp-new" autoComplete="new-password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={12} />
          <PasswordStrength password={password} email="" name="" onGenerate={setPassword} />
        </div>
        {error && <p role="alert" className="text-sm text-bad bg-bad-soft rounded-lg px-3 py-2">{error}
          {' '}<Link to="/forgot" className="font-semibold underline">{t('fp.again')}</Link></p>}
        <button type="submit" disabled={loading} className="btn-primary btn-lg w-full">{loading && <Loader2 size={16} className="animate-spin" />} {t('forgot.change')}</button>
      </form>
    </AuthLayout>
  )
}
