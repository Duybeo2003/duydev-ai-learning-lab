import { useState } from 'react'
import { ArrowLeft, Bot, Cog, Pencil, Plus, Split, Trash2, UserCheck } from 'lucide-react'
import { Badge, SampleBadge } from '../../components/ui/Badge'
import { Button, LinkButton } from '../../components/ui/Button'
import { useDialogs } from '../../components/ui/Dialog'
import { Alert, DetailBlock, EmptyState } from '../../components/ui/Layout'
import { useToast } from '../../components/ui/Toast'
import { MarkdownView } from '../../components/markdown/Markdown'
import { WorkflowDiagram } from '../../components/workflow/WorkflowDiagram'
import { PlainCode } from '../../components/markdown/PlainCode'
import { STEP_KIND, WORKFLOW_OUTCOME, WORKFLOW_STATUS } from '../../domain/labels'
import { formatDateTime, formatLocalDate } from '../../domain/format'
import type { StepKind, Workflow, WorkflowTestRun } from '../../domain/types'
import { describeFailure } from '../../storage/commit'
import { actions } from '../../state/actions'
import { useAppData } from '../../state/AppDataProvider'
import { navigate } from '../../router/hashRouter'
import { MissingItem } from '../home/NotFoundPage'
import { WorkflowRunDialog } from './WorkflowRunDialog'

const stepIcon: Record<StepKind, typeof Bot> = { action: Cog, ai: Bot, human_review: UserCheck, condition: Split }

export function WorkflowDetailPage({ workflowId }: { workflowId: string }) {
  const { data } = useAppData()
  const workflow = data.workflows.find((w) => w.id === workflowId)
  if (!workflow) return <MissingItem what="workflow" backHref="#/workflows" backLabel="Về thư viện workflow" />
  return <WorkflowDetail workflow={workflow} />
}

function Text({ value, empty = 'Chưa ghi.' }: { value: string; empty?: string }) {
  return value.trim() ? <MarkdownView text={value} /> : <p className="text-sm text-muted">{empty}</p>
}

