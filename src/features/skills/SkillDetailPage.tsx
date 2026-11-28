import { useState } from 'react'
import { ArrowLeft, BadgeCheck, Copy, Link2, Pencil, Plus, Trash2 } from 'lucide-react'
import { Badge, SampleBadge } from '../../components/ui/Badge'
import { Button, LinkButton } from '../../components/ui/Button'
import { Dialog, useDialogs } from '../../components/ui/Dialog'
import { Alert, DetailBlock, EmptyState } from '../../components/ui/Layout'
import { useToast } from '../../components/ui/Toast'
import { MarkdownView } from '../../components/markdown/Markdown'
import { copyText } from '../../components/markdown/copyText'
import { OUTCOME, RUN_MODE, SKILL_STATUS } from '../../domain/labels'
import { formatDateTime, formatLocalDate } from '../../domain/format'
import { toSafeHref } from '../../domain/safeUrl'
import { getCurrentRevision, isEligibleVerificationRun, needsReverification, revisionRunCount, verifyingRun } from '../../domain/skillRules'
import type { Skill, SkillRevision, SkillTestRun } from '../../domain/types'
import { describeFailure } from '../../storage/commit'
import { actions } from '../../state/actions'
import { useAppData } from '../../state/AppDataProvider'
import { navigate } from '../../router/hashRouter'
import { MissingItem } from '../home/NotFoundPage'
import { skillLinkCounts } from './SkillsSection'
import { SkillRunDialog } from './SkillRunDialog'
import { LinkNotesDialog } from './LinkNotesDialog'

export function SkillDetailPage({ skillId }: { skillId: string }) {
  const { data } = useAppData()
  const skill = data.skills.find((s) => s.id === skillId)
  if (!skill) return <MissingItem what="skill" backHref="#/skills" backLabel="Về Skills của tôi" />
  return <SkillDetail skill={skill} />
}

