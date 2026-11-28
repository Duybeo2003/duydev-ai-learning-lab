import { DomainError } from '../domain/errors'
import { contentHash, stableStringify } from '../domain/hash'
import type { ActivityEvent, AppData, ISODateTime } from '../domain/types'
import { MAX_ACTIVITY, REVIEW_DAYS_KEPT } from '../domain/types'
import { sanitizeRefs } from './backup'

/**
 * Đồng bộ giữa các máy (M6) — phần thuần, không mạng. Mỗi thực thể là một bản ghi (c, id, u, d, b):
 * c = loại, u = thời điểm sửa (updatedAt; hoạt động dùng `at`), d = đã xóa vĩnh viễn, b = JSON của thực thể.
 * Thêm hai bản ghi đặc biệt: thứ tự chủ đề (`_order/topics`) và số lần ôn theo ngày (`_meta/reviewsByDay`).
 *
 * Quy tắc (giống hợp nhất sao lưu): bản có updatedAt mới hơn thắng; CÙNG thời điểm thì nội dung (JSON) lớn hơn theo thứ tự
 * chuỗi thắng — máy chủ dùng đúng quy tắc này nên hai bên luôn ra cùng kết quả. Bản ghi xóa vĩnh viễn chỉ xóa bản cục bộ cũ
 * hơn nó.
 * Không đồng bộ: nội dung minh họa (mỗi máy tự có), mốc sao lưu, thiết lập của thiết bị.
 */
export interface SyncItem {
  c: string
  id: string
  u: ISODateTime
  d: boolean
  b: string
}

export const ENTITY_COLLECTIONS = ['topics', 'notes', 'skills', 'workflows', 'resources', 'sessions', 'cards', 'activity'] as const
type EntityCollection = (typeof ENTITY_COLLECTIONS)[number]
const ORDER_KEY = '_order/topics'
const REVIEWS_KEY = '_meta/reviewsByDay'

export const keyOf = (c: string, id: string) => `${c}/${id}`

type Entity = { id: string; updatedAt?: string; at?: string; isSample?: boolean }

function stampOf(c: EntityCollection, item: Entity): ISODateTime {
  return (c === 'activity' ? item.at : item.updatedAt) ?? '1970-01-01T00:00:00.000Z'
}

/** Mọi bản ghi cục bộ cần có trên máy chủ (không gồm nội dung minh họa). */
export function localItems(data: AppData, now: ISODateTime): SyncItem[] {
  const out: SyncItem[] = []
  for (const c of ENTITY_COLLECTIONS) {
    for (const item of data[c] as Entity[]) {
      if (item.isSample) continue
      out.push({ c, id: item.id, u: stampOf(c, item), d: false, b: stableStringify(item) })
    }
  }
  const order = data.topics.map((t) => t.id)
  if (order.length > 0) out.push({ c: '_order', id: 'topics', u: now, d: false, b: JSON.stringify(order) })
  const reviews = data.meta.reviewsByDay
  if (reviews && Object.keys(reviews).length > 0) out.push({ c: '_meta', id: 'reviewsByDay', u: now, d: false, b: stableStringify(reviews) })
  return out
}

/** Bản đồ "máy chủ đang có gì" do máy này ghi nhớ: khóa → hash nội dung. */
export type SyncedMap = Record<string, string>

export const bodyHash = (b: string) => contentHash(b)

/**
 * Cần đẩy gì: bản ghi khác với bản máy chủ đang có (theo hash), cộng bản ghi xóa vĩnh viễn cho mục đã từng đồng bộ mà
 * máy này không còn. Hoạt động chỉ thêm, không xóa (nhật ký hoạt động tự cắt bớt dòng cũ).
 */
export function planPush(data: AppData, synced: SyncedMap, now: ISODateTime): { items: SyncItem[]; deletions: SyncItem[] } {
  const items = localItems(data, now)
  const present = new Set(items.map((i) => keyOf(i.c, i.id)))
  const changed = items.filter((i) => synced[keyOf(i.c, i.id)] !== bodyHash(i.b))
  const sampleKeys = new Set(
    ENTITY_COLLECTIONS.flatMap((c) => (data[c] as Entity[]).filter((x) => x.isSample).map((x) => keyOf(c, x.id))),
  )
  const deletions: SyncItem[] = []
  for (const key of Object.keys(synced)) {
    if (present.has(key) || sampleKeys.has(key)) continue
    const slash = key.indexOf('/')
    const c = key.slice(0, slash)
    if (c === 'activity' || c.startsWith('_')) continue
    deletions.push({ c, id: key.slice(slash + 1), u: now, d: true, b: '' })
  }
  return { items: changed, deletions }
}

/** Số mục bị xóa "nhiều bất thường" (vd. sau "Xóa toàn bộ" hay nhập sao lưu cũ): phải hỏi trước khi xóa trên mọi máy. */
export function needsDeletionConfirm(deletions: number, syncedCount: number): boolean {
  return deletions > Math.max(10, Math.floor(syncedCount * 0.2))
}

function parse(item: SyncItem): Entity {
  try {
    const value = JSON.parse(item.b) as Entity
    if (!value || typeof value !== 'object' || value.id !== item.id) throw new Error('id không khớp')
    return value
  } catch (error) {
    throw new DomainError(`Dữ liệu đồng bộ của ${item.c}/${item.id} không đọc được (${error instanceof Error ? error.message : 'lỗi'}). Dữ liệu trên máy này chưa bị thay đổi.`)
  }
}

/**
 * Áp dụng bản ghi từ máy chủ lên dữ liệu MỚI NHẤT của máy này (chạy trong commit()).
 * replace = true: bỏ mọi dữ liệu học trên máy này rồi dựng lại từ máy chủ (máy mới kết nối, chọn "dùng dữ liệu trên máy chủ").
 */
