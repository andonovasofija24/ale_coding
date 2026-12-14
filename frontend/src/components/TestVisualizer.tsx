import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Eye, Loader2, X, AlertTriangle, RotateCcw, HelpCircle, Lightbulb, Crosshair, CornerDownRight, Check, Undo2 } from 'lucide-react'
import { tasksApi } from '../services/api'
import { useLanguage } from '../i18n/LanguageContext'
import { TestCase, TestVisualization, VizCall, VizFrame, VizNode, VizPointer, VizRange, VizStructure } from '../types'
import ResultTable from './ResultTable'

interface Props {
  taskId: string
  testCase: TestCase
  testNumber: number
  onClose: () => void
  /** SQL: outputs are result tables. */
  tables?: boolean
}

/** Modal that steps through an AI-generated trace of one visible example test. */
export default function TestVisualizer({ taskId, testCase, testNumber, onClose, tables = false }: Props) {
  const { t, lang, tError } = useLanguage()
  const [idx, setIdx] = useState(0)

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery<TestVisualization>({
    queryKey: ['viz', taskId, testCase.id, lang],
    queryFn: () => tasksApi.visualize(taskId, testCase.id),
    staleTime: Infinity,
    retry: 0,
  })

  const frames = data?.frames ?? []
  const at = Math.min(idx, Math.max(frames.length - 1, 0))
  const frame = frames[at]
  const prev = at > 0 ? frames[at - 1] : undefined

  useEffect(() => setIdx(0), [data])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') setIdx((i) => Math.min(i + 1, frames.length - 1))
      if (e.key === 'ArrowLeft') setIdx((i) => Math.max(i - 1, 0))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [frames.length, onClose])

  const isStdin = testCase.type === 'stdin_stdout'
  const sourceLines = (isStdin ? testCase.stdin : testCase.test_code).replace(/\n$/, '').split('\n')

  return (
    <div className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-[2px] flex items-center justify-center p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className="bg-surface rounded-2xl shadow-modal w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center gap-2 px-5 py-3 border-b border-line-soft">
          <Eye size={16} className="text-cobalt" />
          <h2 className="font-semibold text-ink">{t('viz.title', { n: testNumber })}</h2>
          <button onClick={onClose} className="ml-auto text-ink-faint hover:text-ink-soft" aria-label={t('viz.close')}>
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        {isLoading || (isFetching && !data) ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 py-20 text-ink-muted text-sm">
            <Loader2 className="animate-spin text-cobalt" size={24} />
            {t('viz.loading')}
          </div>
        ) : isError || !frame ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 py-20 text-sm">
            <AlertTriangle className="text-marker-deep" size={24} />
            <p className="text-ink-soft">{tError((error as any)?.response?.data?.detail, 'viz.error')}</p>
            <button onClick={() => refetch()} className="btn-secondary text-sm py-1.5 px-3">
              <RotateCcw size={13} /> {t('viz.retry')}
            </button>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto grid md:grid-cols-2 gap-px bg-line-soft">
            {/* Left: test source with current line */}
            <div className="bg-surface p-5 space-y-4">
              <div>
                <p className="panel-title mb-2">
                  {isStdin ? t('viz.input') : tables ? t('viz.testData') : t('viz.testCode')}
                </p>
                <div className="rounded-lg bg-ink text-white/90 font-mono text-xs py-2 overflow-x-auto">
                  {sourceLines.map((ln, i) => {
                    const active = frame.line === i + 1
                    return (
                      <div
                        key={i}
                        className={`flex gap-3 px-3 py-0.5 ${active ? 'bg-marker text-ink font-medium' : ''}`}
                      >
                        <span className={`select-none w-4 text-right ${active ? 'text-ink' : 'text-white/35'}`}>
                          {active ? '▶' : i + 1}
                        </span>
                        <span className="whitespace-pre">{ln || ' '}</span>
                      </div>
                    )
                  })}
                </div>
                {frame.line === 0 && frame.code && (
                  <p className="mt-2 text-xs text-ink-muted font-mono">▶ {frame.code}</p>
                )}
              </div>

              <div>
                <p className="panel-title mb-2">{t('viz.expected')}</p>
                {tables ? <ResultTable text={testCase.expected_output} tone="ok" /> : (
                  <pre className="rounded-lg bg-paper/70 border border-line-soft px-3 py-2 font-mono text-xs text-ok whitespace-pre-wrap">
                    {testCase.expected_output}
                  </pre>
                )}
              </div>
            </div>

            {/* Right: state after this frame */}
            <div className="bg-surface p-5 space-y-4">
              {frame.phase && (
                <p className="inline-flex items-center gap-1.5 rounded-full bg-ink text-white text-[12px] font-bold px-2.5 py-0.5">{frame.phase}</p>
              )}
              <div className="rounded-lg bg-marker-soft border border-marker/50 px-3.5 py-2.5 text-[14.5px] text-ink leading-relaxed">
                {frame.explanation}
              </div>
              {frame.why && (
                <div className="rounded-lg border-l-4 border-cobalt bg-cobalt-soft/60 px-3 py-2">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-cobalt flex items-center gap-1"><HelpCircle size={12} /> {t('viz.why')}</p>
                  <p className="mt-0.5 text-[13.5px] leading-relaxed text-ink">{frame.why}</p>
                </div>
              )}
              {frame.tip && (
                <div className="rounded-lg border-l-4 border-marker bg-paper px-3 py-2">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-marker-deep flex items-center gap-1"><Lightbulb size={12} /> {t('viz.tip')}</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-ink-soft">{frame.tip}</p>
                </div>
              )}

              {frame.exception && (
                <div className="rounded-lg bg-bad-soft px-3 py-2 text-xs text-bad flex gap-2">
                  <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                  <span><b>{t('viz.exception')}</b> {frame.exception}</span>
                </div>
              )}

              <FrameContext frame={frame} prev={prev} />

              {frame.structures.length > 0 && (
                <div>
                  <p className="panel-title mb-2">{t('viz.state')}</p>
                  <div className="flex flex-wrap gap-4 items-start">
                    {frame.structures.map((st, i) => (
                      <Structure key={`${st.name}-${i}`} s={st} before={prev?.structures.find((p) => p.name === st.name && p.kind === st.kind)}
                        focus={!!frame.focus && frame.focus === st.name} focusIndex={frame.focus_index ?? -1} focusField={frame.focus_field ?? ''} />
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="panel-title mb-2">{tables ? t('viz.result') : t('viz.output')}</p>
                {tables ? (
                  frame.output ? <ResultTable text={frame.output} /> : <p className="text-xs text-ink-muted">{t('viz.noResultYet')}</p>
                ) : (
                  <pre className="rounded-lg bg-ink text-[#9BE3BF] font-mono text-xs px-3 py-2 min-h-[2.5rem] whitespace-pre-wrap">
                    {frame.output || <span className="text-ink-muted">{t('viz.noOutput')}</span>}
                  </pre>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Footer: stepper */}
        {frames.length > 0 && !isError && (
          <div className="flex items-center gap-3 px-5 py-3 border-t border-line-soft">
            <button
              onClick={() => setIdx((i) => Math.max(i - 1, 0))}
              disabled={idx === 0}
              className="btn-secondary text-sm py-1.5 px-3"
            >
              <ChevronLeft size={14} /> {t('viz.prev')}
            </button>
            <div className="flex-1 flex flex-col items-center gap-1.5">
              <span className="text-xs text-ink-muted">{t('viz.stepOf', { n: idx + 1, total: frames.length })}</span>
              {frames.length > 30 ? (
                <input type="range" min={0} max={frames.length - 1} value={at} onChange={(e) => setIdx(Number(e.target.value))}
                  className="w-full max-w-xs accent-ink" aria-label={t('viz.stepOf', { n: at + 1, total: frames.length })} />
              ) : (
              <div className="flex gap-1 flex-wrap justify-center">
                {frames.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => setIdx(i)}
                    aria-label={t('viz.stepOf', { n: i + 1, total: frames.length })}
                    className={`h-1.5 rounded-full transition-all ${i === idx ? 'w-5 bg-ink' : 'w-1.5 bg-line hover:bg-ink-faint'}`}
                  />
                ))}
              </div>
              )}
            </div>
            <button
              onClick={() => setIdx((i) => Math.min(i + 1, frames.length - 1))}
              disabled={idx >= frames.length - 1}
              className="btn-primary text-sm py-1.5 px-3"
            >
              {t('viz.next')} <ChevronRight size={14} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function cellClass(highlighted: boolean, focused = false) {
  return focused
    ? 'border-cobalt bg-cobalt-soft text-ink font-bold ring-2 ring-cobalt/40 z-10'
    : highlighted
      ? 'border-ink bg-marker text-ink font-bold'
      : 'border-line bg-surface text-ink'
}

/** One structure. `focus`: it is what is being processed right now (ringed, "now" badge; the item `focusIndex` /
 *  field `focusField` in it is marked). `before`: the same structure in the previous moment (to show what was). */
function Structure(props: { s: VizStructure; before?: VizStructure; focus?: boolean; focusIndex?: number; focusField?: string }) {
  const body = <StructureBody {...props} />
  if (!props.focus) return body
  return (
    <div className="relative rounded-lg border-2 border-cobalt bg-cobalt-soft/30 px-2 pb-1.5 pt-3.5 -mx-2 -mb-1.5">
      <span className="absolute -top-2.5 left-2 inline-flex items-center gap-1 rounded-full bg-cobalt text-white text-[10px] font-bold px-1.5 py-0.5 animate-pulse">
        <Crosshair size={10} /> <NowLabel />
      </span>
      {body}
    </div>
  )
}

function NowLabel() {
  const { t } = useLanguage()
  return <>{t('viz.now')}</>
}

function StructureBody({ s, before, focus = false, focusIndex = -1, focusField = '' }: { s: VizStructure; before?: VizStructure; focus?: boolean; focusIndex?: number; focusField?: string }) {
  const { t } = useLanguage()
  const fi = focus ? focusIndex : -1
  const label = (
    <div className="text-xs text-ink-muted mb-1 font-mono">
      {s.type ? <span className="text-obj">{s.type} </span> : null}
      {s.name}
    </div>
  )
  const was = (now: string, old?: string) => old !== undefined && old !== now
    ? <span className="block text-[10px] text-ink-faint font-mono line-through" title={t('viz.was')}>{old}</span> : null

  if (s.kind === 'stack') {
    // items are bottom -> top; draw top first
    const order = s.items.map((v, i) => ({ v, i })).reverse()
    return (
      <div>
        {label}
        <div className="flex flex-col items-start">
          {order.length === 0 && (
            <div className="w-20 h-9 border-2 border-dashed border-line rounded flex items-center justify-center text-[11px] text-ink-faint">
              {t('viz.empty')}
            </div>
          )}
          {order.map(({ v, i }, k) => (
            <div key={i} className="flex items-center gap-2">
              <div className={`w-20 h-9 border-2 -mt-px flex items-center justify-center font-mono text-sm ${cellClass(s.highlight.includes(i), i === fi)} ${k === 0 ? 'rounded-t' : ''} ${k === order.length - 1 ? 'rounded-b' : ''}`}>
                {v}
              </div>
              {k === 0 && <span className="text-[11px] text-ink-muted">← {t('viz.top')}</span>}
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (s.kind === 'array' || s.kind === 'queue') {
    return (
      <div>
        {label}
        {s.items.length === 0 ? (
          <div className="h-9 px-3 border-2 border-dashed border-line rounded flex items-center text-[11px] text-ink-faint">
            {t('viz.empty')}
          </div>
        ) : (
          <>
          <div className="flex">
            {s.items.map((v, i) => (
              <div key={i} className="flex flex-col items-center">
                <div className={`min-w-[2.25rem] h-9 px-2 border-2 -ml-px flex items-center justify-center font-mono text-sm ${cellClass(s.highlight.includes(i), i === fi)} ${
                  !s.highlight.includes(i) && i !== fi ? rangeCell(s.ranges, i) : ''} ${i === 0 ? 'rounded-l' : ''} ${i === s.items.length - 1 ? 'rounded-r' : ''}`}>
                  {v}
                </div>
                <RangeBar ranges={s.ranges} index={i} />
                <span className={`text-[10px] mt-0.5 ${i === fi ? 'text-cobalt font-bold' : 'text-ink-faint'}`}>
                  {i === fi ? '▲' : s.kind === 'queue' ? (i === 0 ? t('viz.front') : i === s.items.length - 1 ? t('viz.back') : '') : i}
                </span>
                <Pointers pointers={s.pointers} index={i} />
              </div>
            ))}
          </div>
          <RangeLegend ranges={s.ranges} />
          </>
        )}
      </div>
    )
  }

  if (s.kind === 'buckets') return <div className="min-w-0 max-w-full overflow-x-auto">{label}<BucketsView s={s} /></div>
  if (s.kind === 'graph') return <div className="min-w-0 max-w-full overflow-x-auto">{label}<GraphView s={s} /></div>
  if (s.kind === 'canvas') return <div className="min-w-0 max-w-full">{label}<CanvasView s={s} /></div>

  if (s.kind === 'table') {
    const text = [s.columns.join(' | '), ...s.rows.map((r) => r.join(' | '))].join('\n')
    return (
      <div className="min-w-0 max-w-full">
        {label}
        <ResultTable text={text} highlight={fi >= 0 ? [...s.highlight, fi] : s.highlight} emptyLabel={t('viz.emptyTable')} />
      </div>
    )
  }

  if (s.kind === 'object') {
    return (
      <div className="rounded-lg border-2 border-obj/30 bg-obj-soft min-w-[8rem]">
        <div className="px-3 py-1 border-b border-obj/30 text-xs font-mono">
          <span className="text-obj">{s.type || 'object'}</span> {s.name}
          {s.id && <span className="ml-1.5 rounded bg-cobalt text-white px-1 text-[10px] font-bold">{s.id}</span>}
        </div>
        <table className="text-xs font-mono">
          <tbody>
            {s.fields.map((f, i) => {
              const on = focus && focusField === f.name
              return (
                <tr key={i} className={on ? 'bg-cobalt-soft' : ''}>
                  <td className={`px-3 py-0.5 ${on ? 'text-cobalt font-bold' : 'text-ink-muted'}`}>{on ? '▶ ' : ''}{f.name}</td>
                  <td className="px-3 py-0.5 text-ink"><Ref v={f.value} />{was(f.value, before?.fields.find((x) => x.name === f.name)?.value)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    )
  }

  if (s.kind === 'linked') {
    return (
      <div>
        {label}
        {s.items.length === 0 ? <div className="h-9 px-3 border-2 border-dashed border-line rounded flex items-center text-[11px] text-ink-faint">null</div> : (
          <div className="flex items-start flex-wrap gap-y-3">
            {s.items.map((v, i) => (
              <div key={i} className="flex items-start">
                <div className="flex flex-col items-center">
                  <div className={`flex h-9 border-2 rounded overflow-hidden font-mono text-sm ${cellClass(s.highlight.includes(i), i === fi)}`}>
                    <span className="px-2.5 flex items-center">{v}</span>
                    <span className="w-4 border-l-2 border-inherit bg-black/5" aria-hidden />
                  </div>
                  <Pointers pointers={s.pointers} index={i} />
                </div>
                <span className="h-9 flex items-center px-1 text-ink-muted" aria-hidden>→</span>
              </div>
            ))}
            <span className="h-9 flex items-center font-mono text-[11px] text-ink-faint">null</span>
          </div>
        )}
      </div>
    )
  }

  if (s.kind === 'matrix') {
    return (
      <div className="min-w-0 max-w-full overflow-x-auto">
        {label}
        <MatrixView s={s} before={before} focusRow={fi} />
      </div>
    )
  }

  if (s.kind === 'map') {
    const entries = s.entries ?? []
    const old = new Map((before?.entries ?? []).map((e) => [e.key, e.value]))
    return (
      <div className="rounded-lg border-2 border-line bg-surface min-w-[9rem] overflow-hidden">
        <div className="px-3 py-1 border-b-2 border-line text-xs font-mono bg-paper/70">
          <span className="text-obj">{s.type || 'map'}</span> {s.name}
        </div>
        {entries.length === 0 ? <p className="px-3 py-2 text-[11px] text-ink-faint">{t('viz.empty')}</p> : (
          <table className="text-xs font-mono w-full">
            <tbody>
              {entries.map((e, i) => {
                const on = s.highlight.includes(i) || i === fi
                const isNew = before && !old.has(e.key)
                return (
                  <tr key={e.key} className={on ? 'bg-marker' : isNew ? 'bg-ok/10' : ''}>
                    <td className="px-3 py-1 font-bold border-r border-line-soft">{e.key}</td>
                    <td className="px-3 py-1">{e.value}{was(e.value, old.get(e.key))}{isNew && <span className="ml-1.5 text-[10px] text-ok font-sans font-bold">{t('viz.new')}</span>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    )
  }

  if (s.kind === 'tree') {
    return (
      <div className="min-w-0 max-w-full overflow-x-auto">
        {label}
        <TreeView nodes={s.nodes ?? []} marked={s.marked ?? []} />
      </div>
    )
  }

  // value
  return (
    <div>
      {label}
      <div className={`min-h-9 px-3 py-1 border-2 rounded flex flex-col justify-center font-mono text-sm text-ink ${
        focus ? 'border-cobalt bg-cobalt-soft font-bold' : before && before.value !== s.value ? 'border-ink bg-marker' : 'border-line bg-surface'}`}>
        <Ref v={s.value} />
        {was(s.value, before?.value)}
      </div>
    </div>
  )
}

/** A value that is a reference to an object ("→#1"): drawn as an arrow chip with the object's id. */
function Ref({ v }: { v: string }) {
  const m = /^→\s*(.+)$/.exec(v ?? '')
  if (!m) return <>{v}</>
  return <span className="inline-flex items-center gap-0.5 rounded bg-cobalt-soft text-cobalt font-bold px-1">→ {m[1]}</span>
}

const RANGE_BAR: Record<string, string> = { done: 'bg-ok', active: 'bg-cobalt', muted: 'bg-line' }
const rangeAt = (ranges: VizRange[] | undefined, i: number) => (ranges ?? []).find((r) => r.from <= i && i <= r.to)
const rangeCell = (ranges: VizRange[] | undefined, i: number) => {
  const r = rangeAt(ranges, i)
  return r?.tone === 'done' ? 'bg-ok/15' : r?.tone === 'muted' ? 'opacity-40' : ''
}

/** Under each cell: the colour of the marked part it belongs to (sorted part, window, lo..hi). */
function RangeBar({ ranges, index }: { ranges?: VizRange[]; index: number }) {
  if (!ranges?.length) return null
  const r = rangeAt(ranges, index)
  return <span className={`mt-0.5 h-1 w-full -ml-px ${r ? RANGE_BAR[r.tone] ?? RANGE_BAR.active : ''}`} aria-hidden />
}

function RangeLegend({ ranges }: { ranges?: VizRange[] }) {
  if (!ranges?.length) return null
  return (
    <div className="mt-1 flex flex-wrap gap-x-3 text-[11px] text-ink-muted">
      {ranges.map((r, k) => (
        <span key={k} className="inline-flex items-center gap-1">
          <span className={`inline-block w-3 h-1 rounded ${RANGE_BAR[r.tone] ?? RANGE_BAR.active}`} />
          {r.label || r.tone} <span className="font-mono text-ink-faint">[{r.from}..{r.to}]</span>
        </span>
      ))}
    </div>
  )
}

/** A hash table with separate chaining: one row per bucket, its chain as linked boxes. */
function BucketsView({ s }: { s: VizStructure }) {
  const hit = (b: number, k: number) => (s.cells ?? []).some(([x, y]) => x === b && y === k)
  return (
    <div className="rounded-lg border-2 border-line bg-surface p-1.5 space-y-1">
      {(s.buckets ?? []).map((chain, b) => {
        const on = (s.cells ?? []).some(([x]) => x === b)
        return (
          <div key={b} className="flex items-center gap-1.5">
            <span className={`w-7 h-7 shrink-0 rounded border-2 flex items-center justify-center font-mono text-[11px] ${on ? 'border-cobalt bg-cobalt-soft text-cobalt font-bold' : 'border-line bg-paper text-ink-muted'}`}>{b}</span>
            {chain.length === 0 ? <span className="font-mono text-[11px] text-ink-faint">—</span> : chain.map((v, k) => (
              <span key={k} className="flex items-center gap-1">
                <span className="text-ink-faint text-[11px]" aria-hidden>→</span>
                <span className={`min-w-[2rem] h-7 px-1.5 rounded border-2 flex items-center justify-center font-mono text-[12.5px] ${cellClass(hit(b, k))}`}>{v}</span>
              </span>
            ))}
          </div>
        )
      })}
    </div>
  )
}

const NODE_CLS: Record<string, string> = {
  current: 'fill-cobalt-soft stroke-cobalt', frontier: 'fill-marker-soft stroke-marker-deep', visited: 'fill-ok/20 stroke-ok',
  done: 'fill-ok/45 stroke-ok', '': 'fill-surface stroke-line',
}

/** A graph: the nodes on a circle (in the order given, so they don't move between steps), the edges with weights,
 *  the states of nodes (current / waiting / visited / done) and edges (examined now / chosen), notes (distances). */
function GraphView({ s }: { s: VizStructure }) {
  const { t } = useLanguage()
  const nodes = s.nodes ?? [], edges = s.edges ?? []
  if (!nodes.length) return <div className="h-9 px-3 border-2 border-dashed border-line rounded flex items-center text-[11px] text-ink-faint">{t('viz.empty')}</div>
  const n = nodes.length, R = 18
  const ring = n === 1 ? 0 : Math.max(62, n * 15)
  const W = 2 * ring + 2 * R + 60, H = 2 * ring + 2 * R + 44
  const pos = new Map(nodes.map((nd, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n
    return [nd.id, { x: W / 2 + ring * Math.cos(a), y: H / 2 + ring * Math.sin(a), a }]
  }))
  const both = new Set(edges.map((e) => `${e.from}>${e.to}`))
  const states = [...new Set(nodes.map((nd) => nd.state ?? '').filter(Boolean))]
  return (
    <div>
      <svg width={W} height={H} className="block" role="img" aria-label={nodes.map((nd) => nd.label + (nd.note ? ` (${nd.note})` : '')).join(', ')}>
        <defs>
          {['line', 'active', 'tree'].map((k) => (
            <marker key={k} id={`ah-${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" className={k === 'active' ? 'fill-marker-deep' : k === 'tree' ? 'fill-cobalt' : 'fill-ink-faint'} />
            </marker>
          ))}
        </defs>
        {edges.map((e, k) => {
          const a = pos.get(e.from)!, b = pos.get(e.to)!
          const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1
          // two opposite directed edges: bend them apart
          const bend = s.directed && both.has(`${e.to}>${e.from}`) ? 14 : 0
          const nx = -dy / d, ny = dx / d
          const x1 = a.x + (dx / d) * R, y1 = a.y + (dy / d) * R, x2 = b.x - (dx / d) * (R + (s.directed ? 3 : 0)), y2 = b.y - (dy / d) * (R + (s.directed ? 3 : 0))
          const cx = (x1 + x2) / 2 + nx * bend, cy = (y1 + y2) / 2 + ny * bend
          const kind = e.state === 'active' ? 'active' : e.state === 'tree' ? 'tree' : 'line'
          return (
            <g key={k}>
              <path d={`M${x1},${y1} Q${cx},${cy} ${x2},${y2}`} fill="none" strokeWidth={kind === 'line' ? 2 : 3.5}
                strokeDasharray={kind === 'active' ? '6 4' : undefined}
                className={kind === 'active' ? 'stroke-marker-deep' : kind === 'tree' ? 'stroke-cobalt' : 'stroke-line'}
                markerEnd={s.directed ? `url(#ah-${kind})` : undefined} />
              {e.label && (
                <text x={(x1 + x2) / 2 + nx * (bend + 8)} y={(y1 + y2) / 2 + ny * (bend + 8)} textAnchor="middle" dominantBaseline="central"
                  stroke="white" strokeWidth={4} paintOrder="stroke" className="font-mono text-[11px] font-bold fill-ink-soft">{e.label}</text>
              )}
            </g>
          )
        })}
        {nodes.map((nd) => {
          const p = pos.get(nd.id)!
          const st = nd.state ?? ''
          return (
            <g key={nd.id}>
              <circle cx={p.x} cy={p.y} r={R} strokeWidth={st === 'current' ? 3.5 : 2} className={NODE_CLS[st] ?? NODE_CLS['']} />
              <text x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central" className={`font-mono text-[12px] fill-ink ${st === 'current' ? 'font-bold' : ''}`}>
                {nd.label.length > 4 ? nd.label.slice(0, 3) + '…' : nd.label}
              </text>
              {nd.note && (
                <text x={p.x + Math.cos(p.a) * (R + 13)} y={p.y + Math.sin(p.a) * (R + 11)} textAnchor="middle" dominantBaseline="central"
                  stroke="white" strokeWidth={4} paintOrder="stroke" className="font-mono text-[11px] font-bold fill-cobalt">{nd.note}</text>
              )}
            </g>
          )
        })}
      </svg>
      {states.length > 0 && (
        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-ink-muted">
          {states.map((st) => (
            <span key={st} className="inline-flex items-center gap-1">
              <svg width="12" height="12" aria-hidden><circle cx="6" cy="6" r="5" strokeWidth="2" className={NODE_CLS[st]} /></svg>{t(`viz.node.${st}` as any)}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

const SHAPE_CLS: Record<string, string> = {
  main: 'stroke-ink fill-ink/10', accent: 'stroke-cobalt fill-cobalt/25', muted: 'stroke-ink-faint fill-line/40',
  ok: 'stroke-ok fill-ok/25', bad: 'stroke-bad fill-bad/25',
}
const SHAPE_TEXT: Record<string, string> = { main: 'fill-ink', accent: 'fill-cobalt', muted: 'fill-ink-muted', ok: 'fill-ok', bad: 'fill-bad' }

/** What the program draws (a form, a game scene, a plot) in its own coordinates: a screen (y down, one scale so
 *  circles stay round) or a plot (y up, each axis scaled to fill the box). Highlighted shapes get a marker ring. */
function CanvasView({ s }: { s: VizStructure }) {
  const W = s.width || 400, H = s.height || 300, math = s.axes === 'math'
  const BW = 300, BH = 230
  let sx = BW / W, sy = BH / H
  if (!math) sx = sy = Math.min(sx, sy)
  const L = math ? 30 : 8, T = 10, R = 44, B = math ? 20 : 10
  const px = (x: number) => L + x * sx, py = (y: number) => T + (math ? H - y : y) * sy
  const k = Math.min(sx, sy)
  return (
    <svg width={L + W * sx + R} height={T + H * sy + B} className="block overflow-visible" role="img"
      aria-label={(s.shapes ?? []).map((sh) => sh.label).filter(Boolean).join(', ')}>
      <rect x={px(0)} y={T} width={W * sx} height={H * sy} className="fill-surface stroke-line" strokeWidth={2} />
      {math && <>
        <text x={px(0)} y={T + H * sy + 13} textAnchor="middle" className="fill-ink-faint font-mono text-[10px]">0</text>
        <text x={px(W)} y={T + H * sy + 13} textAnchor="middle" className="fill-ink-faint font-mono text-[10px]">{W}</text>
        <text x={L - 4} y={T + 4} textAnchor="end" className="fill-ink-faint font-mono text-[10px]">{H}</text>
      </>}
      {(s.shapes ?? []).map((sh, i) => {
        const cls = SHAPE_CLS[sh.tone] ?? SHAPE_CLS.main, tc = SHAPE_TEXT[sh.tone] ?? SHAPE_TEXT.main
        const sw = sh.highlight ? 3 : 2
        const lbl = (x: number, y: number, anchor: 'start' | 'middle' = 'start') => sh.label && (
          <text x={x} y={y} textAnchor={anchor} dominantBaseline="central" stroke="white" strokeWidth={3} paintOrder="stroke"
            className={`font-mono text-[11px] ${tc} ${sh.highlight ? 'font-bold' : ''}`}>{sh.label}</text>)
        if (sh.type === 'rect') {
          const x = px(sh.x), y = math ? py(sh.y + sh.h) : py(sh.y), w = sh.w * sx, h = sh.h * sy
          return <g key={i}>
            {sh.highlight && <rect x={x - 4} y={y - 4} width={w + 8} height={h + 8} rx={5} fill="none" strokeWidth={2.5} className="stroke-marker" />}
            <rect x={x} y={y} width={w} height={h} rx={3} strokeWidth={sw} className={cls} />{lbl(x + w / 2, y + h / 2, 'middle')}</g>
        }
        if (sh.type === 'circle' || sh.type === 'point') {
          const r = sh.type === 'point' ? 4 : Math.max(3, sh.r * k), cx = px(sh.x), cy = py(sh.y)
          return <g key={i}>
            {sh.highlight && <circle cx={cx} cy={cy} r={r + 5} fill="none" strokeWidth={2.5} className="stroke-marker" />}
            <circle cx={cx} cy={cy} r={r} strokeWidth={sw} className={cls} />{lbl(cx + r + 4, cy)}</g>
        }
        if (sh.type === 'line') {
          const x1 = px(sh.x), y1 = py(sh.y), x2 = px(sh.x2), y2 = py(sh.y2)
          return <g key={i}>
            {sh.highlight && <line x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={8} strokeLinecap="round" className="stroke-marker/60" />}
            <line x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={sw} strokeLinecap="round" className={cls} />
            {lbl((x1 + x2) / 2, (y1 + y2) / 2 - 11, 'middle')}</g>
        }
        return <g key={i}>{lbl(px(sh.x), py(sh.y))}</g>
      })}
    </svg>
  )
}

/** Index variables under the cell they point to (i, j, lo, hi…). */
function Pointers({ pointers, index }: { pointers?: VizPointer[]; index: number }) {
  const here = (pointers ?? []).filter((p) => p.index === index)
  if (!here.length) return null
  return (
    <span className="mt-0.5 flex flex-col items-center">
      <span className="text-cobalt text-[10px] leading-none" aria-hidden>↑</span>
      <span className="font-mono text-[11px] font-bold text-cobalt leading-tight">{here.map((p) => p.name).join(',')}</span>
    </span>
  )
}

/** The moment's context: the condition just evaluated, the call stack, and the simple variables (changed ones marked). */
function FrameContext({ frame, prev }: { frame: VizFrame; prev?: VizFrame }) {
  const { t } = useLanguage()
  const vars = frame.variables ?? []
  const calls = (frame.calls ?? []).map(asCall)
  if (!vars.length && !calls.length && !frame.condition && !frame.returned) return null
  const before = new Map((prev?.variables ?? []).map((v) => [v.name, v.value]))
  return (
    <div className="space-y-3">
      {frame.condition && (
        <div className={`flex items-center gap-2 rounded-lg border-2 px-3 py-1.5 font-mono text-[13px] ${
          frame.condition.value ? 'border-ok/40 bg-ok/10' : 'border-bad/30 bg-bad-soft'}`}>
          <span className="text-[11px] font-sans font-bold text-ink-muted">{t('viz.condition')}</span>
          <span className="flex-1 min-w-0 truncate">{frame.condition.expr}</span>
          <span className={`inline-flex items-center gap-1 rounded px-1.5 text-[12px] font-bold ${frame.condition.value ? 'bg-ok text-white' : 'bg-bad text-white'}`}>
            {frame.condition.value ? <Check size={12} /> : <X size={12} />} {frame.condition.value ? 'true' : 'false'}
          </span>
        </div>
      )}
      {frame.returned && (
        <div className="flex items-center gap-2 rounded-lg border-2 border-ok/40 bg-ok/10 px-3 py-1.5 font-mono text-[13px]">
          <Undo2 size={14} className="text-ok shrink-0" />
          <span className="min-w-0 truncate">{frame.returned.call}</span>
          <span className="text-[11px] font-sans font-bold text-ink-muted">{t('viz.returns')}</span>
          <span className="rounded bg-ok text-white font-bold px-1.5">{frame.returned.value || '—'}</span>
        </div>
      )}
      {calls.length > 0 && <CallStack calls={calls} prev={(prev?.calls ?? []).map(asCall)} runningLocals={!vars.length} />}
      {vars.length > 0 && (
        <div>
          <p className="panel-title mb-1.5">{t('viz.variables')}</p>
          <div className="flex flex-wrap gap-1.5">
            {vars.map((v) => {
              const old = before.get(v.name)
              const changed = v.changed || (old !== undefined && old !== v.value)
              return (
                <span key={v.name} className={`inline-flex items-baseline gap-1.5 rounded-md border-2 px-2 py-0.5 font-mono text-[12.5px] ${
                  changed ? 'border-ink bg-marker' : 'border-line bg-surface'}`}>
                  <span className="text-ink-muted">{v.name}</span>
                  <span className="font-bold"><Ref v={v.value} /></span>
                  {changed && old !== undefined && old !== v.value && <span className="text-[10px] text-ink-faint line-through" title={t('viz.was')}>{old}</span>}
                </span>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

const asCall = (c: VizCall | string): VizCall => (typeof c === 'string' ? { call: c, locals: [], waiting: '' } : c)

/** The call stack as frames, outermost first: each call with its own locals (the n of every call at once), what it
 *  waits for, and the running call (last) marked. A call that is new in this moment is flagged. */
function CallStack({ calls, prev, runningLocals = true }: { calls: VizCall[]; prev: VizCall[]; runningLocals?: boolean }) {
  const { t } = useLanguage()
  const flat = calls.length === 1 && !calls[0].locals.length && /^main\b/.test(calls[0].call)
  if (flat) return null          // a flat program: nothing to learn from "main()"
  return (
    <div>
      <p className="panel-title mb-1.5">{t('viz.calls')} <span className="font-normal normal-case tracking-normal text-ink-faint">· {t('viz.depth', { n: calls.length - (/^main\b/.test(calls[0].call) ? 1 : 0) })}</span></p>
      <ol className="space-y-1">
        {calls.map((c, i) => {
          const running = i === calls.length - 1
          const isNew = running && calls.length > prev.length
          const old = new Map((prev[i]?.call === c.call ? prev[i].locals : []).map((v) => [v.name, v.value]))
          return (
            <li key={i} style={{ marginLeft: `${Math.min(i, 8) * 12}px` }}
              className={`rounded-md border-2 px-2 py-1 font-mono text-[12.5px] ${running ? 'border-ink bg-marker-soft' : 'border-line-soft bg-paper/60 text-ink-muted'}`}>
              <div className="flex items-center gap-1.5 flex-wrap">
                {i > 0 && <CornerDownRight size={12} className="text-ink-faint shrink-0" />}
                <span className={running ? 'font-bold text-ink' : ''}>{c.call}</span>
                {isNew && <span className="rounded bg-cobalt text-white font-sans text-[10px] font-bold px-1">{t('viz.newCall')}</span>}
                {(running && !runningLocals ? [] : c.locals).map((v) => {   // the running call's variables are listed below
                  const changed = old.has(v.name) && old.get(v.name) !== v.value
                  return (
                    <span key={v.name} className={`rounded border px-1 text-[11.5px] ${changed ? 'border-ink bg-marker text-ink' : 'border-line bg-surface'}`}>
                      {v.name}=<b>{v.value}</b>
                    </span>
                  )
                })}
                {c.waiting && !running && <span className="ml-auto font-sans text-[11px] text-ink-faint">{t('viz.waitsFor', { call: c.waiting })}</span>}
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

const TONE_BG: Record<string, string> = {
  visited: 'bg-ok/25', path: 'bg-cobalt/25', blocked: 'bg-ink/75 text-white', done: 'bg-paper text-ink-muted',
}
const TONE_SWATCH: Record<string, string> = {
  visited: 'bg-ok/25 border-ok/60', path: 'bg-cobalt/25 border-cobalt/70', blocked: 'bg-ink/75 border-ink', done: 'bg-paper border-line',
}

/** A matrix / grid / DP table as tiles: the cell being processed (cursor), the cells written and read in this
 *  moment, lasting groups (visited, the current path…) with a legend, row / column index pointers, real row /
 *  column labels, and the previous value of a changed cell. */
function MatrixView({ s, before, focusRow }: { s: VizStructure; before?: VizStructure; focusRow: number }) {
  const { t } = useLanguage()
  const key = (r: number, c: number) => `${r},${c}`
  const set = (cells?: number[][]) => new Set((cells ?? []).map(([r, c]) => key(r, c)))
  const changed = set(s.cells), read = set(s.read)
  const cursor = s.cursor ? key(s.cursor[0], s.cursor[1]) : ''
  const groups = s.groups ?? []
  const tone = new Map<string, string>()
  for (const g of groups) for (const [r, c] of g.cells) tone.set(key(r, c), g.tone)   // later groups win (path over visited)
  const cols = Math.max(0, ...s.rows.map((r) => r.length))
  const size = cols <= 8 ? 'w-9 h-9 text-sm' : cols <= 12 ? 'w-8 h-8 text-[12.5px]' : 'w-7 h-7 text-[11px]'
  const rowPtr = (r: number) => (s.pointers ?? []).filter((p) => p.axis !== 'col' && p.index === r).map((p) => p.name).join(',')
  const colPtr = (c: number) => (s.pointers ?? []).filter((p) => p.axis === 'col' && p.index === c).map((p) => p.name).join(',')
  const hasColPtr = (s.pointers ?? []).some((p) => p.axis === 'col')
  const activeRow = s.cursor ? s.cursor[0] : focusRow
  const cellCls = (r: number, c: number) => {
    const k = key(r, c), bg = TONE_BG[tone.get(k) ?? ''] ?? 'bg-surface'
    if (k === cursor) return `border-cobalt ring-2 ring-cobalt/50 font-bold ${changed.has(k) ? 'bg-marker' : tone.has(k) ? bg : 'bg-cobalt-soft'}`
    if (changed.has(k)) return 'border-ink bg-marker font-bold'
    if (read.has(k)) return `border-cobalt border-dashed ${bg}`
    return `${tone.get(k) === 'path' ? 'border-cobalt/60' : tone.get(k) === 'visited' ? 'border-ok/50' : 'border-line'} ${bg}`
  }
  const legend: { cls: string; text: string }[] = []
  if (cursor) legend.push({ cls: 'bg-cobalt-soft border-cobalt ring-2 ring-cobalt/50', text: t('viz.cellNow') })
  if (changed.size) legend.push({ cls: 'bg-marker border-ink', text: t('viz.cellChanged') })
  if (read.size) legend.push({ cls: 'bg-surface border-cobalt border-dashed', text: t('viz.cellRead') })
  for (const g of groups) if (g.cells.length) legend.push({ cls: TONE_SWATCH[g.tone] ?? TONE_SWATCH.visited, text: g.label || g.tone })
  return (
    <div>
      <table className="font-mono border-separate border-spacing-[3px] -m-[3px]">
        <thead>
          {hasColPtr && (
            <tr><th />{Array.from({ length: cols }, (_, c) => (
              <th key={c} className="text-[11px] font-bold text-cobalt leading-none">{colPtr(c) && <>{colPtr(c)}<br />↓</>}</th>
            ))}</tr>
          )}
          <tr><th />{Array.from({ length: cols }, (_, c) => (
            <th key={c} className={`text-[10px] font-normal px-0.5 ${s.cursor?.[1] === c ? 'text-cobalt font-bold' : 'text-ink-faint'}`}>{s.col_labels?.[c] ?? c}</th>
          ))}</tr>
        </thead>
        <tbody>
          {s.rows.map((row, r) => (
            <tr key={r}>
              <th className={`text-[10px] font-normal pr-1 text-right whitespace-nowrap ${r === activeRow ? 'text-cobalt font-bold' : 'text-ink-faint'}`}>
                {rowPtr(r) && <span className="text-[11px] text-cobalt font-bold mr-1">{rowPtr(r)}→</span>}
                {s.row_labels?.[r] ?? r}
              </th>
              {row.map((v, c) => {
                const old = before?.rows?.[r]?.[c]
                const was = changed.has(key(r, c)) && old !== undefined && old !== v
                return (
                  <td key={c} className={`${size} p-0 rounded-md border-2 text-center align-middle relative ${cellCls(r, c)}`}>
                    <span className="block leading-none">{v}</span>
                    {was && <span className="block text-[9px] leading-none text-ink-faint line-through mt-0.5" title={t('viz.was')}>{old || '∅'}</span>}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {legend.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-ink-muted">
          {legend.map((l) => (
            <span key={l.text} className="inline-flex items-center gap-1"><span className={`inline-block w-3 h-3 rounded-sm border-2 ${l.cls}`} />{l.text}</span>
          ))}
        </div>
      )}
    </div>
  )
}

/** A tree laid out by depth: each node over its children (binary trees keep left / right sides). Marked nodes are
 *  highlighted. Drawn as SVG so the edges line up. */
function TreeView({ nodes, marked }: { nodes: VizNode[]; marked: string[] }) {
  const { t } = useLanguage()
  if (!nodes.length) return <div className="h-9 px-3 border-2 border-dashed border-line rounded flex items-center text-[11px] text-ink-faint">{t('viz.empty')}</div>
  const ids = new Set(nodes.map((n) => n.id))
  const kids = new Map<string, VizNode[]>()
  for (const n of nodes) {
    const p = n.parent && ids.has(n.parent) ? n.parent : ''
    kids.set(p, [...(kids.get(p) ?? []), n])
  }
  for (const [k, list] of kids) kids.set(k, [...list].sort((a, b) => (a.side === 'R' ? 1 : 0) - (b.side === 'R' ? 1 : 0)))
  const pos = new Map<string, { x: number; y: number }>()
  // a recursion tree (its nodes have a state): each call centred over its calls, in the order they were made
  const callTree = nodes.some((n) => n.state)
  let col = 0
  const seen = new Set<string>()
  // binary nodes (children marked L / R): in-order — left subtree, the node, right subtree (a BST reads left to
  // right); other nodes: leaves take the next column, a parent sits over the middle of its children
  const place = (n: VizNode, depth: number) => {
    if (seen.has(n.id)) return
    seen.add(n.id)
    const ch = kids.get(n.id) ?? []
    if (!callTree && ch.length && ch.length <= 2 && ch.every((c) => c.side === 'L' || c.side === 'R')) {
      ch.filter((c) => c.side === 'L').forEach((c) => place(c, depth + 1))
      pos.set(n.id, { x: col++, y: depth })
      ch.filter((c) => c.side === 'R').forEach((c) => place(c, depth + 1))
      return
    }
    if (!ch.length) { pos.set(n.id, { x: col++, y: depth }); return }
    ch.forEach((c) => place(c, depth + 1))
    const xs = ch.map((c) => pos.get(c.id)?.x).filter((v): v is number => v !== undefined)
    pos.set(n.id, { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: depth })
  }
  for (const r of kids.get('') ?? []) place(r, 0)
  const R = 17
  const wOf = (n: VizNode) => Math.max(2 * R, Math.round(n.label.length * 7.4 + 16))
  const W = Math.max(52, ...nodes.map((n) => wOf(n) + 10))
  const withValues = nodes.some((n) => n.value)
  const H = withValues ? 70 : 58
  const maxX = Math.max(...[...pos.values()].map((p) => p.x)), maxY = Math.max(...[...pos.values()].map((p) => p.y))
  const at = (id: string) => { const p = pos.get(id)!; return { cx: p.x * W + W / 2, cy: p.y * H + R + 3 } }
  const state = new Map(nodes.map((n) => [n.id, n.state ?? '']))
  return (
    <svg width={(maxX + 1) * W} height={(maxY + 1) * H + (withValues ? 4 : 0)} className="block" role="img" aria-label={nodes.map((n) => n.label + (n.value ? ' = ' + n.value : '')).join(', ')}>
      {nodes.filter((n) => n.parent && pos.has(n.parent) && pos.has(n.id)).map((n) => {
        const a = at(n.parent), b = at(n.id)
        const live = state.get(n.id) === 'active'
        return <line key={`e-${n.id}`} x1={a.cx} y1={a.cy} x2={b.cx} y2={b.cy} strokeWidth={live ? 2.5 : 2}
          className={live ? 'stroke-cobalt' : 'stroke-line'} />
      })}
      {nodes.filter((n) => pos.has(n.id)).map((n) => {
        const { cx, cy } = at(n.id)
        const on = marked.includes(n.id), st = n.state ?? ''
        const w = wOf(n)
        const shape = on ? 'fill-marker stroke-ink' : st === 'active' ? 'fill-cobalt-soft stroke-cobalt' : st === 'done' ? 'fill-paper stroke-line' : 'fill-surface stroke-line'
        return (
          <g key={n.id}>
            <rect x={cx - w / 2} y={cy - R} width={w} height={2 * R} rx={R} strokeWidth={on || st === 'active' ? 2.5 : 2} className={shape} />
            <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central"
              className={`font-mono text-[12px] ${on ? 'font-bold fill-ink' : st === 'done' ? 'fill-ink-muted' : 'fill-ink'}`}>{n.label}</text>
            {n.value && (
              <text x={cx} y={cy + R + 11} textAnchor="middle" stroke="white" strokeWidth={4} paintOrder="stroke" strokeLinejoin="round"
                className="font-mono text-[11px] font-bold fill-ok">= {n.value}</text>
            )}
          </g>
        )
      })}
    </svg>
  )
}
