import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../i18n/LanguageContext'
import { profileApi } from '../services/api'
import { Profile } from '../types'
import AuthLayout from '../components/AuthLayout'
import ProfileBasics from '../components/ProfileBasics'
import { squareJpeg } from '../lib/avatar'
import { markNewcomer, setFlag, START_KEY } from '../lib/tours'

/** Before anything else: the basics that are still missing (an account made with Microsoft sign-in, or an older one).
 *  Then the tour starts. */
export default function WelcomePage() {
  const { user, refreshUser, logout } = useAuth()
  const { t, tError } = useLanguage()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { data: p } = useQuery<Profile & { study_year?: number | null; title?: string }>({ queryKey: ['profile'], queryFn: profileApi.mine })
  const [name, setName] = useState<string | null>(null)
  const [photo, setPhoto] = useState<File | null>(null)
  const [year, setYear] = useState<number | null>(null)
  const [title, setTitle] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const kind = user?.role === 'student' ? 'student' : 'teacher'
  const nameV = name ?? p?.name ?? user?.name ?? ''
  const yearV = year ?? p?.study_year ?? null
  const titleV = title ?? p?.title ?? ''

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!photo && !user?.avatar_url) { setError(t('reg.needPhoto')); return }
    if (kind === 'student' && !yearV) { setError(t('reg.needYear')); return }
    if (kind === 'teacher' && !titleV.trim()) { setError(t('reg.needTitle')); return }
    setLoading(true)
    try {
      await profileApi.update({ name: nameV, bio: p?.bio ?? '', show_email: p?.show_email ?? true,
        study_year: kind === 'student' ? yearV : null, title: kind === 'teacher' ? titleV : '' })
      if (photo) await profileApi.uploadAvatar(await squareJpeg(photo))
      await refreshUser()
      qc.invalidateQueries({ queryKey: ['profile'] })
      if (user) { setFlag(START_KEY); markNewcomer(user.id) }
      navigate('/')
    } catch (err: any) {
      setError(tError(err.response?.data?.detail, 'profile.saveFailed'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout>
      <h2 className="text-2xl font-bold tracking-tight">{t('welcome.title')}</h2>
      <p className="mt-1.5 text-sm text-ink-muted">{t('welcome.text')}</p>
      <form onSubmit={save} className="mt-8 space-y-4">
        <div>
          <label htmlFor="name" className="field-label">{t('auth.fullName')} <span className="text-bad">*</span></label>
          <input id="name" className="input" value={nameV} onChange={(e) => setName(e.target.value)} required />
        </div>
        <ProfileBasics kind={kind} photo={photo} onPhoto={setPhoto} currentPhoto={user?.avatar_url}
          year={yearV} onYear={setYear} title={titleV} onTitle={setTitle} />
        {error && <p role="alert" className="text-sm text-bad bg-bad-soft rounded-lg px-3 py-2">{error}</p>}
        <button type="submit" disabled={loading} className="btn-primary btn-lg w-full">
          {loading && <Loader2 size={16} className="animate-spin" />} {t('welcome.go')}
        </button>
        <button type="button" className="btn-ghost w-full" onClick={() => { logout(); navigate('/login') }}>{t('common.signOut')}</button>
      </form>
    </AuthLayout>
  )
}
