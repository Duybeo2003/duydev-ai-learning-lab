import { ArrowLeft, Download, Pencil, Pin, PinOff, Printer, RotateCcw, Star, Trash2 } from 'lucide-react'
import { Badge, SampleBadge, TagChip } from '../../components/ui/Badge'
import { Button, LinkButton } from '../../components/ui/Button'
import { Alert } from '../../components/ui/Layout'
import { useToast } from '../../components/ui/Toast'
import { MarkdownView } from '../../components/markdown/Markdown'
import { NOTE_STATUS } from '../../domain/labels'
import { formatDateTime, formatLocalDate } from '../../domain/format'
import { toSafeHref } from '../../domain/safeUrl'
import { isAlive } from '../../domain/trash'
import { backlinks } from '../../domain/links'
import { noteFileName, noteToMarkdown } from '../../domain/exportMd'
import { downloadText } from '../data/download'
import { describeFailure } from '../../storage/commit'
import { actions } from '../../state/actions'
import { useAppData } from '../../state/AppDataProvider'
import { navigate } from '../../router/hashRouter'
import { MissingItem } from '../home/NotFoundPage'

export function NoteDetailPage({ noteId }: { noteId: string }) {
  const { data, run, writable } = useAppData()
  const toast = useToast()
  const note = data.notes.find((n) => n.id === noteId)
  if (!note) return <MissingItem what="ghi chú" backHref="#/notes" backLabel="Về Ghi chú" />

  const topic = data.topics.find((t) => t.id === note.topicId) ?? null
  const skills = note.skillIds.map((id) => data.skills.find((s) => s.id === id)).filter((s) => s !== undefined)
  const inTrash = !isAlive(note)
  const mentionedIn = backlinks(data.notes, note.id)

  async function togglePin() {
    if (!note) return
    const result = await run(actions.setPinned(note, !note.pinned))
    if (result.ok) toast.success(note.pinned ? 'Đã bỏ ghim ghi chú.' : 'Đã ghim ghi chú.')
    else toast.error(describeFailure(result.failure))
  }

  async function toggleFavorite() {
    if (!note) return
    const result = await run(actions.setFavorite(note, !note.favorite))
    if (result.ok) toast.success(note.favorite ? 'Đã bỏ khỏi Yêu thích.' : 'Đã thêm vào Yêu thích.')
    else toast.error(describeFailure(result.failure))
  }

  async function moveToTrash() {
    if (!note) return
    // Không cần hỏi lại: thùng rác giữ nguyên ghi chú và liên kết, khôi phục được bất cứ lúc nào.
    const result = await run(actions.moveToTrash('notes', note, note.title))
    if (result.ok) {
      toast.success('Đã chuyển ghi chú vào thùng rác.')
      navigate('#/notes')
    } else {
      toast.error(describeFailure(result.failure))
    }
  }

  async function restore() {
    if (!note) return
    const result = await run(actions.restoreFromTrash('notes', note, note.title))
    if (result.ok) toast.success('Đã khôi phục ghi chú.')
    else toast.error(describeFailure(result.failure))
  }

  return (
    <article className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
      <a href="#/notes" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink print:hidden">
        <ArrowLeft size={16} aria-hidden />
        Ghi chú
      </a>
      {inTrash ? (
        <div className="mt-4">
          <Alert
            tone="warning"
            title="Ghi chú này đang ở thùng rác"
            actions={
              <Button size="sm" disabled={!writable} icon={<RotateCcw size={15} aria-hidden />} onClick={restore}>
                Khôi phục
              </Button>
            }
          >
            Ghi chú không hiện trong danh sách và số liệu cho tới khi được khôi phục.
          </Alert>
        </div>
      ) : null}
      <header className="mt-4 border-b border-line pb-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={NOTE_STATUS[note.status].tone}>{NOTE_STATUS[note.status].label}</Badge>
          {note.kind === 'journal' ? <Badge tone="blue">Nhật ký</Badge> : null}
          {note.pinned ? <Badge tone="teal">Đã ghim</Badge> : null}
          {note.favorite ? <Badge tone="amber">Yêu thích</Badge> : null}
          {note.isSample ? <SampleBadge /> : null}
        </div>
        <h1 className="mt-3 text-3xl font-bold leading-tight tracking-tight sm:text-4xl break-anywhere">{note.title}</h1>
        <dl className="mt-4 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
          <dt className="text-muted">Chủ đề</dt>
          <dd>
            {topic ? (
              <a href={`#/roadmap/${topic.id}`} className="text-accent-strong underline-offset-2 hover:underline">
                {topic.title}
              </a>
            ) : (
              'Chưa phân loại'
            )}
          </dd>
          <dt className="text-muted">Ngày học</dt>
          <dd>{formatLocalDate(note.studyDate)}</dd>
          {note.tags.length > 0 ? (
            <>
              <dt className="text-muted">Thẻ</dt>
              <dd className="flex flex-wrap gap-1.5">
                {note.tags.map((t) => (
                  <TagChip key={t}>{t}</TagChip>
                ))}
              </dd>
            </>
          ) : null}
        </dl>
        {inTrash ? null : (
          <div className="mt-5 flex flex-wrap gap-2 print:hidden">
            <LinkButton href={`#/notes/${note.id}/edit`} variant="primary" icon={<Pencil size={16} aria-hidden />}>
              Sửa ghi chú
            </LinkButton>
            <Button icon={note.pinned ? <PinOff size={16} aria-hidden /> : <Pin size={16} aria-hidden />} disabled={!writable} onClick={togglePin}>
              {note.pinned ? 'Bỏ ghim' : 'Ghim'}
            </Button>
            <Button icon={<Star size={16} aria-hidden />} disabled={!writable} onClick={toggleFavorite}>
              {note.favorite ? 'Bỏ yêu thích' : 'Yêu thích'}
            </Button>
            <Button
              variant="ghost"
              icon={<Download size={16} aria-hidden />}
              onClick={() => downloadText(noteFileName(note), noteToMarkdown(note, topic), 'text/markdown')}
            >
              Tải .md
            </Button>
            <Button variant="ghost" icon={<Printer size={16} aria-hidden />} onClick={() => window.print()}>
              In / lưu PDF
            </Button>
            <Button variant="ghost" icon={<Trash2 size={16} aria-hidden />} disabled={!writable} onClick={moveToTrash}>
              Xóa
            </Button>
          </div>
        )}
      </header>

      <div className="mt-8 max-w-[72ch] space-y-10">
        {note.body.trim() ? (
          <div data-testid="note-body">
            <MarkdownView text={note.body} />
          </div>
        ) : (
          <p className="text-muted">
            Ghi chú chưa có nội dung.{' '}
            {inTrash ? null : (
              <a href={`#/notes/${note.id}/edit`} className="text-accent-strong underline">
                Viết nội dung
              </a>
            )}
          </p>
        )}

        {note.sources.length > 0 ? (
          <section aria-labelledby="s-sources">
            <h2 id="s-sources" className="mb-3 text-xl font-semibold">
              Nguồn tài liệu
            </h2>
            <ul className="list-disc space-y-1 pl-5">
              {note.sources.map((src) => {
                const href = toSafeHref(src)
                return (
                  <li key={src} className="break-anywhere">
                    {href ? (
                      <a href={href} target="_blank" rel="noopener noreferrer" className="text-accent-strong underline-offset-2 hover:underline">
                        {src}
                      </a>
                    ) : (
                      src
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        ) : null}

        <section aria-labelledby="s-backlinks" className="print:hidden">
          <h2 id="s-backlinks" className="mb-3 text-xl font-semibold">
            Được nhắc đến trong
          </h2>
          {mentionedIn.length > 0 ? (
            <ul className="space-y-1" data-testid="note-backlinks">
              {mentionedIn.map((n) => (
                <li key={n.id}>
                  <a href={`#/notes/${n.id}`} className="text-accent-strong underline-offset-2 hover:underline">
                    {n.title}
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Chưa ghi chú nào liên kết tới đây. Trong ghi chú khác, gõ "[[" để chèn liên kết.</p>
          )}
        </section>

        <section aria-labelledby="s-skills" className="print:hidden">
          <h2 id="s-skills" className="mb-3 text-xl font-semibold">
            Skill liên quan
          </h2>
          {skills.length > 0 ? (
            <ul className="flex flex-wrap gap-2" data-testid="note-skills">
              {skills.map((s) => (
                <li key={s.id}>
                  <a href={`#/skills/${s.id}`} className="inline-flex rounded-full bg-accent-soft px-3 py-1 text-sm text-accent-strong hover:underline">
                    {s.name}
                    {s.deletedAt ? ' (trong thùng rác)' : ''}
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Chưa liên kết skill nào.</p>
          )}
        </section>

        <p className="text-xs text-muted">
          Tạo lúc {formatDateTime(note.createdAt)}. Cập nhật lúc {formatDateTime(note.updatedAt)}.
        </p>
      </div>
    </article>
  )
}
