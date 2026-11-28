import { useEffect, useMemo, useState } from 'react'
import { ExternalLink, FileText, PenLine, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { PageSection } from '../../components/layout/Page'
import { Badge, SampleBadge } from '../../components/ui/Badge'
import { Button, IconButton, LinkButton } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { Field, Select, TextArea, TextInput, inputClass } from '../../components/ui/Field'
import { Alert, EmptyState, SectionHeader } from '../../components/ui/Layout'
import { useToast } from '../../components/ui/Toast'
import { newResource, nowIso } from '../../domain/factories'
import { stableStringify } from '../../domain/hash'
import { EMPTY_RESOURCE_FILTERS, RESOURCE_KIND, RESOURCE_STATUS, filterResources, libraryCounts, notesFromResource, type ResourceFilters } from '../../domain/library'
import { toSafeHref } from '../../domain/safeUrl'
import type { Resource, ResourceKind, ResourceStatus } from '../../domain/types'
import { describeFailure } from '../../storage/commit'
import { actions } from '../../state/actions'
import { useAppData } from '../../state/AppDataProvider'

const KINDS = Object.keys(RESOURCE_KIND) as ResourceKind[]
const STATUSES = Object.keys(RESOURCE_STATUS) as ResourceStatus[]

/**
 * Thư viện tài liệu (M4): bài viết, video, khóa học, sách cần đọc/xem.
 * Ứng dụng KHÔNG tự tải tiêu đề hay ảnh từ link (không gửi request ra ngoài) — người dùng tự nhập.
 */
export function ResourcesPage({ query }: { query: URLSearchParams | null }) {
  const { data, run, writable } = useAppData()
  const toast = useToast()
  // Mở từ Ctrl+K (#/resources?q=…): điền sẵn ô tìm.
  const [filters, setFilters] = useState<ResourceFilters>(() => ({ ...EMPTY_RESOURCE_FILTERS, q: query?.get('q') ?? '' }))
  const queryQ = query?.get('q') ?? null
  useEffect(() => {
    if (queryQ !== null) setFilters({ ...EMPTY_RESOURCE_FILTERS, q: queryQ })
  }, [queryQ])
  const [editing, setEditing] = useState<{ resource: Resource | null } | null>(null)
  const results = useMemo(() => filterResources(data.resources, filters), [data.resources, filters])
  const counts = libraryCounts(data)
  const total = data.resources.filter((r) => r.deletedAt === null).length
  const topicTitle = (id: string | null) => (id ? (data.topics.find((t) => t.id === id)?.title ?? null) : null)

  async function setStatus(resource: Resource, status: ResourceStatus) {
    const result = await run(actions.updateResource({ ...resource, status, updatedAt: nowIso() }), {
      type: 'entity',
      collection: 'resources',
      id: resource.id,
      base: stableStringify(resource),
    })
    if (result.ok) toast.success(`Đã chuyển "${resource.title}" sang ${RESOURCE_STATUS[status].label}.`)
    else toast.error(describeFailure(result.failure))
  }

  async function trash(resource: Resource) {
    const result = await run(actions.moveToTrash('resources', resource, resource.title))
    if (result.ok) toast.success(`Đã chuyển "${resource.title}" vào thùng rác.`)
    else toast.error(describeFailure(result.failure))
  }

  return (
    <PageSection id="resources">
      <SectionHeader
        id="resources-title"
        title="Tài liệu"
        description={
          total > 0
            ? `Tài liệu của bạn: ${counts.reading} đang đọc, ${counts.to_read} sẽ đọc, ${counts.done} đã xong (không tính ví dụ minh họa). Ứng dụng không tự tải tiêu đề hay ảnh từ link.`
            : 'Bài viết, video, khóa học, sách bạn muốn đọc hoặc xem. Ứng dụng không tự tải tiêu đề hay ảnh từ link.'
        }
        actions={
          <>
            <LinkButton href="#/capture" size="sm" icon={<FileText size={16} aria-hidden />}>
              Ghi từ tài liệu (nhập tay)
            </LinkButton>
            <Button size="sm" variant="primary" disabled={!writable} icon={<Plus size={16} aria-hidden />} onClick={() => setEditing({ resource: null })}>
              Thêm tài liệu
            </Button>
          </>
        }
      />

      {total === 0 ? (
        <EmptyState
          title="Chưa có tài liệu nào"
          actions={
            <Button variant="primary" disabled={!writable} onClick={() => setEditing({ resource: null })}>
              Thêm tài liệu đầu tiên
            </Button>
          }
        >
          Lưu lại bài viết, video hay khóa học cần học, đánh dấu đang đọc/đã xong, ghi đoạn trích, rồi tạo ghi chú tóm tắt từ tài liệu.
        </EmptyState>
      ) : (
        <>
          <div className="mb-4 grid gap-3 rounded-lg border border-line bg-white p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]" role="search">
            <div className="relative sm:col-span-2 lg:col-span-1">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
              <input
                type="search"
                aria-label="Tìm tài liệu"
                placeholder="Tìm theo tên, link, ghi chú, đoạn trích…"
                value={filters.q}
                onChange={(e) => setFilters({ ...filters, q: e.target.value })}
                className={`${inputClass} pl-9`}
              />
            </div>
            <Select aria-label="Lọc theo trạng thái đọc" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value as ResourceFilters['status'] })}>
              <option value="">Mọi trạng thái</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {RESOURCE_STATUS[s].label}
                </option>
              ))}
            </Select>
            <Select aria-label="Lọc theo loại tài liệu" value={filters.kind} onChange={(e) => setFilters({ ...filters, kind: e.target.value as ResourceFilters['kind'] })}>
              <option value="">Mọi loại</option>
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {RESOURCE_KIND[k]}
                </option>
              ))}
            </Select>
            <Select aria-label="Lọc tài liệu theo chủ đề" value={filters.topicId} onChange={(e) => setFilters({ ...filters, topicId: e.target.value })}>
              <option value="">Mọi chủ đề</option>
              <option value="none">Chưa phân loại</option>
              {data.topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </Select>
          </div>
          <p className="mb-2 text-sm text-muted" data-testid="resources-count">
            Hiển thị {results.length}/{total} tài liệu
          </p>
          {results.length > 0 ? (
            <ul className="divide-y divide-line rounded-xl border border-line bg-white" data-testid="resource-list">
              {results.map((r) => {
                const href = r.url ? toSafeHref(r.url) : null
                const topic = topicTitle(r.topicId)
                const notes = notesFromResource(data.notes, r).length
                return (
                  <li key={r.id} className="flex flex-col gap-2 px-4 py-3" data-testid="resource-row">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 font-semibold leading-snug">
                          {href ? (
                            <a href={href} target="_blank" rel="noopener noreferrer" className="break-anywhere hover:text-accent-strong">
                              {r.title}
                              <ExternalLink size={14} aria-label="(mở trong tab mới)" className="ml-1 inline align-baseline text-muted" />
                            </a>
                          ) : (
                            <span className="break-anywhere">{r.title}</span>
                          )}
                          {r.isSample ? <SampleBadge /> : null}
                        </p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                          <Badge tone={RESOURCE_STATUS[r.status].tone}>{RESOURCE_STATUS[r.status].label}</Badge>
                          <span>{RESOURCE_KIND[r.kind]}</span>
                          {topic ? <span className="break-anywhere">{topic}</span> : null}
                          {r.rating > 0 ? <span aria-label={`Đánh giá ${r.rating}/5`}>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</span> : null}
                          {r.highlights.length > 0 ? <span>{r.highlights.length} đoạn trích</span> : null}
                          {notes > 0 ? (
                            <a href={`#/notes?q=${encodeURIComponent(r.url)}`} className="text-accent-strong underline-offset-2 hover:underline">
                              {notes} ghi chú
                            </a>
                          ) : null}
                        </p>
                      </div>
                      <div className="flex w-full shrink-0 items-center gap-1 sm:w-auto">
                        <label className="sr-only" htmlFor={`resource-status-${r.id}`}>
                          Trạng thái đọc của {r.title}
                        </label>
                        <Select
                          id={`resource-status-${r.id}`}
                          value={r.status}
                          disabled={!writable}
                          onChange={(e) => setStatus(r, e.target.value as ResourceStatus)}
                          className="!w-auto !py-1 min-w-0 flex-1 text-sm sm:flex-none"
                        >
                          {STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {RESOURCE_STATUS[s].label}
                            </option>
                          ))}
                        </Select>
                        <LinkButton href={`#/notes/new?resource=${r.id}`} size="sm" icon={<PenLine size={15} aria-hidden />} aria-label={`Tạo ghi chú từ "${r.title}"`}>
                          Tạo ghi chú
                        </LinkButton>
                        <IconButton label={`Sửa "${r.title}"`} icon={<Pencil size={16} />} disabled={!writable} onClick={() => setEditing({ resource: r })} />
                        <IconButton label={`Xóa "${r.title}"`} icon={<Trash2 size={16} />} disabled={!writable} onClick={() => trash(r)} />
                      </div>
                    </div>
                    {r.notes ? <p className="max-w-3xl text-sm break-anywhere">{r.notes}</p> : null}
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="text-muted">Không có tài liệu khớp bộ lọc.</p>
          )}
        </>
      )}
      {editing ? <ResourceDialog resource={editing.resource} onClose={() => setEditing(null)} /> : null}
    </PageSection>
  )
}