function SkillDetail({ skill }: { skill: Skill }) {
  const { data, run, writable } = useAppData()
  const dialogs = useDialogs()
  const toast = useToast()
  const [runDialog, setRunDialog] = useState<{ run: SkillTestRun | null } | null>(null)
  const [linkDialog, setLinkDialog] = useState(false)
  const [revisionView, setRevisionView] = useState<SkillRevision | null>(null)
  const [instructionsTab, setInstructionsTab] = useState<'rendered' | 'raw'>('raw')
  const current = getCurrentRevision(skill)
  const verifying = verifyingRun(skill)
  const links = skillLinkCounts(data, skill.id)
  const topic = data.topics.find((t) => t.id === skill.topicId) ?? null
  const revisionLabel = (id: string) => skill.revisions.find((r) => r.id === id)?.label ?? '?'
  const withSkill = skill.testRuns.filter((r) => r.mode === 'with_skill')
  const baseline = skill.testRuns.filter((r) => r.mode === 'baseline')
  const runs = [...skill.testRuns].sort((a, b) => (a.testedOn < b.testedOn ? 1 : a.testedOn > b.testedOn ? -1 : 0))

  async function verify(target: SkillTestRun) {
    const ok = await dialogs.confirm({
      title: 'Đánh dấu skill "Đã kiểm chứng"?',
      body: (
        <p>
          Skill sẽ được kiểm chứng bằng lần thử ngày {formatLocalDate(target.testedOn)} trên bản nội dung {revisionLabel(target.revisionId)}. Nếu sau này
          bạn sửa nội dung hướng dẫn, skill sẽ cần kiểm chứng lại.
        </p>
      ),
      confirmLabel: 'Kiểm chứng bằng lần thử này',
    })
    if (!ok) return
    const result = await run(actions.verifySkill(skill, target))
    if (result.ok) toast.success('Đã đánh dấu skill "Đã kiểm chứng".')
    else toast.error(describeFailure(result.failure))
  }

  async function deleteRun(target: SkillTestRun) {
    const ok = await dialogs.confirm({
      title: 'Xóa lần thử này?',
      body: <p>Lần thử ngày {formatLocalDate(target.testedOn)} sẽ bị xóa khỏi lịch sử thử nghiệm.</p>,
      confirmLabel: 'Xóa lần thử',
      tone: 'danger',
    })
    if (!ok) return
    const result = await run(actions.deleteSkillRun(skill, target.id))
    if (result.ok) toast.success('Đã xóa lần thử.')
    else toast.error(describeFailure(result.failure))
  }

  async function remove() {
    const ok = await dialogs.confirm({
      title: `Chuyển skill "${skill.name}" vào thùng rác?`,
      body: (
        <>
          <p data-testid="delete-skill-impact">
            Skill đang liên kết với {links.notes.length} ghi chú và {links.steps.length} bước trong {links.workflows} workflow. Liên kết được giữ nguyên
            khi skill ở thùng rác, và chỉ được gỡ khi bạn xóa vĩnh viễn; nội dung ghi chú và workflow luôn giữ nguyên.
          </p>
          <p>Khôi phục được trong mục Thùng rác, kèm đủ {skill.testRuns.length} lần thử và {skill.revisions.length} bản nội dung.</p>
        </>
      ),
      confirmLabel: 'Chuyển vào thùng rác',
      tone: 'danger',
    })
    if (!ok) return
    const result = await run(actions.moveToTrash('skills', skill, skill.name))
    if (result.ok) {
      toast.success('Đã chuyển skill vào thùng rác.')
      navigate('#/skills')
    } else {
      toast.error(describeFailure(result.failure))
    }
  }

  return (
    <article className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      <a href="#/skills" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft size={16} aria-hidden />
        Skills của tôi
      </a>
      <header className="mt-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={SKILL_STATUS[skill.status].tone} icon={skill.status === 'verified' ? <BadgeCheck size={13} aria-hidden /> : undefined}>
            {SKILL_STATUS[skill.status].label}
          </Badge>
          {needsReverification(skill) ? <Badge tone="amber">Cần kiểm chứng lại</Badge> : null}
          {skill.isSample ? <SampleBadge /> : null}
        </div>
        <h1 className="mt-3 text-3xl font-bold leading-tight tracking-tight sm:text-4xl break-anywhere">{skill.name}</h1>
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
          {skill.identifier ? (
            <span>
              Tên định danh <code className="text-ink">{skill.identifier}</code>
            </span>
          ) : null}
          <span>Phiên bản {skill.version || 'chưa ghi'}</span>
          <span>Bản nội dung hiện tại {current?.label}</span>
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <LinkButton href={`#/skills/${skill.id}/edit`} variant="primary" icon={<Pencil size={16} aria-hidden />}>
            Sửa skill
          </LinkButton>
          <Button
            icon={<Copy size={16} aria-hidden />}
            onClick={async () => {
              const ok = await copyText(skill.instructions)
              if (ok) toast.success('Đã sao chép nội dung hướng dẫn.')
              else toast.error('Không sao chép được. Hãy chọn và sao chép tay ở tab Nguyên văn.')
            }}
          >
            Sao chép nội dung
          </Button>
          <Button variant="ghost" icon={<Trash2 size={16} aria-hidden />} disabled={!writable} onClick={remove}>
            Xóa
          </Button>
        </div>
      </header>

      <div className="mt-6">
        <Alert tone="info">
          Trang này lưu nội dung và kết quả thử nghiệm do bạn ghi lại. Ứng dụng không chạy skill. File sao lưu JSON của website không phải gói skill để cài
          vào Claude.
        </Alert>
      </div>

      <div className="mt-8 space-y-10">
        <DetailBlock title="Kiểm chứng" id="verification">
          {skill.status === 'verified' && verifying ? (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3" data-testid="verification-ok">
              <p className="flex items-center gap-2 font-medium text-emerald-900">
                <BadgeCheck size={18} aria-hidden />
                Đã kiểm chứng trên bản nội dung {revisionLabel(verifying.revisionId)}
              </p>
              <p className="mt-1 text-sm text-emerald-900/90">
                Lần thử ngày {formatLocalDate(verifying.testedOn)}, phiên bản {verifying.skillVersion || 'chưa ghi'}, môi trường{' '}
                {verifying.environment || 'chưa ghi'}, model {verifying.model || 'chưa ghi'}: {OUTCOME[verifying.outcome].label}.
              </p>
            </div>
          ) : needsReverification(skill) && skill.previousVerification ? (
            <Alert
              tone="warning"
              title="Cần kiểm chứng lại"
              actions={
                <Button size="sm" variant="primary" disabled={!writable} onClick={() => setRunDialog({ run: null })}>
                  Ghi lần thử
                </Button>
              }
            >
              Nội dung hướng dẫn đã đổi sau lần kiểm chứng trước (bản {revisionLabel(skill.previousVerification.revisionId)}, hết hiệu lực lúc{' '}
              {formatDateTime(skill.previousVerification.endedAt)}). Bản hiện tại {current?.label} chưa được kiểm chứng.
            </Alert>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-white px-4 py-3" data-testid="verification-none">
              <p className="text-sm">
                Chưa kiểm chứng. Cần một lần thử <strong>có dùng skill</strong>, kết quả <strong>Đạt</strong>, trên bản nội dung hiện tại ({current?.label}).
              </p>
              <Button size="sm" variant="primary" disabled={!writable} onClick={() => setRunDialog({ run: null })}>
                Ghi lần thử
              </Button>
            </div>
          )}
        </DetailBlock>

        <DetailBlock title="Mô tả và mục đích">
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
            <dt className="text-sm text-muted">Mô tả</dt>
            <dd className="break-anywhere">{skill.description || <span className="text-muted">Chưa ghi</span>}</dd>
            <dt className="text-sm text-muted">Mục đích</dt>
            <dd className="break-anywhere">{skill.purpose || <span className="text-muted">Chưa ghi</span>}</dd>
            <dt className="text-sm text-muted">Nền tảng</dt>
            <dd>{skill.platforms.length > 0 ? skill.platforms.join(', ') : <span className="text-muted">Chưa ghi</span>}</dd>
            <dt className="text-sm text-muted">Chủ đề</dt>
            <dd>
              {topic ? (
                <a href={`#/roadmap/${topic.id}`} className="text-accent-strong underline-offset-2 hover:underline">
                  {topic.title}
                </a>
              ) : (
                'Chưa phân loại'
              )}
            </dd>
          </dl>
          <div className="mt-5">
            <h3 className="mb-2 font-semibold">Tình huống nên dùng</h3>
            {skill.whenToUse.trim() ? <MarkdownView text={skill.whenToUse} /> : <p className="text-sm text-muted">Chưa ghi.</p>}
          </div>
        </DetailBlock>

        <DetailBlock title="Nội dung hướng dẫn">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted">
              Bản {current?.label}, phiên bản {current?.version || 'chưa ghi'}, lưu lúc {current ? formatDateTime(current.savedAt) : ''}
            </p>
            <div role="tablist" aria-label="Cách hiển thị nội dung hướng dẫn" className="flex rounded-md border border-line bg-white p-0.5 text-xs">
              {(['raw', 'rendered'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={instructionsTab === t}
                  onClick={() => setInstructionsTab(t)}
                  className={`rounded px-2 py-1 ${instructionsTab === t ? 'bg-accent-soft font-medium text-accent-strong' : 'text-muted hover:text-ink'}`}
                >
                  {t === 'raw' ? 'Nguyên văn' : 'Hiển thị'}
                </button>
              ))}
            </div>
          </div>
          {skill.instructions.trim() ? (
            instructionsTab === 'raw' ? (
              <pre className="max-h-[32rem] overflow-auto rounded-lg border border-line bg-white p-4 font-mono text-sm leading-relaxed whitespace-pre-wrap break-anywhere" data-testid="instructions-raw">
                {skill.instructions}
              </pre>
            ) : (
              <MarkdownView text={skill.instructions} />
            )
          ) : (
            <p className="text-sm text-muted">Chưa có nội dung hướng dẫn.</p>
          )}
        </DetailBlock>

        <DetailBlock title="Tài liệu, mã nguồn, đường dẫn">
          {skill.resources.length > 0 ? (
            <ul className="list-disc space-y-1 pl-5">
              {skill.resources.map((r) => {
                const href = toSafeHref(r)
                return (
                  <li key={r} className="break-anywhere">
                    {href ? (
                      <a href={href} target="_blank" rel="noopener noreferrer" className="text-accent-strong underline-offset-2 hover:underline">
                        {r}
                      </a>
                    ) : (
                      r
                    )}
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted">Chưa ghi tài liệu.</p>
          )}
        </DetailBlock>

        <DetailBlock title="Ví dụ đầu vào và kết quả mong đợi">
          {skill.examples.length > 0 ? (
            <ol className="space-y-4">
              {skill.examples.map((x, i) => (
                <li key={x.id} className="rounded-lg border border-line bg-white p-4">
                  <p className="font-medium">
                    Ví dụ {i + 1}: {x.title || 'chưa đặt tên'}
                  </p>
                  <div className="mt-3 grid gap-4 md:grid-cols-2">
                    <div>
                      <p className="text-sm text-muted">Đầu vào</p>
                      <p className="mt-1 whitespace-pre-wrap text-[0.95rem] break-anywhere">{x.input || '(trống)'}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted">Kết quả mong đợi</p>
                      {x.expected.trim() ? <MarkdownView text={x.expected} /> : <p className="mt-1 text-[0.95rem]">(trống)</p>}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-muted">Chưa có ví dụ. Thêm ví dụ khi sửa skill; tài liệu chính thức khuyên có ít nhất 3 tình huống đánh giá.</p>
          )}
        </DetailBlock>

        <DetailBlock title="Kết quả thử nghiệm" id="runs">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted" data-testid="run-summary">
              Có dùng skill: {withSkill.length} lần ({withSkill.filter((r) => r.outcome === 'success').length} đạt). Đối chứng: {baseline.length} lần.
            </p>
            <Button size="sm" variant="primary" icon={<Plus size={16} aria-hidden />} disabled={!writable} onClick={() => setRunDialog({ run: null })}>
              Ghi lần thử
            </Button>
          </div>
          {runs.length === 0 ? (
            <EmptyState title="Chưa có lần thử nào">
              Sau khi tự thử skill ở công cụ thật, ghi lại kết quả ở đây. Nên thử cả khi không dùng skill (đối chứng) để so sánh.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-line border-y border-line" data-testid="run-list">
              {runs.map((r) => {
                const eligible = isEligibleVerificationRun(skill, r)
                const isVerifying = verifying?.id === r.id
                return (
                  <li key={r.id} className="py-3" data-testid="skill-run">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{formatLocalDate(r.testedOn)}</span>
                      <Badge tone={RUN_MODE[r.mode].tone}>{RUN_MODE[r.mode].label}</Badge>
                      <Badge tone={OUTCOME[r.outcome].tone}>{OUTCOME[r.outcome].label}</Badge>
                      <span className="text-sm text-muted">
                        Bản {revisionLabel(r.revisionId)}
                        {r.revisionId !== skill.currentRevisionId ? ' (bản cũ)' : ''}
                      </span>
                      {isVerifying ? <Badge tone="green">Dùng để kiểm chứng</Badge> : null}
                    </div>
                    <p className="mt-1 text-sm text-muted">
                      Môi trường {r.environment || 'chưa ghi'}, model {r.model || 'chưa ghi'}, phiên bản {r.skillVersion || 'chưa ghi'}
                      {r.exampleId ? `, ví dụ "${skill.examples.find((x) => x.id === r.exampleId)?.title || 'chưa đặt tên'}"` : ''}
                    </p>
                    <details className="mt-1.5 text-sm">
                      <summary className="cursor-pointer text-accent-strong">Xem đầu vào và kết quả</summary>
                      <div className="mt-2 grid gap-3 md:grid-cols-2">
                        <div>
                          <p className="text-muted">Đầu vào</p>
                          <p className="whitespace-pre-wrap break-anywhere">{r.input || '(trống)'}</p>
                        </div>
                        <div>
                          <p className="text-muted">Kết quả thực tế</p>
                          <p className="whitespace-pre-wrap break-anywhere">{r.actualResult}</p>
                        </div>
                      </div>
                      {r.notes ? <p className="mt-2 whitespace-pre-wrap break-anywhere">Ghi chú: {r.notes}</p> : null}
                    </details>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {eligible && !isVerifying ? (
                        <Button size="sm" variant="primary" disabled={!writable} onClick={() => verify(r)}>
                          Dùng lần thử này để kiểm chứng
                        </Button>
                      ) : null}
                      <Button size="sm" disabled={!writable} onClick={() => setRunDialog({ run: r })}>
                        Sửa
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={!writable || isVerifying}
                        title={isVerifying ? 'Không xóa được lần thử đang dùng để kiểm chứng' : undefined}
                        onClick={() => deleteRun(r)}
                      >
                        Xóa
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </DetailBlock>

        <DetailBlock title="Hạn chế và việc cần cải tiến">
          <div className="grid gap-6 md:grid-cols-2">
            <div>
              <h3 className="mb-2 font-semibold">Hạn chế</h3>
              {skill.limitations.trim() ? <MarkdownView text={skill.limitations} /> : <p className="text-sm text-muted">Chưa ghi.</p>}
            </div>
            <div>
              <h3 className="mb-2 font-semibold">Việc cần cải tiến</h3>
              {skill.improvements.trim() ? <MarkdownView text={skill.improvements} /> : <p className="text-sm text-muted">Chưa ghi.</p>}
            </div>
          </div>
        </DetailBlock>

        <DetailBlock title="Lịch sử nội dung">
          <ol className="divide-y divide-line border-y border-line" data-testid="revision-list">
            {[...skill.revisions].reverse().map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span>
                  <span className="font-medium">{r.label}</span>
                  <span className="text-sm text-muted">
                    {' '}
                    phiên bản {r.version || 'chưa ghi'}, lưu lúc {formatDateTime(r.savedAt)}, {revisionRunCount(skill, r.id)} lần thử
                    {r.id === skill.currentRevisionId ? ', bản hiện tại' : ''}
                  </span>
                </span>
                <Button size="sm" variant="ghost" onClick={() => setRevisionView(r)}>
                  Xem nội dung
                </Button>
              </li>
            ))}
          </ol>
        </DetailBlock>

        <DetailBlock title="Liên kết">
          <div className="grid gap-6 md:grid-cols-2">
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="font-semibold">Bài học liên quan</h3>
                <Button size="sm" icon={<Link2 size={15} aria-hidden />} disabled={!writable} onClick={() => setLinkDialog(true)}>
                  Liên kết bài học
                </Button>
              </div>
              {links.notes.length > 0 ? (
                <ul className="list-disc space-y-1 pl-5" data-testid="skill-linked-notes">
                  {links.notes.map((n) => (
                    <li key={n.id}>
                      <a href={`#/notes/${n.id}`} className="text-accent-strong underline-offset-2 hover:underline">
                        {n.title}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">Chưa có bài học nào liên kết.</p>
              )}
            </div>
            <div>
              <h3 className="mb-2 font-semibold">Workflow và bước dùng skill này</h3>
              {links.steps.length > 0 ? (
                <ul className="list-disc space-y-1 pl-5" data-testid="skill-linked-steps">
                  {links.steps.map(({ workflow, step }) => (
                    <li key={`${workflow.id}-${step.id}`}>
                      <a href={`#/workflows/${workflow.id}`} className="text-accent-strong underline-offset-2 hover:underline">
                        {workflow.name}
                      </a>
                      <span className="text-muted">, bước {workflow.steps.findIndex((s) => s.id === step.id) + 1}: {step.title}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">Chưa có bước workflow nào tham chiếu skill này.</p>
              )}
            </div>
          </div>
        </DetailBlock>
        <p className="text-xs text-muted">
          Tạo lúc {formatDateTime(skill.createdAt)}. Cập nhật lúc {formatDateTime(skill.updatedAt)}.
        </p>
      </div>

      {runDialog ? <SkillRunDialog skill={skill} run={runDialog.run} onClose={() => setRunDialog(null)} /> : null}
      {linkDialog ? <LinkNotesDialog skill={skill} onClose={() => setLinkDialog(false)} /> : null}
      {revisionView ? (
        <Dialog open wide onClose={() => setRevisionView(null)} title={`Bản nội dung ${revisionView.label} (chỉ đọc)`}>
          <pre className="overflow-auto rounded-lg border border-line bg-paper p-4 font-mono text-sm whitespace-pre-wrap break-anywhere">
            {revisionView.instructions || '(trống)'}
          </pre>
        </Dialog>
      ) : null}
    </article>
  )
}
