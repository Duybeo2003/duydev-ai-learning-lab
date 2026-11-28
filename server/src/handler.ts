/**
 * Máy chủ đồng bộ (Cloudflare Worker + D1) cho Duy Dev — AI Learning Lab, mốc M6.
 *
 * - Một người dùng, xác thực bằng "mã đồng bộ cá nhân" (secret SYNC_TOKEN của Worker), gửi qua `Authorization: Bearer`.
 * - Dữ liệu là các bản ghi mờ (server không đọc nội dung): (collection, id, updated_at, deleted, body).
 * - Đẩy (push): mỗi lần đẩy tăng `rev` một bậc và ghi các bản ghi mới hơn bản trên server (theo updated_at; cùng thời điểm
 *   thì nội dung lớn hơn theo thứ tự chuỗi thắng — máy khách dùng đúng quy tắc này), TẤT CẢ trong
 *   một giao dịch D1 (batch) → thứ tự rev đúng thứ tự ghi, không mất thay đổi khi hai máy đẩy cùng lúc.
 *   Bản ghi cũ hơn bản trên server không được ghi; server trả về bản mới hơn để máy kia áp dụng.
 * - Kéo (pull): các bản ghi có (rev, collection, id) lớn hơn mốc của máy, theo trang.
 * - Ảnh: chia mảnh ≤ 1,9 MB (D1 giới hạn mỗi dòng 2 MB).
 * Gói miễn phí: 10 ms CPU, 50 truy vấn D1 mỗi request → máy khách đẩy/kéo theo lô nhỏ.
 */

export interface D1Result<T = Record<string, unknown>> {
  results: T[]
  meta: { changes?: number }
}
export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>
  first<T = Record<string, unknown>>(): Promise<T | null>
  run(): Promise<D1Result>
}
export interface D1Like {
  prepare(sql: string): D1PreparedStatement
  batch(statements: D1PreparedStatement[]): Promise<D1Result[]>
}

export interface Env {
  DB: D1Like
  /** Mã đồng bộ cá nhân (wrangler secret put SYNC_TOKEN). Ít nhất 24 ký tự. */
  SYNC_TOKEN?: string
  /** Các origin được gọi từ trình duyệt, cách nhau dấu phẩy (vd. https://duybeo2003.github.io,http://localhost:4173). */
  ALLOWED_ORIGINS?: string
}

export const PROTOCOL_VERSION = 1
export const MAX_PUSH_ITEMS = 100
export const MAX_PUSH_BYTES = 1_500_000
export const MAX_BODY_CHARS = 1_900_000
export const MAX_PULL_ITEMS = 200
export const MAX_ASSET_BYTES = 6 * 1024 * 1024
export const CHUNK_BYTES = 1_900_000
/** Bộ đếm tham số SQL: tối đa 100 tham số mỗi câu → 20 bản ghi × 5 tham số. */
const ROWS_PER_INSERT = 20

/** Các loại bản ghi được nhận (khớp AppData của ứng dụng + bản ghi đặc biệt _order/_meta). */
export const COLLECTIONS = new Set(['topics', 'notes', 'skills', 'workflows', 'resources', 'sessions', 'cards', 'activity', '_order', '_meta'])
const ID = /^[A-Za-z0-9_.:-]{1,128}$/
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/
const IMAGE_TYPE = /^image\/(png|jpeg|webp|gif|bmp|avif)$/

export interface PushItem {
  c: string
  id: string
  u: string
  d: boolean
  b: string
}
export interface PulledItem extends PushItem {
  rev: number
}

class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('origin')
  if (!origin) return {}
  const allowed = (env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)
  if (!allowed.includes(origin)) return {}
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-headers': 'authorization, content-type',
    'access-control-allow-methods': 'GET, POST, PUT, OPTIONS',
    'access-control-max-age': '86400',
    vary: 'Origin',
  }
}

function json(data: unknown, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...headers } })
}

async function sha256(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
}

