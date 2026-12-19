import { useEffect, useState } from 'react'
import { BadgeCheck, Clock, FileImage, Loader2, ShieldAlert } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../i18n/LanguageContext'
import { authApi } from '../services/api'
import AppHeader from '../components/AppHeader'
import DocumentFields, { DocKind } from '../components/DocumentFields'
import type { IndexData, SignupConfig } from '../types'

/** "Confirming the account": where it stands, and the way to prove it — a (new) document. */
export default function VerificationPage() {
  const { user, refreshUser } = useAuth()
  const { t, tError } = useLanguage()
  const [cfg, setCfg] = useState<SignupConfig | null>(null)
  const [index, setIndex] = useState<IndexData>({})
  const [doc, setDoc] = useState<File | null>(null)
  const [consent, setConsent] = useState(false)
  const [another, setAnother] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  useEffect(() => { authApi.config().then(setCfg).catch(() => {}) }, [])
  if (!user) return null
  const cat = user.category ?? 'learner'
  const kind: DocKind = cat === 'finki_student' ? 'finki_index' : cat === 'finki_staff' ? 'staff_doc' : cat === 'external_student' ? 'other_index' : 'academy_doc'
  const v = user.verification ?? 'verified'
  const canDoc = v !== 'verified' && (cat !== 'learner' || !!user.institution)

  const run = async (what: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(what); setMsg(null)
    try { await fn(); await refreshUser(); setMsg({ ok: true, text: ok }) }
    catch (err: any) { setMsg({ ok: false, text: tError(err.response?.data?.detail, 'confirm.failed') }) }
    finally { setBusy(null) }
  }

  const head = {
    verified: { icon: <BadgeCheck className="text-ok" />, tone: 'border-ok bg-ok-soft' },
    pending: { icon: <Clock className="text-ink-soft" />, tone: 'border-line-strong bg-paper' },
    rejected: { icon: <ShieldAlert className="text-bad" />, tone: 'border-bad bg-bad-soft' },
    unverified: { icon: <ShieldAlert className="text-ink-soft" />, tone: 'border-ink bg-marker-soft' },
  }[v]

  return (
    <div className="min-h-screen bg-paper">
      <AppHeader />
      <main className="max-w-2xl mx-auto px-4 sm:px-6 py-10 space-y-5">
        <h1 className="text-3xl font-extrabold tracking-tight">{t('vf.title')}</h1>
        <section className={`rounded-xl border-2 p-5 ${head.tone}`}>
          <p className="font-bold text-lg inline-flex items-center gap-2">{head.icon} {t(`vf.state.${v}` as any)}</p>
          <p className="mt-1 text-[14px] text-ink-soft">{t(`vf.cat.${cat}` as any)}{user.institution ? ` · ${user.institution}` : ''}</p>
          <p className="mt-2 text-[13.5px]">{t(`vf.stateText.${v}` as any)}</p>
          {v === 'rejected' && user.verification_reason && <p className="mt-2 text-[13.5px]"><b>{t('vf.reason')}:</b> {user.verification_reason}</p>}
        </section>

        {canDoc && (v !== 'pending' || another) && (
          <form className="card p-5 space-y-4" onSubmit={(e) => {
            e.preventDefault()
            if (!doc) { setMsg({ ok: false, text: t('err.auth.proofNeeded') }); return }
            run('doc', () => authApi.uploadDocument(index, doc), t('vf.docSent'))
          }}>
            <h2 className="font-bold inline-flex items-center gap-2"><FileImage size={16} /> {t('vf.docTitle')}</h2>
            <DocumentFields kind={kind} value={index} onChange={setIndex} file={doc} onFile={setDoc} consent={consent} onConsent={setConsent}
              programmes={cfg?.programmes ?? []} idPrefix="vf" />
            <button className="btn-primary" disabled={busy === 'doc'}>{busy === 'doc' && <Loader2 size={14} className="animate-spin" />} {t('vf.sendDoc')}</button>
          </form>
        )}
        {canDoc && v === 'pending' && !another && (
          <button className="btn-ghost" onClick={() => setAnother(true)}>{t('vf.anotherDoc')}</button>
        )}
        {msg && <p role="status" className={`text-sm rounded-lg px-3 py-2 ${msg.ok ? 'text-ok bg-ok-soft' : 'text-bad bg-bad-soft'}`}>{msg.text}</p>}
      </main>
    </div>
  )
}
