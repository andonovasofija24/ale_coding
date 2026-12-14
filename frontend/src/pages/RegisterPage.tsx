import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { GraduationCap, Loader2, Presentation, ShieldQuestion } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../i18n/LanguageContext'
import { profileApi } from '../services/api'
import AuthLayout from '../components/AuthLayout'
import PasswordInput from '../components/PasswordInput'
import PasswordStrength from '../components/PasswordStrength'
import { problems } from '../lib/password'
import ProfileBasics from '../components/ProfileBasics'
import { accountOf, squareJpeg } from '../lib/avatar'

/** Sign-up with the basics, all on one page: name, faculty e-mail (it decides student / teacher — shown as you type),
 *  password, a picture, and the year of study or the title. */
export default function RegisterPage() {
  const { register, refreshUser } = useAuth()
  const { t, tError } = useLanguage()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [photo, setPhoto] = useState<File | null>(null)
  const [year, setYear] = useState<number | null>(null)
  const [title, setTitle] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const kind = accountOf(email)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!kind) { setError(t('err.auth.emailDomain' as any)); return }
    if (problems(password, email, name).length) { setError(t('err.auth.weakPassword')); return }
    if (!photo) { setError(t('reg.needPhoto')); return }
    if (kind === 'student' && !year) { setError(t('reg.needYear')); return }
    if (kind === 'teacher' && !title.trim()) { setError(t('reg.needTitle')); return }
    setLoading(true)
    try {
      await register({ email, password, name, study_year: kind === 'student' ? year : null, title: kind === 'teacher' ? title : '' })
      try { await profileApi.uploadAvatar(await squareJpeg(photo)) } catch { /* the app asks for it again */ }
      await refreshUser()
      navigate('/')
    } catch (err: any) {
      setError(tError(err.response?.data?.detail, 'auth.registrationFailed'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout>
      <h2 className="text-2xl font-bold tracking-tight">{t('auth.createAccountTitle')}</h2>
      <p className="mt-1.5 text-sm text-ink-muted">{t('auth.joinSubtitle')}</p>

      <form onSubmit={handleSubmit} className="mt-8 space-y-4">
        <div>
          <label htmlFor="name" className="field-label">{t('auth.fullName')} <span className="text-bad">*</span></label>
          <input id="name" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="input" required />
        </div>
        <div>
          <label htmlFor="email" className="field-label">{t('auth.email')} <span className="text-bad">*</span></label>
          <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input"
            placeholder={t('auth.emailPlaceholderFinki')} required aria-describedby="email-kind" />
          <p id="email-kind" aria-live="polite" className={`mt-1.5 text-[12.5px] inline-flex items-center gap-1.5 ${
            kind ? 'font-semibold text-ink' : email.includes('@') && email.split('@')[1]?.includes('.') ? 'text-bad' : 'text-ink-muted'}`}>
            {kind === 'student' ? <><GraduationCap size={14} /> {t('reg.isStudent')}</>
              : kind === 'teacher' ? <><Presentation size={14} /> {t('reg.isTeacher')}</>
              : <><ShieldQuestion size={14} /> {t('auth.emailDomainHint')}</>}
          </p>
        </div>
        <div>
          <label htmlFor="password" className="field-label">{t('auth.password')} <span className="text-bad">*</span></label>
          <PasswordInput id="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)}
            className="input" required minLength={12} aria-describedby="pw-rules" />
          <div id="pw-rules"><PasswordStrength password={password} email={email} name={name} onGenerate={setPassword} /></div>
        </div>
        {kind && (
          <div className="rounded-xl border-2 border-line bg-paper/60 p-4">
            <ProfileBasics kind={kind} photo={photo} onPhoto={setPhoto} year={year} onYear={setYear} title={title} onTitle={setTitle} />
          </div>
        )}
        {error && <p role="alert" className="text-sm text-bad bg-bad-soft rounded-lg px-3 py-2">{error}</p>}
        <button type="submit" disabled={loading} className="btn-primary btn-lg w-full">
          {loading && <Loader2 size={16} className="animate-spin" />}
          {loading ? t('auth.creatingAccount') : t('auth.createAccount')}
        </button>
      </form>

      <p className="mt-8 text-sm text-ink-muted">
        {t('auth.haveAccount')}{' '}
        <Link to="/login" className="font-semibold text-cobalt hover:underline underline-offset-2">{t('auth.signIn')}</Link>
      </p>
    </AuthLayout>
  )
}
