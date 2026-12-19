import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, BadgeCheck, Building2, Compass, GraduationCap, Loader2, Mail, ShieldQuestion, School } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../i18n/LanguageContext'
import { authApi, profileApi } from '../services/api'
import SubjectPicker from '../components/SubjectPicker'
import type { IndexData, SignupConfig, SignupSubject } from '../types'
import AuthLayout from '../components/AuthLayout'
import PasswordInput from '../components/PasswordInput'
import PasswordStrength from '../components/PasswordStrength'
import { problems } from '../lib/password'
import ProfileBasics from '../components/ProfileBasics'
import DocumentFields, { DocKind } from '../components/DocumentFields'
import Turnstile from '../components/Turnstile'
import RecoveryFields, { recoveryOk } from '../components/RecoveryFields'
import { squareJpeg } from '../lib/avatar'

type Affiliation = 'finki' | 'other' | 'self'
type Role = 'student' | 'professor' | 'assistant' | 'lab' | 'academy' | 'learner'
const ROLES: Record<Affiliation, Role[]> = { finki: ['professor', 'assistant', 'lab', 'student'], other: ['student', 'academy'], self: ['learner'] }
const POSITION_TITLE_MK: Record<string, string> = { professor: 'Професор', assistant: 'Асистент', lab: 'Лаборант' }

/** Sign-up in three steps: where you come from, your role (with how the account is confirmed for it), then the form.
 *  Rules: backend core/verification.py. */
