import { useState, useEffect, useRef, ReactNode } from 'react'
import { useParams, useNavigate, Link, useSearchParams } from 'react-router-dom'
import type { VizStatus } from '../../services/api'
import { useAuth } from '../../contexts/AuthContext'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Editor from '@monaco-editor/react'
import Markdown from '../../components/Markdown'
import { adminApi, subjectsApi } from '../../services/api'
import { SubjectSummary, TestCase } from '../../types'
import { Check, Download, Eye, MonitorPlay, PencilLine, Send, Plus, Trash2, Save, Loader2, EyeOff, Wand2, CheckCircle2, XCircle, Languages, Upload } from 'lucide-react'
import { useLanguage } from '../../i18n/LanguageContext'
import AppHeader from '../../components/AppHeader'
import { WeekHint, useWeekGuess } from '../../components/WeekSuggest'
import AIStudio, { TaskDraft } from '../../components/AIStudio'
import TestVisualizer from '../../components/TestVisualizer'
import { defineAleTheme, editorTheme } from '../../components/editorTheme'
import { LANG_ORDER, langClass, langInfo } from '../../lib/languages'
import { WebEditor } from '../../components/WebWorkspace'
import DiagramEditor from '../../components/DiagramEditor'
import { parseDiagram } from '../../lib/diagram'
import { PenTool, ListPlus } from 'lucide-react'
import { DEFAULT_WEB_FILES, joinBundle } from '../../lib/web'
import { Sparkles, Image as ImageIcon } from 'lucide-react'

/** A web test whose first lines say "// visual: 90": compares screenshots with the model solution. */
const isVisual = (code: string) => /^\s*\/\/\s*visual\s*:/im.test(code)

interface TestCaseForm {
  id?: string
  type: 'code_sample' | 'stdin_stdout' | 'diagram'
  test_code: string
  stdin: string
  expected_output: string
  is_hidden: boolean
  order: number
  _new?: boolean
  _dirty?: boolean // existing test changed in the form, saved with PUT
  viz_note?: string // the teacher's own instructions for this example's visualization
}

const editorOptions = {
  fontSize: 13,
  fontFamily: "'JetBrains Mono', ui-monospace, monospace",
  minimap: { enabled: false },
  scrollBeyondLastLine: false,
  padding: { top: 10 },
  renderLineHighlight: 'none' as const,
  overviewRulerLanes: 0,
}

