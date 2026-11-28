import { useState, type ReactNode } from 'react'
import { ArrowLeft, PlugZap } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Checkbox, Field, Select, TextArea, TextInput } from '../../components/ui/Field'
import { Alert } from '../../components/ui/Layout'
import { useDialogs } from '../../components/ui/Dialog'
import { useToast } from '../../components/ui/Toast'
import { MarkdownView } from '../../components/markdown/Markdown'
import { newNote, nowIso, parseCommaList } from '../../domain/factories'
import { currentTopic } from '../../domain/stats'
import { AI_STATUS, getLearningAi } from '../../ai/aiClient'
import { describeFailure } from '../../storage/commit'
import { actions } from '../../state/actions'
import { useAppData } from '../../state/AppDataProvider'
import { navigate } from '../../router/hashRouter'
import { useEntityEditor } from '../shared/useEntityEditor'
import { EditorBanners } from '../shared/EditorBanners'

interface CaptureDraft {
  title: string
  source: string
  document: string
  summary: string
  terms: string
  questions: string
  reviewed: boolean
  includeOriginal: boolean
  tags: string
  topicId: string
}

/** Ghép nội dung bài học từ các bước (thuật ngữ: mỗi dòng "thuật ngữ: giải thích"). */
export function composeCaptureContent(d: Pick<CaptureDraft, 'summary' | 'terms' | 'questions' | 'document' | 'includeOriginal'>): string {
  const parts: string[] = []
  if (d.summary.trim()) parts.push(`## Tóm tắt\n\n${d.summary.trim()}`)
  const terms = d.terms
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const m = /^(.+?)\s*[:：]\s*(.+)$/.exec(line)
      return m ? `- **${m[1].trim()}**: ${m[2].trim()}` : `- ${line}`
    })
  if (terms.length) parts.push(`## Thuật ngữ\n\n${terms.join('\n')}`)
  const questions = d.questions
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^\d+[.)]\s*/, ''))
    .filter(Boolean)
  if (questions.length) parts.push(`## Câu hỏi ôn tập\n\n${questions.map((q, i) => `${i + 1}. ${q}`).join('\n')}`)
  if (d.includeOriginal && d.document.trim()) {
    parts.push(`## Trích tài liệu gốc\n\n${d.document.trim().split(/\r?\n/).map((l) => `> ${l}`).join('\n')}`)
  }
  return parts.join('\n\n')
}

function StepCard({ n, title, ai, children }: { n: number; title: string; ai?: boolean; children: ReactNode }) {
  return (
    <li className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-4">
      <span aria-hidden className="grid h-9 w-9 place-items-center rounded-full border-2 border-accent bg-accent-soft text-sm font-semibold text-accent-strong">
        {n}
      </span>
      <section aria-labelledby={`capture-step-${n}`} className="mb-8 space-y-3">
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <h2 id={`capture-step-${n}`} className="text-lg font-semibold">
            <span className="sr-only">Bước {n}: </span>
            {title}
          </h2>
          {ai ? (
            <Badge tone="slate" icon={<PlugZap size={13} aria-hidden />}>
              {AI_STATUS.label}
            </Badge>
          ) : null}
        </div>
        {children}
      </section>
    </li>
  )
}

