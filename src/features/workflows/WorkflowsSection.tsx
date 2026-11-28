import { useMemo, useState } from 'react'
import { alive } from '../../domain/trash'
import { Plus, Search } from 'lucide-react'
import { Badge, SampleBadge } from '../../components/ui/Badge'
import { Button, LinkButton } from '../../components/ui/Button'
import { Select, inputClass } from '../../components/ui/Field'
import { EmptyState, SectionHeader } from '../../components/ui/Layout'
import { WORKFLOW_STATUS } from '../../domain/labels'
import { EMPTY_WORKFLOW_FILTERS, filterWorkflows, type WorkflowFilters } from '../../domain/search'
import { excerpt } from '../../domain/format'
import type { Workflow, WorkflowStatus } from '../../domain/types'
import { useAppData } from '../../state/AppDataProvider'
import { PageSection } from '../../components/layout/Page'

const PAGE = 30

export function WorkflowsSection() {
  const { data } = useAppData()
  const [filters, setFilters] = useState<WorkflowFilters>(EMPTY_WORKFLOW_FILTERS)
  const [limit, setLimit] = useState(PAGE)
  const results = useMemo(() => filterWorkflows(data.workflows, filters), [data.workflows, filters])
  const update = (next: WorkflowFilters) => {
    setFilters(next)
    setLimit(PAGE)
  }

  return (
    <PageSection id="workflows">
      <SectionHeader
        id="workflows-title"
        title="Thư viện workflow AI Automation"
        description="Bản mô tả các workflow bạn thiết kế và kết quả chạy thử do bạn ghi lại. Ứng dụng không chạy workflow."
        actions={
          <LinkButton href="#/workflows/new" size="sm" variant="primary" icon={<Plus size={16} aria-hidden />}>
            Thêm workflow
          </LinkButton>
        }
      />
      {alive(data.workflows).length === 0 ? (
        <EmptyState title="Chưa có workflow nào" actions={<LinkButton href="#/workflows/new" variant="primary">Thêm workflow đầu tiên</LinkButton>}>
          Mô tả một việc bạn muốn tự động hóa: trigger, input, các bước (có bước nào dùng AI), output và cách xử lý lỗi.
        </EmptyState>
      ) : (
        <>
          <div className="mb-4 grid gap-3 rounded-lg border border-line bg-white p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" role="search">
            <div className="relative">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
              <input
                type="search"
                aria-label="Tìm workflow"
                placeholder="Tìm theo tên, vấn đề, bước, prompt…"
                value={filters.q}
                onChange={(e) => update({ ...filters, q: e.target.value })}
                className={`${inputClass} pl-9`}
              />
            </div>
            <Select aria-label="Lọc workflow theo trạng thái" value={filters.status} onChange={(e) => update({ ...filters, status: e.target.value as '' | WorkflowStatus })}>
              <option value="">Mọi trạng thái</option>
              {(Object.keys(WORKFLOW_STATUS) as WorkflowStatus[]).map((s) => (
                <option key={s} value={s}>
                  {WORKFLOW_STATUS[s].label}
                </option>
              ))}
            </Select>
          </div>
          {results.length === 0 ? (
            <EmptyState title="Không có workflow phù hợp với bộ lọc" actions={<Button onClick={() => update(EMPTY_WORKFLOW_FILTERS)}>Xóa bộ lọc</Button>} />
          ) : (
            <>
              <ul className="divide-y divide-line border-y border-line" data-testid="workflows-list">
                {results.slice(0, limit).map((wf) => (
                  <WorkflowRow key={wf.id} workflow={wf} />
                ))}
              </ul>
              {results.length > limit ? (
                <div className="mt-4 text-center">
                  <Button onClick={() => setLimit((l) => l + PAGE)}>Xem thêm {Math.min(PAGE, results.length - limit)} workflow</Button>
                </div>
              ) : null}
            </>
          )}
        </>
      )}
    </PageSection>
  )
}

function WorkflowRow({ workflow }: { workflow: Workflow }) {
  const ai = workflow.steps.filter((s) => s.kind === 'ai').length
  const human = workflow.steps.some((s) => s.kind === 'human_review')
  const ok = workflow.testRuns.filter((r) => r.outcome === 'success').length
  return (
    <li className="py-4" data-testid="workflow-row">
      <div className="flex flex-wrap items-center gap-2">
        <a href={`#/workflows/${workflow.id}`} className="text-lg font-semibold leading-snug text-ink underline-offset-2 hover:underline break-anywhere">
          {workflow.name}
        </a>
        <Badge tone={WORKFLOW_STATUS[workflow.status].tone}>{WORKFLOW_STATUS[workflow.status].label}</Badge>
        {workflow.isSample ? <SampleBadge /> : null}
      </div>
      {workflow.problem ? <p className="mt-1.5 text-[0.95rem] text-ink/80 break-anywhere">{excerpt(workflow.problem, 180)}</p> : null}
      <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
        <span>{workflow.steps.length} bước, {ai} bước AI</span>
        <span>{human ? 'Có bước người kiểm tra' : 'Không có bước người kiểm tra'}</span>
        <span>
          Lần chạy thành công: {ok}/{workflow.testRuns.length}
        </span>
        {workflow.tools.length > 0 ? <span className="break-anywhere">Công cụ: {workflow.tools.join(', ')}</span> : null}
      </p>
    </li>
  )
}
