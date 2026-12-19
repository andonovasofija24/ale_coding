import { MutableRefObject, useEffect, useRef, useState } from 'react'
import { AlertTriangle, CircleX, Loader2 } from 'lucide-react'
import { tasksApi } from '../services/api'
import { useLanguage } from '../i18n/LanguageContext'

export interface Diagnostic { line: number; column: number; severity: 'error' | 'warning'; message: string }
export interface DiagnosticsState { items: Diagnostic[]; checking: boolean; checked: boolean }

const OWNER = 'ale-compiler'
const DELAY = 1200 // ms after the last key press

/**
 * Compiler errors and warnings while typing, like an IDE: after the student stops typing for a moment the code is
 * compiled on the server (never run) and the problems are underlined in the editor. Old answers are ignored, and
 * nothing happens when the check is turned off (e.g. an exam) or the server skips it (busy).
 */
export function useDiagnostics(taskId: string | undefined, code: string, enabled: boolean,
  editor: MutableRefObject<any>, monaco: MutableRefObject<any>): DiagnosticsState {
  const [state, setState] = useState<DiagnosticsState>({ items: [], checking: false, checked: false })
  const seq = useRef(0)
  const lastChecked = useRef<string | null>(null)

  useEffect(() => {
    const model = editor.current?.getModel?.()
    if (!enabled || !taskId) {
      if (model && monaco.current) monaco.current.editor.setModelMarkers(model, OWNER, [])
      setState({ items: [], checking: false, checked: false })
      return
    }
    if (code === lastChecked.current) return
    const id = ++seq.current
    const timer = setTimeout(async () => {
      setState((s) => ({ ...s, checking: true }))
      try {
        const r: { diagnostics: Diagnostic[]; skipped: boolean } = await tasksApi.check(taskId, code)
        if (id !== seq.current) return // the code changed meanwhile
        if (r.skipped) { setState((s) => ({ ...s, checking: false })); return }
        lastChecked.current = code
        const m = editor.current?.getModel?.()
        if (m && monaco.current) {
          const M = monaco.current
          M.editor.setModelMarkers(m, OWNER, r.diagnostics.map((x) => {
            const d = { ...x, line: Math.min(Math.max(1, x.line), m.getLineCount()) }
            const lineLen = m.getLineMaxColumn(d.line)
            const col = Math.min(d.column, lineLen)
            // underline the word at the column (or the rest of the line when there is none)
            const word = m.getWordAtPosition({ lineNumber: d.line, column: col })
            return {
              startLineNumber: d.line, endLineNumber: d.line,
              startColumn: word ? word.startColumn : col, endColumn: word ? word.endColumn : Math.max(col + 1, lineLen),
              message: d.message, source: 'compiler',
              severity: d.severity === 'error' ? M.MarkerSeverity.Error : M.MarkerSeverity.Warning,
            }
          }))
        }
        setState({ items: r.diagnostics, checking: false, checked: true })
      } catch {
        if (id === seq.current) setState((s) => ({ ...s, checking: false }))
      }
    }, DELAY)
    return () => clearTimeout(timer)
  }, [code, enabled, taskId, editor, monaco])

  return state
}

/** "2 errors · 1 warning" above the editor; a click opens the list of the compiler's / interpreter's messages
 *  (line, column, the message itself); a click on one jumps to it in the editor. */
export function DiagnosticsBadge({ d, editor }: { d: DiagnosticsState; editor: MutableRefObject<any> }) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLSpanElement>(null)
  const errors = d.items.filter((x) => x.severity === 'error')
  const warnings = d.items.length - errors.length
  // closes with Escape or a click outside
  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    const click = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('keydown', key); document.addEventListener('mousedown', click)
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('mousedown', click) }
  }, [open])
  useEffect(() => { if (!d.items.length) setOpen(false) }, [d.items.length])
  if (d.checking && !d.checked) return <span className="inline-flex items-center gap-1"><Loader2 size={12} className="animate-spin" /> {t('diag.checking')}</span>
  if (!d.checked) return null
  const go = (x: Diagnostic) => {
    if (!editor.current) return
    editor.current.revealLineInCenter(x.line)
    editor.current.setPosition({ lineNumber: x.line, column: x.column })
    editor.current.focus()
  }
  if (d.items.length === 0) {
    return <span className="text-ok font-semibold" title={t('diag.cleanHint')}>✓ {t('diag.clean')}</span>
  }
  const sorted = [...errors, ...d.items.filter((x) => x.severity !== 'error')]
  return (
    <span ref={box} className="relative">
      <button onClick={() => setOpen((o) => !o)} className="inline-flex items-center gap-2 font-semibold hover:underline"
        aria-expanded={open} aria-controls="diag-list" title={t('diag.open')}>
        {errors.length > 0 && <span className="inline-flex items-center gap-1 text-bad"><CircleX size={13} /> {errors.length === 1 ? t('diag.errorOne') : t('diag.errors', { n: errors.length })}</span>}
        {warnings > 0 && <span className="inline-flex items-center gap-1 text-[#9A6700]"><AlertTriangle size={13} /> {warnings === 1 ? t('diag.warningOne') : t('diag.warnings', { n: warnings })}</span>}
        {d.checking && <Loader2 size={12} className="animate-spin text-ink-muted" />}
      </button>
      {open && (
        <div id="diag-list" role="dialog" aria-label={t('diag.listTitle')}
          className="absolute right-0 top-full mt-2 z-40 w-[min(34rem,92vw)] card-stamp p-0 overflow-hidden text-left normal-case">
          <div className="px-4 py-2.5 border-b border-line-soft flex items-center gap-2 bg-paper">
            <span className="text-[13px] font-extrabold text-ink">{t('diag.listTitle')}</span>
            <span className="text-[11.5px] text-ink-muted">{t('diag.listHint')}</span>
          </div>
          <ul className="max-h-[50vh] overflow-auto divide-y divide-line-soft">
            {sorted.map((x, i) => {
              const err = x.severity === 'error'
              return (
                <li key={i}>
                  <button type="button" onClick={() => { go(x); setOpen(false) }}
                    className="w-full text-left px-4 py-2.5 hover:bg-paper focus:bg-paper flex gap-3">
                    <span className={`shrink-0 mt-0.5 ${err ? 'text-bad' : 'text-[#9A6700]'}`}>{err ? <CircleX size={15} /> : <AlertTriangle size={15} />}</span>
                    <span className="min-w-0">
                      <span className="block text-[12px] font-bold text-ink">
                        {err ? t('diag.kindError') : t('diag.kindWarning')} · {t('diag.at', { line: x.line, col: x.column })}
                      </span>
                      <span className="block mt-0.5 font-mono text-[12.5px] text-ink-soft whitespace-pre-wrap break-words">{x.message}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </span>
  )
}
