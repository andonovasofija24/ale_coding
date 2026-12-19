import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { BadgeCheck, CircleHelp, Loader2, ShieldAlert, ShieldCheck, X } from 'lucide-react'
import { verificationsApi } from '../../services/api'
import { useLanguage } from '../../i18n/LanguageContext'
import type { VerificationItem } from '../../types'
import AppHeader from '../../components/AppHeader'
import AdminNav from '../../components/AdminNav'

const FIELD_ORDER = ['name', 'index_no', 'parent_name', 'birth_date', 'birth_place', 'citizenship', 'program', 'enrolled', 'position', 'institution', 'course']

/** Admin: documents that prove who someone is. The AI's first look (field by field) next to the picture; the admin
 *  decides, and the picture is deleted right then. */
export default function AdminVerificationsPage() {
  const { t } = useLanguage()
  const [status, setStatus] = useState('pending')
  const { data, isLoading } = useQuery({ queryKey: ['verifications', status], queryFn: () => verificationsApi.list(status),
    refetchInterval: (q) => (q.state.data?.requests.some((r) => r.ai_check?.status === 'checking') ? 4000 : false) })
  return (
    <div className="min-h-screen bg-paper">
      <AppHeader showAdminLink={false} />
      <AdminNav />
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
        <h1 className="text-3xl font-extrabold tracking-tight">{t('adm.vf.title')}</h1>
        <p className="mt-2 text-ink-muted max-w-3xl">{t('adm.vf.intro')}</p>
        <div role="group" className="mt-6 flex flex-wrap gap-1.5 text-[13px] font-semibold">
          {['pending', 'approved', 'rejected', 'all'].map((s) => (
            <button key={s} onClick={() => setStatus(s)} aria-pressed={status === s}
              className={`h-8 px-3 rounded-full border transition-colors ${status === s ? 'bg-ink border-ink text-white' : 'bg-surface border-line text-ink-muted hover:text-ink'}`}>
              {t(`adm.vf.status.${s}` as any)}{s === 'pending' && data ? <span className={`ml-1.5 tabular-nums ${status === s ? 'text-white/60' : 'text-ink-faint'}`}>{data.pending}</span> : null}
            </button>
          ))}
        </div>
        {isLoading && <div className="flex justify-center py-10 text-ink-muted"><Loader2 className="animate-spin" /></div>}
        {data && data.requests.length === 0 && <p className="mt-8 text-ink-muted">{t('adm.vf.none')}</p>}
        <div className="mt-5 space-y-5">
          {data?.requests.map((r) => <Request key={r.id} r={r} />)}
        </div>
      </main>
    </div>
  )
}

