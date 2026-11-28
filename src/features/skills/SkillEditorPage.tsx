import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Plus, Trash2 } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Field, Select, TextArea, TextInput } from '../../components/ui/Field'
import { Alert } from '../../components/ui/Layout'
import { SampleBadge } from '../../components/ui/Badge'
import { useDialogs } from '../../components/ui/Dialog'
import { useToast } from '../../components/ui/Toast'
import { MARKDOWN_HINT, MarkdownField } from '../../components/markdown/Markdown'
import { PLATFORM_SUGGESTIONS, SKILL_STATUS } from '../../domain/labels'
import { newId, newSkill, newSkillExample, nowIso, parseCommaList } from '../../domain/factories'
import { contentHash } from '../../domain/hash'
import { DomainError } from '../../domain/errors'
import { parseLines } from '../../domain/safeUrl'
import { formatLocalDate } from '../../domain/format'
import {
  applyInstructionsChange,
  changeStatus,
  detachRemovedExamples,
  eligibleVerificationRuns,
  getCurrentRevision,
  identifierWarnings,
  setVerification,
} from '../../domain/skillRules'
import type { Skill, SkillExample, SkillStatus } from '../../domain/types'
import { actions } from '../../state/actions'
import { useAppData } from '../../state/AppDataProvider'
import { navigate } from '../../router/hashRouter'
import { MissingItem } from '../home/NotFoundPage'
import { useEntityEditor } from '../shared/useEntityEditor'
import { useSaveFlow } from '../shared/saveFlow'
import { EditorBanners } from '../shared/EditorBanners'

interface SkillDraft {
  name: string
  identifier: string
  description: string
  purpose: string
  platforms: string
  whenToUse: string
  instructions: string
  resources: string
  examples: SkillExample[]
  version: string
  limitations: string
  improvements: string
  status: SkillStatus
  verifiedRunId: string
  topicId: string
}

function toDraft(skill: Skill | null): SkillDraft {
  return {
    name: skill?.name ?? '',
    identifier: skill?.identifier ?? '',
    description: skill?.description ?? '',
    purpose: skill?.purpose ?? '',
    platforms: skill?.platforms.join(', ') ?? '',
    whenToUse: skill?.whenToUse ?? '',
    instructions: skill?.instructions ?? '',
    resources: skill?.resources.join('\n') ?? '',
    examples: skill?.examples ?? [],
    version: skill?.version ?? '0.1',
    limitations: skill?.limitations ?? '',
    improvements: skill?.improvements ?? '',
    status: skill?.status ?? 'idea',
    verifiedRunId: skill?.verifiedRunId ?? '',
    topicId: skill?.topicId ?? '',
  }
}

export function SkillEditorPage({ skillId }: { skillId: string | null }) {
  const { data } = useAppData()
  const skill = skillId ? (data.skills.find((s) => s.id === skillId) ?? null) : null
  const [missing] = useState(() => skillId !== null && skill === null)
  if (missing) return <MissingItem what="skill" backHref="#/skills" backLabel="Về Skills của tôi" />
  return <SkillEditor skill={skill} skillId={skillId} />
}

