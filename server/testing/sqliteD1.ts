import { readFileSync } from 'node:fs'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import type { D1Like, D1PreparedStatement, D1Result } from '../src/handler.ts'

/**
 * D1 giả lập bằng SQLite của Node (D1 cũng là SQLite), chỉ dùng cho unit test và E2E — không dùng khi chạy thật.
 * Giữ đúng các điểm D1 có: batch() là một giao dịch chạy tuần tự (lỗi thì hủy cả loạt); BLOB đọc ra là mảng số.
 */
function toSql(value: unknown): SQLInputValue {
  if (value instanceof Uint8Array) return value
  if (value instanceof ArrayBuffer) return new Uint8Array(value)
  if (typeof value === 'boolean') return value ? 1 : 0
  return value as SQLInputValue
}

function normalizeRow(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(row)) out[key] = value instanceof Uint8Array ? Array.from(value) : value
  return out
}

export function createSqliteD1(): D1Like & { close(): void } {
  const db = new DatabaseSync(':memory:')
  db.exec(readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8'))

  const statement = (sql: string, params: unknown[] = []): D1PreparedStatement & { exec(): D1Result } => ({
    bind: (...values: unknown[]) => statement(sql, values),
    exec() {
      const stmt = db.prepare(sql)
      const args = params.map(toSql)
      if (/^\s*(SELECT|WITH)\b/i.test(sql) || /\bRETURNING\b/i.test(sql)) {
        return { results: (stmt.all(...args) as Record<string, unknown>[]).map(normalizeRow), meta: { changes: 0 } }
      }
      const info = stmt.run(...args)
      return { results: [], meta: { changes: Number(info.changes) } }
    },
    async all<T>() {
      return this.exec() as D1Result<T>
    },
    async first<T>() {
      return ((this.exec().results[0] as T | undefined) ?? null) as T | null
    },
    async run() {
      return this.exec()
    },
  })

  return {
    prepare: (sql: string) => statement(sql),
    async batch(statements: D1PreparedStatement[]) {
      db.exec('BEGIN')
      try {
        const results = statements.map((s) => (s as unknown as { exec(): D1Result }).exec())
        db.exec('COMMIT')
        return results
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
    close: () => db.close(),
  }
}
