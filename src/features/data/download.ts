import { nowIso, todayLocal } from '../../domain/factories'
import type { AppData, ID } from '../../domain/types'
import { backupFileName } from '../../storage/backup'
import { buildBackupJson } from '../../storage/assetsIo'
import type { RecordStore } from '../../storage/idbStore'

/** Tải một file văn bản về máy (không gửi đi đâu). */
export function downloadText(fileName: string, text: string, mime = 'application/json') {
  downloadBlob(fileName, new Blob([text], { type: `${mime};charset=utf-8` }))
}

/** Tải một Blob về máy (không gửi đi đâu). */
export function downloadBlob(fileName: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Xuất bản sao lưu dữ liệu WEBSITE kèm ảnh trong ghi chú (không phải gói skill để cài vào Claude). */
export async function exportBackup(data: AppData, store: RecordStore | null): Promise<{ fileName: string; images: number; missing: ID[] }> {
  const fileName = backupFileName(todayLocal())
  const { json, images, missing } = await buildBackupJson(data, store, nowIso())
  downloadText(fileName, json)
  return { fileName, images, missing }
}