function SkillEditor({ skill, skillId }: { skill: Skill | null; skillId: string | null }) {
  const { data, writable } = useAppData()
  const toast = useToast()
  const dialogs = useDialogs()
  const save = useSaveFlow()
  const [original] = useState(skill)
  const editor = useEntityEditor<Skill, SkillDraft>({ scope: `skills:${skillId ?? 'new'}`, entity: skill, toDraft })
  const { draft, setDraft } = editor
  const [nameError, setNameError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const set = <K extends keyof SkillDraft>(key: K, value: SkillDraft[K]) => setDraft((d) => ({ ...d, [key]: value }))

  const current = original ? getCurrentRevision(original) : undefined
  const contentChanged = original ? contentHash(draft.instructions) !== current?.hash : false
  const eligibleRuns = original && !contentChanged ? eligibleVerificationRuns(original) : []
  const warnings = identifierWarnings(draft.identifier)
  const platforms = parseCommaList(draft.platforms)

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
    if (!draft.name.trim()) {
      setNameError('Hãy nhập tên skill.')
      document.getElementById('skill-name')?.focus()
      return
    }
    setNameError(null)
    setError(null)
    const now = nowIso()
    const baseSkill = original ?? newSkill({}, now)
    const withFields: Skill = {
      ...baseSkill,
      name: draft.name.trim(),
      identifier: draft.identifier.trim(),
      description: draft.description.trim(),
      purpose: draft.purpose.trim(),
      platforms,
      whenToUse: draft.whenToUse,
      resources: parseLines(draft.resources),
      examples: draft.examples,
      version: draft.version.trim(),
      limitations: draft.limitations,
      improvements: draft.improvements,
      topicId: draft.topicId || null,
      updatedAt: now,
    }
    const change = applyInstructionsChange(withFields, draft.instructions, draft.version.trim(), now, newId)
    let next = change.skill
    if (change.lostVerification && current) {
      const ok = await dialogs.confirm({
        title: 'Nội dung đã kiểm chứng sẽ đổi',
        body: (
          <>
            <p>
              Skill đang "Đã kiểm chứng" trên bản nội dung {current.label}. Lưu thay đổi sẽ tạo bản nội dung mới, chuyển trạng thái sang "Đang thử" và đánh
              dấu cần kiểm chứng lại.
            </p>
            <p>Bản {current.label} và các lần thử cũ vẫn được giữ trong lịch sử.</p>
          </>
        ),
        confirmLabel: 'Lưu và cần kiểm chứng lại',
      })
      if (!ok) return
    }
    try {
      if (change.lostVerification) {
        // Kiểm chứng cũ đã hết hiệu lực; nếu người dùng chọn trạng thái khác "Đã kiểm chứng" thì áp trạng thái đó.
        if (draft.status !== 'verified') next = { ...next, status: draft.status }
      } else {
        if (draft.status === 'verified') {
          if (!(next.status === 'verified' && next.verifiedRunId === draft.verifiedRunId)) {
            next = setVerification(next, draft.verifiedRunId, now)
          }
        } else if (next.status === 'verified') {
          next = changeStatus(next, draft.status, now)
        } else {
          next = { ...next, status: draft.status, verifiedRunId: null }
        }
      }
    } catch (e) {
      if (e instanceof DomainError) {
        setError(e.message)
        return
      }
      throw e
    }
    next = detachRemovedExamples(next)
    setSaving(true)
    const outcome = await save<Skill>({
      collection: 'skills',
      label: 'Skill',
      entity: next,
      base: original ? editor.base : null,
      buildAction: (s, isNew) => (isNew ? actions.createSkill(s) : actions.updateSkill(original ?? s, s)),
      viewHref: (id) => `#/skills/${id}`,
      renewId: (s) => ({ ...s, id: newId(), createdAt: nowIso(), isSample: false }),
    })
    setSaving(false)
    if (outcome.ok) {
      editor.markSaved()
      toast.success(change.lostVerification ? 'Đã lưu skill. Nội dung mới cần kiểm chứng lại.' : 'Đã lưu skill.')
      navigate(`#/skills/${outcome.saved.id}`)
    } else if (outcome.message) {
      setError(outcome.message)
      toast.error(`Chưa lưu được skill: ${outcome.message}`)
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

  async function removeExample(example: SkillExample) {
    const used = original?.testRuns.filter((r) => r.exampleId === example.id).length ?? 0
    if (used > 0) {
      const ok = await dialogs.confirm({
        title: 'Xóa ví dụ đang được dùng?',
        body: <p>{used} lần thử đang dùng ví dụ này. Các lần thử được giữ nguyên nhưng không còn gắn với ví dụ.</p>,
        confirmLabel: 'Xóa ví dụ',
        tone: 'danger',
      })
      if (!ok) return
    }
    set(
      'examples',
      draft.examples.filter((x) => x.id !== example.id),
    )
  }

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
    navigate(original ? `#/skills/${original.id}` : '#/skills')
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
      <a href={original ? `#/skills/${original.id}` : '#/skills'} className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft size={16} aria-hidden />
        {original ? 'Về trang skill' : 'Skills của tôi'}
      </a>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-bold tracking-tight">{original ? 'Sửa skill' : 'Thêm skill'}</h1>
        {original?.isSample ? <SampleBadge /> : null}
      </div>
      <p className="mt-2 text-muted">Lưu nội dung và kết quả thử nghiệm do bạn ghi. Ứng dụng không chạy skill.</p>

      <form
        className="mt-6 space-y-8"
        onSubmit={(e) => {
          e.preventDefault()
          void requestSave()
        }}
      >
        <EditorBanners editor={editor} label="skill" error={error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="skill-name" label="Tên skill" required error={nameError} className="sm:col-span-2">
            {(p) => (
              <TextInput
                id={p.id}
                aria-describedby={p.describedBy}
                aria-invalid={p.invalid}
                value={draft.name}
                onChange={(e) => set('name', e.target.value)}
                placeholder="Ví dụ: Viết commit message theo chuẩn của nhóm"
              />
            )}
          </Field>
          <Field
            label="Tên định danh (name trong SKILL.md)"
            hint="Không bắt buộc. Theo tài liệu Agent Skills: tối đa 64 ký tự, chữ thường, số, dấu gạch nối; không chứa anthropic, claude."
          >
            {(p) => (
              <TextInput
                id={p.id}
                aria-describedby={p.describedBy}
                value={draft.identifier}
                onChange={(e) => set('identifier', e.target.value)}
                placeholder="writing-commit-messages"
                className="font-mono"
              />
            )}
          </Field>
          <Field label="Phiên bản (nhãn bạn tự ghi)">
            {(p) => <TextInput id={p.id} value={draft.version} onChange={(e) => set('version', e.target.value)} placeholder="0.1" />}
          </Field>
          {warnings.length > 0 ? (
            <div className="sm:col-span-2">
              <Alert tone="warning" title="Tên định danh chưa đúng quy tắc (chỉ cảnh báo, vẫn lưu được)">
                <ul className="list-disc pl-5">
                  {warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </Alert>
            </div>
          ) : null}
          <Field label="Mô tả" hint={`${draft.description.length} ký tự. Nên nói rõ skill làm gì và khi nào dùng.`} className="sm:col-span-2">
            {(p) => <TextArea id={p.id} aria-describedby={p.describedBy} rows={2} value={draft.description} onChange={(e) => set('description', e.target.value)} />}
          </Field>
          <Field label="Mục đích" className="sm:col-span-2">
            {(p) => <TextArea id={p.id} rows={2} value={draft.purpose} onChange={(e) => set('purpose', e.target.value)} />}
          </Field>
          <Field label="Nền tảng hoặc môi trường sử dụng" hint="Phân cách bằng dấu phẩy." className="sm:col-span-2">
            {(p) => (
              <div className="space-y-2">
                <TextInput id={p.id} aria-describedby={p.describedBy} value={draft.platforms} onChange={(e) => set('platforms', e.target.value)} />
                <div className="flex flex-wrap gap-1.5" aria-label="Gợi ý nền tảng">
                  {PLATFORM_SUGGESTIONS.filter((s) => !platforms.some((p2) => p2.toLowerCase() === s.toLowerCase())).map((s) => (
                    <Button key={s} size="sm" variant="ghost" onClick={() => set('platforms', [...platforms, s].join(', '))}>
                      Thêm {s}
                    </Button>
                  ))}
                </div>
              </div>
            )}
          </Field>
          <Field label="Chủ đề">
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
          <Field
            label="Trạng thái"
            hint={
              eligibleRuns.length === 0
                ? contentChanged
                  ? 'Nội dung hướng dẫn vừa đổi: cần ghi lần thử trên bản mới trước khi kiểm chứng.'
                  : '"Đã kiểm chứng" cần một lần thử có dùng skill, kết quả Đạt, trên bản nội dung hiện tại.'
                : undefined
            }
          >
            {(p) => (
              <Select
                id={p.id}
                aria-describedby={p.describedBy}
                value={draft.status}
                onChange={(e) => {
                  const status = e.target.value as SkillStatus
                  setDraft((d) => ({ ...d, status, verifiedRunId: status === 'verified' ? d.verifiedRunId || eligibleRuns[0]?.id || '' : '' }))
                }}
              >
                {(Object.keys(SKILL_STATUS) as SkillStatus[]).map((s) => (
                  <option key={s} value={s} disabled={s === 'verified' && eligibleRuns.length === 0}>
                    {SKILL_STATUS[s].label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {draft.status === 'verified' && eligibleRuns.length > 0 ? (
            <Field label="Lần thử dùng để kiểm chứng" required className="sm:col-span-2">
              {(p) => (
                <Select id={p.id} value={draft.verifiedRunId} onChange={(e) => set('verifiedRunId', e.target.value)}>
                  {eligibleRuns.map((r) => (
                    <option key={r.id} value={r.id}>
                      Lần thử ngày {formatLocalDate(r.testedOn)}, {r.environment || 'môi trường chưa ghi'}, {r.model || 'model chưa ghi'}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          ) : null}
        </div>

        <div className="space-y-6">
          <p className="text-sm text-muted">{MARKDOWN_HINT}</p>
          <MarkdownField label="Tình huống nên dùng" value={draft.whenToUse} onChange={(v) => set('whenToUse', v)} rows={3} />
          <div>
            <MarkdownField
              label="Nội dung hướng dẫn (SKILL.md)"
              name="instructions"
              value={draft.instructions}
              onChange={(v) => set('instructions', v)}
              rows={12}
              mono
              placeholder={'---\nname: ten-skill\ndescription: Skill làm gì và khi nào dùng.\n---\n\n# Hướng dẫn\n…'}
            />
            {original && contentChanged ? (
              <p className="mt-2 text-sm text-amber-800" data-testid="instructions-changed">
                Nội dung đã khác bản {current?.label}.{' '}
                {original.testRuns.some((r) => r.revisionId === current?.id)
                  ? 'Bản cũ đã có lần thử nên sẽ được giữ, nội dung mới lưu thành bản tiếp theo.'
                  : 'Bản hiện tại chưa có lần thử nên sẽ được cập nhật.'}
              </p>
            ) : null}
          </div>
          <Field label="Tài liệu, mã nguồn hoặc đường dẫn liên quan" hint="Mỗi dòng một mục.">
            {(p) => <TextArea id={p.id} aria-describedby={p.describedBy} rows={3} value={draft.resources} onChange={(e) => set('resources', e.target.value)} />}
          </Field>
        </div>

        <fieldset className="space-y-4">
          <legend className="text-lg font-semibold">Ví dụ đầu vào và kết quả mong đợi</legend>
          {draft.examples.length === 0 ? <p className="text-sm text-muted">Chưa có ví dụ.</p> : null}
          {draft.examples.map((x, i) => (
            <div key={x.id} className="space-y-3 rounded-lg border border-line bg-white p-4" data-testid="example-editor">
              <div className="flex items-center justify-between gap-2">
                <p className="font-medium">Ví dụ {i + 1}</p>
                <Button size="sm" variant="ghost" icon={<Trash2 size={15} aria-hidden />} onClick={() => removeExample(x)}>
                  Xóa ví dụ
                </Button>
              </div>
              <Field label="Tên ví dụ">
                {(p) => (
                  <TextInput
                    id={p.id}
                    value={x.title}
                    onChange={(e) => set('examples', draft.examples.map((y) => (y.id === x.id ? { ...y, title: e.target.value } : y)))}
                  />
                )}
              </Field>
              <Field label="Đầu vào">
                {(p) => (
                  <TextArea
                    id={p.id}
                    rows={3}
                    value={x.input}
                    onChange={(e) => set('examples', draft.examples.map((y) => (y.id === x.id ? { ...y, input: e.target.value } : y)))}
                  />
                )}
              </Field>
              <Field label="Kết quả mong đợi">
                {(p) => (
                  <TextArea
                    id={p.id}
                    rows={3}
                    value={x.expected}
                    onChange={(e) => set('examples', draft.examples.map((y) => (y.id === x.id ? { ...y, expected: e.target.value } : y)))}
                  />
                )}
              </Field>
            </div>
          ))}
          <Button icon={<Plus size={16} aria-hidden />} onClick={() => set('examples', [...draft.examples, newSkillExample()])}>
            Thêm ví dụ
          </Button>
        </fieldset>

        <div className="grid gap-6 md:grid-cols-2">
          <MarkdownField label="Hạn chế" value={draft.limitations} onChange={(v) => set('limitations', v)} rows={3} />
          <MarkdownField label="Việc cần cải tiến" value={draft.improvements} onChange={(v) => set('improvements', v)} rows={3} />
        </div>

        <div className="sticky bottom-[calc(3.75rem+env(safe-area-inset-bottom))] lg:bottom-0 -mx-4 flex flex-wrap items-center gap-3 border-t border-line bg-paper/95 px-4 py-3 backdrop-blur sm:mx-0 sm:px-0">
          <Button type="submit" variant="primary" disabled={saving || !writable}>
            {saving ? 'Đang lưu…' : 'Lưu skill'}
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
