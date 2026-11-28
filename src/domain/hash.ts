/**
 * Hash đồng bộ (không cần crypto.subtle / HTTPS) để nhận diện bản nội dung skill.
 * cyrb53 — public domain (bryc). Ghép 2 seed để giảm khả năng trùng.
 */
function cyrb53(str: string, seed: number): number {
  let h1 = 0xdeadbeef ^ seed
  let h2 = 0x41c6ce57 ^ seed
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507)
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507)
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return 4294967296 * (2097151 & h2) + (h1 >>> 0)
}

/** Chuẩn hóa xuống dòng và khoảng trắng cuối dòng: chỉ đổi định dạng thì không coi là đổi nội dung. */
export function normalizeInstructions(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+$/gm, '')
    .replace(/\s+$/, '')
}

export function contentHash(text: string): string {
  const normalized = normalizeInstructions(text)
  const a = cyrb53(normalized, 0).toString(16).padStart(14, '0')
  const b = cyrb53(normalized, 1).toString(16).padStart(14, '0')
  return `h${a}${b}`
}

function sortDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortDeep)
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const key of Object.keys(value).sort()) {
      const v = (value as Record<string, unknown>)[key]
      if (v !== undefined) out[key] = sortDeep(v)
    }
    return out
  }
  return value
}

/** JSON với khóa đã sắp xếp — dùng làm bản chụp đối tượng để so sánh xung đột giữa các tab. */
export function stableStringify(value: unknown): string {
  return JSON.stringify(sortDeep(value))
}