/** So sánh mã không lộ thời gian: so hai bản băm SHA-256 (độ dài cố định) theo từng byte. */
async function authorized(request: Request, env: Env): Promise<boolean> {
  const token = env.SYNC_TOKEN ?? ''
  if (token.length < 24) throw new HttpError(503, 'Máy chủ chưa đặt mã đồng bộ (SYNC_TOKEN, ít nhất 24 ký tự).')
  const header = request.headers.get('authorization') ?? ''
  const given = header.startsWith('Bearer ') ? header.slice(7) : ''
  const [a, b] = await Promise.all([sha256(given), sha256(token)])
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]
  return diff === 0
}

async function currentRev(db: D1Like): Promise<number> {
  const row = await db.prepare(`SELECT value FROM meta WHERE key = 'rev'`).first<{ value: number }>()
  return Number(row?.value ?? 0)
}

function validateItems(raw: unknown): PushItem[] {
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as { items?: unknown }).items)) throw new HttpError(400, 'Thiếu danh sách items.')
  const items = (raw as { items: unknown[] }).items
  if (items.length > MAX_PUSH_ITEMS) throw new HttpError(413, `Tối đa ${MAX_PUSH_ITEMS} bản ghi mỗi lần đẩy.`)
  const seen = new Set<string>()
  return items.map((it, i) => {
    const x = it as Partial<PushItem>
    if (typeof x.c !== 'string' || !COLLECTIONS.has(x.c)) throw new HttpError(400, `items[${i}].c không hợp lệ.`)
    if (typeof x.id !== 'string' || !ID.test(x.id)) throw new HttpError(400, `items[${i}].id không hợp lệ.`)
    if (typeof x.u !== 'string' || !ISO.test(x.u)) throw new HttpError(400, `items[${i}].u phải là thời điểm ISO (UTC).`)
    if (typeof x.d !== 'boolean') throw new HttpError(400, `items[${i}].d phải là true/false.`)
    if (typeof x.b !== 'string' || x.b.length > MAX_BODY_CHARS || (x.d && x.b !== '')) throw new HttpError(400, `items[${i}].b không hợp lệ.`)
    const key = `${x.c}\u0000${x.id}`
    if (seen.has(key)) throw new HttpError(400, `items[${i}] trùng bản ghi.`)
    seen.add(key)
    return { c: x.c, id: x.id, u: x.u, d: x.d, b: x.b }
  })
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

async function push(db: D1Like, items: PushItem[]): Promise<{ rev: number; applied: number; newer: PulledItem[] }> {
  if (items.length === 0) return { rev: await currentRev(db), applied: 0, newer: [] }
  const groups = chunk(items, ROWS_PER_INSERT)
  const statements: D1PreparedStatement[] = [db.prepare(`UPDATE meta SET value = value + 1 WHERE key = 'rev'`)]
  for (const group of groups) {
    const values = group.map(() => `(?, ?, ?, ?, ?, (SELECT value FROM meta WHERE key = 'rev'))`).join(', ')
    statements.push(
      db
        .prepare(
          `INSERT INTO records (collection, id, updated_at, deleted, body, rev) VALUES ${values}
           ON CONFLICT (collection, id) DO UPDATE SET updated_at = excluded.updated_at, deleted = excluded.deleted,
             body = excluded.body, rev = excluded.rev
           WHERE excluded.updated_at > records.updated_at
              OR (excluded.updated_at = records.updated_at AND excluded.body > records.body)`,
        )
        .bind(...group.flatMap((it) => [it.c, it.id, it.u, it.d ? 1 : 0, it.b])),
    )
  }
  statements.push(db.prepare(`SELECT value FROM meta WHERE key = 'rev'`))
  const results = await db.batch(statements)
  const rev = Number((results[results.length - 1].results[0] as { value: number } | undefined)?.value ?? 0)
  const applied = results.slice(1, -1).reduce((sum, r) => sum + Number(r.meta.changes ?? 0), 0)
  // Bản ghi không được ghi (server có bản mới hơn hoặc bằng): trả về để máy khách áp dụng bản trên server.
  const newer: PulledItem[] = []
  if (applied < items.length) {
    for (const group of groups) {
      const where = group.map(() => `(collection = ? AND id = ?)`).join(' OR ')
      const rows = await db
        .prepare(`SELECT collection, id, rev, updated_at, deleted, body FROM records WHERE rev <> ? AND (${where})`)
        .bind(rev, ...group.flatMap((it) => [it.c, it.id]))
        .all<{ collection: string; id: string; rev: number; updated_at: string; deleted: number; body: string }>()
      for (const r of rows.results) newer.push({ c: r.collection, id: r.id, rev: Number(r.rev), u: r.updated_at, d: Number(r.deleted) === 1, b: r.body })
    }
  }
  return { rev, applied, newer }
}