/** Thêm / sửa tài liệu. Link chỉ nhận http/https. Lỗi hoặc xung đột: giữ nguyên nội dung trong hộp thoại. */
export function ResourceDialog({ resource, onClose }: { resource: Resource | null; onClose: () => void }) {
  const { data, run } = useAppData()
  const toast = useToast()
  const [base] = useState(() => (resource ? stableStringify(resource) : null))
  const [form, setForm] = useState({
    title: resource?.title ?? '',
    url: resource?.url ?? '',
    kind: resource?.kind ?? ('article' as ResourceKind),
    status: resource?.status ?? ('to_read' as ResourceStatus),
    topicId: resource?.topicId ?? '',
    rating: String(resource?.rating ?? 0),
    notes: resource?.notes ?? '',
    highlights: resource?.highlights.join('\n\n') ?? '',
  })
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function save() {
    const title = form.title.trim()
    const url = form.url.trim()
    if (!title) return setError('Hãy nhập tên tài liệu.')
    if (url && !/^https?:\/\//i.test(url)) return setError('Link phải bắt đầu bằng http:// hoặc https:// (để trống nếu là sách giấy, tài liệu offline).')
    if (url && !toSafeHref(url)) return setError('Link không hợp lệ.')
    setSaving(true)
    setError(null)
    const fields = {
      title,
      url,
      kind: form.kind,
      status: form.status,
      topicId: form.topicId || null,
      rating: Number(form.rating),
      notes: form.notes.trim(),
      highlights: form.highlights
        .split(/\n\s*\n/)
        .map((h) => h.trim())
        .filter(Boolean),
    }
    const now = nowIso()
    const result = resource
      ? await run(actions.updateResource({ ...resource, ...fields, updatedAt: now }), { type: 'entity', collection: 'resources', id: resource.id, base })
      : await run(actions.createResource(newResource(fields, now)))
    setSaving(false)
    if (result.ok) {
      toast.success(resource ? 'Đã lưu tài liệu.' : `Đã thêm "${title}".`)
      onClose()
    } else {
      setError(
        result.failure.kind === 'conflict'
          ? 'Tài liệu này vừa được sửa ở tab khác nên chưa lưu. Nội dung bạn nhập vẫn còn: hãy sao chép lại, đóng và mở lại để sửa trên bản mới nhất.'
          : describeFailure(result.failure),
      )
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={resource ? 'Sửa tài liệu' : 'Thêm tài liệu'}
      wide
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Hủy
          </Button>
          <Button variant="primary" onClick={save} disabled={saving}>
            Lưu tài liệu
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <Alert tone="error">{error}</Alert> : null}
        <Field label="Tên tài liệu" required>
          {(p) => <TextInput id={p.id} maxLength={300} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />}
        </Field>
        <Field label="Link" hint="Chỉ http:// hoặc https://. Ứng dụng không tự mở hay tải gì từ link này.">
          {(p) => (
            <TextInput id={p.id} aria-describedby={p.describedBy} type="url" inputMode="url" maxLength={2000} placeholder="https://" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
          )}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Loại">
            {(p) => (
              <Select id={p.id} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as ResourceKind })}>
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {RESOURCE_KIND[k]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Trạng thái đọc">
            {(p) => (
              <Select id={p.id} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as ResourceStatus })}>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {RESOURCE_STATUS[s].label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Chủ đề">
            {(p) => (
              <Select id={p.id} value={form.topicId} onChange={(e) => setForm({ ...form, topicId: e.target.value })}>
                <option value="">Chưa phân loại</option>
                {data.topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Đánh giá">
            {(p) => (
              <Select id={p.id} value={form.rating} onChange={(e) => setForm({ ...form, rating: e.target.value })}>
                <option value="0">Chưa đánh giá</option>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {'★'.repeat(n)} ({n}/5)
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        <Field label="Ghi chú ngắn">
          {(p) => <TextArea id={p.id} rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />}
        </Field>
        <Field label="Đoạn trích" hint="Mỗi đoạn cách nhau một dòng trống. Khi tạo ghi chú từ tài liệu, các đoạn này được chép vào mục trích dẫn.">
          {(p) => <TextArea id={p.id} aria-describedby={p.describedBy} rows={4} value={form.highlights} onChange={(e) => setForm({ ...form, highlights: e.target.value })} />}
        </Field>
      </div>
    </Dialog>
  )
}
