import { useEffect, useMemo, useState } from 'react'
import { alive } from '../../domain/trash'
import { FileText, LayoutGrid, List as ListIcon, PenLine, Pin, PinOff, Search, Star } from 'lucide-react'
import { Badge, SampleBadge, TagChip } from '../../components/ui/Badge'
import { Button, IconButton, LinkButton } from '../../components/ui/Button'
import { Checkbox, Select, inputClass } from '../../components/ui/Field'
import { EmptyState, SectionHeader } from '../../components/ui/Layout'
import { useToast } from '../../components/ui/Toast'
import { NOTE_STATUS } from '../../domain/labels'
import { EMPTY_NOTE_FILTERS, NOTE_SORTS, collectTags, filterNotes, isNoteFilterActive, type NoteFilters, type NoteSort } from '../../domain/search'
import { excerpt, formatLocalDate } from '../../domain/format'
import type { Note, NoteKind, NoteStatus } from '../../domain/types'
import { describeFailure } from '../../storage/commit'
import { actions } from '../../state/actions'
import { useAppData } from '../../state/AppDataProvider'
import { replaceHashSilently } from '../../router/hashRouter'
import { PageSection } from '../../components/layout/Page'

const PAGE = 30

function filtersFromQuery(query: URLSearchParams | null): NoteFilters {
  if (!query) return EMPTY_NOTE_FILTERS
  const status = query.get('status') ?? ''
  return {
    q: query.get('q') ?? '',
    topicId: query.get('topic') ?? '',
    tag: query.get('tag') ?? '',
    status: (status in NOTE_STATUS ? status : '') as NoteFilters['status'],
    kind: query.get('kind') === 'journal' ? 'journal' : query.get('kind') === 'note' ? 'note' : '',
    pinnedOnly: query.get('pinned') === '1',
    favoritesOnly: query.get('fav') === '1',
    sort: (NOTE_SORTS.some((s) => s.value === query.get('sort')) ? query.get('sort') : 'study') as NoteSort,
  }
}

type ViewMode = 'list' | 'grid'

function filtersToHash(f: NoteFilters, view: ViewMode): string {
  const q = new URLSearchParams()
  if (f.q) q.set('q', f.q)
  if (f.topicId) q.set('topic', f.topicId)
  if (f.tag) q.set('tag', f.tag)
  if (f.status) q.set('status', f.status)
  if (f.kind) q.set('kind', f.kind)
  if (f.pinnedOnly) q.set('pinned', '1')
  if (f.favoritesOnly) q.set('fav', '1')
  if (f.sort !== 'study') q.set('sort', f.sort)
  if (view === 'grid') q.set('view', 'grid')
  const s = q.toString()
  return s ? `#/notes?${s}` : '#/notes'
}