async function pull(db: D1Like, url: URL): Promise<{ rev: number; items: PulledItem[]; more: boolean }> {
  const since = Math.max(0, Number(url.searchParams.get('since') ?? 0) || 0)
  // Mốc: (since, afterC, afterId). afterC rỗng = đã có mọi bản ghi tới rev since; có afterC = đang đọc dở trang của rev since.
  const afterC = url.searchParams.get('afterC') ?? ''
  const afterId = url.searchParams.get('afterId') ?? ''
  const limit = Math.min(MAX_PULL_ITEMS, Math.max(1, Number(url.searchParams.get('limit') ?? MAX_PULL_ITEMS) || MAX_PULL_ITEMS))
  // Chụp rev TRƯỚC rồi chỉ đọc bản ghi có rev ≤ mốc đó: lần đẩy của máy khác chen vào giữa (rev lớn hơn) sẽ được đọc ở lần
  // kéo sau, không bị bỏ sót vì máy này đã lưu mốc mới. (Mỗi lần đẩy ghi rev và bản ghi trong cùng một giao dịch.)
  const snapshot = await currentRev(db)
  const rows = await db
    .prepare(
      `SELECT collection, id, rev, updated_at, deleted, body FROM records
       WHERE rev <= ?5 AND (rev > ?1 OR (?2 <> '' AND rev = ?1 AND (collection, id) > (?2, ?3)))
       ORDER BY rev, collection, id LIMIT ?4`,
    )
    .bind(since, afterC, afterId, limit + 1, snapshot)
    .all<{ collection: string; id: string; rev: number; updated_at: string; deleted: number; body: string }>()
  const more = rows.results.length > limit
  const items = rows.results
    .slice(0, limit)
    .map((r) => ({ c: r.collection, id: r.id, rev: Number(r.rev), u: r.updated_at, d: Number(r.deleted) === 1, b: r.body }))
  return { rev: snapshot, items, more }
}

function toBytes(value: unknown): Uint8Array {
  if (value instanceof Uint8Array) return value
  if (value instanceof ArrayBuffer) return new Uint8Array(value)
  if (Array.isArray(value)) return Uint8Array.from(value as number[])
  throw new HttpError(500, 'Dữ liệu ảnh trên máy chủ không đọc được.')
}

async function putAsset(db: D1Like, id: string, request: Request): Promise<void> {
  const type = (request.headers.get('content-type') ?? '').split(';')[0].trim()
  if (!IMAGE_TYPE.test(type)) throw new HttpError(415, 'Chỉ nhận ảnh PNG, JPEG, WebP, GIF, BMP, AVIF.')
  const bytes = new Uint8Array(await request.arrayBuffer())
  if (bytes.length === 0 || bytes.length > MAX_ASSET_BYTES) throw new HttpError(413, 'Ảnh rỗng hoặc lớn hơn 6 MB.')
  const parts: Uint8Array[] = []
  for (let i = 0; i < bytes.length; i += CHUNK_BYTES) parts.push(bytes.slice(i, i + CHUNK_BYTES))
  await db.batch([
    db.prepare(`DELETE FROM asset_chunks WHERE id = ?`).bind(id),
    ...parts.map((part, idx) => db.prepare(`INSERT INTO asset_chunks (id, idx, data) VALUES (?, ?, ?)`).bind(id, idx, part)),
    db
      .prepare(`INSERT OR REPLACE INTO assets (id, type, size, chunks, created_at) VALUES (?, ?, ?, ?, ?)`)
      .bind(id, type, bytes.length, parts.length, new Date().toISOString()),
  ])
}