function WorkflowDetail({ workflow }: { workflow: Workflow }) {
  const { data, run, writable } = useAppData()
  const dialogs = useDialogs()
  const toast = useToast()
  const [runDialog, setRunDialog] = useState<{ run: WorkflowTestRun | null } | null>(null)
  const topic = data.topics.find((t) => t.id === workflow.topicId) ?? null
  const runs = [...workflow.testRuns].sort((a, b) => (a.ranOn < b.ranOn ? 1 : a.ranOn > b.ranOn ? -1 : 0))

  async function remove() {
    const ok = await dialogs.confirm({
      title: `Chuyển workflow "${workflow.name}" vào thùng rác?`,
      body: <p>Workflow cùng các bước và {workflow.testRuns.length} lần chạy được giữ nguyên trong Thùng rác để khôi phục. Skill không bị ảnh hưởng.</p>,
      confirmLabel: 'Chuyển vào thùng rác',
      tone: 'danger',
    })
    if (!ok) return
    const result = await run(actions.moveToTrash('workflows', workflow, workflow.name))
    if (result.ok) {
      toast.success('Đã chuyển workflow vào thùng rác.')
      navigate('#/workflows')
    } else toast.error(describeFailure(result.failure))
  }

  async function deleteRun(target: WorkflowTestRun) {
    const ok = await dialogs.confirm({
      title: 'Xóa lần chạy này?',
      body: <p>Lần chạy ngày {formatLocalDate(target.ranOn)} sẽ bị xóa.</p>,
      confirmLabel: 'Xóa lần chạy',
      tone: 'danger',
    })
    if (!ok) return
    const result = await run(actions.deleteWorkflowRun(workflow, target.id))
    if (result.ok) toast.success('Đã xóa lần chạy.')
    else toast.error(describeFailure(result.failure))
  }

  return (
    <article className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <a href="#/workflows" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft size={16} aria-hidden />
        Thư viện workflow
      </a>
      <header className="mt-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={WORKFLOW_STATUS[workflow.status].tone}>{WORKFLOW_STATUS[workflow.status].label}</Badge>
          {workflow.isSample ? <SampleBadge /> : null}
        </div>
        <h1 className="mt-3 text-3xl font-bold leading-tight tracking-tight sm:text-4xl break-anywhere">{workflow.name}</h1>
        <p className="mt-2 text-sm text-muted">
          Chủ đề:{' '}
          {topic ? (
            <a href={`#/roadmap/${topic.id}`} className="text-accent-strong underline-offset-2 hover:underline">
              {topic.title}
            </a>
          ) : (
            'Chưa phân loại'
          )}
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <LinkButton href={`#/workflows/${workflow.id}/edit`} variant="primary" icon={<Pencil size={16} aria-hidden />}>
            Sửa workflow
          </LinkButton>
          {workflow.isSample ? <LinkButton href="#/capture">Thực hành quy trình này (nhập tay)</LinkButton> : null}
          <Button variant="ghost" icon={<Trash2 size={16} aria-hidden />} disabled={!writable} onClick={remove}>
            Xóa
          </Button>
        </div>
      </header>

      <div className="mt-6">
        <Alert tone="info">
          Đây là bản mô tả workflow. Ứng dụng không chạy workflow và không gọi API; kết quả chạy bên dưới do bạn ghi lại sau khi chạy ở công cụ thật.
        </Alert>
      </div>

      <div className="mt-8 space-y-10">
        <DetailBlock title="Vấn đề cần giải quyết">
          <div className="max-w-[72ch]">
            <Text value={workflow.problem} />
          </div>
          <p className="mt-3 text-sm">
            <span className="text-muted">Công cụ sử dụng: </span>
            {workflow.tools.length > 0 ? workflow.tools.join(', ') : 'chưa ghi'}
          </p>
        </DetailBlock>

        <DetailBlock title="Sơ đồ">
          <WorkflowDiagram
            workflow={workflow}
            skills={data.skills}
            onStepClick={(id) => document.getElementById(`step-${id}`)?.scrollIntoView({ block: 'start' })}
          />
        </DetailBlock>

        <DetailBlock title="Trigger, input và output">
          <dl className="grid gap-x-6 gap-y-4 md:grid-cols-3">
            <div>
              <dt className="mb-1 text-sm font-medium text-muted">Trigger (điều gì khởi động)</dt>
              <dd>
                <Text value={workflow.trigger} />
              </dd>
            </div>
            <div>
              <dt className="mb-1 text-sm font-medium text-muted">Input (dữ liệu đầu vào)</dt>
              <dd>
                <Text value={workflow.input} />
              </dd>
            </div>
            <div>
              <dt className="mb-1 text-sm font-medium text-muted">Output (kết quả mong muốn)</dt>
              <dd>
                <Text value={workflow.output} />
              </dd>
            </div>
          </dl>
        </DetailBlock>

        <DetailBlock title="Chi tiết từng bước">
          {workflow.steps.length === 0 ? (
            <EmptyState title="Chưa có bước nào" actions={<LinkButton href={`#/workflows/${workflow.id}/edit`}>Thêm bước</LinkButton>} />
          ) : (
            <ol className="space-y-6">
              {workflow.steps.map((step, index) => {
                const Icon = stepIcon[step.kind]
                const skills = step.skillIds.map((id) => data.skills.find((s) => s.id === id)).filter((s) => s !== undefined)
                return (
                  <li key={step.id} id={`step-${step.id}`} className="scroll-mt-24 border-l-2 border-line pl-4" data-testid="step-detail">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-semibold">
                        Bước {index + 1}: {step.title}
                      </h3>
                      <Badge tone={STEP_KIND[step.kind].tone} icon={<Icon size={13} aria-hidden />}>
                        {STEP_KIND[step.kind].label}
                      </Badge>
                    </div>
                    {step.tool ? <p className="mt-1 text-sm text-muted">Công cụ: {step.tool}</p> : null}
                    <div className="mt-2 max-w-[72ch] space-y-3">
                      {step.description.trim() ? <MarkdownView text={step.description} /> : null}
                      {step.kind === 'ai' ? (
                        <div>
                          <p className="text-sm font-medium">Prompt</p>
                          {step.prompt.trim() ? (
                            <div className="mt-1">
                              <PlainCode text={step.prompt} label="Sao chép prompt" />
                            </div>
                          ) : (
                            <p className="text-sm text-muted">Chưa ghi prompt.</p>
                          )}
                        </div>
                      ) : null}
                      {step.kind === 'condition' ? (
                        <dl className="grid gap-2 text-sm sm:grid-cols-[6rem_minmax(0,1fr)]">
                          <dt className="text-muted">Điều kiện</dt>
                          <dd className="break-anywhere">{step.condition || 'chưa ghi'}</dd>
                          <dt className="text-emerald-800">Nếu đúng</dt>
                          <dd className="break-anywhere">{step.ifTrue || 'chưa ghi'}</dd>
                          <dt className="text-rose-800">Nếu sai</dt>
                          <dd className="break-anywhere">{step.ifFalse || 'chưa ghi'}</dd>
                        </dl>
                      ) : null}
                      {step.onError ? (
                        <p className="text-sm">
                          <span className="font-medium">Khi lỗi:</span> {step.onError}
                        </p>
                      ) : null}
                      {skills.length > 0 ? (
                        <p className="text-sm">
                          <span className="font-medium">Skill liên quan: </span>
                          {skills.map((s, i) => (
                            <span key={s.id}>
                              {i > 0 ? ', ' : ''}
                              <a href={`#/skills/${s.id}`} className="text-accent-strong underline-offset-2 hover:underline">
                                {s.name}
                              </a>
                            </span>
                          ))}
                        </p>
                      ) : null}
                    </div>
                  </li>
                )
              })}
            </ol>
          )}
        </DetailBlock>

        <DetailBlock title="Xử lý lỗi">
          <div className="max-w-[72ch]">
            <Text value={workflow.errorHandling} />
          </div>
        </DetailBlock>

        <DetailBlock title="Kiểm thử">
          <div className="max-w-[72ch]">
            <h3 className="mb-2 font-semibold">Dữ liệu kiểm thử</h3>
            <Text value={workflow.testData} />
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-semibold">Kết quả chạy do bạn ghi lại</h3>
            <Button size="sm" variant="primary" icon={<Plus size={16} aria-hidden />} disabled={!writable} onClick={() => setRunDialog({ run: null })}>
              Ghi lần chạy thử
            </Button>
          </div>
          {runs.length === 0 ? (
            <div className="mt-3">
              <EmptyState title="Chưa có lần chạy nào được ghi lại">Sau khi chạy workflow ở công cụ thật, ghi lại đầu vào và kết quả ở đây.</EmptyState>
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-line border-y border-line" data-testid="workflow-runs">
              {runs.map((r) => (
                <li key={r.id} className="py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{formatLocalDate(r.ranOn)}</span>
                    <Badge tone={WORKFLOW_OUTCOME[r.outcome].tone}>{WORKFLOW_OUTCOME[r.outcome].label}</Badge>
                    {r.environment ? <span className="text-sm text-muted">Chạy ở {r.environment}</span> : null}
                  </div>
                  <div className="mt-1.5 grid gap-3 text-sm md:grid-cols-2">
                    <p className="whitespace-pre-wrap break-anywhere">
                      <span className="text-muted">Đầu vào: </span>
                      {r.input || '(trống)'}
                    </p>
                    <p className="whitespace-pre-wrap break-anywhere">
                      <span className="text-muted">Kết quả: </span>
                      {r.result}
                    </p>
                  </div>
                  {r.notes ? <p className="mt-1 text-sm whitespace-pre-wrap break-anywhere">Ghi chú: {r.notes}</p> : null}
                  <div className="mt-2 flex gap-2">
                    <Button size="sm" disabled={!writable} onClick={() => setRunDialog({ run: r })}>
                      Sửa
                    </Button>
                    <Button size="sm" variant="ghost" disabled={!writable} onClick={() => deleteRun(r)}>
                      Xóa
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </DetailBlock>

        <DetailBlock title="Bài học rút ra">
          <div className="max-w-[72ch]">
            <Text value={workflow.lessons} empty="Chưa ghi. Hãy ghi lại sau khi chạy thử." />
          </div>
        </DetailBlock>
        <p className="text-xs text-muted">
          Tạo lúc {formatDateTime(workflow.createdAt)}. Cập nhật lúc {formatDateTime(workflow.updatedAt)}.
        </p>
      </div>
      {runDialog ? <WorkflowRunDialog workflow={workflow} run={runDialog.run} onClose={() => setRunDialog(null)} /> : null}
    </article>
  )
}