function Request({ r }: { r: VerificationItem }) {
  const { t, formatDate } = useLanguage()
  const qc = useQueryClient()
  const [img, setImg] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => {
    let url: string | null = null
    if (r.has_document) verificationsApi.documentUrl(r.id).then((u) => { url = u; setImg(u) }).catch(() => {})
    return () => { if (url) URL.revokeObjectURL(url) }
  }, [r.id, r.has_document])
  const ai = r.ai_check ?? {}
  const decide = async (approve: boolean) => {
    if (!approve && !reason.trim()) { setErr(t('adm.vf.reasonNeeded')); return }
    setBusy(true); setErr('')
    try { await verificationsApi.decide(r.id, approve, reason); qc.invalidateQueries({ queryKey: ['verifications'] }) }
    catch { setErr(t('adm.vf.failed')) } finally { setBusy(false) }
  }
  const rec = ai.recommendation
  const fields = FIELD_ORDER.filter((k) => r.claimed[k] != null || ai.fields?.[k])
  return (
    <article className="card overflow-hidden grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="bg-ink/95 min-h-[16rem] flex items-center justify-center p-3">
        {img ? <a href={img} target="_blank" rel="noreferrer"><img src={img} alt={t('adm.vf.document')} className="max-h-[30rem] w-auto rounded" /></a>
          : <p className="text-white/60 text-sm px-6 text-center">{r.has_document ? <Loader2 className="animate-spin" /> : t('adm.vf.deleted')}</p>}
      </div>
      <div className="p-5 space-y-4">
        <header>
          <p className="text-[12px] font-semibold text-ink-muted">{t(`adm.vf.kind.${r.kind}` as any)} · {formatDate(r.created_at)}</p>
          <h2 className="text-lg font-extrabold">{r.user.name}</h2>
          <p className="text-[13px] text-ink-muted">{r.user.email} · {t(`vf.cat.${r.user.category}` as any)}{r.user.institution ? ` · ${r.user.institution}` : ''}</p>
        </header>

        {ai.status === 'checking' ? (
          <p className="text-[13px] text-ink-muted inline-flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> {t('adm.vf.checking')}</p>
        ) : ai.error ? (
          <p className="text-[13px] rounded-lg bg-paper border border-line px-3 py-2">{t('adm.vf.noAi')}</p>
        ) : rec && (
          <div className={`rounded-lg px-3 py-2 text-[13px] font-semibold inline-flex items-center gap-2 ${rec === 'approve' ? 'bg-ok-soft text-ok' : rec === 'reject' ? 'bg-bad-soft text-bad' : 'bg-paper text-ink border border-line'}`}>
            {rec === 'approve' ? <ShieldCheck size={15} /> : rec === 'reject' ? <ShieldAlert size={15} /> : <CircleHelp size={15} />} {t(`adm.vf.rec.${rec}` as any)}
          </div>
        )}

        {!ai.status && !ai.error && (
          <ul className="flex flex-wrap gap-1.5 text-[12px] font-semibold">
            {(['has_stamp', 'has_photo', 'has_signature'] as const).map((k) => (
              <li key={k} className={`rounded-full px-2.5 py-1 ${ai[k] ? 'bg-ok-soft text-ok' : 'bg-bad-soft text-bad'}`}>{ai[k] ? '✓' : '✗'} {t(`adm.vf.${k}` as any)}</li>
            ))}
            {r.kind === 'finki_index' && <li className={`rounded-full px-2.5 py-1 ${ai.is_finki ? 'bg-ok-soft text-ok' : 'bg-bad-soft text-bad'}`}>{ai.is_finki ? '✓' : '✗'} {t('adm.vf.isFinki')}</li>}
          </ul>
        )}

        <table className="w-full text-[13px]">
          <thead><tr className="text-left text-[11.5px] text-ink-muted"><th className="py-1 font-semibold">{t('adm.vf.field')}</th><th className="py-1 font-semibold">{t('adm.vf.typed')}</th><th className="py-1 font-semibold">{t('adm.vf.read')}</th><th /></tr></thead>
          <tbody className="divide-y divide-line-soft">
            {fields.map((k) => {
              const st = ai.fields?.[k]
              return (
                <tr key={k}>
                  <td className="py-1.5 pr-2 text-ink-muted">{t(`adm.vf.f.${k}` as any)}</td>
                  <td className="py-1.5 pr-2 font-medium">{r.claimed[k] ?? '—'}</td>
                  <td className="py-1.5 pr-2">{ai.read?.[k] ?? '—'}</td>
                  <td className="py-1.5 text-right whitespace-nowrap">{st && <span className={`text-[11px] font-bold ${st === 'match' ? 'text-ok' : st === 'mismatch' ? 'text-bad' : 'text-ink-faint'}`}>{t(`adm.vf.st.${st}` as any)}</span>}</td>
                </tr>
              )
            })}
            {r.claimed.embg_given && (
              <tr><td className="py-1.5 pr-2 text-ink-muted">{t('adm.vf.f.embg')}</td><td className="py-1.5 pr-2 text-ink-muted" colSpan={2}>{t('adm.vf.embgNotKept')}</td>
                <td className="py-1.5 text-right">{ai.fields?.embg && <span className={`text-[11px] font-bold ${ai.fields.embg === 'match' ? 'text-ok' : ai.fields.embg === 'mismatch' ? 'text-bad' : 'text-ink-faint'}`}>{t(`adm.vf.st.${ai.fields.embg}` as any)}</span>}</td></tr>
            )}
          </tbody>
        </table>
        {!!ai.tampering_signs?.length && (
          <div className="rounded-lg bg-bad-soft px-3 py-2 text-[13px]"><b className="text-bad">{t('adm.vf.tampering')}:</b> {ai.tampering_signs.join('; ')}</div>
        )}
        {ai.notes && <p className="text-[13px] text-ink-soft"><b>{t('adm.vf.notes')}:</b> {ai.notes}</p>}

        {r.status === 'pending' ? (
          <div className="space-y-2 pt-1">
            <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder={t('adm.vf.reasonPh')} aria-label={t('adm.vf.reason')} />
            {err && <p className="text-sm text-bad" role="alert">{err}</p>}
            <div className="flex gap-2">
              <button className="btn-primary" disabled={busy} onClick={() => decide(true)}><BadgeCheck size={15} /> {t('adm.vf.approve')}</button>
              <button className="btn-secondary" disabled={busy} onClick={() => decide(false)}><X size={15} /> {t('adm.vf.reject')}</button>
            </div>
            <p className="text-[12px] text-ink-muted">{t('adm.vf.afterDecision')}</p>
          </div>
        ) : (
          <p className="text-[13px] font-semibold">{t(`adm.vf.status.${r.status}` as any)}{r.decided_at ? ` · ${formatDate(r.decided_at)}` : ''}{r.reason ? ` — ${r.reason}` : ''}</p>
        )}
      </div>
    </article>
  )
}
