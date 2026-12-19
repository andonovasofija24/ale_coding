import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, CircleStop, Loader2, Play, Plus, Radio, RotateCcw, Trash2, Users, X } from 'lucide-react'
import { focusApi, subjectsApi } from '../services/api'
import { useLanguage } from '../i18n/LanguageContext'
import { SubjectDetail } from '../types'
import { FocusCard } from './FocusActive'
import LangChip from './LangChip'

/** The FocusLab tab of a subject: a teacher opens / ends sessions with tasks from the bank; a student of the subject
 *  joins the ones going on (and sees the ones they took part in). */
export default function FocusSubject({ s }: { s: SubjectDetail }) {
  const { t, lang } = useLanguage()
  const loc = lang === 'mk' ? 'mk-MK' : 'en-GB'
  const qc = useQueryClient()
  const { data, isLoading } = useQuery({ queryKey: ['focus-subject', s.id], queryFn: () => focusApi.ofSubject(s.id), refetchInterval: 20_000 })
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  // a session opened, ended, reopened or deleted also changes the subject's task list (the sessions next to each task)
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['focus-subject', s.id] }); qc.invalidateQueries({ queryKey: ['focus-active'] })
    qc.invalidateQueries({ queryKey: ['subject', s.id] })
  }
  const act = async (id: string, f: () => Promise<unknown>) => { setBusy(id); try { await f(); refresh() } finally { setBusy(null) } }

  if (isLoading || !data) return <div className="py-10 flex justify-center text-ink-muted"><Loader2 className="animate-spin" /></div>
  const active = data.sessions.filter((x) => x.active)
  const past = data.sessions.filter((x) => !x.active)

  if (!data.staff && !data.takes_part) return <NotMine s={s} onAdded={refresh} />

  return (
    <div>
      <div className="flex flex-wrap items-start gap-3">
        <p className="text-[13px] text-ink-muted mr-auto max-w-xl">{data.staff ? t('focus.leadTeacher') : t('focus.leadStudent')}</p>
        {data.staff && !creating && <button className="btn-primary" onClick={() => setCreating(true)}><Plus size={15} /> {t('focus.new')}</button>}
      </div>
      {creating && <NewSession s={s} onClose={() => setCreating(false)} onOpened={refresh} />}

      <h3 className="mt-6 font-extrabold inline-flex items-center gap-2"><Radio size={15} className="text-bad" /> {t('focus.activeTitle')}</h3>
      {active.length === 0 ? <p className="mt-2 card px-4 py-5 text-[13.5px] text-ink-muted">{data.staff ? t('focus.noneActiveTeacher') : t('focus.noneActive')}</p> : (
        <ul className="mt-3 space-y-3">
          {active.map((x) => (
            <li key={x.id} className="space-y-2">
              <FocusCard s={x} staff={data.staff} />
              {data.staff && (
                <div className="flex flex-wrap gap-2 pl-1">
                  <button className="btn-secondary btn-sm" disabled={busy === x.id}
                    onClick={() => confirm(t('focus.endConfirm')) && act(x.id, () => focusApi.end(x.id))}>
                    {busy === x.id ? <Loader2 size={13} className="animate-spin" /> : <CircleStop size={13} />} {t('focus.end')}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {past.length > 0 && <>
        <h3 className="mt-8 font-extrabold">{t('focus.pastTitle')}</h3>
        <p className="text-[12.5px] text-ink-muted">{t('focus.pastHint')}</p>
        <ul className="mt-3 card divide-y divide-line-soft">
          {past.map((x) => (
            <li key={x.id} className="px-4 py-3 flex flex-wrap items-center gap-3">
              <Link to={`/subjects/${s.id}/focus/${x.id}`} className="min-w-0 flex-1">
                <span className="block font-semibold truncate hover:text-cobalt">{x.title || t('focus.untitled')}</span>
                <span className="text-[12px] text-ink-muted">{new Date(x.created_at).toLocaleString(loc, { dateStyle: 'medium', timeStyle: 'short' })} · {t('focus.tasksN', { n: x.tasks })} · {t('focus.peopleN', { n: x.participants })}</span>
              </Link>
              {data.staff && <>
                <button className="btn-ghost btn-sm" disabled={busy === x.id} onClick={() => act(x.id, () => focusApi.reopen(x.id))}><RotateCcw size={13} /> {t('focus.reopen')}</button>
                <button className="btn-ghost btn-sm text-bad" disabled={busy === x.id}
                  onClick={() => confirm(t('focus.deleteConfirm')) && act(x.id, () => focusApi.remove(x.id))} aria-label={t('focus.delete')}><Trash2 size={13} /></button>
              </>}
            </li>
          ))}
        </ul>
      </>}
    </div>
  )
}

/** A student who doesn't take part in the subject: say so, and add it in one click. */
function NotMine({ s, onAdded }: { s: SubjectDetail; onAdded: () => void }) {
  const { t } = useLanguage()
  const qc = useQueryClient()
  const [busy, setBusy] = useState(false)
  const add = async () => {
    setBusy(true)
    try {
      const mine = await subjectsApi.mine()
      await subjectsApi.setMine([...new Set([...mine.subject_ids, s.id])])
      qc.invalidateQueries({ queryKey: ['subjects'] }); qc.invalidateQueries({ queryKey: ['my-subjects'] }); onAdded()
    } finally { setBusy(false) }
  }
  return (
    <div className="mx-auto max-w-xl card-stamp p-6">
      <span className="inline-flex w-12 h-12 rounded-xl bg-marker-soft border-2 border-ink items-center justify-center"><Users size={22} /></span>
      <h3 className="mt-4 text-lg font-extrabold">{t('focus.notMineTitle')}</h3>
      <p className="mt-1.5 text-[14px] text-ink-soft">{t('focus.notMineText', { name: s.name })}</p>
      <button className="mt-4 btn-primary btn-sm" disabled={busy} onClick={add}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} {t('focus.addMine')}</button>
    </div>
  )
}

/** Opening a session: a title, a note for the students, and the tasks (posted tasks of the subject's bank). */
function NewSession({ s, onClose, onOpened }: { s: SubjectDetail; onClose: () => void; onOpened: () => void }) {
  const { t, tError, lang } = useLanguage()
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const example = t('focus.defaultTitle', { date: new Date().toLocaleDateString(lang === 'mk' ? 'mk-MK' : 'en-GB') })
  const [note, setNote] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
  const open = async () => {
    if (!title.trim()) { setErr(t('focus.titleNeeded')); document.getElementById('fs-title')?.focus(); return }
    if (!picked.length) { setErr(t('focus.pickTasks')); return }
    setBusy(true); setErr('')
    try {
      const r = await focusApi.open(s.id, { title: title.trim(), note: note.trim(), task_ids: picked })
      onOpened(); onClose()
      navigate(`/subjects/${s.id}/focus/${r.id}`)
    } catch (e: any) {
      const d = e.response?.data?.detail
      setErr(d?.code === 'focus.draftTasks' ? t('focus.draftTasks', { titles: d.titles.join(', ') }) : tError(d, 'focus.openFailed'))
    } finally { setBusy(false) }
  }
  return (
    <section className="mt-4 card-stamp p-5" aria-labelledby="new-focus">
      <div className="flex items-start gap-3">
        <h3 id="new-focus" className="font-extrabold text-lg mr-auto">{t('focus.new')}</h3>
        <button className="p-1 text-ink-muted hover:text-ink" onClick={onClose} aria-label={t('bulk.cancel')}><X size={16} /></button>
      </div>
      <p className="mt-1 text-[12.5px] text-ink-muted">{t('focus.newHint')}</p>
      <div className="mt-4 grid sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="fs-title" className="field-label">{t('focus.titleLabel')} <span className="text-bad">*</span></label>
          <input id="fs-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required
            placeholder={t('focus.titlePh', { example })} aria-describedby="fs-title-hint" />
          <p id="fs-title-hint" className="mt-1 text-[12px] text-ink-muted">{t('focus.titleHint')}</p>
        </div>
        <div>
          <label htmlFor="fs-note" className="field-label">{t('focus.noteLabel')}</label>
          <input id="fs-note" className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder={t('focus.notePh')} />
        </div>
      </div>
      <p className="mt-4 field-label">{t('focus.tasksLabel')} <span className="text-ink-muted font-normal">({picked.length})</span></p>
      {s.tasks.length === 0 ? <p className="text-[13px] text-ink-muted">{t('focus.noBankTasks')}</p> : (
        <ul className="max-h-72 overflow-auto rounded-xl border-2 border-line divide-y divide-line-soft">
          {s.tasks.map((x) => {
            const draft = x.is_public === false
            const n = picked.indexOf(x.id)
            return (
              <li key={x.id}>
                <label className={`flex items-center gap-3 px-3 py-2 ${draft ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:bg-paper'}`} title={draft ? t('focus.draftHint') : undefined}>
                  <input type="checkbox" className="w-4 h-4 accent-[#1A2233]" disabled={draft} checked={n >= 0} onChange={() => toggle(x.id)} />
                  <span className="w-5 text-[12px] font-bold tabular-nums text-ink-muted">{n >= 0 ? n + 1 : ''}</span>
                  <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{x.title}</span>
                  <LangChip lang={x.language} />
                  {draft && <span className="text-[11px] font-semibold text-obj">{t('draft.badge')}</span>}
                  {x.week && <span className="text-[11px] text-ink-muted">{t('plan.weekN', { n: x.week })}</span>}
                </label>
              </li>
            )
          })}
        </ul>
      )}
      {err && <p role="alert" className="mt-3 text-sm text-bad bg-bad-soft rounded-lg px-3 py-2">{err}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button className="btn-primary" disabled={busy} onClick={open}>{busy ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />} {t('focus.openNow')}</button>
        <span className="text-[12.5px] text-ink-muted inline-flex items-center gap-1"><Check size={13} /> {t('focus.startsNow')}</span>
      </div>
    </section>
  )
}
