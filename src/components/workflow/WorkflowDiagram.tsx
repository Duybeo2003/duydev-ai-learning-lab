import { Bot, ChevronDown, ChevronRight, Cog, FlaskConical, LogIn, LogOut, Split, UserCheck, Zap } from 'lucide-react'
import type { ReactNode } from 'react'
import { STEP_KIND } from '../../domain/labels'
import type { Skill, StepKind, Workflow } from '../../domain/types'

const kindStyle: Record<StepKind, { box: string; icon: typeof Bot }> = {
  action: { box: 'border-slate-300 bg-white', icon: Cog },
  ai: { box: 'border-violet-300 bg-violet-50', icon: Bot },
  human_review: { box: 'border-amber-300 bg-amber-50', icon: UserCheck },
  condition: { box: 'border-orange-300 bg-orange-50', icon: Split },
}

function Arrow() {
  return (
    <span aria-hidden className="flex shrink-0 items-center justify-center text-muted md:px-1">
      <ChevronDown size={18} className="md:hidden" />
      <ChevronRight size={18} className="hidden md:block" />
    </span>
  )
}

function Node({ label, title, sub, box, icon, onClick, children }: { label: string; title: string; sub?: string; box: string; icon: ReactNode; onClick?: () => void; children?: ReactNode }) {
  const inner = (
    <>
      <span className="flex items-center gap-1.5 text-xs font-medium text-muted">
        {icon}
        {label}
      </span>
      <span className="mt-1 block font-medium leading-snug text-ink break-anywhere line-clamp-3">{title || '(chưa đặt tên)'}</span>
      {sub ? <span className="mt-0.5 block text-xs text-muted break-anywhere line-clamp-2">{sub}</span> : null}
      {children}
    </>
  )
  const cls = `block w-full rounded-lg border-2 px-3 py-2 text-left md:w-48 ${box}`
  return onClick ? (
    <button type="button" onClick={onClick} className={`${cls} transition-colors hover:border-accent`}>
      {inner}
    </button>
  ) : (
    <div className={cls}>{inner}</div>
  )
}

/**
 * Sơ đồ workflow dựng bằng HTML từ dữ liệu (không dùng ảnh): Trigger → Input → các bước → Output.
 * Máy tính: hàng ngang, cuộn ngang khi dài. Điện thoại: cột dọc.
 */
export function WorkflowDiagram({ workflow, skills, onStepClick }: { workflow: Workflow; skills: Skill[]; onStepClick?: (stepId: string) => void }) {
  const skillName = (id: string) => skills.find((s) => s.id === id)?.name
  return (
    <div className="overflow-x-auto pb-2" data-testid="workflow-diagram">
      <ol aria-label="Sơ đồ các bước của workflow" className="flex flex-col items-stretch gap-1 md:w-max md:flex-row md:items-start">
        <li className="flex flex-col gap-1 md:flex-row md:items-start">
          <Node label="Trigger" title={workflow.trigger} box="border-teal-300 bg-accent-soft" icon={<Zap size={14} aria-hidden />} />
          <Arrow />
        </li>
        <li className="flex flex-col gap-1 md:flex-row md:items-start">
          <Node label="Input" title={workflow.input} box="border-teal-300 bg-accent-soft" icon={<LogIn size={14} aria-hidden />} />
          <Arrow />
        </li>
        {workflow.steps.map((step, index) => {
          const { box, icon: Icon } = kindStyle[step.kind]
          const linked = step.skillIds.map(skillName).filter(Boolean) as string[]
          return (
            <li key={step.id} className="flex flex-col gap-1 md:flex-row md:items-start" data-testid="diagram-step">
              <Node
                label={`Bước ${index + 1}, ${STEP_KIND[step.kind].label}`}
                title={step.title}
                sub={step.tool || undefined}
                box={box}
                icon={<Icon size={14} aria-hidden />}
                onClick={onStepClick ? () => onStepClick(step.id) : undefined}
              >
                {step.kind === 'condition' && (step.ifTrue || step.ifFalse) ? (
                  <span className="mt-1.5 block space-y-0.5 text-xs">
                    {step.ifTrue ? <span className="block text-emerald-800 line-clamp-2">Đúng: {step.ifTrue}</span> : null}
                    {step.ifFalse ? <span className="block text-rose-800 line-clamp-2">Sai: {step.ifFalse}</span> : null}
                  </span>
                ) : null}
                {linked.length > 0 ? (
                  <span className="mt-1.5 flex flex-wrap gap-1">
                    {linked.map((name) => (
                      <span key={name} className="inline-flex items-center gap-1 rounded-full bg-white/80 px-1.5 py-0.5 text-[0.7rem] text-accent-strong ring-1 ring-teal-200" data-testid="diagram-skill-chip">
                        <FlaskConical size={11} aria-hidden />
                        <span className="max-w-32 truncate">{name}</span>
                      </span>
                    ))}
                  </span>
                ) : null}
              </Node>
              <Arrow />
            </li>
          )
        })}
        <li>
          <Node label="Output" title={workflow.output} box="border-teal-300 bg-accent-soft" icon={<LogOut size={14} aria-hidden />} />
        </li>
      </ol>
    </div>
  )
}
