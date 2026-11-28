import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { Button, IconButton } from '../../components/ui/Button'
import { Field, Select, TextArea, TextInput } from '../../components/ui/Field'
import { SampleBadge } from '../../components/ui/Badge'
import { useDialogs } from '../../components/ui/Dialog'
import { useToast } from '../../components/ui/Toast'
import { MARKDOWN_HINT, MarkdownField } from '../../components/markdown/Markdown'
import { SkillPicker } from '../../components/links/SkillPicker'
import { WorkflowDiagram } from '../../components/workflow/WorkflowDiagram'
import { STEP_KIND, WORKFLOW_STATUS } from '../../domain/labels'
import { newId, newStep, newWorkflow, nowIso, parseCommaList } from '../../domain/factories'
import type { StepKind, Workflow, WorkflowStatus, WorkflowStep } from '../../domain/types'
import { actions } from '../../state/actions'
import { useAppData } from '../../state/AppDataProvider'
import { navigate } from '../../router/hashRouter'
import { MissingItem } from '../home/NotFoundPage'
import { useEntityEditor } from '../shared/useEntityEditor'
import { useSaveFlow } from '../shared/saveFlow'
import { EditorBanners } from '../shared/EditorBanners'

interface WorkflowDraft {
  name: string
  problem: string
  status: WorkflowStatus
  topicId: string
  tools: string
  trigger: string
  input: string
  steps: WorkflowStep[]
  output: string
  errorHandling: string
  testData: string
  lessons: string
}

function toDraft(wf: Workflow | null): WorkflowDraft {
  return {
    name: wf?.name ?? '',
    problem: wf?.problem ?? '',
    status: wf?.status ?? 'idea',
    topicId: wf?.topicId ?? '',
    tools: wf?.tools.join(', ') ?? '',
    trigger: wf?.trigger ?? '',
    input: wf?.input ?? '',
    steps: wf?.steps ?? [],
    output: wf?.output ?? '',
    errorHandling: wf?.errorHandling ?? '',
    testData: wf?.testData ?? '',
    lessons: wf?.lessons ?? '',
  }
}

export function WorkflowEditorPage({ workflowId }: { workflowId: string | null }) {
  const { data } = useAppData()
  const workflow = workflowId ? (data.workflows.find((w) => w.id === workflowId) ?? null) : null
  const [missing] = useState(() => workflowId !== null && workflow === null)
  if (missing) return <MissingItem what="workflow" backHref="#/workflows" backLabel="Về thư viện workflow" />
  return <WorkflowEditor workflow={workflow} workflowId={workflowId} />
}

