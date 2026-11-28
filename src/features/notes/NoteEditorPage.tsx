import { useEffect, useRef, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Checkbox, Field, Select, TextArea, TextInput } from '../../components/ui/Field'
import { useDialogs } from '../../components/ui/Dialog'
import { useToast } from '../../components/ui/Toast'
import { MarkdownEditor } from '../../components/editor/MarkdownEditor'
import { SkillPicker } from '../../components/links/SkillPicker'
import { SampleBadge } from '../../components/ui/Badge'
import { stableStringify } from '../../domain/hash'
import { reviewForStatus } from '../../domain/review'
import { noteDraftFromResource } from '../../domain/library'
import { NOTE_STATUS } from '../../domain/labels'
import { NOTE_TEMPLATES } from '../../domain/templates'
import { newId, newNote, nowIso, parseCommaList, todayLocal } from '../../domain/factories'
import { parseLines } from '../../domain/safeUrl'
import type { ID, Note, NoteStatus } from '../../domain/types'
import { commitAssets, describeFailure } from '../../storage/commit'
import { prepareImages } from './imageInsert'
import { readAutosavePref } from '../../storage/prefs'
import { actions } from '../../state/actions'
import { useAppData } from '../../state/AppDataProvider'
import { navigate, replaceHashSilently } from '../../router/hashRouter'
import { adoptNewNote } from '../../router/editorKeys'
import { MissingItem } from '../home/NotFoundPage'
import { useEntityEditor } from '../shared/useEntityEditor'
import { useSaveFlow } from '../shared/saveFlow'
import { EditorBanners } from '../shared/EditorBanners'

/** Tự lưu sau khoảng này kể từ lần gõ cuối. */
export const AUTOSAVE_MS = 1500

interface NoteDraft {
  title: string
  topicId: string
  tags: string
  studyDate: string
  sources: string
  body: string
  skillIds: ID[]
  status: NoteStatus
  pinned: boolean
}

/** seed: khung có sẵn cho ghi chú mới (vd. "Tạo ghi chú từ tài liệu"). */
function toDraft(note: Note | null, topicId: string | null, seed: ReturnType<typeof noteDraftFromResource> | null = null): NoteDraft {
  return {
    title: note?.title ?? seed?.title ?? '',
    topicId: note?.topicId ?? topicId ?? seed?.topicId ?? '',
    tags: note?.tags.join(', ') ?? '',
    studyDate: note?.studyDate ?? todayLocal(),
    sources: note?.sources.join('\n') ?? seed?.sources.join('\n') ?? '',
    body: note?.body ?? seed?.body ?? '',
    skillIds: note?.skillIds ?? [],
    status: note?.status ?? 'draft',
    pinned: note?.pinned ?? false,
  }
}

type AutoState = { kind: 'idle' } | { kind: 'saving' } | { kind: 'saved'; at: string } | { kind: 'error'; message: string } | { kind: 'paused'; message: string }

const timeOf = (iso: string) => new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

export function NoteEditorPage({
  noteId,
  topicId,
  instanceKey,
  resourceId = null,
}: {
  noteId: string | null
  topicId: string | null
  instanceKey: string
  resourceId?: string | null
}) {
  const { data } = useAppData()
  const note = noteId ? (data.notes.find((n) => n.id === noteId) ?? null) : null
  const [missing] = useState(() => noteId !== null && note === null)
  const [opened] = useState(note)
  if (missing) return <MissingItem what="ghi chú" backHref="#/notes" backLabel="Về Ghi chú" />
  return <NoteEditor note={opened} noteId={noteId} topicId={topicId} instanceKey={instanceKey} resourceId={resourceId} />
}