/** A form section: explanation on the left, fields on the right (stacked on small screens). */
function Section({ id, title, hint, children }: { id?: string; title: string; hint: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 grid md:grid-cols-[14rem_minmax(0,1fr)] gap-4 md:gap-8 py-8 border-b border-line last:border-0">
      <div>
        <h2 className="font-bold text-[15px]">{title}</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-ink-muted">{hint}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  )
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export default function AdminTaskFormPage() {
  const { taskId } = useParams<{ taskId: string }>()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const isEdit = !!taskId
  const { user } = useAuth()
  const { t, tError } = useLanguage()

  // Title and description in both languages; `contentLang` is the one the task was written in (the original).
  const [texts, setTexts] = useState<Record<'mk' | 'en', { title: string; description: string }>>({ mk: { title: '', description: '' }, en: { title: '', description: '' } })
  const [contentLang, setContentLang] = useState<'mk' | 'en'>('mk')
  const [langTab, setLangTab] = useState<'mk' | 'en'>('mk')
  const [translating, setTranslating] = useState(false)
  const title = texts[langTab].title
  const description = texts[langTab].description
  const setTitle = (v: string) => setTexts((p) => ({ ...p, [langTab]: { ...p[langTab], title: v } }))
  const setDescription = (v: string) => setTexts((p) => ({ ...p, [langTab]: { ...p[langTab], description: v } }))
  const isCode = true   // every task is solved in the editor with automatic tests
  const [descTab, setDescTab] = useState<'write' | 'preview'>('write')
  const [starterCode, setStarterCode] = useState('')
  const [modelSolution, setModelSolution] = useState('')
  const [language, setLanguage] = useState('cpp')
  const [isPublic, setIsPublic] = useState(false)   // a new task is a draft until the teacher publishes it
  const [search] = useSearchParams()
  const [subjectId, setSubjectId] = useState(search.get('subject') ?? '')
  const [week, setWeek] = useState<number | ''>(search.get('week') ? Number(search.get('week')) : '')
  // the teacher chose the week themselves (or the task already had one): the suggestion no longer fills it in
  const [weekPicked, setWeekPicked] = useState(false)
  const { data: subj } = useQuery<{ subjects: SubjectSummary[] }>({ queryKey: ['subjects'], queryFn: subjectsApi.list })
  const admin = user?.role === 'admin'
  // teachers post only to the subjects they teach (the one already set stays listed when editing)
  const mySubjects = (subj?.subjects ?? []).filter((x) => admin || x.teaches || x.id === subjectId)
  useEffect(() => { if (!isEdit && !admin && !subjectId && mySubjects.length) setSubjectId(mySubjects[0].id) }, [mySubjects.length])
  // a new task belongs to the subject's current week of the plan, unless the teacher picks another
  useEffect(() => {
    if (isEdit || week !== '') return
    const w = (subj?.subjects ?? []).find((x) => x.id === subjectId)?.week
    if (w && w >= 1 && w <= 12) setWeek(w)
  }, [subjectId, subj]) // eslint-disable-line react-hooks/exhaustive-deps
  // the week the task's terms point to (no AI): fills in the week field until the teacher picks one
  const weekGuess = useWeekGuess({ subjectId, title: texts[contentLang].title, description: texts[contentLang].description,
    solution: modelSolution, language, week, setWeek, picked: weekPicked })
  const [testCases, setTestCases] = useState<TestCaseForm[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  // "Fill expected outputs from the model solution": per-test result of running the solution
  const [filling, setFilling] = useState(false)
  const [fillResult, setFillResult] = useState<Record<number, { ok: boolean; changed: boolean; error?: string }>>({})
  const tables = !!langInfo(language).tables
  const web = !!langInfo(language).web
  const diagram = langInfo(language).diagram
  const [drawing, setDrawing] = useState(false)
  const [drawFile, setDrawFile] = useState<File | null>(null)
  const [suggesting, setSuggesting] = useState(false)
  const [vizNote, setVizNote] = useState('')   // the teacher's instructions for the visualizations
  const [notes, setNotes] = useState<Record<number, string>>({})  // AI test titles, by index
  // Which languages the code runner can actually run (others are shown but disabled)
  const { data: installed } = useQuery({ queryKey: ['runner-languages'], queryFn: adminApi.languages, staleTime: 60_000 })
  const isInstalled = (l: string) => !installed?.runner || installed.languages.includes(l)

  const { data: task, isLoading } = useQuery({
    queryKey: ['admin-task', taskId],
    queryFn: () => adminApi.getTask(taskId!),
    enabled: isEdit,
  })

  useEffect(() => {
    if (task) {
      const orig = (task.content_lang ?? 'en') as 'mk' | 'en'
      const other = orig === 'mk' ? 'en' : 'mk'
      const tr = task.translations?.[other] ?? { title: '', description: '' }
      setTexts({ [orig]: { title: task.title, description: task.description }, [other]: { title: tr.title ?? '', description: tr.description ?? '' } } as any)
      setContentLang(orig); setLangTab(orig)
      setStarterCode(task.starter_code)
      setModelSolution(task.model_solution)
      setLanguage(task.language)
      setIsPublic(task.is_public ?? true)
      setSubjectId(task.subject_id ?? '')
      setWeek(task.week ?? '')
      setWeekPicked(task.week != null)
      setVizNote(task.viz_note ?? '')
      setTestCases(
        task.test_cases.map((tc: TestCase) => ({
          id: tc.id,
          type: tc.type,
          test_code: tc.test_code,
          stdin: tc.stdin,
          expected_output: tc.expected_output,
          is_hidden: tc.is_hidden ?? false,
          order: tc.order,
          viz_note: (tc as any).viz_note ?? '',
        }))
      )
    }
  }, [task])

  const addTestCase = () => {
    setTestCases((prev) => [
      ...prev,
      diagram
        ? { type: 'diagram', test_code: '{"check": "node", "name": ""}', stdin: '', expected_output: '', is_hidden: false, order: prev.length, _new: true }
        : { type: 'code_sample', test_code: '', stdin: '', expected_output: '', is_hidden: false, order: prev.length, _new: true },
    ])
  }

  // Diagrams: tests made from the model solution (one per class/entity, attribute, method, relationship)
  const addDiagramTests = (tests: { type: string; test_code: string; expected_output: string; is_hidden: boolean }[]) => {
    setTestCases((prev) => {
      const have = new Set(prev.map((x) => x.test_code.replace(/\s/g, '')))
      const fresh = tests.filter((x) => !have.has(x.test_code.replace(/\s/g, '')))
      return [...prev, ...fresh.map((x, i) => ({ type: 'diagram' as const, test_code: x.test_code, stdin: '', expected_output: x.expected_output,
        is_hidden: x.is_hidden, order: prev.length + i, _new: true }))]
    })
  }
  const testsFromSolution = async () => {
    setError('')
    try {
      addDiagramTests((await adminApi.diagramTests({ kind: diagram!, model_solution: modelSolution, lang: contentLang })).tests)
    } catch (err: any) { setError(tError(err.response?.data?.detail, 'form.suggestFailed')) }
  }
  const drawWithAI = async () => {
    if (parseDiagram(modelSolution, diagram!).nodes.length && !confirm(t('dg.redrawConfirm'))) return
    setDrawing(true); setError('')
    try {
      const r = await adminApi.diagramDraft({ kind: diagram!, description: texts[contentLang].description || description, lang: contentLang, file: drawFile })
      setModelSolution(r.model_solution)
      addDiagramTests(r.tests)
    } catch (err: any) {
      setError(tError(err.response?.data?.detail, 'dg.drawFailed'))
    } finally { setDrawing(false) }
  }

  const removeTestCase = async (idx: number) => {
    const tc = testCases[idx]
    if (tc.id && isEdit) {
      // Existing tests are deleted on the server right away, so ask first.
      if (!confirm(t('form.deleteTestConfirm', { n: idx + 1 }))) return
      await adminApi.deleteTestCase(taskId!, tc.id)
      qc.invalidateQueries({ queryKey: ['admin-task', taskId] })
    }
    setTestCases((prev) => prev.filter((_, i) => i !== idx))
  }

  const updateTestCase = (idx: number, field: keyof TestCaseForm, value: string | boolean | number) => {
    setTestCases((prev) => prev.map((tc, i) => (i === idx ? { ...tc, [field]: value, _dirty: !tc._new } : tc)))
  }

  // HTML/CSS: start from index.html + style.css + script.js
  useEffect(() => {
    if (!web) return
    if (!starterCode.trim()) setStarterCode(joinBundle(DEFAULT_WEB_FILES))
    if (!modelSolution.trim()) setModelSolution(joinBundle(DEFAULT_WEB_FILES))
  }, [web]) // eslint-disable-line react-hooks/exhaustive-deps

  const addVisualTest = () => setTestCases((prev) => [...prev,
    { type: 'code_sample', test_code: '// visual: 90', stdin: '', expected_output: '', is_hidden: false, order: prev.length, _new: true }])

  const suggest = async (instructions = '', count = 5, style = '') => {
    setSuggesting(true); setError('')
    try {
      const { tests } = await adminApi.suggestTests({
        language, description: texts[contentLang].description || description, model_solution: modelSolution,
        instructions, count, style,
        test_cases: testCases.map((tc) => ({ type: tc.type, test_code: tc.test_code, stdin: tc.stdin, expected_output: tc.expected_output,
          is_hidden: tc.is_hidden, order: tc.order })),
      })
      const start = testCases.length
      setTestCases((prev) => [...prev, ...tests.map((x, i) => ({ type: x.type, test_code: x.test_code, stdin: x.stdin,
        expected_output: x.expected_output, is_hidden: x.is_hidden, order: prev.length + i, _new: true }))])
      setFillResult((prev) => {
        const next = { ...prev }
        tests.forEach((x, i) => { if (x.checked != null) next[start + i] = { ok: x.checked, changed: false, error: x.error } })
        return next
      })
      setNotes((prev) => { const next = { ...prev }; tests.forEach((x, i) => { if (x.title) next[start + i] = x.title }); return next })
    } catch (err: any) {
      setError(tError(err.response?.data?.detail, 'form.suggestFailed'))
    } finally { setSuggesting(false) }
  }

  // The AI studio's draft: title + description (and the other language), starter code, model solution
  const applyDraft = (d: TaskDraft) => {
    setTexts((prev) => {
      const next = { ...prev, [contentLang]: { title: d.title, description: d.description } }
      if (d.translation) next[d.translation.lang] = { title: d.translation.title, description: d.translation.description }
      return next
    })
    setLangTab(contentLang)
    setStarterCode(d.starter_code)
    setModelSolution(d.model_solution)
  }

  const fillFromSolution = async () => {
    setFilling(true); setFillResult({}); setError('')
    try {
      const payload = testCases.map((tc) => ({
        type: tables ? 'code_sample' : tc.type, test_code: tc.test_code, stdin: tc.stdin,
        expected_output: tc.expected_output, is_hidden: tc.is_hidden, order: tc.order,
      }))
      const { results } = await adminApi.runPreview(language, modelSolution, payload)
      const info: Record<number, { ok: boolean; changed: boolean; error?: string }> = {}
      setTestCases((prev) => prev.map((tc, i) => {
        const r = results[i]
        if (!r) return tc
        if (r.error) { info[i] = { ok: false, changed: false, error: r.error }; return tc }
        if ((web && isVisual(tc.test_code)) || diagram) { info[i] = { ok: r.passed, changed: false, error: r.passed ? undefined : r.actual_output }; return tc }  // nothing to fill
        const changed = r.actual_output.trim() !== tc.expected_output.trim()
        info[i] = { ok: true, changed }
        return changed ? { ...tc, expected_output: r.actual_output, _dirty: !tc._new } : tc
      }))
      setFillResult(info)
    } catch (err: any) {
      setError(tError(err.response?.data?.detail, 'form.fillFailed'))
    } finally {
      setFilling(false)
    }
  }

  const other: 'mk' | 'en' = contentLang === 'mk' ? 'en' : 'mk'
  // Always: the original -> the other language; then show the translation to check.
  const translateNow = async () => {
    const src = texts[contentLang]
    if (!src.title.trim() && !src.description.trim()) { setLangTab(contentLang); setError(t('err.Nothing to translate')); return }
    if (texts[other].title.trim() && !confirm(t('form.translateReplace'))) return
    setTranslating(true); setError('')
    try {
      const r = await adminApi.translate({ title: src.title, description: src.description, source: contentLang, target: other })
      setTexts((p) => ({ ...p, [other]: { title: r.title, description: r.description } }))
      setLangTab(other)
    } catch (err: any) {
      setError(tError(err.response?.data?.detail, 'form.translateFailed'))
    } finally { setTranslating(false) }
  }
  const common = () => ({
    title: texts[contentLang].title, description: texts[contentLang].description, content_lang: contentLang,
    translations: { [other]: texts[other] }, kind: 'code' as const,
    subject_id: isEdit ? subjectId : (subjectId || null),
    week: week === '' ? (isEdit ? 0 : null) : week,
    viz_note: vizNote.trim(),
  })

  /** Saves the form; returns the task's id (null if it couldn't). visibility: publish (true) / keep as a draft (false);
   *  unset = as it is. */
  const persist = async (opts: { visibility?: boolean } = {}): Promise<string | null> => {
    const pub = opts.visibility ?? isPublic
    setError('')
    if (!texts[contentLang].title.trim()) { setLangTab(contentLang); setError(t('form.titleRequired')); return null }
    setSaving(true)
    try {
      let id = taskId ?? null
      if (isEdit) {
        await adminApi.updateTask(taskId!, { ...common(), starter_code: starterCode, model_solution: modelSolution, language, is_public: pub })
        qc.invalidateQueries({ queryKey: ['viz-status', taskId] })
        for (const tc of testCases) {
          const data = {
            type: tables ? 'code_sample' : tc.type, test_code: tc.test_code, stdin: tc.stdin,
            expected_output: tc.expected_output, is_hidden: tc.is_hidden, order: tc.order,
          }
          if (tc._new) await adminApi.addTestCase(taskId!, data)
          else if (tc._dirty && tc.id) await adminApi.updateTestCase(taskId!, tc.id, data)
        }
        qc.invalidateQueries({ queryKey: ['admin-task', taskId] })
      } else {
        const created = await adminApi.createTask({
          ...common(), starter_code: starterCode, model_solution: modelSolution, language, is_public: pub && isCode,
          test_cases: (isCode ? testCases : []).map((tc) => ({
            type: tables ? 'code_sample' : tc.type, test_code: tc.test_code, stdin: tc.stdin,
            expected_output: tc.expected_output, is_hidden: tc.is_hidden, order: tc.order,
          })),
        })
        id = created.id
      }
      qc.invalidateQueries({ queryKey: ['admin-tasks'] })
      qc.invalidateQueries({ queryKey: ['tasks'] })
      qc.invalidateQueries({ queryKey: ['task', id] })
      qc.invalidateQueries({ queryKey: ['admin-task', id] })
      qc.invalidateQueries({ queryKey: ['viz-status', id] })
      setIsPublic(pub)
      return id
    } catch (err: any) {
      setError(tError(err.response?.data?.detail, 'form.saveFailed'))
      return null
    } finally {
      setSaving(false)
    }
  }

  const vizQ = useQuery({ queryKey: ['viz-status', taskId], queryFn: () => adminApi.vizStatus(taskId!), enabled: isEdit })
  const examples = testCases.filter((tc) => !tc.is_hidden && tc.type !== 'diagram')
  const unsavedTests = testCases.some((tc) => tc._new || tc._dirty)
  const [vizRun, setVizRun] = useState<{ done: number; total: number } | null>(null)
  const visualizeAll = async () => {
    if (!isEdit) {
      const id = await persist({ visibility: false })
      if (id) navigate(`/admin/tasks/${id}/edit?step=3&viz=1`, { replace: true })
      return
    }
    const id = await persist()
    if (!id) return
    const st = await adminApi.vizStatus(id)          // the saved examples (ids), after saving
    setVizRun({ done: 0, total: st.tests.length })
    try {
      for (const [k, x] of st.tests.entries()) {
        await adminApi.vizOne(id, x.id)
        setVizRun({ done: k + 1, total: st.tests.length })
      }
    } catch (e: any) {
      setError(tError(e.response?.data?.detail, 'viz.makeFailed'))
    } finally {
      setVizRun(null)
      qc.invalidateQueries({ queryKey: ['viz-status', id] })
    }
  }
  // arriving from "visualize" on a new task: go on with it once the task is loaded
  // (it waits until the loaded task is in the form, so it saves and visualizes what is there)
  const autoViz = useRef(false)
  const [pendingViz, setPendingViz] = useState(false)
  useEffect(() => {
    if (isEdit && task && search.get('viz') === '1' && !autoViz.current) {
      autoViz.current = true
      setPendingViz(true)
      navigate(`/admin/tasks/${taskId}/edit?step=3`, { replace: true })
    }
  }, [isEdit, task]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (pendingViz && texts[contentLang].title.trim()) { setPendingViz(false); visualizeAll() }
  }, [pendingViz, texts]) // eslint-disable-line react-hooks/exhaustive-deps

  // the three phases, for publishing
  const vizReady = !!diagram || examples.length === 0 || (!!vizQ.data && !unsavedTests && vizQ.data.made >= vizQ.data.total)
  const phases = [
    { key: 'task', ok: !!(texts[contentLang].title.trim() && texts[contentLang].description.trim() && (modelSolution.trim() || diagram)) },
    { key: 'tests', ok: testCases.length > 0 },
    { key: 'viz', ok: isEdit && vizReady && (!!diagram || examples.length === 0 || !!vizNote.trim()) },
  ]
  const complete = phases.every((x) => x.ok)

  const saveAs = async (visibility: boolean) => { if (await persist({ visibility })) navigate('/admin/tasks') }

  /** The whole task as students see it — saved first (a new one as a draft), then its page in preview mode. */
  const preview = async () => {
    const id = await persist(isEdit ? {} : { visibility: false })
    if (!id) return
    if (!isEdit) navigate(`/admin/tasks/${id}/edit`, { replace: true })
    navigate(`/tasks/${id}?preview=1`)
  }

  if (isEdit && isLoading) {
    return (
      <div className="flex items-center justify-center h-screen text-ink-muted">
        <Loader2 className="animate-spin" size={22} />
      </div>
    )
  }

  return (
    <div className={`${langClass(language)} min-h-screen bg-paper`}>
      <AppHeader showAdminLink={false}>
        <nav className="hidden sm:flex items-center gap-2 text-sm text-ink-muted ml-2 min-w-0">
          <Link to="/admin/tasks" className="hover:text-ink">{t('admin.manageTasks')}</Link>
          <span>/</span>
          <span className="font-semibold text-ink truncate">{isEdit ? t('form.editTask') : t('form.newTask')}</span>
        </nav>
      </AppHeader>

      {/* Sticky save bar */}
      <div className="sticky top-0 z-20 bg-paper/90 backdrop-blur border-b border-line">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center gap-3">
          <h1 className="font-bold truncate">{title || (isEdit ? t('form.editTask') : t('form.newTask'))}</h1>
          <div className="ml-auto flex items-center gap-2">
            {error && <span role="alert" className="text-bad text-sm hidden md:inline">{error}</span>}
            <Link to="/admin/tasks" className="btn-ghost">{t('form.cancel')}</Link>
            <button onClick={preview} disabled={saving} className="btn-secondary" data-tour="task-preview" title={t('preview.hint')}>
              <MonitorPlay size={15} /> <span className="hidden sm:inline">{t('preview.button')}</span>
            </button>
            {isEdit && isPublic ? (
              <>
                <button onClick={() => saveAs(false)} disabled={saving} className="btn-ghost">{t('pub.unpublish')}</button>
                <button onClick={() => saveAs(true)} disabled={saving} className="btn-primary">
                  {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} {t('pub.saveChanges')}
                </button>
              </>
            ) : (
              <>
                <button onClick={() => saveAs(false)} disabled={saving} className="btn-secondary">
                  {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} <span className="hidden sm:inline">{t('pub.saveDraft')}</span>
                </button>
                <button onClick={() => saveAs(true)} disabled={saving || !complete} className="btn-primary"
                  title={complete ? t('pub.publishHint') : t('pub.notYet')}>
                  <Send size={15} /> {t('pub.publishStudents')}
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 pb-16">
        {error && <p role="alert" className="md:hidden mt-4 text-sm text-bad bg-bad-soft rounded-lg px-3 py-2">{error}</p>}
        {/* the AI studio: instructions -> task, tests, visualization (never counted in the daily allowance) */}
        <AIStudio
          language={language} onLanguage={setLanguage} isInstalled={isInstalled}
          subjectLanguages={(subj?.subjects ?? []).find((x) => x.id === subjectId)?.languages ?? []}
          subjectId={subjectId} week={week} contentLang={contentLang}
          hasContent={!!(texts[contentLang].description.trim() || modelSolution.trim())} hasSolution={!!modelSolution.trim()}
          onDraft={applyDraft}
          tests={testCases.length} checkedTests={Object.values(fillResult).filter((r) => r.ok).length}
          suggesting={suggesting} onSuggest={(i, n, st) => suggest(i, n, st)} onAddTest={addTestCase}
          testItems={testCases.map((tc, i) => ({ key: tc.id ?? `n${i}`, n: i + 1, hidden: tc.is_hidden,
            label: tc.type === 'stdin_stdout' ? `${tc.stdin.trim().replace(/\s+/g, ' ') || '—'}  →  ${tc.expected_output.trim() || '—'}` : (tc.test_code || '').trim().split('\n')[0] }))}
          onEditTest={(n) => {
            const el = document.getElementById(`test-card-${n}`)
            el?.scrollIntoView({ behavior: 'smooth', block: 'start' }); (el?.querySelector('textarea, input') as HTMLElement | null)?.focus({ preventScroll: true })
          }}
          onDeleteTest={(n) => { if (confirm(t('studio.deleteTestConfirm', { n }))) removeTestCase(n - 1) }}
          vizNote={vizNote} onVizNote={setVizNote} diagram={!!diagram} formError={error}
          initialStep={search.get('step') === '3' ? 3 : undefined}
          vizStatus={
            <VizStep taskId={taskId} examples={examples} status={vizQ.data} unsaved={!isEdit || unsavedTests} run={vizRun}
              busy={saving || !!vizRun} onVisualize={visualizeAll} tables={!!tables} diagram={!!diagram}
              noteOk={!!vizNote.trim()}
              onRedone={(id, note) => {
                setTestCases((tcs) => tcs.map((x) => (x.id === id ? { ...x, viz_note: note } : x)))   // not "dirty": saved already
                qc.invalidateQueries({ queryKey: ['viz-status', taskId] })
              }} />
          }
          finish={
            <FinishBar phases={phases} published={isEdit && isPublic} />
          }
        />

        <Section id="sec-details" title={t('form.details')} hint={t('form.detailsHintLang')}>
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <div className="inline-flex rounded-lg bg-paper border border-line p-0.5" role="tablist" aria-label={t('form.textLanguage')}>
              {(['mk', 'en'] as const).map((l) => (
                <button key={l} type="button" role="tab" aria-selected={langTab === l} onClick={() => setLangTab(l)}
                  className={`h-8 px-3 rounded-md text-sm font-semibold inline-flex items-center gap-1.5 ${langTab === l ? 'bg-surface text-ink shadow-[0_1px_2px_rgba(26,34,51,.12)]' : 'text-ink-muted hover:text-ink'}`}>
                  {l === 'mk' ? 'Македонски' : 'English'}
                  {l === contentLang ? <span className="text-[10px] font-bold uppercase text-ink-muted">{t('form.original')}</span>
                    : !texts[l].title.trim() && <span className="w-1.5 h-1.5 rounded-full bg-marker-deep" title={t('form.noTranslation')} />}
                </button>
              ))}
            </div>
            <label className="inline-flex items-center gap-2 text-[13px] text-ink-muted">
              {t('form.writtenIn')}
              <select value={contentLang} onChange={(e) => setContentLang(e.target.value as 'mk' | 'en')} className="input h-8 w-auto text-[13px]">
                <option value="mk">Македонски</option>
                <option value="en">English</option>
              </select>
            </label>
            <button type="button" onClick={translateNow} disabled={translating} className="btn-secondary btn-sm ml-auto">
              {translating ? <Loader2 size={14} className="animate-spin" /> : <Languages size={14} />}
              {t('form.translateInto', { lang: other === 'mk' ? 'македонски' : 'English' })}
            </button>
          </div>
          {langTab !== contentLang && <p className="-mt-2 mb-3 text-[12px] text-ink-muted">{t('form.translationHint')}</p>}
          <div className={`grid gap-4 ${isCode ? 'sm:grid-cols-[minmax(0,1fr)_10rem]' : ''}`}>
            <div>
              <label htmlFor="title" className="field-label">{t('form.title')}</label>
              <input id="title" value={title} onChange={(e) => setTitle(e.target.value)} className="input" placeholder={t('form.titlePlaceholder')} />
            </div>
            {isCode && <div>
              <label htmlFor="lang" className="field-label">{t('form.language')}</label>
              <select id="lang" value={language} onChange={(e) => setLanguage(e.target.value)} className="input">
                {LANG_ORDER.map((l) => (
                  <option key={l} value={l} disabled={!isInstalled(l) && l !== language}>
                    {langInfo(l).label}{isInstalled(l) ? '' : ` — ${t('form.notInstalled')}`}
                  </option>
                ))}
              </select>
            </div>}
          </div>

          <div className="mt-5 grid sm:grid-cols-[minmax(0,1fr)_11rem] gap-3">
            <div>
              <label htmlFor="subject" className="field-label">{t('bank.subject')}</label>
              <select id="subject" className="input" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
                {(admin || isEdit) && <option value="">{t('bank.noSubject')}</option>}
                {mySubjects.map((x) => <option key={x.id} value={x.id}>{x.finki_code || x.code} — {x.name}</option>)}
              </select>
              <p className="field-hint">{admin ? t('bank.subjectHint') : t('bank.subjectHintTeacher')}</p>
            </div>
            <div>
              <label htmlFor="week" className="field-label">{t('bank.week')}</label>
              <select id="week" className="input" value={week} onChange={(e) => { setWeek(e.target.value === '' ? '' : Number(e.target.value)); setWeekPicked(true) }}>
                <option value="">{t('subj.anyWeek')}</option>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{t('plan.weekN', { n })}</option>)}
              </select>
              <WeekHint s={weekGuess} week={week} picked={weekPicked} onUse={(w) => { setWeek(w); setWeekPicked(true) }} />
            </div>
          </div>

          {isEdit && (
            <p className="mt-5 text-[13px] flex items-center gap-2">
              <span className="field-label mb-0">{t('form.visibility')}</span>
              <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-bold ${isPublic ? 'bg-ok text-white' : 'bg-paper border border-line'}`}>
                {isPublic ? t('form.public') : t('form.courseOnly')}
              </span>
              <span className="text-ink-muted text-[12px]">{isPublic ? t('form.publicHint') : t('form.courseOnlyHint')}</span>
            </p>
          )}

          <div className="mt-5">
            <div className="flex items-end justify-between mb-1.5">
              <label htmlFor="desc" className="field-label mb-0">{t('form.description')}</label>
              <div className="inline-flex rounded-md bg-paper border border-line p-0.5 text-xs font-semibold">
                {(['write', 'preview'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setDescTab(k)}
                    className={`h-6 px-2.5 rounded ${descTab === k ? 'bg-surface text-ink shadow-[0_1px_2px_rgba(26,34,51,.12)]' : 'text-ink-muted hover:text-ink'}`}
                  >
                    {k === 'write' ? t('form.write') : t('form.preview')}
                  </button>
                ))}
              </div>
            </div>
            {descTab === 'write' ? (
              <textarea
                id="desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={12}
                className="input font-mono text-[13px]"
                placeholder={t('form.descriptionPlaceholder')}
              />
            ) : (
              <div className="card px-5 py-4 min-h-[16rem] task-description">
                {description ? <Markdown>{description}</Markdown> : <p className="text-ink-faint">{t('form.previewEmpty')}</p>}
              </div>
            )}
          </div>
        </Section>

        {isCode && <>
        <Section id="sec-code" title={diagram ? t('dg.starter') : t('form.starterCode')} hint={diagram ? t('dg.starterHint') : t('form.starterCodeHint')}>
          <div className="card overflow-hidden" style={{ height: web ? 280 : diagram ? 260 : 200 }}>
            {diagram ? <DiagramEditor code={starterCode} onChange={setStarterCode} kind={diagram} /> : web ? <WebEditor code={starterCode} onChange={setStarterCode} /> :
            <Editor language={langInfo(language).monaco} value={starterCode} onChange={(v) => setStarterCode(v || '')} options={editorOptions} beforeMount={defineAleTheme} theme={editorTheme(language)} loading={<span className="text-sm text-ink-muted">{t('common.loading')}</span>} />}
          </div>
        </Section>

        <Section title={t('form.modelSolution')} hint={diagram ? t('dg.solutionHint') : t('form.modelSolutionNote')}>
          {diagram && (
            <div className="mb-3 card p-3 flex flex-wrap items-center gap-2">
              <PenTool size={16} className="text-obj" />
              <span className="text-[13px] font-semibold">{t('dg.drawAI')}</span>
              <label className="btn-ghost btn-sm cursor-pointer">
                <input type="file" accept=".pdf,.png,.jpg,.jpeg" className="sr-only" onChange={(e) => setDrawFile(e.target.files?.[0] ?? null)} />
                <Upload size={14} /> {drawFile ? drawFile.name : t('dg.taskFile')}
              </label>
              {drawFile && <button className="text-ink-faint hover:text-bad text-xs" onClick={() => setDrawFile(null)}>✕</button>}
              <span className="flex-1" />
              <button className="btn-secondary btn-sm" disabled={drawing || (!drawFile && !(texts[contentLang].description || description).trim())} onClick={drawWithAI}>
                {drawing ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />} {drawing ? t('dg.drawing') : t('dg.draw')}
              </button>
              <p className="basis-full text-[12px] text-ink-muted">{t('dg.drawHint')}</p>
            </div>
          )}
          <div className="card overflow-hidden border-dashed" style={{ height: web ? 380 : diagram ? 460 : 320 }}>
            {diagram ? <DiagramEditor code={modelSolution} onChange={setModelSolution} kind={diagram} /> : web ? <WebEditor code={modelSolution} onChange={setModelSolution} /> :
            <Editor language={langInfo(language).monaco} value={modelSolution} onChange={(v) => setModelSolution(v || '')} options={editorOptions} beforeMount={defineAleTheme} theme={editorTheme(language)} loading={<span className="text-sm text-ink-muted">{t('common.loading')}</span>} />}
          </div>
        </Section>

        <Section id="sec-tests" title={t('form.testCases')} hint={`${t('form.testCasesNote')} ${capitalize(t(`how.${tables ? 'query' : 'function'}.${language}` as any))}${tables ? ' ' + t('form.sqlMarkers') : ''}`}>
          {testCases.length === 0 ? (
            <div className="card px-5 py-8 text-center">
              <p className="font-semibold text-sm">{t('form.noTests')}</p>
              <p className="mt-1 text-[13px] text-ink-muted">{t('form.noTestsHint')}</p>
            </div>
          ) : (
            <ol className="space-y-4">
              {testCases.map((tc, idx) => {
                return (
                  <li key={tc.id ?? `new-${idx}`} id={`test-card-${idx + 1}`} className={`card p-4 scroll-mt-24 ${tc.is_hidden ? 'bg-paper/60' : ''}`}>
                    <div className="flex items-center gap-3 mb-4">
                      <span className="font-bold text-sm">{t('form.test', { n: idx + 1 })}</span>
                      {web && isVisual(tc.test_code) && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-marker-deep bg-marker-soft rounded-full px-2 py-0.5">
                          <ImageIcon size={12} /> {t('form.visualTest')}
                        </span>
                      )}
                      {notes[idx] && <span className="text-xs text-ink-muted truncate max-w-[16rem]" title={notes[idx]}>{notes[idx]}</span>}
                      {tc.is_hidden && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink-soft bg-line-soft rounded-full px-2 py-0.5">
                          <EyeOff size={12} /> {t('form.hidden')}
                        </span>
                      )}
                      {tc._new && <span className="text-xs font-semibold text-cobalt bg-cobalt-soft rounded-full px-2 py-0.5">{t('form.unsaved')}</span>}
                      {tc._dirty && <span className="text-xs font-semibold text-cobalt bg-cobalt-soft rounded-full px-2 py-0.5">{t('form.changed')}</span>}
                      <div className="ml-auto flex items-center gap-3">
                        <label className="flex items-center gap-1.5 text-[13px] text-ink-soft cursor-pointer">
                          <input
                            type="checkbox"
                            checked={tc.is_hidden}
                            onChange={(e) => updateTestCase(idx, 'is_hidden', e.target.checked)}
                            className="w-4 h-4 accent-cobalt"
                          />
                          {t('form.hiddenToggle')}
                        </label>
                        <button onClick={() => removeTestCase(idx)} className="btn-ghost btn-sm px-2 text-bad hover:text-bad hover:bg-bad-soft" aria-label={t('form.deleteTest')} title={t('form.deleteTest')}>
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {diagram && (
                        <div>
                          <label className="field-label">{t('dg.checkText')}</label>
                          <input className="input" value={tc.expected_output} onChange={(e) => updateTestCase(idx, 'expected_output', e.target.value)} />
                        </div>
                      )}
                      <div className={`grid gap-3 ${tables || web || diagram ? 'grid-cols-[7rem]' : 'sm:grid-cols-[minmax(0,1fr)_7rem]'}`}>
                        <div className={tables || web || diagram ? 'hidden' : ''}>
                          <label className="field-label">{t('form.type')}</label>
                          <select value={tc.type} onChange={(e) => updateTestCase(idx, 'type', e.target.value)} className="input">
                            <option value="code_sample">{t('form.typeCodeSample')}</option>
                            <option value="stdin_stdout">{t('form.typeStdin')}</option>
                          </select>
                        </div>
                        <div>
                          <label className="field-label">{t('form.order')}</label>
                          <input type="number" value={tc.order} onChange={(e) => updateTestCase(idx, 'order', parseInt(e.target.value))} className="input" />
                        </div>
                      </div>

                      {tables || tc.type === 'code_sample' ? (
                        <div>
                          <label className="field-label">{tables ? t('form.sqlData') : diagram ? t('dg.checkJson') : web ? t('form.snippetWeb') : t('form.snippet')}</label>
                          <textarea
                            value={tc.test_code}
                            onChange={(e) => updateTestCase(idx, 'test_code', e.target.value)}
                            rows={tables ? 7 : web ? 4 : diagram ? 2 : 3}
                            className="input font-mono text-[13px]"
                            placeholder={langInfo(language).snippetPlaceholder}
                          />
                        </div>
                      ) : (
                        <div>
                          <label className="field-label">{t('form.stdin')}</label>
                          <textarea value={tc.stdin} onChange={(e) => updateTestCase(idx, 'stdin', e.target.value)} rows={2} className="input font-mono text-[13px]" />
                        </div>
                      )}

                      {diagram ? null : web && isVisual(tc.test_code) ? (
                        <p className="text-[12.5px] text-ink-muted">{t('form.visualHint')}</p>
                      ) : <div>
                        <label className="field-label">{tables ? t('form.expectedTable') : t('form.expectedOutput')}</label>
                        <textarea value={tc.expected_output} onChange={(e) => updateTestCase(idx, 'expected_output', e.target.value)} rows={tables ? 4 : 2} className="input font-mono text-[13px]"
                          placeholder={tables ? 'ime | prosek\nАна | 9.5' : undefined} />
                      </div>}
                      {fillResult[idx] && (
                        <p className={`flex items-start gap-1.5 text-xs ${fillResult[idx].ok ? 'text-ok' : 'text-bad'}`}>
                          {fillResult[idx].ok ? <CheckCircle2 size={13} className="shrink-0 mt-px" /> : <XCircle size={13} className="shrink-0 mt-px" />}
                          {fillResult[idx].ok
                            ? (fillResult[idx].changed ? t('form.fillChanged') : t('form.fillSame'))
                            : <span className="font-mono whitespace-pre-wrap break-words">{t('form.fillError')} {fillResult[idx].error}</span>}
                        </p>
                      )}
                    </div>
                  </li>
                )
              })}
            </ol>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button onClick={addTestCase} className="btn-secondary">
              <Plus size={15} /> {t('form.addTest')}
            </button>
            <button onClick={fillFromSolution} disabled={filling || !modelSolution.trim() || testCases.length === 0} className="btn-ghost"
              title={t('form.fillHint')}>
              {filling ? <Loader2 size={15} className="animate-spin" /> : <Wand2 size={15} />} {t('form.fill')}
            </button>
            {diagram && (
              <button onClick={testsFromSolution} disabled={!modelSolution.includes('"name"')} className="btn-ghost" title={t('dg.testsFromSolutionHint')}>
                <ListPlus size={15} /> {t('dg.testsFromSolution')}
              </button>
            )}
            {web && (
              <button onClick={addVisualTest} className="btn-ghost" title={t('form.addVisualHint')}>
                <ImageIcon size={15} /> {t('form.addVisual')}
              </button>
            )}
            <span className="flex-1" />
            {/* AI suggestions: in the studio's step 2, after the teacher says what the tests should cover */}
            {!diagram && <button type="button" onClick={() => document.getElementById('studio-title')?.scrollIntoView({ behavior: 'smooth' })}
              className="btn-ghost" title={t('studio.testsNeedWish')}>
              <Sparkles size={15} /> {t('form.suggestInStudio')}
            </button>}
          </div>
        </Section>
        </>}
      </main>
    </div>
  )
}

/** Grading criteria: title + points each. The task's points in an assignment are split in the same proportion. */
/** Step 3 of the studio: the task's examples (visible tests) and their visualizations. "Visualize" makes them all,
 *  following the teacher's instructions above (a new task is saved as a draft first); each is stored, in Macedonian and
 *  English, and that is exactly what students see. Each can be looked at here and downloaded as one HTML file. */
function VizStep({ taskId, examples, status, unsaved, run, busy, onVisualize, tables, diagram, noteOk, onRedone }: {
  taskId?: string; examples: TestCaseForm[]; status?: VizStatus; unsaved: boolean; run: { done: number; total: number } | null
  busy: boolean; onVisualize: () => void; tables: boolean; diagram: boolean
  noteOk: boolean                                    // the teacher wrote the instructions (needed before the AI runs)
  onRedone: (testId: string, note: string) => void   // one example made again with its own instruction
}) {
  const { t, tError } = useLanguage()
  const [open, setOpen] = useState<{ tc: any; n: number } | null>(null)
  const [err, setErr] = useState('')
  const [editing, setEditing] = useState<string | null>(null)   // the example whose visualization is being changed
  const [fix, setFix] = useState('')
  const [redoing, setRedoing] = useState<string | null>(null)
  const redo = async (tc: TestCaseForm) => {
    setRedoing(tc.id!); setErr('')
    try {
      await adminApi.vizOne(taskId!, tc.id!, fix)
      onRedone(tc.id!, fix.trim()); setEditing(null)
    } catch (e: any) { setErr(tError(e.response?.data?.detail, 'viz.makeFailed')) }
    finally { setRedoing(null) }
  }
  if (diagram) return <p className="text-[12.5px] text-ink-muted">{t('viz.diagramNone')}</p>
  if (!examples.length) return <p className="text-[12.5px] text-ink-muted">{t('viz.noExamples')}</p>
  const madeOf = (id?: string) => status?.tests.find((x) => x.id === id)?.made
  const ready = !unsaved && !!status && status.total > 0 && status.made >= status.total
  const download = async (tcId: string, n: number, lang: 'mk' | 'en') => {
    try {
      const url = URL.createObjectURL(await adminApi.vizHtml(taskId!, tcId, lang))
      const a = document.createElement('a'); a.href = url; a.download = `visualization-${n}-${lang}.html`; a.click()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
    } catch (e: any) { setErr(tError(e.response?.data?.detail, 'viz.makeFailed')) }
  }
  return (
    <div className="rounded-xl border-2 border-line overflow-hidden">
      <div className={`px-4 py-3 flex flex-wrap items-center gap-3 ${ready ? 'bg-ok/10' : 'bg-paper/70'}`}>
        <div className="flex-1 min-w-[14rem]">
          <p className="text-[13.5px] font-bold">
            {run ? t('viz.running', { done: run.done, total: run.total }) : ready ? t('viz.allReady') : t('viz.toDo', { n: examples.length })}
          </p>
          <p className="text-[12px] text-ink-muted">{unsaved && !run ? t('viz.willSave') : t('viz.sameForAll')}</p>
        </div>
        <button type="button" className={ready ? 'btn-secondary' : 'btn-primary'} onClick={onVisualize} disabled={busy || !noteOk}
          title={!noteOk ? t('viz.needNote') : undefined}>
          {run ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
          {ready ? t('viz.again') : t('viz.visualizeAll')}
        </button>
      </div>
      {run && (
        <div className="h-1.5 bg-line"><div className="h-full bg-cobalt transition-all" style={{ width: `${(run.done / Math.max(run.total, 1)) * 100}%` }} /></div>
      )}
      {!noteOk && <p className="px-4 pt-2.5 text-[12.5px] font-semibold text-ink">{t('viz.needNote')}</p>}
      {err && <p role="alert" className="px-4 pt-2 text-[12px] text-bad">{err}</p>}
      <ul className="divide-y divide-line-soft">
        {examples.map((tc, i) => {
          const made = tc.id && !tc._new && !tc._dirty ? madeOf(tc.id) : undefined
          const shown = tc.type === 'stdin_stdout'
            ? `${t('form.stdin')}: ${tc.stdin.trim().replace(/\s+/g, ' ') || '—'}  →  ${tc.expected_output.trim() || '—'}`
            : (tc.test_code || '').trim().split('\n').slice(0, 2).join('  ')
          const saved = !!tc.id && !tc._new && !tc._dirty
          return (
            <li key={tc.id ?? `n${i}`} className="px-4 py-2.5 flex flex-wrap items-center gap-2">
              <span className="font-bold text-[13px] w-[5.5rem] shrink-0">{t('viz.example', { n: i + 1 })}</span>
              <code className="flex-1 min-w-[10rem] truncate text-[12px] text-ink-soft">{shown}</code>
              {(['mk', 'en'] as const).map((l) => (
                <span key={l} className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-semibold ${made?.[l] ? 'bg-ok/15 text-ok' : 'bg-paper text-ink-faint'}`}>
                  {made?.[l] ? <Check size={11} strokeWidth={3} /> : <span className="w-[11px] text-center">·</span>} {l.toUpperCase()}
                </span>
              ))}
              {saved && (
                <button type="button" className="btn-ghost btn-sm" disabled={busy || !!redoing}
                  onClick={() => { setEditing(editing === tc.id ? null : tc.id!); setFix(tc.viz_note ?? '') }}>
                  <PencilLine size={13} /> {t('viz.edit')}
                </button>
              )}
              {made && (made.mk || made.en) && (
                <span className="flex gap-1">
                  <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen({ tc, n: i + 1 })}><Eye size={13} /> {t('viz.look')}</button>
                  {(['mk', 'en'] as const).filter((l) => made[l]).map((l) => (
                    <button key={l} type="button" className="btn-ghost btn-sm" title={t('viz.htmlHint')} onClick={() => download(tc.id!, i + 1, l)}>
                      <Download size={13} /> {l.toUpperCase()}
                    </button>
                  ))}
                </span>
              )}
              {tc.viz_note && editing !== tc.id && (
                <p className="basis-full pl-[6rem] text-[11.5px] text-ink-muted truncate" title={tc.viz_note}>{t('viz.ownNote')}: {tc.viz_note}</p>
              )}
              {editing === tc.id && (
                <div className="basis-full mt-1 rounded-lg border-2 border-ink bg-surface p-3">
                  <label htmlFor={`fix-${tc.id}`} className="field-label">{t('viz.editLabel', { n: i + 1 })}</label>
                  <textarea id={`fix-${tc.id}`} className="input min-h-[4rem] text-[13px]" value={fix} maxLength={2000} autoFocus
                    onChange={(e) => setFix(e.target.value)} placeholder={t('viz.editPh')} />
                  <p className="mt-1 text-[11.5px] text-ink-muted">{t('viz.editHint')}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" className="btn-primary btn-sm" onClick={() => redo(tc)} disabled={!!redoing || !fix.trim()}>
                      {redoing === tc.id ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} {t('viz.redo')}
                    </button>
                    <button type="button" className="btn-ghost btn-sm" onClick={() => setEditing(null)}>{t('form.cancel')}</button>
                  </div>
                </div>
              )}
              {!saved && <p className="basis-full pl-[6rem] text-[11.5px] text-ink-muted">{t('viz.saveToEdit')}</p>}
            </li>
          )
        })}
      </ul>
      {open && taskId && <TestVisualizer taskId={taskId} testCase={open.tc} testNumber={open.n} onClose={() => setOpen(null)} tables={tables} />}
    </div>
  )
}

