import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { BookOpen, Camera, ExternalLink, IdCard, KeyRound, Loader2, Pencil, Save, Trash2 } from 'lucide-react'
import { SectionTitle } from '../components/EmptyState'
import { profileApi, subjectsApi } from '../services/api'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../i18n/LanguageContext'
import { Profile, SubjectSummary } from '../types'
import AppHeader from '../components/AppHeader'
import Avatar from '../components/Avatar'
import PasswordInput from '../components/PasswordInput'
import OwnAIKeyCard from '../components/OwnAIKeyCard'
import LogView from '../components/LogView'
import { squareJpeg, TITLES_EN, TITLES_MK } from '../lib/avatar'
import { ChooseSubjects } from './HomePage'
import PasswordStrength from '../components/PasswordStrength'
import { problems } from '../lib/password'
import RecoveryFields, { recoveryOk } from '../components/RecoveryFields'
import SubjectPicker from '../components/SubjectPicker'
import { authApi } from '../services/api'

/** My profile: picture, name, year of study (students) or title and subjects (teachers), who may see my e-mail,
 *  my own AI key, password. */
export default function ProfilePage() {
  const { t, tError, lang } = useLanguage()
  const { refreshUser } = useAuth()
  const qc = useQueryClient()
  const { data: p } = useQuery<Profile>({ queryKey: ['profile'], queryFn: profileApi.mine })
  const [form, setForm] = useState<Profile | null>(null)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const [picBusy, setPicBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  useEffect(() => { if (p) setForm(p) }, [p])
  // /profile#ai-key (from "today's AI requests are used up") scrolls to the key
  useEffect(() => {
    if (form && window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ behavior: 'smooth' })
  }, [!!form])

  if (!form) return <Shell><div className="flex justify-center py-20 text-ink-muted"><Loader2 className="animate-spin" /></div></Shell>
  const staff = form.role !== 'student'
  const set = (k: keyof Profile) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm({ ...form, [k]: e.target.value })

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true); setMsg('')
    try {
      const out = await profileApi.update({
        name: form.name, bio: form.bio, show_email: form.show_email, title: form.title ?? '',
        study_year: form.study_year ? Number(form.study_year) : null,
      })
      qc.setQueryData(['profile'], out)
      await refreshUser()
      setMsg(t('plan.savedShort'))
    } catch (err: any) {
      setMsg(tError(err.response?.data?.detail, 'profile.saveFailed'))
    } finally { setSaving(false) }
  }

  const pickPicture = async (file?: File) => {
    if (!file) return
    setPicBusy(true); setMsg('')
    try {
      await profileApi.uploadAvatar(await squareJpeg(file))
      await refreshUser(); qc.invalidateQueries({ queryKey: ['profile'] })
    } catch (err: any) {
      setMsg(tError(err.response?.data?.detail, 'profile.pictureFailed'))
    } finally { setPicBusy(false); if (fileRef.current) fileRef.current.value = '' }
  }
  const removePicture = async () => {
    setPicBusy(true)
    try { await profileApi.removeAvatar(); await refreshUser(); qc.invalidateQueries({ queryKey: ['profile'] }) } finally { setPicBusy(false) }
  }

  return (
    <Shell>
      <div className="flex flex-wrap items-center gap-5" data-tour="profile-avatar">
        <div className="relative">
          <Avatar name={form.name} url={p?.avatar_url} size={96} />
          {picBusy && <span className="absolute inset-0 rounded-full bg-surface/70 flex items-center justify-center"><Loader2 className="animate-spin" /></span>}
        </div>
        <div className="flex-1 min-w-[14rem]">
          <h1 className="text-3xl font-extrabold tracking-tight">{t('profile.my')}</h1>
          <p className="mt-1 text-sm text-ink-muted">{t(`role.${form.role}` as any)} · {form.email}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" id="pic"
              onChange={(e) => pickPicture(e.target.files?.[0])} />
            <label htmlFor="pic" className="btn-secondary btn-sm cursor-pointer"><Camera size={14} /> {p?.avatar_url ? t('profile.changePicture') : t('profile.addPicture')}</label>
            {p?.avatar_url && <button onClick={removePicture} className="btn-ghost btn-sm"><Trash2 size={14} /> {t('profile.removePicture')}</button>}
            <Link to={`/users/${form.id}`} className="btn-ghost btn-sm"><ExternalLink size={14} /> {t('profile.preview')}</Link>
          </div>
        </div>
      </div>

      <form onSubmit={save} className="mt-8 space-y-5">
        <section className="card p-5 sm:p-6 space-y-4" data-tour="profile-facts">
          <SectionTitle icon={<IdCard size={15} />} tone="cobalt" hint={staff ? t('profile.factsHintStaff') : t('profile.factsHint')}>{t('profile.facts')}</SectionTitle>
          <div>
            <label htmlFor="p-name" className="field-label">{t('profile.name')}</label>
            <input id="p-name" className="input" value={form.name} onChange={set('name')} required maxLength={255} />
          </div>
          {staff ? (
            <div>
              <label htmlFor="p-title" className="field-label">{t('reg.title')}</label>
              <input id="p-title" className="input" list="p-titles" value={form.title ?? ''} onChange={set('title')} maxLength={120} required={form.role === 'teacher'} />
              <datalist id="p-titles">{(lang === 'mk' ? TITLES_MK : TITLES_EN).map((x) => <option key={x} value={x} />)}</datalist>
            </div>
          ) : (
            <fieldset>
              <legend className="field-label">{t('reg.year')}</legend>
              <div className="grid grid-cols-4 gap-2 max-w-sm">
                {[1, 2, 3, 4].map((y) => (
                  <button key={y} type="button" aria-pressed={form.study_year === y} onClick={() => setForm({ ...form, study_year: y })}
                    className={`h-10 rounded-lg border-2 text-sm font-bold ${form.study_year === y ? 'bg-ink border-ink text-white' : 'bg-surface border-line text-ink-soft hover:border-ink-faint'}`}>
                    {t('reg.yearN', { n: y })}
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          <div>
            <label htmlFor="p-bio" className="field-label">{staff ? t('profile.bioStaff') : t('profile.bioStudent')}</label>
            <textarea id="p-bio" rows={staff ? 5 : 3} className="input h-auto py-2" value={form.bio} onChange={set('bio')} maxLength={3000}
              placeholder={staff ? t('profile.bioStaffPlaceholder') : t('profile.bioStudentPlaceholder')} />
          </div>
          <label className="flex items-start gap-3 cursor-pointer">
            <input type="checkbox" className="w-4 h-4 mt-0.5 accent-cobalt" checked={!!form.show_email} onChange={(e) => setForm({ ...form, show_email: e.target.checked })} />
            <span>
              <span className="font-semibold text-sm">{t('profile.showEmail')}</span>
              <span className="block text-[13px] text-ink-muted">{t('profile.showEmailHint')}</span>
            </span>
          </label>
          <div className="flex items-center gap-3">
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} {t('common.save')}
            </button>
            {msg && <p className="text-sm text-ink-muted" role="status">{msg}</p>}
          </div>
        </section>
      </form>

      {form.role === 'teacher' && <MySubjects subjects={form.subjects ?? []} />}
      {form.role === 'student' && <StudentSubjects year={(form as any).study_year ?? null} />}

      <OwnAIKeyCard />

      {form.auth_provider === 'password' && form.role !== 'admin' && <RecoveryCard current={(form as any).recovery_question ?? ''} />}
      <VerificationLine />
      {form.auth_provider === 'password' ? <PasswordCard email={form.email ?? ''} name={form.name} admin={form.role === 'admin'} /> : (
        <p className="mt-5 text-[13px] text-ink-muted">{t('profile.microsoftAccount')}</p>
      )}

      <section className="mt-8" aria-labelledby="my-activity">
        <h2 id="my-activity" className="font-extrabold text-lg">{t('log.mine')}</h2>
        <p className="mt-0.5 mb-3 text-[13px] text-ink-muted">{t('log.hintMine')}</p>
        <LogView mode="me" compact />
      </section>
    </Shell>
  )
}

/** The subjects I teach (only for them I post tasks and keep the weekly plan). */
function MySubjects({ subjects }: { subjects: { id: string; name: string; code: string }[] }) {
  const { t } = useLanguage()
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const { data: all } = useQuery<{ subjects: SubjectSummary[] }>({ queryKey: ['subjects'], queryFn: subjectsApi.list, enabled: open })
  return (
    <section className="mt-5 card p-5 sm:p-6">
      <div className="flex flex-wrap items-start gap-3">
        <SectionTitle icon={<BookOpen size={15} />} tone="ok" hint={t('home.chooseHint')}>{t('home.yourSubjects')}</SectionTitle>
        <button className="btn-secondary btn-sm ml-auto" onClick={() => setOpen(true)}><Pencil size={14} /> {t('home.chooseSubjects')}</button>
      </div>
      {subjects.length === 0 ? <p className="mt-3 text-[13px] text-ink-muted">{t('home.teachesNone')}</p> : (
        <ul className="mt-3 flex flex-wrap gap-2">
          {subjects.map((s) => (
            <li key={s.id}><Link to={`/subjects/${s.id}`} className="inline-flex items-center gap-2 rounded-lg border-2 border-line px-2.5 py-1 text-[13px] font-semibold hover:border-ink">
              <span className="font-mono text-[11px] text-ink-muted">{s.code}</span> {s.name}</Link></li>
          ))}
        </ul>
      )}
      {open && all && <ChooseSubjects subjects={all.subjects} onClose={() => { setOpen(false); qc.invalidateQueries({ queryKey: ['profile'] }) }} />}
    </section>
  )
}

/** A student's subjects (FocusLab sessions; shown first on the home page). */
function StudentSubjects({ year }: { year: number | null }) {
  const { user } = useAuth()
  if (user?.category !== 'finki_student') return null
  return <StudentSubjectsCard year={year} />
}

function StudentSubjectsCard({ year }: { year: number | null }) {
  const { t } = useLanguage()
  const qc = useQueryClient()
  const { data: cat } = useQuery({ queryKey: ['signup-subjects'], queryFn: authApi.subjects })
  const { data: mine } = useQuery({ queryKey: ['my-subjects'], queryFn: subjectsApi.mine })
  const [ids, setIds] = useState<string[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const value = ids ?? mine?.subject_ids ?? []
  const save = async () => {
    if (!value.length) { setMsg({ ok: false, text: t('err.auth.subjectsNeeded' as any) }); return }
    setBusy(true); setMsg(null)
    try {
      await subjectsApi.setMine(value)
      qc.invalidateQueries({ queryKey: ['my-subjects'] }); qc.invalidateQueries({ queryKey: ['subjects'] }); qc.invalidateQueries({ queryKey: ['focus-active'] })
      setIds(null); setMsg({ ok: true, text: t('pick.saved') })
    } catch { setMsg({ ok: false, text: t('profile.saveFailed') }) } finally { setBusy(false) }
  }
  return (
    <section className="mt-5 card p-5 sm:p-6 space-y-3">
      <SectionTitle icon={<BookOpen size={15} />} tone="ink">{t('pick.mine')}</SectionTitle>
      <SubjectPicker subjects={cat?.subjects ?? []} value={value} onChange={setIds} year={year} />
      <div className="flex items-center gap-3">
        <button type="button" className="btn-secondary" disabled={busy || ids === null} onClick={save}>{busy && <Loader2 size={15} className="animate-spin" />} {t('pick.save')}</button>
        {msg && <p className={`text-sm ${msg.ok ? 'text-ok' : 'text-bad'}`} role="status">{msg.text}</p>}
      </div>
    </section>
  )
}

/** The secret word for a forgotten password (changing it asks for the password). */
function RecoveryCard({ current }: { current: string }) {
  const { t, tError } = useLanguage()
  const qc = useQueryClient()
  const [q, setQ] = useState(current)
  const [a, setA] = useState('')
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!recoveryOk(q, a)) { setMsg({ ok: false, text: t('err.auth.recoveryNeeded' as any) }); return }
    setBusy(true); setMsg(null)
    try {
      await profileApi.setRecovery(q, a, pw)
      setA(''); setPw(''); setMsg({ ok: true, text: t('rec.saved') }); qc.invalidateQueries({ queryKey: ['profile'] })
    } catch (err: any) { setMsg({ ok: false, text: tError(err.response?.data?.detail, 'profile.saveFailed') }) } finally { setBusy(false) }
  }
  return (
    <form onSubmit={save} className="mt-5 card p-5 sm:p-6 space-y-4">
      <SectionTitle icon={<KeyRound size={15} />} tone="ink">{t('rec.card')}</SectionTitle>
      <p className="text-[13px] text-ink-muted -mt-2">{current ? t('rec.isSet', { kind: t(`rec.q.${current}` as any) }) : t('rec.notSet')}</p>
      <RecoveryFields question={q} onQuestion={setQ} answer={a} onAnswer={setA} idPrefix="prof-rec" />
      {current && (
        <div className="max-w-sm">
          <label htmlFor="rec-pw" className="field-label">{t('profile.currentPassword')}</label>
          <PasswordInput id="rec-pw" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} className="input" required />
        </div>
      )}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={busy} className="btn-secondary">{busy && <Loader2 size={15} className="animate-spin" />} {t('rec.save')}</button>
        {msg && <p className={`text-sm ${msg.ok ? 'text-ok' : 'text-bad'}`} role="status">{msg.text}</p>}
      </div>
    </form>
  )
}

/** Where the confirmation of the account stands (FINKI / another institution), with the way to send a document. */
function VerificationLine() {
  const { user } = useAuth()
  const { t } = useLanguage()
  if (!user || user.role === 'admin') return null
  return (
    <p className="mt-3 text-[13px]"><Link to="/verification" className="font-semibold text-cobalt hover:underline">{t('vf.title')}</Link>
      <span className="text-ink-muted"> · {t(`vf.state.${user.verification ?? 'verified'}` as any)}</span></p>
  )
}

function PasswordCard({ email, name, admin }: { email: string; name: string; admin: boolean }) {
  const { t, tError } = useLanguage()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    // students and teachers: a strong password (the admin's comes from .env)
    if (!admin && problems(next, email, name).length) { setMsg({ ok: false, text: t('err.auth.weakPassword') }); return }
    setBusy(true); setMsg(null)
    try {
      await profileApi.changePassword(current, next)
      setCurrent(''); setNext(''); setMsg({ ok: true, text: t('profile.passwordChanged') })
    } catch (err: any) {
      setMsg({ ok: false, text: tError(err.response?.data?.detail, 'profile.saveFailed') })
    } finally { setBusy(false) }
  }
  return (
    <form onSubmit={submit} className="mt-5 card p-5 sm:p-6 space-y-4">
      <SectionTitle icon={<KeyRound size={15} />} tone="ink">{t('profile.password')}</SectionTitle>
      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="pw-cur" className="field-label">{t('profile.currentPassword')}</label>
          <PasswordInput id="pw-cur" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className="input" required />
        </div>
        <div>
          <label htmlFor="pw-new" className="field-label">{t('profile.newPassword')}</label>
          <PasswordInput id="pw-new" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className="input" required minLength={admin ? 8 : 12} />
          {admin ? <p className="field-hint">{t('profile.adminPasswordHint')}</p>
            : <PasswordStrength password={next} email={email} name={name} onGenerate={setNext} />}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={busy} className="btn-secondary">{busy && <Loader2 size={15} className="animate-spin" />} {t('profile.changePassword')}</button>
        {msg && <p className={`text-sm ${msg.ok ? 'text-ok' : 'text-bad'}`} role="status">{msg.text}</p>}
      </div>
    </form>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-paper">
      <AppHeader />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10">{children}</main>
    </div>
  )
}