export function NotebookSection({ query }: { query: URLSearchParams | null }) {
  const { data } = useAppData()
  const queryKey = query?.toString() ?? null
  const [filters, setFilters] = useState<NoteFilters>(() => filtersFromQuery(query))
  const [limit, setLimit] = useState(PAGE)
  const [view, setView] = useState<ViewMode>(() => (query?.get('view') === 'grid' ? 'grid' : 'list'))

  // Link từ Lộ trình / Tổng quan (#/notes?topic=…) → áp bộ lọc tương ứng.
  useEffect(() => {
    if (queryKey !== null) setFilters(filtersFromQuery(new URLSearchParams(queryKey)))
  }, [queryKey])

  const update = (next: NoteFilters, nextView: ViewMode = view) => {
    setFilters(next)
    setView(nextView)
    setLimit(PAGE)
    replaceHashSilently(filtersToHash(next, nextView))
  }
  const clearFilters = () => update({ ...EMPTY_NOTE_FILTERS, sort: filters.sort })

  const results = useMemo(() => filterNotes(data.notes, filters), [data.notes, filters])
  const tags = useMemo(() => collectTags(data.notes), [data.notes])
  const active = isNoteFilterActive(filters)
  const topicName = (id: string | null) => data.topics.find((t) => t.id === id)?.title ?? null

  return (
    <PageSection id="notes">
      <SectionHeader
        id="notes-title"
        title="Ghi chú"
        description="Mọi điều bạn học được: bài học, tóm tắt tài liệu, thực hành, lỗi gặp phải. Tìm không cần gõ dấu."
        actions={
          <>
            <LinkButton href="#/capture" size="sm" icon={<FileText size={16} aria-hidden />}>
              Ghi từ tài liệu
            </LinkButton>
            <LinkButton href="#/notes/new" size="sm" variant="primary" icon={<PenLine size={16} aria-hidden />}>
              Ghi chú mới
            </LinkButton>
          </>
        }
      />

      {alive(data.notes).length === 0 ? (
        <EmptyState
          title="Chưa có ghi chú nào"
          actions={
            <>
              <LinkButton href="#/notes/new" variant="primary">
                Ghi chú đầu tiên
              </LinkButton>
              <LinkButton href="#/capture">Ghi từ tài liệu</LinkButton>
            </>
          }
        >
          Ghi lại điều vừa học: kiến thức, ví dụ hoặc đoạn mã, điều còn thắc mắc và việc làm tiếp.
        </EmptyState>
      ) : (
        <>
          <div className="mb-4 grid gap-3 rounded-lg border border-line bg-white p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]" role="search">
            <div className="relative sm:col-span-2 lg:col-span-1">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
              <input
                type="search"
                aria-label="Tìm ghi chú theo tiêu đề và nội dung"
                placeholder="Tìm theo tiêu đề, nội dung…"
                value={filters.q}
                onChange={(e) => update({ ...filters, q: e.target.value })}
                className={`${inputClass} pl-9`}
              />
            </div>
            <Select aria-label="Lọc theo chủ đề" value={filters.topicId} onChange={(e) => update({ ...filters, topicId: e.target.value })}>
              <option value="">Mọi chủ đề</option>
              <option value="none">Chưa phân loại</option>
              {data.topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </Select>
            <Select aria-label="Lọc theo thẻ" value={filters.tag} onChange={(e) => update({ ...filters, tag: e.target.value })}>
              <option value="">Mọi thẻ</option>
              {tags.map((t) => (
                <option key={t.tag} value={t.tag}>
                  #{t.tag} ({t.count})
                </option>
              ))}
            </Select>
            <Select
              aria-label="Lọc theo trạng thái"
              value={filters.status}
              onChange={(e) => update({ ...filters, status: e.target.value as '' | NoteStatus })}
            >
              <option value="">Mọi trạng thái</option>
              {(Object.keys(NOTE_STATUS) as NoteStatus[]).map((s) => (
                <option key={s} value={s}>
                  {NOTE_STATUS[s].label}
                </option>
              ))}
            </Select>
            <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2 lg:col-span-4">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <Checkbox label="Chỉ ghi chú đã ghim" checked={filters.pinnedOnly} onChange={(e) => update({ ...filters, pinnedOnly: e.target.checked })} />
                <Checkbox label="Chỉ yêu thích" checked={filters.favoritesOnly} onChange={(e) => update({ ...filters, favoritesOnly: e.target.checked })} />
                <div className="w-40">
                  <Select aria-label="Loại ghi chú" value={filters.kind} onChange={(e) => update({ ...filters, kind: e.target.value as '' | NoteKind })} className="py-1.5 text-sm">
                    <option value="">Mọi loại</option>
                    <option value="note">Ghi chú</option>
                    <option value="journal">Nhật ký</option>
                  </Select>
                </div>
                <div className="w-48">
                <Select aria-label="Sắp xếp ghi chú" value={filters.sort} onChange={(e) => update({ ...filters, sort: e.target.value as NoteSort })} className="py-1.5 text-sm">
                  {NOTE_SORTS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </Select>
                </div>
                <div role="group" aria-label="Kiểu xem" className="flex rounded-md border border-line p-0.5">
                  {(
                    [
                      ['list', 'Danh sách', ListIcon],
                      ['grid', 'Thẻ', LayoutGrid],
                    ] as const
                  ).map(([mode, label, Icon]) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={view === mode}
                      aria-label={`Xem dạng ${label.toLowerCase()}`}
                      onClick={() => update(filters, mode)}
                      className={`grid size-8 place-items-center rounded ${view === mode ? 'bg-accent-soft text-accent-strong' : 'text-muted hover:bg-ink/5'}`}
                    >
                      <Icon size={16} aria-hidden />
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-3 text-sm text-muted">
                <span data-testid="notes-count">
                  Hiển thị {results.length}/{alive(data.notes).length} ghi chú
                </span>
                {active ? (
                  <Button size="sm" variant="ghost" onClick={clearFilters}>
                    Xóa bộ lọc
                  </Button>
                ) : null}
              </div>
            </div>
          </div>

          {results.length === 0 ? (
            <EmptyState title="Không có ghi chú phù hợp với bộ lọc" actions={<Button onClick={clearFilters}>Xóa bộ lọc</Button>}>
              Thử từ khóa khác hoặc bỏ bớt điều kiện lọc.
            </EmptyState>
          ) : (
            <>
              <ul
                className={view === 'grid' ? 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3' : 'divide-y divide-line border-y border-line'}
                data-testid="notes-list"
                data-view={view}
              >
                {results.slice(0, limit).map((note) => (
                  <NoteRow key={note.id} note={note} topicName={topicName(note.topicId)} grid={view === 'grid'} />
                ))}
              </ul>
              {results.length > limit ? (
                <div className="mt-4 text-center">
                  <Button onClick={() => setLimit((l) => l + PAGE)}>Xem thêm {Math.min(PAGE, results.length - limit)} ghi chú</Button>
                </div>
              ) : null}
            </>
          )}
        </>
      )}
    </PageSection>
  )
}

function NoteRow({ note, topicName, grid }: { note: Note; topicName: string | null; grid: boolean }) {
  const { run, writable } = useAppData()
  const toast = useToast()
  const preview = excerpt(note.body)

  async function togglePin() {
    const result = await run(actions.setPinned(note, !note.pinned))
    if (result.ok) toast.success(note.pinned ? 'Đã bỏ ghim ghi chú.' : 'Đã ghim ghi chú.')
    else toast.error(describeFailure(result.failure))
  }

  return (
    <li className={grid ? 'flex gap-2 rounded-lg border border-line bg-white p-4' : 'flex gap-3 py-4'} data-testid="note-row">
      <IconButton
        label={note.pinned ? `Bỏ ghim "${note.title}"` : `Ghim "${note.title}"`}
        icon={note.pinned ? <Pin size={16} className="fill-current text-accent" /> : <PinOff size={16} />}
        aria-pressed={note.pinned}
        disabled={!writable}
        onClick={togglePin}
        className="mt-0.5 shrink-0"
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <a href={`#/notes/${note.id}`} className="text-lg font-semibold leading-snug text-ink underline-offset-2 hover:underline break-anywhere">
            {note.title}
          </a>
          <Badge tone={NOTE_STATUS[note.status].tone}>{NOTE_STATUS[note.status].label}</Badge>
          {note.favorite ? <Star size={15} className="fill-current text-amber-700" aria-label="Yêu thích" /> : null}
          {note.isSample ? <SampleBadge /> : null}
        </div>
        <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted">
          <span>{topicName ?? 'Chưa phân loại'}</span>
          <span>Ngày học {formatLocalDate(note.studyDate)}</span>
        </p>
        {preview ? <p className={`mt-1.5 text-[0.95rem] text-ink/80 break-anywhere ${grid ? 'line-clamp-4' : ''}`}>{preview}</p> : null}
        {note.tags.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {note.tags.map((t) => (
              <TagChip key={t}>{t}</TagChip>
            ))}
          </div>
        ) : null}
      </div>
    </li>
  )
}