async function getAsset(db: D1Like, id: string): Promise<{ type: string; bytes: Uint8Array } | null> {
  const asset = await db.prepare(`SELECT type, size, chunks FROM assets WHERE id = ?`).bind(id).first<{ type: string; size: number; chunks: number }>()
  if (!asset) return null
  const rows = await db.prepare(`SELECT data FROM asset_chunks WHERE id = ? ORDER BY idx`).bind(id).all<{ data: unknown }>()
  const parts = rows.results.map((r) => toBytes(r.data))
  const bytes = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let offset = 0
  for (const p of parts) {
    bytes.set(p, offset)
    offset += p.length
  }
  if (parts.length !== Number(asset.chunks) || bytes.length !== Number(asset.size)) throw new HttpError(500, 'Ảnh trên máy chủ bị thiếu mảnh.')
  return { type: asset.type, bytes }
}

export async function handle(request: Request, env: Env): Promise<Response> {
  const cors = corsHeaders(request, env)
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  const url = new URL(request.url)
  try {
    if (!(await authorized(request, env))) return json({ error: 'Mã đồng bộ không đúng.' }, 401, cors)
    const path = url.pathname.replace(/\/+$/, '')
    if (request.method === 'GET' && path === '/v1/status') {
      const count = await env.DB.prepare(`SELECT COUNT(*) AS n FROM records`).first<{ n: number }>()
      return json({ ok: true, version: PROTOCOL_VERSION, rev: await currentRev(env.DB), records: Number(count?.n ?? 0) }, 200, cors)
    }
    if (request.method === 'GET' && path === '/v1/pull') return json(await pull(env.DB, url), 200, cors)
    if (request.method === 'POST' && path === '/v1/push') {
      const length = Number(request.headers.get('content-length') ?? 0)
      if (length > MAX_PUSH_BYTES) throw new HttpError(413, 'Lô đẩy quá lớn.')
      const text = await request.text()
      if (text.length > MAX_PUSH_BYTES * 2) throw new HttpError(413, 'Lô đẩy quá lớn.')
      let body: unknown
      try {
        body = JSON.parse(text)
      } catch {
        throw new HttpError(400, 'Nội dung không phải JSON.')
      }
      return json(await push(env.DB, validateItems(body)), 200, cors)
    }
    if (request.method === 'GET' && path === '/v1/assets') {
      const ids = (url.searchParams.get('ids') ?? '').split(',').filter((id) => ID.test(id)).slice(0, 50)
      if (ids.length === 0) return json({ have: [] }, 200, cors)
      const rows = await env.DB.prepare(`SELECT id FROM assets WHERE id IN (${ids.map(() => '?').join(', ')})`).bind(...ids).all<{ id: string }>()
      return json({ have: rows.results.map((r) => r.id) }, 200, cors)
    }
    const asset = /^\/v1\/assets\/([A-Za-z0-9_-]{1,128})$/.exec(path)
    if (asset && request.method === 'PUT') {
      await putAsset(env.DB, asset[1], request)
      return new Response(null, { status: 204, headers: cors })
    }
    if (asset && request.method === 'GET') {
      const found = await getAsset(env.DB, asset[1])
      if (!found) return json({ error: 'Không có ảnh này.' }, 404, cors)
      return new Response(found.bytes.buffer.slice(found.bytes.byteOffset, found.bytes.byteOffset + found.bytes.byteLength) as ArrayBuffer, { status: 200, headers: { 'content-type': found.type, 'cache-control': 'private, max-age=0', ...cors } })
    }
    return json({ error: 'Không có đường dẫn này.' }, 404, cors)
  } catch (error) {
    if (error instanceof HttpError) return json({ error: error.message }, error.status, cors)
    return json({ error: 'Lỗi máy chủ.' }, 500, cors)
  }
}
