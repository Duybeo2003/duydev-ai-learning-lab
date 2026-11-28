import { useEffect, useRef, useState } from 'react'
import { stableStringify } from '../../domain/hash'
import { nowIso } from '../../domain/factories'
import { clearDraft, draftKey, loadDraft, saveDraft, type StoredDraft } from '../../storage/draft'
import { getSessionStorage } from '../../storage/localStore'
import { LEAVE_MESSAGE, registerLeaveGuard } from '../../router/hashRouter'

/**
 * Trạng thái chung của trình soạn (bài học, skill, workflow):
 * - bản chụp đối tượng lúc bắt đầu sửa (base) để phát hiện xung đột khi lưu;
 * - bản nháp tạm trong sessionStorage của tab (khôi phục sau khi tải lại trang);
 * - không bao giờ nạp lại bản đang soạn khi tab khác đổi dữ liệu — chỉ báo cho người dùng;
 * - hỏi trước khi rời trang nếu còn thay đổi chưa lưu.
 */
export function useEntityEditor<E, D>(options: { scope: string; entity: E | null; toDraft: (entity: E | null) => D }) {
  const session = getSessionStorage()
  const key = draftKey(options.scope)
  const [initial] = useState(() => options.toDraft(options.entity))
  const [draft, setDraft] = useState<D>(initial)
  const [savedSnapshot, setSavedSnapshot] = useState(() => stableStringify(initial))
  const [base, setBase] = useState<string | null>(() => (options.entity ? stableStringify(options.entity) : null))
  const [storedDraft, setStoredDraft] = useState<StoredDraft<D> | null>(() => {
    const stored = loadDraft<D>(session, key)
    return stored && stableStringify(stored.value) !== stableStringify(initial) ? stored : null
  })
  const [draftError, setDraftError] = useState<string | null>(null)
  const dirty = stableStringify(draft) !== savedSnapshot
  const draftRef = useRef(draft)
  draftRef.current = draft

  // Cờ đồng bộ để không hỏi "rời trang?" ngay sau khi lưu thành công (trước khi React vẽ lại).
  const dirtyRef = useRef(dirty)
  dirtyRef.current = dirty
  const leavingAfterSave = useRef(false)
  useEffect(
    () => registerLeaveGuard(() => (dirtyRef.current && !leavingAfterSave.current ? LEAVE_MESSAGE : null)),
    [],
  )

  // Khóa bản nháp đổi (ghi chú mới vừa được tạo → notes:<id>): xóa bản nháp ở khóa cũ để không bị khôi phục nhầm
  // thành một bản trùng; bản nháp hiện tại (nếu còn thay đổi) được effect bên dưới ghi sang khóa mới.
  const previousKey = useRef(key)
  useEffect(() => {
    if (previousKey.current === key) return
    clearDraft(session, previousKey.current)
    previousKey.current = key
  }, [key, session])

  // Lưu bản nháp tạm (trễ 400ms) khi có thay đổi; lỗi được báo, không bỏ qua.
  useEffect(() => {
    if (!dirty) return
    const timer = window.setTimeout(() => {
      const result = saveDraft(session, key, { savedAt: nowIso(), base, value: draft })
      setDraftError(result.ok ? null : result.message)
    }, 400)
    return () => window.clearTimeout(timer)
  }, [draft, dirty, base, key, session])

  const entitySnapshot = options.entity ? stableStringify(options.entity) : null
  return {
    draft,
    setDraft,
    dirty,
    base,
    setBase,
    draftError,
    storedDraft,
    externallyChanged: base !== null && entitySnapshot !== null && entitySnapshot !== base,
    externallyDeleted: base !== null && options.entity === null,
    /** Mục đang sửa vừa bị chuyển vào thùng rác ở tab khác (vẫn còn, khôi phục được). */
    externallyTrashed:
      base !== null && options.entity !== null && (options.entity as { deletedAt?: unknown }).deletedAt != null,
    restoreDraft() {
      if (!storedDraft) return
      setDraft(storedDraft.value)
      setBase(storedDraft.base)
      setStoredDraft(null)
    },
    /** Chỉ gọi sau khi người dùng xác nhận bỏ bản nháp. */
    discardStoredDraft() {
      clearDraft(session, key)
      setStoredDraft(null)
    },
    /** Nội dung đang soạn mới nhất (kể cả phần gõ trong lúc đang lưu). */
    getDraft(): D {
      return draftRef.current
    },
    /**
     * Gọi sau khi commit thành công và sắp rời trình soạn: xóa bản nháp tạm, không hỏi khi rời trang.
     * savedDraft = đúng nội dung đã lưu (mặc định: nội dung hiện tại).
     */
    markSaved(savedDraft?: D) {
      leavingAfterSave.current = true
      clearDraft(session, key)
      setSavedSnapshot(stableStringify(savedDraft ?? draftRef.current))
    },
    /**
     * Sau khi TỰ LƯU thành công: bản vừa lưu thành mốc xung đột mới; chữ gõ thêm trong lúc đang lưu vẫn tính là chưa lưu.
     * Bản nháp tạm chỉ xóa khi nội dung hiện tại đúng bằng bản vừa lưu.
     */
    markAutoSaved(entity: E, savedDraft: D) {
      setBase(stableStringify(entity))
      const snapshot = stableStringify(savedDraft)
      setSavedSnapshot(snapshot)
      if (stableStringify(draftRef.current) === snapshot) clearDraft(session, key)
    },
    /** Người dùng xác nhận bỏ thay đổi (nút Hủy). */
    discardChanges() {
      leavingAfterSave.current = true
      clearDraft(session, key)
    },
  }
}
