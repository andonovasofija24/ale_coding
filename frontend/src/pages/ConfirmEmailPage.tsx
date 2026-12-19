import { useState } from 'react'
import { Loader2, MailCheck, RefreshCw } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../i18n/LanguageContext'
import { authApi } from '../services/api'
import AuthLayout from '../components/AuthLayout'

/** After signing up (while the platform sends e-mail): the account waits for the link in the confirmation e-mail. */
export default function ConfirmEmailPage() {
  const { user, logout, refreshUser } = useAuth()
  const { t, tError } = useLanguage()
  const failed = (() => { try { return sessionStorage.getItem('ale-mail-failed') === '1' } catch { return false } })()
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(
    failed ? { ok: false, text: t('confirm.mailFailed') } : null)
  const [busy, setBusy] = useState(false)
  const resend = async () => {
    setBusy(true); setNote(null)
    try {
      await authApi.resendEmail()
      try { sessionStorage.removeItem('ale-mail-failed') } catch { /* ignore */ }
      setNote({ ok: true, text: t('confirm.resent') })
    } catch (err: any) { setNote({ ok: false, text: tError(err.response?.data?.detail, 'confirm.mailFailed') }) }
    finally { setBusy(false) }
  }
  return (
    <AuthLayout>
      <h2 className="text-2xl font-bold tracking-tight inline-flex items-center gap-2"><MailCheck size={24} /> {t('confirm.title')}</h2>
      <p className="mt-2 text-sm text-ink-soft">{t('confirm.lead', { email: user?.email ?? '' })}</p>
      <p className="mt-2 text-[13px] text-ink-muted">{t('confirm.spam')}</p>
      {note && <p role={note.ok ? 'status' : 'alert'} className={`mt-4 text-sm rounded-lg px-3 py-2 ${note.ok ? 'text-ok bg-ok-soft' : 'text-bad bg-bad-soft'}`}>{note.text}</p>}
      <div className="mt-6 flex flex-wrap gap-2">
        <button className="btn-primary" onClick={() => refreshUser()}><RefreshCw size={15} /> {t('confirm.done')}</button>
        <button className="btn-secondary" disabled={busy} onClick={resend}>{busy && <Loader2 size={15} className="animate-spin" />} {t('confirm.resend')}</button>
        <button className="btn-ghost" onClick={logout}>{t('common.signOut')}</button>
      </div>
    </AuthLayout>
  )
}