/** Under the studio: where the three phases stand. Saving as a draft and publishing are in the bar at the top
 *  (publishing opens once every phase is done). */
function FinishBar({ phases, published }: { phases: { key: string; ok: boolean }[]; published: boolean }) {
  const { t } = useLanguage()
  const complete = phases.every((x) => x.ok)
  return (
    <div className={`px-5 sm:px-6 py-3.5 border-t-2 flex flex-wrap items-center gap-x-5 gap-y-2 ${complete ? 'border-ok/40 bg-ok/5' : 'border-line bg-surface'}`}>
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
        {phases.map((x, i) => (
          <li key={x.key} className={`inline-flex items-center gap-1.5 text-[13px] font-semibold ${x.ok ? 'text-ink' : 'text-ink-muted'}`}>
            <span className={`h-5 w-5 rounded-full inline-flex items-center justify-center text-[11px] font-extrabold ${x.ok ? 'bg-ok text-white' : 'border-2 border-line'}`}>
              {x.ok ? <Check size={12} strokeWidth={3} /> : i + 1}
            </span>
            {t(`pub.phase.${x.key}` as any)}
          </li>
        ))}
      </ul>
      <p className={`ml-auto text-[12.5px] ${published ? 'font-semibold text-ok' : complete ? 'font-semibold text-ink' : 'text-ink-muted'}`}>
        {published ? t('pub.isPublished') : complete ? t('pub.readyTop') : t('pub.notYet')}
      </p>
    </div>
  )
}
