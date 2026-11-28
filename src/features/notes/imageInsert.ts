import { newId, nowIso } from '../../domain/factories'
import type { StoredAsset } from '../../storage/idbStore'

/** Cạnh dài tối đa sau khi nén (kế hoạch M4). */
export const MAX_IMAGE_SIDE = 1600
/** Giới hạn file đầu vào và ảnh sau khi nén. */
export const MAX_INPUT_BYTES = 25 * 1024 * 1024
export const MAX_ASSET_BYTES = 5 * 1024 * 1024
const ACCEPTED = /^image\/(png|jpeg|webp|gif|bmp|avif)$/

/** Chữ mô tả ảnh từ tên file (bỏ đuôi và ký tự làm hỏng cú pháp Markdown). */
export function altFromFileName(name: string): string {
  const base = name.replace(/\.[a-z0-9]{1,5}$/i, '').replace(/[[\]()\n\r]/g, ' ').replace(/\s+/g, ' ').trim()
  return base.slice(0, 120) || 'ảnh'
}

export class ImageInsertError extends Error {}

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

/**
 * Nén một ảnh trên máy (không gửi đi đâu): thu nhỏ để cạnh dài ≤ 1600px, mã hóa WebP (trình duyệt không hỗ trợ
 * WebP thì PNG). Ảnh gốc đã nhỏ hơn bản nén và không cần thu nhỏ thì giữ nguyên ảnh gốc.
 */
export async function compressImage(file: File): Promise<Omit<StoredAsset, 'id' | 'createdAt'>> {
  if (!ACCEPTED.test(file.type)) throw new ImageInsertError(`"${file.name}" không phải ảnh PNG, JPEG, WebP, GIF, BMP hoặc AVIF.`)
  if (file.size > MAX_INPUT_BYTES) throw new ImageInsertError(`"${file.name}" lớn hơn 25 MB.`)
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new ImageInsertError(`Không đọc được ảnh "${file.name}".`)
  }
  // GIF (thường là ảnh động): vẽ lại sẽ chỉ còn khung đầu, nên giữ nguyên file nếu không quá 5 MB.
  if (file.type === 'image/gif' && file.size <= MAX_ASSET_BYTES) {
    const dims = { width: bitmap.width, height: bitmap.height }
    bitmap.close()
    return { type: file.type, size: file.size, ...dims, blob: file }
  }
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new ImageInsertError('Trình duyệt không cho vẽ ảnh để nén.')
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  let blob = await toBlob(canvas, 'image/webp', 0.85)
  if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/png')
  if (!blob) throw new ImageInsertError(`Không nén được ảnh "${file.name}".`)
  // Ảnh nhỏ sẵn: giữ bản gốc nếu không cần thu nhỏ và bản gốc không lớn hơn bản nén.
  if (scale === 1 && file.size <= blob.size) blob = file
  if (blob.size > MAX_ASSET_BYTES) throw new ImageInsertError(`Ảnh "${file.name}" sau khi nén vẫn lớn hơn 5 MB.`)
  return { type: blob.type, size: blob.size, width, height, blob }
}

/** Nén các ảnh thành bản ghi sẵn sàng lưu vào kho. Lỗi của từng ảnh được gom lại, không dừng ảnh khác. */
export async function prepareImages(files: File[]): Promise<{ assets: Array<StoredAsset & { alt: string }>; errors: string[] }> {
  const assets: Array<StoredAsset & { alt: string }> = []
  const errors: string[] = []
  for (const file of files) {
    try {
      const compressed = await compressImage(file)
      assets.push({ ...compressed, id: newId(), createdAt: nowIso(), alt: altFromFileName(file.name) })
    } catch (error) {
      errors.push(error instanceof ImageInsertError ? error.message : `Không chèn được "${file.name}".`)
    }
  }
  return { assets, errors }
}