export function applyRemote(
  latest: AppData,
  remote: SyncItem[],
  options: { replace?: boolean; now: ISODateTime; keepLocalOrder?: boolean },
): AppData {
  let data: AppData = latest
  if (options.replace) {
    // Bỏ dữ liệu học của máy này nhưng GIỮ nội dung minh họa (máy chủ không có nội dung minh họa).
    const meta = { ...latest.meta }
    delete meta.reviewsByDay
    data = {
      ...latest,
      meta,
      topics: [],
      notes: latest.notes.filter((n) => n.isSample),
      skills: latest.skills.filter((s) => s.isSample),
      workflows: latest.workflows.filter((w) => w.isSample),
      resources: latest.resources.filter((r) => r.isSample),
      sessions: [],
      cards: [],
      activity: [],
    }
  }
  const lists = Object.fromEntries(ENTITY_COLLECTIONS.map((c) => [c, [...(data[c] as Entity[])]])) as Record<EntityCollection, Entity[]>
  let order: string[] | null = null
  let reviews: Record<string, number> | null = null

  for (const item of remote) {
    const key = keyOf(item.c, item.id)
    if (key === ORDER_KEY) {
      if (!item.d) order = (JSON.parse(item.b) as unknown[]).filter((x): x is string => typeof x === 'string')
      continue
    }
    if (key === REVIEWS_KEY) {
      if (!item.d) reviews = JSON.parse(item.b) as Record<string, number>
      continue
    }
    if (!(ENTITY_COLLECTIONS as readonly string[]).includes(item.c)) continue
    const c = item.c as EntityCollection
    const list = lists[c]
    const index = list.findIndex((x) => x.id === item.id)
    const local = index >= 0 ? list[index] : null
    if (item.d) {
      // Xóa vĩnh viễn chỉ thắng bản cục bộ CŨ hơn nó (sửa sau khi máy kia xóa thì giữ lại; cùng thời điểm thì nội dung thắng).
      if (local && stampOf(c, local) < item.u) list.splice(index, 1)
      continue
    }
    const incoming = parse(item)
    if (incoming.isSample) continue
    if (!local) list.push(incoming)
    else if (remoteWins(stampOf(c, incoming), item.b, stampOf(c, local), local)) list[index] = incoming
  }

  if (order && !options.keepLocalOrder) {
    const rank = new Map(order.map((id, i) => [id, i]))
    const known = lists.topics.filter((t) => rank.has(t.id)).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!)
    const others = lists.topics.filter((t) => !rank.has(t.id))
    lists.topics = [...known, ...others]
  }
  lists.activity = (lists.activity as unknown as ActivityEvent[])
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
    .slice(0, MAX_ACTIVITY) as unknown as Entity[]

  data = { ...data, ...(lists as unknown as Partial<AppData>) }
  if (reviews) {
    const merged: Record<string, number> = { ...data.meta.reviewsByDay }
    for (const [day, n] of Object.entries(reviews)) if (typeof n === 'number') merged[day] = Math.max(merged[day] ?? 0, n)
    const days = Object.keys(merged).sort()
    for (const day of days.slice(0, Math.max(0, days.length - REVIEW_DAYS_KEPT))) delete merged[day]
    data = { ...data, meta: { ...data.meta, reviewsByDay: merged } }
  }
  // Hai máy cùng bấm "Bắt đầu học" khi chưa đồng bộ: chỉ giữ phiên mới nhất đang chạy; phiên kia dừng ở 0 phút
  // (không bịa số phút học).
  const running = data.sessions.filter((s) => s.endedAt === null).sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))
  if (running.length > 1) {
    const stop = new Set(running.slice(1).map((s) => s.id))
    data = { ...data, sessions: data.sessions.map((s) => (stop.has(s.id) ? { ...s, endedAt: s.startedAt, minutes: 0, updatedAt: options.now } : s)) }
  }
  // Gỡ liên kết hỏng (vd. chủ đề vừa bị xóa ở máy khác). Mục bị đổi thì cập nhật thời điểm sửa để thay đổi này lan sang các
  // máy khác (không thì máy chủ giữ bản cũ cùng thời điểm và hai bên lệch nhau mãi).
  const cleaned = sanitizeRefs(data).data
  const touch = <T extends { updatedAt: ISODateTime }>(before: T[], after: T[]) =>
    after.map((x, i) => (x !== before[i] ? { ...x, updatedAt: options.now } : x))
  return {
    ...cleaned,
    notes: touch(data.notes, cleaned.notes),
    skills: touch(data.skills, cleaned.skills),
    workflows: touch(data.workflows, cleaned.workflows),
    resources: touch(data.resources, cleaned.resources),
    sessions: touch(data.sessions, cleaned.sessions),
  }
}

/** Bản từ máy chủ thắng bản cục bộ? Mới hơn thắng; cùng thời điểm thì JSON lớn hơn theo thứ tự chuỗi thắng (như máy chủ). */
function remoteWins(remoteStamp: string, remoteBody: string, localStamp: string, local: Entity): boolean {
  if (remoteStamp !== localStamp) return remoteStamp > localStamp
  return remoteBody > stableStringify(local)
}

/** Thứ tự chủ đề trên máy này đã đổi mà chưa gửi lên máy chủ? (Khi đó không để thứ tự từ máy chủ ghi đè.) */
export function localOrderChanged(data: AppData, synced: SyncedMap): boolean {
  const key = keyOf('_order', 'topics')
  if (!(key in synced)) return false
  return synced[key] !== bodyHash(JSON.stringify(data.topics.map((t) => t.id)))
}
