import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { Field, Select, TextArea, TextInput } from '../../components/ui/Field'
import { Alert } from '../../components/ui/Layout'
import { useToast } from '../../components/ui/Toast'
import { WORKFLOW_OUTCOME } from '../../domain/labels'
import { newWorkflowRun } from '../../domain/factories'
import { stableStringify } from '../../domain/hash'
import type { Outcome, Workflow, WorkflowTestRun } from '../../domain/types'
import { describeFailure } from '../../storage/commit'
import { actions } from '../../state/actions'
import { useAppData } from '../../state/AppDataProvider'

/** Ghi kết quả một lần bạn đã chạy workflow ở công cụ thật (ứng dụng không chạy workflow). */
export function WorkflowRunDialog({ workflow, run, onClose }: { workflow: Workflow; run: WorkflowTestRun | null; onClose: () => void }) {
  const { run: commitRun } = useAppData()
  const toast = useToast()
  const [form, setForm] = useState<WorkflowTestRun>(() => run ?? newWorkflowRun())
  const [base] = useState<string | null>(() => (run ? stableStringify(run) : null))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const set = <K extends keyof WorkflowTestRun>(key: K, value: WorkflowTestRun[K]) => setForm((f) => ({ ...f, [key]: value }))

  async function save() {
    if (!form.result.trim()) {
      setError('Hãy ghi kết quả thực tế của lần chạy.')
      return
    }
    setSaving(true)
    setError(null)
    const result = await commitRun(actions.saveWorkflowRun(workflow, { ...form, result: form.result.trim() }, base))
    setSaving(false)
    if (result.ok) {
      toast.success(run ? 'Đã lưu lần chạy.' : 'Đã ghi lần chạy.')
      onClose()
    } else {
      setError(describeFailure(result.failure))
    }
  }

  return (
    <Dialog
      open
      wide
      onClose={onClose}
      title={run ? 'Sửa lần chạy' : 'Ghi lần chạy thử'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Hủy
          </Button>
          <Button variant="primary" onClick={save} disabled={saving}>
            {run ? 'Lưu lần chạy' : 'Ghi lần chạy'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-muted">Ghi lại một lần bạn đã chạy workflow ở công cụ thật (n8n, Make, script…). Ứng dụng không chạy workflow.</p>
        {error ? <Alert tone="error">{error}</Alert> : null}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Ngày chạy">
            {(p) => <TextInput id={p.id} type="date" value={form.ranOn} onChange={(e) => set('ranOn', e.target.value)} />}
          </Field>
          <Field label="Chạy ở đâu">
            {(p) => <TextInput id={p.id} value={form.environment} placeholder="Ví dụ: n8n chạy trên máy" onChange={(e) => set('environment', e.target.value)} />}
          </Field>
          <Field label="Kết quả">
            {(p) => (
              <Select id={p.id} value={form.outcome} onChange={(e) => set('outcome', e.target.value as Outcome)}>
                {(Object.keys(WORKFLOW_OUTCOME) as Outcome[]).map((o) => (
                  <option key={o} value={o}>
                    {WORKFLOW_OUTCOME[o].label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        <Field label="Dữ liệu đầu vào đã dùng">
          {(p) => <TextArea id={p.id} rows={3} value={form.input} onChange={(e) => set('input', e.target.value)} />}
        </Field>
        <Field label="Kết quả thực tế" required>
          {(p) => <TextArea id={p.id} rows={4} value={form.result} onChange={(e) => set('result', e.target.value)} />}
        </Field>
        <Field label="Ghi chú">
          {(p) => <TextArea id={p.id} rows={2} value={form.notes} onChange={(e) => set('notes', e.target.value)} />}
        </Field>
      </div>
    </Dialog>
  )
}