export default function RegisterPage() {
  const { register, refreshUser } = useAuth()
  const { t, tError } = useLanguage()
  const navigate = useNavigate()
  const [step, setStep] = useState(1)
  const [aff, setAff] = useState<Affiliation | null>(null)
  const [role, setRole] = useState<Role | null>(null)
  const [cfg, setCfg] = useState<SignupConfig | null>(null)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const [institution, setInstitution] = useState('')
  const [index, setIndex] = useState<IndexData>({})
  const [doc, setDoc] = useState<File | null>(null)
  const [consent, setConsent] = useState(false)
  const [photo, setPhoto] = useState<File | null>(null)
  const [year, setYear] = useState<number | null>(null)
  const [title, setTitle] = useState('')
  const [catalogue, setCatalogue] = useState<SignupSubject[]>([])
  const [subjectIds, setSubjectIds] = useState<string[]>([])
  const [captcha, setCaptcha] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => { authApi.config().then(setCfg).catch(() => {}) }, [])
  const finkiStudent = aff === 'finki' && role === 'student'
  const staff = aff === 'finki' && !!role && role !== 'student'
  // everyone chooses subjects: FINKI staff the ones they teach, everyone else the ones they want to practise
  const picksSubjects = !!aff && (aff === 'self' || !!role)
  useEffect(() => { if (picksSubjects && !catalogue.length) authApi.subjects().then((r) => setCatalogue(r.subjects)).catch(() => {}) }, [picksSubjects]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (staff && role) setTitle(POSITION_TITLE_MK[role] ?? '') }, [staff, role])

  const domain = email.trim().toLowerCase().split('@')[1] ?? ''
  const facultyKind = cfg?.student_domains.includes(domain) ? 'student' : cfg?.staff_domains.includes(domain) ? 'staff' : null
  const personal = !!cfg?.personal_domains.includes(domain)
  const wantKind = staff ? 'staff' : 'student'
  const needsProof = aff === 'finki' && personal
  const docKind: DocKind | null = aff === 'other' ? (role === 'academy' ? 'academy_doc' : 'other_index')
    : needsProof ? (staff ? 'staff_doc' : 'finki_index') : null
  const emailNote = useMemo(() => {
    if (!domain || !cfg) return { tone: 'muted', text: t('su.emailAllowed', { list: [...cfg?.student_domains ?? [], ...cfg?.staff_domains ?? [], ...cfg?.personal_domains ?? []].join(', ') }) }
    if (facultyKind && aff === 'finki' && facultyKind !== wantKind) return { tone: 'bad', text: t('err.auth.emailRoleMismatch') }
    if (facultyKind && aff !== 'finki') return { tone: 'bad', text: t('err.auth.emailRoleMismatch') }
    if (facultyKind) return { tone: 'ok', text: t('su.emailFaculty') }
    if (personal) return { tone: 'ink', text: aff === 'finki' ? t('su.emailPersonalFinki') : t('su.emailPersonal') }
    return { tone: 'bad', text: t('err.auth.emailDomain') }
  }, [domain, cfg, facultyKind, personal, aff, wantKind, t])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!aff || !role) return
    if (problems(password, email, name).length) { setError(t('err.auth.weakPassword')); return }
    if (!photo) { setError(t('reg.needPhoto')); return }
    if (finkiStudent && !year) { setError(t('reg.needYear')); return }
    if (picksSubjects && !subjectIds.length) { setError(t(staff ? 'err.auth.subjectsNeededTeacher' : 'err.auth.subjectsNeeded' as any)); return }
    if (docKind && !doc) { setError(t('err.auth.proofNeeded')); return }
    if (!recoveryOk(question, answer)) { setError(t('err.auth.recoveryNeeded' as any)); return }
    if (cfg?.turnstile_site_key && !captcha) { setError(t('err.auth.captcha')); return }
    setLoading(true)
    try {
      await register({
        email, password, name, affiliation: aff, role, captcha,
        recovery_question: question, recovery_answer: answer,
        institution: aff === 'other' ? institution : '',
        index: docKind ? index : null,
        study_year: finkiStudent ? year : null, title: staff ? title : '', subject_ids: picksSubjects ? subjectIds : [],
      }, docKind ? doc : null)
      try { await profileApi.uploadAvatar(await squareJpeg(photo)) } catch { /* the app asks for it again */ }
      await refreshUser()
      navigate('/')
    } catch (err: any) {
      setError(tError(err.response?.data?.detail, 'auth.registrationFailed'))
    } finally {
      setLoading(false)
    }
  }

  const Steps = () => (
    <p className="text-[12px] font-semibold text-ink-muted">{t('su.step', { n: aff === 'self' && step === 3 ? 2 : step, of: aff === 'self' ? 2 : 3 })}</p>
  )

  return (
    <AuthLayout>
      {step === 1 && (
        <>
          <Steps />
          <h2 className="mt-1 text-2xl font-bold tracking-tight">{t('su.whereTitle')}</h2>
          <p className="mt-1.5 text-sm text-ink-muted">{t('su.whereLead')}</p>
          <div className="mt-6 space-y-3" role="radiogroup" aria-label={t('su.whereTitle')}>
            {([['finki', <Building2 key="f" size={22} />], ['other', <School key="o" size={22} />], ['self', <Compass key="s" size={22} />]] as const).map(([a, icon]) => (
              <button key={a} type="button" role="radio" aria-checked={aff === a}
                onClick={() => { setAff(a); setRole(a === 'self' ? 'learner' : null); setStep(a === 'self' ? 3 : 2) }}
                className={`w-full text-left rounded-xl border-2 p-4 flex gap-4 items-start transition-colors hover:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-cobalt ${
                  aff === a ? 'border-ink bg-marker-soft' : a === 'finki' ? 'border-line-strong' : 'border-line'}`}>
                <span className={`w-11 h-11 shrink-0 rounded-lg inline-flex items-center justify-center ${a === 'finki' ? 'bg-ink text-white' : 'bg-paper text-ink-soft border border-line'}`}>{icon}</span>
                <span className="min-w-0">
                  <span className="block font-bold text-[15px]">{t(`su.where.${a}` as any)}</span>
                  <span className="block mt-0.5 text-[13px] text-ink-muted leading-snug">{t(`su.where.${a}Hint` as any)}</span>
                </span>
                <ArrowRight size={16} className="ml-auto mt-1 shrink-0 text-ink-faint" />
              </button>
            ))}
          </div>
        </>
      )}

      {step === 2 && aff && aff !== 'self' && (
        <>
          <Steps />
          <h2 className="mt-1 text-2xl font-bold tracking-tight">{t(aff === 'finki' ? 'su.roleTitleFinki' : 'su.roleTitleOther')}</h2>
          <p className="mt-1.5 text-sm text-ink-muted">{t('su.roleLead')}</p>
          <div className={`mt-6 grid gap-2 ${aff === 'finki' ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'}`} role="radiogroup" aria-label={t('su.roleTitleFinki')}>
            {ROLES[aff].map((r) => (
              <button key={r} type="button" role="radio" aria-checked={role === r} onClick={() => setRole(r)}
                className={`rounded-xl border-2 px-4 py-3 text-left transition-colors hover:border-ink ${role === r ? 'border-ink bg-marker-soft' : 'border-line-strong'}`}>
                <span className="block font-bold text-[15px]">{t(`su.role.${aff === 'other' && r === 'student' ? 'otherStudent' : r}` as any)}</span>
              </button>
            ))}
          </div>
          {role && <Rules aff={aff} role={role} />}
          <div className="mt-6 flex gap-2">
            <button type="button" className="btn-ghost" onClick={() => setStep(1)}><ArrowLeft size={15} /> {t('su.back')}</button>
            <button type="button" className="btn-primary flex-1" disabled={!role} onClick={() => setStep(3)}>{t('su.continue')} <ArrowRight size={15} /></button>
          </div>
        </>
      )}

      {step === 3 && aff && role && (
        <>
          <Steps />
          <h2 className="mt-1 text-2xl font-bold tracking-tight">{t('auth.createAccountTitle')}</h2>
          <p className="mt-1.5 text-sm text-ink-muted">{t(`su.formLead.${aff}` as any, { role: t(`su.role.${aff === 'other' && role === 'student' ? 'otherStudent' : role}` as any).toLowerCase() })}</p>
          {aff === 'self' && <Rules aff={aff} role={role} />}

          <form onSubmit={submit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="name" className="field-label">{t('auth.fullName')} <span className="text-bad">*</span></label>
              <input id="name" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="input" required maxLength={255} />
              {docKind && <p className="field-hint">{t('su.nameAsOnDocument')}</p>}
            </div>
            <div>
              <label htmlFor="email" className="field-label">{t('auth.email')} <span className="text-bad">*</span></label>
              <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" required
                placeholder={aff === 'finki' ? (staff ? 'ime.prezime@finki.ukim.mk' : 'ime.prezime@students.finki.ukim.mk') : 'ime.prezime@gmail.com'} aria-describedby="email-note" />
              <p id="email-note" aria-live="polite" className={`mt-1.5 text-[12.5px] inline-flex items-start gap-1.5 ${
                emailNote.tone === 'ok' ? 'text-ok font-semibold' : emailNote.tone === 'bad' ? 'text-bad' : emailNote.tone === 'ink' ? 'text-ink font-semibold' : 'text-ink-muted'}`}>
                {emailNote.tone === 'ok' ? <BadgeCheck size={14} className="mt-px shrink-0" /> : emailNote.tone === 'ink' ? <Mail size={14} className="mt-px shrink-0" /> : <ShieldQuestion size={14} className="mt-px shrink-0" />}
                {emailNote.text}
              </p>
            </div>
            <div>
              <label htmlFor="password" className="field-label">{t('auth.password')} <span className="text-bad">*</span></label>
              <PasswordInput id="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)}
                className="input" required minLength={12} aria-describedby="pw-rules" />
              <div id="pw-rules"><PasswordStrength password={password} email={email} name={name} onGenerate={setPassword} /></div>
            </div>
            <RecoveryFields question={question} onQuestion={setQuestion} answer={answer} onAnswer={setAnswer} />
            {aff === 'other' && (
              <div>
                <label htmlFor="inst" className="field-label">{t(role === 'academy' ? 'su.academy' : 'su.faculty')} <span className="text-bad">*</span></label>
                <input id="inst" className="input" value={institution} onChange={(e) => setInstitution(e.target.value)} required maxLength={200}
                  placeholder={role === 'academy' ? 'Brainster, SEDC…' : 'ФЕИТ, УГД, УКЛО…'} />
              </div>
            )}

            {needsProof && (
              <section className="rounded-xl border-2 border-ink p-4 space-y-4" aria-labelledby="proof-title">
                <div>
                  <h3 id="proof-title" className="font-bold">{t('su.proofTitle')}</h3>
                  <p className="text-[13px] text-ink-muted">{t(staff ? 'su.proofLeadStaff' : 'su.proofLeadStudent')}</p>
                </div>
                {docKind && (
                  <DocumentFields kind={docKind} value={index} onChange={setIndex} file={doc} onFile={setDoc}
                    consent={consent} onConsent={setConsent} programmes={cfg?.programmes ?? []} />
                )}
              </section>
            )}
            {aff === 'other' && docKind && (
              <section className="rounded-xl border-2 border-ink p-4 space-y-4">
                <h3 className="font-bold">{t('su.proofTitle')}</h3>
                <DocumentFields kind={docKind} value={index} onChange={setIndex} file={doc} onFile={setDoc}
                  consent={consent} onConsent={setConsent} programmes={cfg?.programmes ?? []} />
              </section>
            )}

            <div className="rounded-xl border-2 border-line bg-paper/60 p-4">
              <ProfileBasics kind={finkiStudent ? 'student' : staff ? 'teacher' : null} photo={photo} onPhoto={setPhoto}
                year={year} onYear={setYear} title={title} onTitle={setTitle} />
            </div>
            {picksSubjects && <SubjectPicker subjects={catalogue} value={subjectIds} onChange={setSubjectIds} year={finkiStudent ? year : null} teacher={staff} learner={!finkiStudent && !staff} />}

            <Turnstile siteKey={cfg?.turnstile_site_key ?? ''} onToken={setCaptcha} />
            {error && <p role="alert" className="text-sm text-bad bg-bad-soft rounded-lg px-3 py-2">{error}</p>}
            <div className="flex gap-2">
              <button type="button" className="btn-ghost" onClick={() => setStep(aff === 'self' ? 1 : 2)}><ArrowLeft size={15} /> {t('su.back')}</button>
              <button type="submit" disabled={loading} className="btn-primary btn-lg flex-1">
                {loading && <Loader2 size={16} className="animate-spin" />}
                {loading ? t('auth.creatingAccount') : t('auth.createAccount')}
              </button>
            </div>
          </form>
        </>
      )}

      <p className="mt-8 text-sm text-ink-muted">
        {t('auth.haveAccount')}{' '}
        <Link to="/login" className="font-semibold text-cobalt hover:underline underline-offset-2">{t('auth.signIn')}</Link>
      </p>
    </AuthLayout>
  )
}

/** How an account of this kind is confirmed — said before the form, so nobody is surprised later. */
function Rules({ aff, role }: { aff: Affiliation; role: Role }) {
  const { t } = useLanguage()
  const key = aff === 'finki' ? (role === 'student' ? 'finkiStudent' : 'finkiStaff') : aff === 'other' ? (role === 'academy' ? 'academy' : 'otherStudent') : 'self'
  const items = [1, 2, 3].map((n) => t(`su.rules.${key}.${n}` as any)).filter((s) => s && !s.startsWith('su.rules'))
  return (
    <section className="mt-6 rounded-xl bg-paper border-2 border-line p-4" aria-labelledby="rules-title">
      <h3 id="rules-title" className="font-bold text-[14px] inline-flex items-center gap-1.5"><GraduationCap size={15} /> {t('su.rulesTitle')}</h3>
      <ol className="mt-2 space-y-1.5 text-[13px] leading-snug list-decimal pl-5 marker:font-bold marker:text-ink-soft">
        {items.map((s, i) => <li key={i}>{s}</li>)}
      </ol>
      <p className="mt-2.5 text-[12.5px] text-ink-muted">{t('su.rules.recovery' as any)}</p>
    </section>
  )
}