/** Thực hành workflow mẫu "Ghi bài học từ tài liệu" ở chế độ nhập tay (chưa kết nối AI). */
export function CapturePage() {
  const { data, run, writable } = useAppData()
  const toast = useToast()
  const dialogs = useDialogs()
  const ai = getLearningAi()
  const defaultTopic = currentTopic(data.topics)?.id ?? ''
  const editor = useEntityEditor<never, CaptureDraft>({
    scope: 'capture',
    entity: null,
    toDraft: () => ({
      title: '',
      source: '',
      document: '',
      summary: '',
      terms: '',
      questions: '',
      reviewed: false,
      includeOriginal: false,
      tags: '',
      topicId: defaultTopic,
    }),
  })
  const { draft, setDraft } = editor
  const [error, setError] = useState<string | null>(null)
  const set = <K extends keyof CaptureDraft>(key: K, value: CaptureDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value, ...(key !== 'reviewed' && key !== 'topicId' && key !== 'tags' ? { reviewed: false } : {}) }))
  const content = composeCaptureContent(draft)
  const canSave = Boolean(draft.title.trim() && content.trim() && draft.reviewed && writable)

  async function handleSave() {
    if (!canSave) return
    setError(null)
    const note = newNote(
      {
        title: draft.title.trim(),
        topicId: draft.topicId || null,
        tags: parseCommaList(draft.tags),
        sources: draft.source.trim() ? [draft.source.trim()] : [],
        body: content,
        status: 'draft',
      },
      nowIso(),
    )
    const result = await run(actions.createNote(note), { type: 'entity', collection: 'notes', id: note.id, base: null })
    if (result.ok) {
      editor.markSaved()
      toast.success('Đã lưu ghi chú từ tài liệu.')
      navigate(`#/notes/${note.id}`)
    } else {
      setError(describeFailure(result.failure))
    }
  }

  async function handleCancel() {
    if (editor.dirty) {
      const ok = await dialogs.confirm({
        title: 'Bỏ nội dung đang soạn?',
        body: <p>Tài liệu và các phần bạn đã viết sẽ không được lưu.</p>,
        confirmLabel: 'Bỏ nội dung',
        tone: 'danger',
      })
      if (!ok) return
      editor.discardChanges()
    }
    navigate('#/notes')
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
      <a href="#/notes" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft size={16} aria-hidden />
        Sổ tay kiến thức
      </a>
      <h1 className="mt-4 text-3xl font-bold tracking-tight">Ghi bài từ tài liệu</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Thực hành workflow mẫu "Ghi bài học từ tài liệu" theo 6 bước. Chưa kết nối AI nên các bước AI do bạn tự viết; nội dung không được gửi đi đâu.
      </p>
      <div className="mt-5">
        <Alert tone="info" title={AI_STATUS.label}>
          {AI_STATUS.detail}
        </Alert>
      </div>

      <form
        className="mt-8"
        onSubmit={(e) => {
          e.preventDefault()
          void handleSave()
        }}
      >
        <div className="mb-6">
          <EditorBanners editor={editor} label="bài học từ tài liệu" error={error} />
        </div>
        <ol>
          <StepCard n={1} title="Nhập nội dung tài liệu">
            <Field id="capture-title" label="Tiêu đề bài học" required>
              {(p) => <TextInput id={p.id} aria-describedby={p.describedBy} value={draft.title} onChange={(e) => set('title', e.target.value)} />}
            </Field>
            <Field label="Nguồn tài liệu hoặc đường dẫn">
              {(p) => <TextInput id={p.id} value={draft.source} onChange={(e) => set('source', e.target.value)} />}
            </Field>
            <Field label="Nội dung tài liệu">
              {(p) => <TextArea id={p.id} rows={6} value={draft.document} onChange={(e) => set('document', e.target.value)} placeholder="Dán bài viết, ghi chú khóa học, transcript…" />}
            </Field>
          </StepCard>
          <StepCard n={2} title="AI đề xuất bản tóm tắt" ai>
            {ai === null ? <p className="text-sm text-muted">Chưa kết nối AI: hãy tự viết bản tóm tắt.</p> : null}
            <Field label="Tóm tắt (bạn tự viết)">
              {(p) => <TextArea id={p.id} rows={5} value={draft.summary} onChange={(e) => set('summary', e.target.value)} placeholder="- Ý chính 1&#10;- Ý chính 2" />}
            </Field>
          </StepCard>
          <StepCard n={3} title="AI rút ra thuật ngữ và câu hỏi ôn tập" ai>
            {ai === null ? <p className="text-sm text-muted">Chưa kết nối AI: hãy tự ghi thuật ngữ và câu hỏi.</p> : null}
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Thuật ngữ" hint='Mỗi dòng một thuật ngữ, dạng "thuật ngữ: giải thích".'>
                {(p) => <TextArea id={p.id} aria-describedby={p.describedBy} rows={5} value={draft.terms} onChange={(e) => set('terms', e.target.value)} />}
              </Field>
              <Field label="Câu hỏi ôn tập" hint="Mỗi dòng một câu hỏi.">
                {(p) => <TextArea id={p.id} aria-describedby={p.describedBy} rows={5} value={draft.questions} onChange={(e) => set('questions', e.target.value)} />}
              </Field>
            </div>
          </StepCard>
          <StepCard n={4} title="Tôi kiểm tra, chỉnh sửa">
            <div className="rounded-lg border border-line bg-white px-4 py-3" data-testid="capture-preview">
              {content.trim() ? <MarkdownView text={content} /> : <p className="text-sm text-muted">Chưa có nội dung để kiểm tra.</p>}
            </div>
            <Checkbox
              label="Tôi đã kiểm tra nội dung với tài liệu gốc"
              checked={draft.reviewed}
              onChange={(e) => setDraft((d) => ({ ...d, reviewed: e.target.checked }))}
            />
          </StepCard>
          <StepCard n={5} title="Lưu thành bài học">
            <p className="text-sm text-muted">Bài học được lưu ở trạng thái Nháp; bạn có thể bổ sung các phần khác sau.</p>
            <Field label="Thẻ" hint="Phân cách bằng dấu phẩy.">
              {(p) => <TextInput id={p.id} aria-describedby={p.describedBy} value={draft.tags} onChange={(e) => setDraft((d) => ({ ...d, tags: e.target.value }))} />}
            </Field>
            <Checkbox label="Lưu kèm trích đoạn tài liệu gốc" checked={draft.includeOriginal} onChange={(e) => set('includeOriginal', e.target.checked)} />
          </StepCard>
          <StepCard n={6} title="Gắn với chủ đề trong lộ trình">
            <Field label="Chủ đề">
              {(p) => (
                <Select id={p.id} value={draft.topicId} onChange={(e) => setDraft((d) => ({ ...d, topicId: e.target.value }))}>
                  <option value="">Chưa phân loại</option>
                  {data.topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </StepCard>
        </ol>
        <div className="sticky bottom-[calc(3.75rem+env(safe-area-inset-bottom))] lg:bottom-0 -mx-4 flex flex-wrap items-center gap-3 border-t border-line bg-paper/95 px-4 py-3 backdrop-blur sm:mx-0 sm:px-0">
          <Button type="submit" variant="primary" disabled={!canSave}>
            Lưu bài học
          </Button>
          <Button variant="ghost" onClick={handleCancel}>
            Hủy
          </Button>
          <span className="text-sm text-muted">
            {!draft.title.trim() ? 'Cần tiêu đề.' : !content.trim() ? 'Cần ít nhất một phần nội dung.' : !draft.reviewed ? 'Cần tick "Tôi đã kiểm tra" ở bước 4.' : 'Sẵn sàng lưu.'}
          </span>
        </div>
      </form>
    </div>
  )
}