function WorkflowEditor({ workflow, workflowId }: { workflow: Workflow | null; workflowId: string | null }) {
  const { data, writable } = useAppData()
  const toast = useToast()
  const dialogs = useDialogs()
  const save = useSaveFlow()
  const [original] = useState(workflow)
  const editor = useEntityEditor<Workflow, WorkflowDraft>({ scope: `workflows:${workflowId ?? 'new'}`, entity: workflow, toDraft })
  const { draft, setDraft } = editor
  const [errors, setErrors] = useState<{ name?: string; steps?: string }>({})
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const set = <K extends keyof WorkflowDraft>(key: K, value: WorkflowDraft[K]) => setDraft((d) => ({ ...d, [key]: value }))
  const setStep = (id: string, patch: Partial<WorkflowStep>) =>
    setDraft((d) => ({ ...d, steps: d.steps.map((s) => (s.id === id ? { ...s, ...patch } : s)) }))
  const moveStep = (index: number, dir: -1 | 1) =>
    setDraft((d) => {
      const steps = [...d.steps]
      const target = index + dir
      if (target < 0 || target >= steps.length) return d
      ;[steps[index], steps[target]] = [steps[target], steps[index]]
      return { ...d, steps }
    })

  // Một lần lưu tại một thời điểm; chế độ chỉ đọc thì không lưu (nút, Enter và Ctrl+S đều đi qua đây).
  const busyRef = useRef(false)
  async function requestSave() {
    if (busyRef.current || !writable) return
    busyRef.current = true
    try {
      await handleSave()
    } finally {
      busyRef.current = false
    }
  }

  async function handleSave() {
    const nextErrors: typeof errors = {}
    if (!draft.name.trim()) nextErrors.name = 'Hãy nhập tên workflow.'
    if (draft.steps.some((s) => !s.title.trim())) nextErrors.steps = 'Mỗi bước cần có tên.'
    setErrors(nextErrors)
    if (nextErrors.name || nextErrors.steps) return
    setError(null)
    setSaving(true)
    const now = nowIso()
    const fields = {
      name: draft.name.trim(),
      problem: draft.problem,
      status: draft.status,
      topicId: draft.topicId || null,
      tools: parseCommaList(draft.tools),
      trigger: draft.trigger,
      input: draft.input,
      steps: draft.steps.map((s) => ({ ...s, title: s.title.trim() })),
      output: draft.output,
      errorHandling: draft.errorHandling,
      testData: draft.testData,
      lessons: draft.lessons,
    }
    const entity: Workflow = original ? { ...original, ...fields, updatedAt: now } : newWorkflow(fields, now)
    const outcome = await save<Workflow>({
      collection: 'workflows',
      label: 'Workflow',
      entity,
      base: original ? editor.base : null,
      buildAction: (w, isNew) => (isNew ? actions.createWorkflow(w) : actions.updateWorkflow(w)),
      viewHref: (id) => `#/workflows/${id}`,
      renewId: (w) => ({ ...w, id: newId(), createdAt: nowIso(), isSample: false }),
    })
    setSaving(false)
    if (outcome.ok) {
      editor.markSaved()
      toast.success('Đã lưu workflow.')
      navigate(`#/workflows/${outcome.saved.id}`)
    } else if (outcome.message) {
      setError(outcome.message)
      toast.error(`Chưa lưu được workflow: ${outcome.message}`)
    }
  }

  const saveRef = useRef(requestSave)
  saveRef.current = requestSave
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (document.querySelector('dialog[open]')) return
        void saveRef.current()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  async function handleCancel() {
    if (editor.dirty) {
      const ok = await dialogs.confirm({
        title: 'Bỏ các thay đổi chưa lưu?',
        body: <p>Nội dung bạn vừa nhập sẽ không được lưu.</p>,
        confirmLabel: 'Bỏ thay đổi',
        tone: 'danger',
      })
      if (!ok) return
      editor.discardChanges()
    }
    navigate(original ? `#/workflows/${original.id}` : '#/workflows')
  }

  const preview: Workflow = { ...(original ?? newWorkflow()), ...draft, topicId: draft.topicId || null, tools: parseCommaList(draft.tools) }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      <a href={original ? `#/workflows/${original.id}` : '#/workflows'} className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft size={16} aria-hidden />
        {original ? 'Về workflow' : 'Thư viện workflow'}
      </a>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-bold tracking-tight">{original ? 'Sửa workflow' : 'Thêm workflow'}</h1>
        {original?.isSample ? <SampleBadge /> : null}
      </div>
      <p className="mt-2 text-muted">Bạn đang soạn bản mô tả; ứng dụng không chạy workflow và không gọi API.</p>

      <form
        className="mt-6 space-y-8"
        onSubmit={(e) => {
          e.preventDefault()
          void requestSave()
        }}
      >
        <EditorBanners editor={editor} label="workflow" error={error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="workflow-name" label="Tên workflow" required error={errors.name ?? null} className="sm:col-span-2">
            {(p) => (
              <TextInput id={p.id} aria-describedby={p.describedBy} aria-invalid={p.invalid} value={draft.name} onChange={(e) => set('name', e.target.value)} />
            )}
          </Field>
          <Field label="Trạng thái">
            {(p) => (
              <Select id={p.id} value={draft.status} onChange={(e) => set('status', e.target.value as WorkflowStatus)}>
                {(Object.keys(WORKFLOW_STATUS) as WorkflowStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {WORKFLOW_STATUS[s].label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Chủ đề liên quan">
            {(p) => (
              <Select id={p.id} value={draft.topicId} onChange={(e) => set('topicId', e.target.value)}>
                <option value="">Chưa phân loại</option>
                {data.topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Công cụ sử dụng" hint="Phân cách bằng dấu phẩy, ví dụ: n8n, Google Sheets" className="sm:col-span-2">
            {(p) => <TextInput id={p.id} aria-describedby={p.describedBy} value={draft.tools} onChange={(e) => set('tools', e.target.value)} />}
          </Field>
        </div>

        <div className="space-y-6">
          <p className="text-sm text-muted">{MARKDOWN_HINT}</p>
          <MarkdownField label="Vấn đề cần giải quyết" value={draft.problem} onChange={(v) => set('problem', v)} rows={3} />
          <div className="grid gap-6 md:grid-cols-3">
            <MarkdownField label="Trigger (điều gì khởi động)" value={draft.trigger} onChange={(v) => set('trigger', v)} rows={3} />
            <MarkdownField label="Input (dữ liệu đầu vào)" value={draft.input} onChange={(v) => set('input', v)} rows={3} />
            <MarkdownField label="Output (kết quả mong muốn)" value={draft.output} onChange={(v) => set('output', v)} rows={3} />
          </div>
        </div>

        <fieldset className="space-y-4">
          <legend className="text-lg font-semibold">Các bước xử lý theo thứ tự</legend>
          {errors.steps ? <p className="text-sm font-medium text-rose-700">{errors.steps}</p> : null}
          <div className="rounded-lg border border-line bg-white p-3">
            <p className="mb-2 text-sm text-muted">Xem trước sơ đồ</p>
            <WorkflowDiagram workflow={preview} skills={data.skills} />
          </div>
          {draft.steps.length === 0 ? <p className="text-sm text-muted">Chưa có bước nào. Thêm bước theo loại bên dưới.</p> : null}
          <ol className="space-y-4">
            {draft.steps.map((step, index) => (
              <li key={step.id} className="space-y-3 rounded-lg border border-line bg-white p-4" data-testid="step-editor">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">Bước {index + 1}</p>
                  <div className="flex items-center gap-0.5">
                    <IconButton label={`Chuyển bước ${index + 1} lên`} icon={<ArrowUp size={16} />} disabled={index === 0} onClick={() => moveStep(index, -1)} />
                    <IconButton
                      label={`Chuyển bước ${index + 1} xuống`}
                      icon={<ArrowDown size={16} />}
                      disabled={index === draft.steps.length - 1}
                      onClick={() => moveStep(index, 1)}
                    />
                    <IconButton
                      label={`Xóa bước ${index + 1}`}
                      icon={<Trash2 size={16} />}
                      onClick={() => set('steps', draft.steps.filter((s) => s.id !== step.id))}
                    />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-[12rem_minmax(0,1fr)]">
                  <Field label="Loại bước">
                    {(p) => (
                      <Select id={p.id} value={step.kind} onChange={(e) => setStep(step.id, { kind: e.target.value as StepKind })}>
                        {(Object.keys(STEP_KIND) as StepKind[]).map((k) => (
                          <option key={k} value={k}>
                            {STEP_KIND[k].label}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                  <Field label="Tên bước" required>
                    {(p) => <TextInput id={p.id} value={step.title} onChange={(e) => setStep(step.id, { title: e.target.value })} />}
                  </Field>
                </div>
                <p className="text-sm text-muted">{STEP_KIND[step.kind].hint}</p>
                <Field label="Công cụ ở bước này">
                  {(p) => <TextInput id={p.id} value={step.tool} onChange={(e) => setStep(step.id, { tool: e.target.value })} />}
                </Field>
                <Field label="Mô tả chi tiết">
                  {(p) => <TextArea id={p.id} rows={2} value={step.description} onChange={(e) => setStep(step.id, { description: e.target.value })} />}
                </Field>
                {step.kind === 'ai' ? (
                  <Field label="Prompt">
                    {(p) => <TextArea id={p.id} rows={5} mono value={step.prompt} onChange={(e) => setStep(step.id, { prompt: e.target.value })} />}
                  </Field>
                ) : null}
                {step.kind === 'condition' ? (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Điều kiện">
                      {(p) => <TextArea id={p.id} rows={2} value={step.condition} onChange={(e) => setStep(step.id, { condition: e.target.value })} />}
                    </Field>
                    <Field label="Nếu đúng">
                      {(p) => <TextArea id={p.id} rows={2} value={step.ifTrue} onChange={(e) => setStep(step.id, { ifTrue: e.target.value })} />}
                    </Field>
                    <Field label="Nếu sai">
                      {(p) => <TextArea id={p.id} rows={2} value={step.ifFalse} onChange={(e) => setStep(step.id, { ifFalse: e.target.value })} />}
                    </Field>
                  </div>
                ) : null}
                <Field label="Khi bước này lỗi">
                  {(p) => <TextInput id={p.id} value={step.onError} onChange={(e) => setStep(step.id, { onError: e.target.value })} />}
                </Field>
                <SkillPicker
                  label="Skill liên quan tới bước"
                  skills={data.skills}
                  value={step.skillIds}
                  onChange={(ids) => setStep(step.id, { skillIds: ids })}
                />
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(STEP_KIND) as StepKind[]).map((k) => (
              <Button key={k} size="sm" icon={<Plus size={15} aria-hidden />} onClick={() => set('steps', [...draft.steps, newStep(k)])}>
                Thêm bước {STEP_KIND[k].label}
              </Button>
            ))}
          </div>
        </fieldset>

        <div className="space-y-6">
          <MarkdownField label="Cách xử lý lỗi" value={draft.errorHandling} onChange={(v) => set('errorHandling', v)} rows={3} />
          <MarkdownField label="Dữ liệu kiểm thử" value={draft.testData} onChange={(v) => set('testData', v)} rows={3} />
          <MarkdownField label="Bài học rút ra sau khi thực hành" value={draft.lessons} onChange={(v) => set('lessons', v)} rows={3} />
        </div>

        <div className="sticky bottom-[calc(3.75rem+env(safe-area-inset-bottom))] lg:bottom-0 -mx-4 flex flex-wrap items-center gap-3 border-t border-line bg-paper/95 px-4 py-3 backdrop-blur sm:mx-0 sm:px-0">
          <Button type="submit" variant="primary" disabled={saving || !writable}>
            {saving ? 'Đang lưu…' : 'Lưu workflow'}
          </Button>
          <Button variant="ghost" onClick={handleCancel}>
            Hủy
          </Button>
          <span className="text-sm text-muted">{editor.dirty ? 'Có thay đổi chưa lưu (Ctrl+S để lưu)' : 'Chưa có thay đổi'}</span>
        </div>
      </form>
    </div>
  )
}
