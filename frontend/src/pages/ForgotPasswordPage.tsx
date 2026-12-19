import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, KeyRound, Loader2, Mail, MailCheck } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../i18n/LanguageContext'
import { authApi } from '../services/api'
import AuthLayout from '../components/AuthLayout'
import PasswordInput from '../components/PasswordInput'
import PasswordStrength from '../components/PasswordStrength'
import { problems } from '../lib/password'

/** A forgotten password: a link by e-mail (while the platform sends e-mail), or the secret word chosen at sign-up
 *  and a new password. */
export default function ForgotPasswordPage() {
  const { t, tError } = useLanguage()
  const { loginWithToken } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [question, setQuestion] = useState<string | null>(null)
  const [answer, setAnswer] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [mailOn, setMailOn] = useState(false)
  const [sent, setSent] = useState(false)
  useEffect(() => { authApi.config().then((c) => setMailOn(!!c.mail_enabled)).catch(() => {}) }, [])
  const sendLink = async () => {
    setError('')
    if (!email.trim()) { setError(t('forgot.needEmail')); return }
    setLoading(true)
    try { await authApi.forgot(email.trim()); setSent(true) }
    catch (err: any) { setError(tError(err.response?.data?.detail, 'forgot.failed')) }
    finally { setLoading(false) }
  }

  const ask = async (e: React.FormEvent) => {
    e.preventDefault(); setError(''); setLoading(true)
    try { setQuestion((await authApi.recoveryQuestion(email.trim())).question) }
    catch (err: any) { setError(tError(err.response?.data?.detail, 'forgot.failed')) }
    finally { setLoading(false) }
  }
  const reset = async (e: React.FormEvent) => {
    e.preventDefault(); setError('')
    if (problems(password, email, '').length) { setError(t('err.auth.weakPassword')); return }
    setLoading(true)
    try {
      const r = await authApi.recoveryReset(email.trim(), answer, password)
      await loginWithToken(r.access_token)
      navigate('/', { replace: true, state: { passwordReset: true } })
    } catch (err: any) {
      setError(tError(err.response?.data?.detail, 'forgot.failed'))
    } finally { setLoading(false) }
  }

  return (
    <AuthLayout>
      <span className="inline-flex w-12 h-12 rounded-xl bg-marker-soft border-2 border-ink items-center justify-center"><KeyRound size={22} /></span>
      <h2 className="mt-4 text-2xl font-bold tracking-tight">{t('forgot.title')}</h2>
      <p className="mt-1.5 text-sm text-ink-muted">{question ? t('forgot.lead2') : t('forgot.lead')}</p>

      {sent ? (
        <div className="mt-8 rounded-xl border-2 border-line bg-paper/60 p-4">
          <p className="font-semibold inline-flex items-center gap-2"><MailCheck size={18} className="text-ok" /> {t('forgot.sentTitle')}</p>
          <p className="mt-1.5 text-[13.5px] text-ink-soft">{t('forgot.sentText', { email: email.trim() })}</p>
          <p className="mt-2 text-[12.5px] text-ink-muted">{t('forgot.sentSpam' as any)}</p>
          <button type="button" className="btn-ghost mt-3" onClick={() => setSent(false)}>{t('forgot.otherEmail')}</button>
        </div>
      ) : !question ? (
        <form onSubmit={ask} className="mt-8 space-y-4">
          <div>
            <label htmlFor="email" className="field-label">{t('auth.email')}</label>
            <input id="email" type="email" autoComplete="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          {error && <p role="alert" className="text-sm text-bad bg-bad-soft rounded-lg px-3 py-2">{error}</p>}
          {mailOn && (
            <button type="button" disabled={loading} className="btn-primary btn-lg w-full" onClick={sendLink}>
              {loading ? <Loader2 size={16} className="animate-spin" /> : <Mail size={16} />} {t('forgot.byMail')}
            </button>
          )}
          <button type="submit" disabled={loading} className={`${mailOn ? 'btn-secondary' : 'btn-primary'} btn-lg w-full`}>
            {loading && !mailOn && <Loader2 size={16} className="animate-spin" />} {t(mailOn ? 'forgot.byWord' : 'forgot.next')}
          </button>
        </form>
      ) : (
        <form onSubmit={reset} className="mt-8 space-y-4">
          <p className="text-[13px] rounded-lg bg-paper border border-line-soft px-3 py-2">{email}</p>
          <div>
            <label htmlFor="answer" className="field-label">{t(`rec.ask.${question}` as any)}</label>
            <input id="answer" className="input" value={answer} onChange={(e) => setAnswer(e.target.value)} autoComplete="off" required />
            <p className="mt-1 text-[12px] text-ink-muted">{t('forgot.answerHint')}</p>
          </div>
          <div>
            <label htmlFor="password" className="field-label">{t('forgot.newPassword')}</label>
            <PasswordInput id="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)}
              className="input" required minLength={12} />
            <PasswordStrength password={password} email={email} name="" onGenerate={setPassword} />
          </div>
          {error && <p role="alert" className="text-sm text-bad bg-bad-soft rounded-lg px-3 py-2">{error}</p>}
          <button type="submit" disabled={loading} className="btn-primary btn-lg w-full">
            {loading && <Loader2 size={16} className="animate-spin" />} {t('forgot.change')}
          </button>
          <button type="button" className="btn-ghost w-full" onClick={() => { setQuestion(null); setAnswer(''); setError('') }}>{t('forgot.otherEmail')}</button>
        </form>
      )}
      <p className="mt-8 text-sm"><Link to="/login" className="inline-flex items-center gap-1 font-semibold text-cobalt hover:underline"><ArrowLeft size={14} /> {t('forgot.back')}</Link></p>
    </AuthLayout>
  )
}