function NoteEditor({
  note,
  noteId,
  topicId,
  instanceKey,
  resourceId,
}: {
  note: Note | null
  noteId: string | null
  topicId: string | null
  instanceKey: string
  resourceId: string | null
}) {
  const { data, run, writable, env } = useAppData()
  // Ghi chú mới từ một tài liệu: khung "Tóm tắt tài liệu" có sẵn tiêu đề, nguồn, chủ đề (chỉ lấy lúc mở trình soạn).
  const [seed] = useState(() => {
    const resource = resourceId ? data.resources.find((r) => r.id === resourceId && r.deletedAt === null) : undefined
    return resource ? noteDraftFromResource(resource) : null
  })
  const toast = useToast()
  const dialogs = useDialogs()
  const save = useSaveFlow()
  /** Bản đã lưu gần nhất do trình soạn này ghi (null = ghi chú mới chưa lưu lần nào). */
  const [saved, setSaved] = useState<Note | null>(note)
  const live = saved ? (data.notes.find((n) => n.id === saved.id) ?? null) : null
  const editor = useEntityEditor<Note, NoteDraft>({
    scope: `notes:${noteId ?? 'new'}`,
    entity: live,
    toDraft: (n) => toDraft(n, topicId && data.topics.some((t) => t.id === topicId) ? topicId : null, seed),
  })
  const { draft, setDraft } = editor
  const [titleError, setTitleError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [autosaveOn] = useState(readAutosavePref)
  const [auto, setAuto] = useState<AutoState>({ kind: 'idle' })
  /** Nội dung của lần lưu vừa lỗi — không tự thử lại đúng nội dung đó (chờ người dùng sửa tiếp hoặc bấm Lưu). */
  const failedSnapshot = useRef<string | null>(null)
  const set = <K extends keyof NoteDraft>(key: K, value: NoteDraft[K]) => setDraft((d) => ({ ...d, [key]: value }))

  // Một lần lưu tại một thời điểm; chế độ chỉ đọc thì không lưu (nút, Enter, Ctrl+S và tự lưu đều đi qua đây).
  const busyRef = useRef<null | 'manual' | 'auto'>(null)
  const pendingManual = useRef(false)
  const pendingAuto = useRef(false)
  // Lần lưu bị xếp hàng chạy lại SAU khi React vẽ lại (dùng đúng bản đã lưu và mốc xung đột mới nhất, không dùng closure cũ).
  const [manualTick, setManualTick] = useState(0)
  const [autoTick, setAutoTick] = useState(0)
  /** Phiên soạn này đã ghi một dòng hoạt động "cập nhật" chưa (tự lưu liên tục chỉ ghi một dòng). */
  const loggedUpdate = useRef(false)
  async function requestSave(mode: 'manual' | 'auto') {
    if (!writable) return
    if (busyRef.current) {
      // Đang lưu: bấm Lưu trong lúc TỰ lưu → lưu tay ngay sau đó; tự lưu đến lúc bận → tự lưu lại sau đó.
      // Đang lưu TAY thì bỏ qua (không gửi thêm lệnh ghi).
      if (mode === 'manual' && busyRef.current === 'auto') pendingManual.current = true
      if (mode === 'auto') pendingAuto.current = true
      return
    }
    busyRef.current = mode
    try {
      await (mode === 'auto' ? autoSave() : handleSave())
    } finally {
      busyRef.current = null
    }
    if (pendingManual.current) {
      pendingManual.current = false
      pendingAuto.current = false
      setManualTick((t) => t + 1)
    } else if (pendingAuto.current) {
      pendingAuto.current = false
      setAutoTick((t) => t + 1)
    }
  }

  /** Nén ảnh trên máy, lưu vào kho (dưới khóa ghi) rồi mới trả về để chèn liên kết asset:<id>. */
  async function insertImages(files: File[]): Promise<Array<{ id: string; alt: string }>> {
    if (!writable) {
      toast.error('Đang ở chế độ chỉ đọc nên không chèn được ảnh.')
      return []
    }
    const { assets, errors } = await prepareImages(files)
    for (const message of errors) toast.error(message)
    if (assets.length === 0) return []
    const result = await commitAssets(
      env,
      assets.map((a) => ({ id: a.id, type: a.type, size: a.size, width: a.width, height: a.height, createdAt: a.createdAt, blob: a.blob })),
    )
    if (!result.ok) {
      toast.error(describeFailure(result.failure))
      return []
    }
    return assets.map((a) => ({ id: a.id, alt: a.alt }))
  }

  function buildEntity(): Note {
    const now = nowIso()
    const fields = {
      title: draft.title.trim(),
      topicId: draft.topicId || null,
      tags: parseCommaList(draft.tags),
      studyDate: draft.studyDate || todayLocal(),
      sources: parseLines(draft.sources),
      body: draft.body,
      skillIds: draft.skillIds,
      status: draft.status,
      pinned: draft.pinned,
      review: reviewForStatus(draft.status, saved?.review ?? null, todayLocal()),
    }
    return saved ? { ...saved, ...fields, updatedAt: now } : newNote(fields, now)
  }

  /** Tự lưu: không hỏi gì; xung đột hay bị xóa ở tab khác thì tạm dừng và để người dùng bấm "Lưu" chọn cách xử lý. */
  async function autoSave() {
    if (!draft.title.trim()) return
    const draftAtStart = draft
    const snapshot = stableStringify(draftAtStart)
    const entity = buildEntity()
    const isNew = saved === null
    setAuto({ kind: 'saving' })
    const result = await run(isNew ? actions.createNote(entity) : actions.updateNote(entity, { quiet: loggedUpdate.current }), {
      type: 'entity',
      collection: 'notes',
      id: entity.id,
      base: isNew ? null : editor.base,
    })
    if (result.ok) {
      const stored = result.data.notes.find((n) => n.id === entity.id) ?? entity
      failedSnapshot.current = null
      if (!isNew) loggedUpdate.current = true
      setSaved(stored)
      editor.markAutoSaved(stored, draftAtStart)
      setAuto({ kind: 'saved', at: stored.updatedAt })
      if (isNew) {
        // Ghi chú vừa được tạo: URL thành trang sửa của nó (giữ nguyên trình soạn đang mở, không mất chữ đang gõ).
        adoptNewNote(stored.id, instanceKey)
        replaceHashSilently(`#/notes/${stored.id}/edit`, { notify: true })
      }
      return
    }
    failedSnapshot.current = snapshot
    const failure = result.failure
    if (failure.kind === 'conflict' || failure.kind === 'deleted') {
      setAuto({ kind: 'paused', message: 'Tự lưu tạm dừng vì ghi chú vừa đổi ở tab khác. Bấm "Lưu ghi chú" để chọn cách xử lý.' })
    } else {
      setAuto({ kind: 'error', message: describeFailure(failure) })
    }
  }

  async function handleSave() {
    if (!draft.title.trim()) {
      setTitleError('Hãy nhập tiêu đề ghi chú.')
      document.getElementById('note-title')?.focus()
      return
    }
    setTitleError(null)
    setError(null)
    setSaving(true)
    const draftAtStart = draft
    const outcome = await save<Note>({
      collection: 'notes',
      label: 'Ghi chú',
      entity: buildEntity(),
      base: saved ? editor.base : null,
      buildAction: (n, isNew) => (isNew ? actions.createNote(n) : actions.updateNote(n)),
      viewHref: (id) => `#/notes/${id}`,
      renewId: (n) => ({ ...n, id: newId(), createdAt: nowIso(), isSample: false }),
    })
    setSaving(false)
    if (outcome.ok) {
      if (stableStringify(editor.getDraft()) !== stableStringify(draftAtStart)) {
        // Bạn gõ thêm trong lúc đang lưu: KHÔNG rời trang (phần mới chưa lưu); bản vừa lưu thành mốc mới.
        setSaved(outcome.saved)
        editor.markAutoSaved(outcome.saved, draftAtStart)
        toast.success('Đã lưu ghi chú. Phần bạn vừa gõ thêm chưa lưu — bấm Lưu lần nữa.')
        return
      }
      editor.markSaved(draftAtStart)
      toast.success('Đã lưu ghi chú.')
      navigate(`#/notes/${outcome.saved.id}`)
    } else if (outcome.message) {
      failedSnapshot.current = stableStringify(draft)
      setError(outcome.message)
      toast.error(`Chưa lưu được ghi chú: ${outcome.message}`)
    }
  }

  // Ctrl/Cmd + S để lưu; tự lưu dùng cùng hàm.
  const saveRef = useRef(requestSave)
  saveRef.current = requestSave
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        // Đang có hộp thoại (ghi nhanh, tìm nhanh, xung đột…): Ctrl+S không lưu ghi chú phía sau.
        if (document.querySelector('dialog[open]')) return
        void saveRef.current('manual')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (manualTick > 0) void saveRef.current('manual')
  }, [manualTick])

  // Tự lưu khi ngừng gõ. Không chạy khi: tắt trong Cài đặt, chỉ đọc, chưa có tiêu đề, mục vừa đổi/bị xóa ở tab khác,
  // hoặc nội dung đúng bằng lần lưu vừa lỗi.
  const externally = editor.externallyChanged || editor.externallyDeleted || editor.externallyTrashed
  useEffect(() => {
    if (!autosaveOn || !writable || !editor.dirty || !draft.title.trim() || externally) return
    if (failedSnapshot.current === stableStringify(draft)) return
    const timer = window.setTimeout(() => void saveRef.current('auto'), AUTOSAVE_MS)
    return () => window.clearTimeout(timer)
  }, [draft, autosaveOn, writable, editor.dirty, externally, autoTick])

  async function handleCancel() {
    if (editor.dirty) {
      const ok = await dialogs.confirm({
        title: saved ? 'Bỏ các thay đổi chưa lưu?' : 'Bỏ ghi chú đang soạn?',
        body: <p>{saved ? 'Phần đã tự lưu vẫn còn; chỉ những gì gõ sau lần lưu cuối bị bỏ.' : 'Nội dung bạn vừa nhập sẽ không được lưu.'}</p>,
        confirmLabel: 'Bỏ thay đổi',
        tone: 'danger',
      })
      if (!ok) return
      editor.discardChanges()
    }
    navigate(saved ? `#/notes/${saved.id}` : '#/notes')
  }

  let status: string
  if (!autosaveOn) status = editor.dirty ? 'Có thay đổi chưa lưu (Ctrl+S để lưu)' : 'Chưa có thay đổi'
  else if (externally && editor.dirty) status = 'Tự lưu tạm dừng vì ghi chú vừa đổi ở tab khác. Bấm "Lưu ghi chú" để chọn cách xử lý.'
  else if (auto.kind === 'saving') status = 'Đang tự lưu…'
  else if (auto.kind === 'error') status = `Chưa tự lưu được: ${auto.message}`
  else if (auto.kind === 'paused') status = auto.message
  else if (editor.dirty) status = draft.title.trim() ? 'Sẽ tự lưu khi bạn ngừng gõ' : 'Nhập tiêu đề để bắt đầu tự lưu'
  else if (auto.kind === 'saved') status = `Đã tự lưu lúc ${timeOf(auto.at)}`
  else status = saved ? 'Đã lưu' : 'Chưa có thay đổi'

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
      <a href={saved ? `#/notes/${saved.id}` : '#/notes'} className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft size={16} aria-hidden />
        {saved ? 'Về ghi chú' : 'Ghi chú'}
      </a>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-bold tracking-tight">{note ? 'Sửa ghi chú' : 'Ghi chú mới'}</h1>
        {saved?.isSample ? <SampleBadge /> : null}
      </div>

      <form
        className="mt-6 space-y-6"
        onSubmit={(e) => {
          e.preventDefault()
          void requestSave('manual')
        }}
      >
        <EditorBanners editor={editor} label="ghi chú" error={error} />
        <Field id="note-title" label="Tiêu đề" required error={titleError}>
          {(p) => (
            <TextInput
              id={p.id}
              aria-describedby={p.describedBy}
              aria-invalid={p.invalid}
              value={draft.title}
              onChange={(e) => set('title', e.target.value)}
              placeholder="Ví dụ: HTTP status code và cách đọc lỗi"
            />
          )}
        </Field>

        <div className="space-y-3">
          {draft.body.trim() === '' ? (
            <div className="flex flex-wrap items-center gap-2" data-testid="note-templates">
              <span className="text-sm text-muted">Bắt đầu từ mẫu:</span>
              {NOTE_TEMPLATES.filter((t) => t.id !== 'journal').map((t) => (
                <Button key={t.id} size="sm" title={t.description} onClick={() => set('body', t.body)}>
                  {t.label}
                </Button>
              ))}
            </div>
          ) : null}
          <MarkdownEditor
            id="note-body"
            label="Nội dung"
            value={draft.body}
            notes={data.notes}
            currentNoteId={saved?.id ?? null}
            onInsertImages={insertImages}
            hint='Dòng dạng "Câu hỏi :: Trả lời" là thẻ ôn tập.'
            onChange={(v) => set('body', v)}
          />
        </div>

        <details className="rounded-lg border border-line bg-white px-4 py-3" open={!note}>
          <summary className="cursor-pointer text-sm font-medium">Chủ đề, thẻ, trạng thái, nguồn, skill liên quan</summary>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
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
            <Field label="Ngày học">
              {(p) => <TextInput id={p.id} type="date" value={draft.studyDate} onChange={(e) => set('studyDate', e.target.value)} />}
            </Field>
            <Field label="Trạng thái">
              {(p) => (
                <Select id={p.id} value={draft.status} onChange={(e) => set('status', e.target.value as NoteStatus)}>
                  {(Object.keys(NOTE_STATUS) as NoteStatus[]).map((s) => (
                    <option key={s} value={s}>
                      {NOTE_STATUS[s].label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Thẻ" hint="Phân cách bằng dấu phẩy, ví dụ: http, api">
              {(p) => <TextInput id={p.id} aria-describedby={p.describedBy} value={draft.tags} onChange={(e) => set('tags', e.target.value)} />}
            </Field>
            <div className="sm:col-span-2">
              <Checkbox label="Ghim lên đầu danh sách ghi chú" checked={draft.pinned} onChange={(e) => set('pinned', e.target.checked)} />
            </div>
            <div className="sm:col-span-2">
              <SkillPicker skills={data.skills} value={draft.skillIds} onChange={(ids) => set('skillIds', ids)} />
            </div>
            <Field label="Nguồn tài liệu hoặc đường dẫn" hint="Mỗi dòng một nguồn. Link http/https sẽ thành liên kết." className="sm:col-span-2">
              {(p) => <TextArea id={p.id} aria-describedby={p.describedBy} rows={2} value={draft.sources} onChange={(e) => set('sources', e.target.value)} />}
            </Field>
          </div>
        </details>

        <div className="sticky bottom-[calc(3.75rem+env(safe-area-inset-bottom))] lg:bottom-0 -mx-4 flex flex-wrap items-center gap-3 border-t border-line bg-paper/95 px-4 py-3 backdrop-blur sm:mx-0 sm:px-0">
          <Button type="submit" variant="primary" disabled={saving || !writable}>
            {saving ? 'Đang lưu…' : 'Lưu ghi chú'}
          </Button>
          <Button variant="ghost" onClick={handleCancel}>
            {saved && !editor.dirty ? 'Đóng' : 'Hủy'}
          </Button>
          <span className="text-sm text-muted" role="status" aria-live="polite" data-testid="autosave-status">
            {status}
          </span>
        </div>
      </form>
    </div>
  )
}
