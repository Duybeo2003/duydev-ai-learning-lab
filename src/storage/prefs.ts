import { getLocalStorage, readRaw, writeRaw } from './localStore'

/**
 * Tùy chọn giao diện của RIÊNG thiết bị này (không nằm trong dữ liệu học tập, không vào bản sao lưu).
 * Lưu ở localStorage; lỗi ghi chỉ làm mất tùy chọn, không ảnh hưởng dữ liệu.
 */
export type ThemePref = 'system' | 'light' | 'dark'
export const THEME_KEY = 'duydev-ai-lab:theme'

export function readThemePref(): ThemePref {
  const storage = getLocalStorage()
  if (!storage) return 'system'
  const read = readRaw(storage, THEME_KEY)
  const value = read.ok ? read.value : null
  return value === 'light' || value === 'dark' ? value : 'system'
}

export function writeThemePref(pref: ThemePref): boolean {
  const storage = getLocalStorage()
  if (!storage) return false
  return writeRaw(storage, THEME_KEY, pref).ok
}

export function systemPrefersDark(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches
}

/** Đặt lớp .dark trên <html> theo tùy chọn. */
export function applyTheme(pref: ThemePref): void {
  if (typeof document === 'undefined') return
  const dark = pref === 'dark' || (pref === 'system' && systemPrefersDark())
  document.documentElement.classList.toggle('dark', dark)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0f1719' : '#f5f8f7')
}

/** Tự lưu ghi chú khi ngừng gõ (mặc định bật). Tắt thì chỉ lưu khi bấm "Lưu" hoặc Ctrl+S. */
export const AUTOSAVE_KEY = 'duydev-ai-lab:autosave'

export function readAutosavePref(): boolean {
  const storage = getLocalStorage()
  if (!storage) return true
  const read = readRaw(storage, AUTOSAVE_KEY)
  return !(read.ok && read.value === 'off')
}

export function writeAutosavePref(on: boolean): boolean {
  const storage = getLocalStorage()
  if (!storage) return false
  return writeRaw(storage, AUTOSAVE_KEY, on ? 'on' : 'off').ok
}
