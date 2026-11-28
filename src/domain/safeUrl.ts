/**
 * Lọc URL cho nội dung người dùng (docs/mvp-plan.md mục 7b):
 * link chỉ http/https/mailto/#; ảnh ngoài không được tải tự động.
 */
const LINK_PROTOCOLS = new Set(['http:', 'https:', 'mailto:'])
const DATA_IMAGE = /^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/]+={0,2}$/i

/** Trả về href an toàn, hoặc null nếu phải hiện thành chữ. */
export function toSafeHref(raw: string): string | null {
  const url = raw.trim()
  if (!url) return null
  if (url.startsWith('#')) return url
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  return LINK_PROTOCOLS.has(parsed.protocol) ? parsed.href : null
}

export function isExternalHref(href: string): boolean {
  return /^https?:/i.test(href)
}

export type ImageSource =
  | { kind: 'data'; src: string }
  /** Ảnh trong kho của ứng dụng (M4): `asset:<id>`, hiển thị bằng URL blob: cục bộ. */
  | { kind: 'asset'; id: string }
  | { kind: 'external'; href: string }
  | { kind: 'blocked'; raw: string }

/** Ảnh data:image hợp lệ thì hiển thị; ảnh http(s) chỉ hiện link để người dùng tự mở. */
export function classifyImageSrc(raw: string): ImageSource {
  const src = raw.trim()
  if (DATA_IMAGE.test(src)) return { kind: 'data', src }
  const assetId = /^asset:([A-Za-z0-9_-]{1,128})$/.exec(src)?.[1]
  if (assetId) return { kind: 'asset', id: assetId }
  try {
    const parsed = new URL(src)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return { kind: 'external', href: parsed.href }
    }
  } catch {
    /* không phải URL tuyệt đối */
  }
  return { kind: 'blocked', raw: src }
}

/** urlTransform cho react-markdown — thay bộ lọc mặc định bằng bộ lọc chặt hơn. */
export function markdownUrlTransform(url: string, key: string): string {
  if (key === 'href') return toSafeHref(url) ?? ''
  if (key === 'src') {
    const image = classifyImageSrc(url)
    if (image.kind === 'data') return image.src
    if (image.kind === 'asset') return `asset:${image.id}`
    // Ảnh ngoài vẫn chuyển URL cho component để hiện link; component KHÔNG tạo thẻ <img> cho URL này.
    if (image.kind === 'external') return image.href
    return ''
  }
  return ''
}

/** Tách danh sách mỗi dòng một mục (nguồn tài liệu, link tham khảo). */
export function parseLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
}
