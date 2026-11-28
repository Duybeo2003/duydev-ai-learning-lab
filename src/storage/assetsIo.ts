import { referencedAssetIds } from '../domain/library'
import type { AppData, ID, ISODateTime, Note } from '../domain/types'
import { createBackupFile } from './backup'
import type { RecordStore, StoredAsset } from './idbStore'

/** Ảnh trong file sao lưu: data URL base64 của một trong các định dạng ảnh được nhận. */
export const IMAGE_DATA_URL = /^data:(image\/(?:png|jpeg|webp|gif|bmp|avif));base64,([A-Za-z0-9+/]+={0,2})$/

export const ASSET_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/bmp': 'bmp',
  'image/avif': 'avif',
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  return `data:${blob.type};base64,${btoa(binary)}`
}

/** data URL trong file sao lưu → bản ghi ảnh; null nếu không phải ảnh hợp lệ. */
export function dataUrlToAsset(id: ID, dataUrl: string, createdAt: ISODateTime): StoredAsset | null {
  const match = IMAGE_DATA_URL.exec(dataUrl)
  if (!match || !/^[A-Za-z0-9_-]{1,128}$/.test(id)) return null
  let binary: string
  try {
    binary = atob(match[2])
  } catch {
    return null
  }
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  const blob = new Blob([bytes], { type: match[1] })
  return { id, type: match[1], size: blob.size, width: 0, height: 0, createdAt, blob }
}

/** Ảnh mà các ghi chú (kể cả trong thùng rác) đang dùng, đọc từ kho. missing = được nhắc tới nhưng không còn trong kho. */
export async function readNoteAssets(store: RecordStore | null, notes: Note[]): Promise<{ records: StoredAsset[]; missing: ID[] }> {
  const ids = referencedAssetIds(notes)
  if (!store || ids.length === 0) return { records: [], missing: store ? [] : ids }
  const found = await store.readAssets(ids)
  const records: StoredAsset[] = []
  const missing: ID[] = []
  found.forEach((asset, i) => (asset ? records.push(asset) : missing.push(ids[i])))
  return { records, missing }
}

/** Nội dung file sao lưu (JSON) kèm ảnh đang được ghi chú dùng. */
export async function buildBackupJson(data: AppData, store: RecordStore | null, now: ISODateTime): Promise<{ json: string; images: number; missing: ID[] }> {
  const { records, missing } = await readNoteAssets(store, data.notes)
  const assets: Record<ID, string> = {}
  for (const record of records) assets[record.id] = await blobToDataUrl(record.blob)
  return { json: JSON.stringify(createBackupFile(data, now, assets), null, 2), images: records.length, missing }
}

/** Ảnh trong file sao lưu → bản ghi để ghi vào kho; id hoặc dữ liệu không hợp lệ thì bỏ và báo lại. */
export function assetsFromBackup(map: Record<ID, string>, now: ISODateTime): { assets: StoredAsset[]; invalid: ID[] } {
  const assets: StoredAsset[] = []
  const invalid: ID[] = []
  for (const [id, url] of Object.entries(map)) {
    const asset = dataUrlToAsset(id, url, now)
    if (asset) assets.push(asset)
    else invalid.push(id)
  }
  return { assets, invalid }
}
