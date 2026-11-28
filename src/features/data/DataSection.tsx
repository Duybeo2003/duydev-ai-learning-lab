import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Download, PlugZap, Upload } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Alert, SectionHeader } from '../../components/ui/Layout'
import { useDialogs } from '../../components/ui/Dialog'
import { useToast } from '../../components/ui/Toast'
import { formatBytes, formatDateTime } from '../../domain/format'
import { sampleCounts } from '../../domain/stats'
import type { CollectionName } from '../../domain/types'
import { HARD_IMPORT_BYTES, MAX_IMPORT_BYTES, MAX_IMPORT_LABEL, countData, mergeData, parseImportText, type ImportParse } from '../../storage/backup'
import { commitAssets, commitDeleteAssets, describeFailure } from '../../storage/commit'
import { ASSET_EXT, assetsFromBackup, readNoteAssets } from '../../storage/assetsIo'
import { referencedAssetIds, rewriteAssetLinks } from '../../domain/library'
import { getLocalStorage, listBackupKeys } from '../../storage/localStore'
import { applyTheme, readAutosavePref, readThemePref, writeAutosavePref, writeThemePref, type ThemePref } from '../../storage/prefs'
import { AI_STATUS } from '../../ai/aiClient'
import { nowIso, todayLocal } from '../../domain/factories'
import { actions } from '../../state/actions'
import { useAppData } from '../../state/AppDataProvider'
import { PageSection } from '../../components/layout/Page'
import { downloadBlob, downloadText } from './download'
import { useBackupExport } from './useBackupExport'
import { AutoBackupPanel } from './AutoBackupPanel'
import { SyncPanel } from './SyncPanel'
import { notesToFiles } from '../../domain/exportMd'
import { alive } from '../../domain/trash'


const COLLECTION_LABEL: Record<CollectionName, string> = {
  topics: 'chủ đề',
  notes: 'ghi chú',
  skills: 'skill',
  workflows: 'workflow',
  resources: 'tài liệu',
  sessions: 'phiên học',
  cards: 'thẻ ôn tập',
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-white p-5">
      <h3 className="font-semibold">{title}</h3>
      <div className="mt-3 space-y-3 text-[0.95rem]">{children}</div>
    </section>
  )
}

export function DataSection() {
  const { data, run, writable, env } = useAppData()
  const dialogs = useDialogs()
  const toast = useToast()
  const [parsed, setParsed] = useState<ImportParse | null>(null)
  const [fileName, setFileName] = useState('')
  const [mode, setMode] = useState<'merge' | 'replace'>('merge')
  const [notice, setNotice] = useState<string | null>(null)
  const storage = getLocalStorage()
  const counts = countData(data)
  const samples = sampleCounts(data)
  const backups = storage ? listBackupKeys(storage) : []
  const legacyOriginal = storage?.getItem('duydev-ai-lab:data') ?? null
  const [estimate, setEstimate] = useState<{ usage: number; quota: number } | null>(null)
  const [theme, setTheme] = useState<ThemePref>(() => readThemePref())
  const [autosave, setAutosave] = useState(() => readAutosavePref())

  useEffect(() => {
    let cancelled = false
    void navigator.storage?.estimate?.().then((e) => {
      if (!cancelled && typeof e.usage === 'number' && typeof e.quota === 'number') setEstimate({ usage: e.usage, quota: e.quota })
    })
    return () => {
      cancelled = true
    }
  }, [data.meta.revision])

  function chooseAutosave(on: boolean) {
    setAutosave(on)
    if (writeAutosavePref(on)) toast.success(on ? 'Đã bật tự lưu ghi chú.' : 'Đã tắt tự lưu: ghi chú chỉ lưu khi bấm "Lưu" hoặc Ctrl+S.')
    else toast.error('Không lưu được lựa chọn này cho lần mở sau (trình duyệt chặn localStorage).')
  }

  function chooseTheme(next: ThemePref) {
    setTheme(next)
    applyTheme(next)
    if (!writeThemePref(next)) toast.error('Không lưu được lựa chọn giao diện cho lần mở sau (trình duyệt chặn localStorage).')
  }

  /** Toàn bộ ghi chú (không gồm thùng rác) → file .zip gồm các file .md, chia thư mục theo chủ đề. Nén ngay trong trình duyệt. */
  async function exportNotesZip() {
    const { strToU8, zipSync } = await import('fflate')
    // Ảnh trong ghi chú nằm ở thư mục assets/; link asset:<id> trong .md đổi thành đường dẫn tương đối.
    const { records } = await readNoteAssets(env.store, alive(data.notes))
    const paths = new Map(records.map((r) => [r.id, `assets/${r.id}.${ASSET_EXT[r.type] ?? 'bin'}`]))
    const files = notesToFiles(data.notes, data.topics, (body) => rewriteAssetLinks(body, (id) => (paths.has(id) ? `../${paths.get(id)}` : null)))
    const entries: Record<string, Uint8Array> = Object.fromEntries(Object.entries(files).map(([path, text]) => [path, strToU8(text)]))
    for (const record of records) entries[paths.get(record.id)!] = new Uint8Array(await record.blob.arrayBuffer())
    const zipped = zipSync(entries, { level: 6 })
    const name = `duydev-ai-lab-ghi-chu-${todayLocal()}.zip`
    downloadBlob(name, new Blob([zipped], { type: 'application/zip' }))
    toast.success(`Đã tạo ${name} (${Object.keys(files).length} ghi chú${records.length ? `, ${records.length} ảnh` : ''}).`)
  }

  const exportAndRecord = useBackupExport()

  const mergePreview = useMemo(() => (parsed?.ok && mode === 'merge' ? mergeData(data, parsed.data) : null), [parsed, mode, data])

  async function onFile(file: File | undefined) {
    setNotice(null)
    if (!file) return
    setFileName(file.name)
    let maxBytes = MAX_IMPORT_BYTES
    if (file.size > MAX_IMPORT_BYTES) {
      // Bản sao lưu nhiều ảnh có thể lớn hơn giới hạn thường: hỏi trước khi đọc (cần nhiều bộ nhớ).
      const ok =
        file.size <= HARD_IMPORT_BYTES &&
        (await dialogs.confirm({
          title: 'File sao lưu lớn',
          body: (
            <p>
              File {formatBytes(file.size)} lớn hơn {MAX_IMPORT_LABEL}. Đọc file lớn cần nhiều bộ nhớ và có thể mất một lúc. Chỉ tiếp tục nếu đây là file sao
              lưu do ứng dụng này tạo (ví dụ kèm nhiều ảnh).
            </p>
          ),
          confirmLabel: 'Vẫn đọc file',
        }))
      if (!ok) {
        setParsed({ ok: false, errors: [`File lớn hơn ${file.size > HARD_IMPORT_BYTES ? '1 GB' : MAX_IMPORT_LABEL}.`] })
        return
      }
      maxBytes = HARD_IMPORT_BYTES
    }
    setParsed(parseImportText(await file.text(), nowIso(), maxBytes))
  }

  async function confirmImport() {
    if (!parsed?.ok) return
    const expected = data.meta.revision
    const summary =
      mode === 'merge' && mergePreview
        ? (Object.keys(mergePreview.counts) as CollectionName[])
            .map((c) => `${COLLECTION_LABEL[c]}: thêm ${mergePreview.counts[c].added}, cập nhật ${mergePreview.counts[c].updated}`)
            .join('; ')
        : `thay bằng ${parsed.counts.topics} chủ đề, ${parsed.counts.notes} ghi chú, ${parsed.counts.resources} tài liệu, ${parsed.counts.skills} skill, ${parsed.counts.workflows} workflow`
    for (;;) {
      const choice = await dialogs.choose({
        title: mode === 'merge' ? 'Hợp nhất dữ liệu từ file?' : 'Thay thế toàn bộ dữ liệu?',
        body:
          mode === 'merge' ? (
            <>
              <p>Sẽ hợp nhất theo ID: {summary}.</p>
              <p>Mục có ở cả hai bên sẽ bị ghi đè nếu bản trong file mới hơn. Hợp nhất không xóa mục nào, nên mục đã xóa ở máy này sẽ xuất hiện lại nếu file còn chứa.</p>
            </>
          ) : (
            <>
              <p>
                Toàn bộ dữ liệu hiện tại ({counts.topics} chủ đề, {counts.notes} ghi chú, {counts.resources} tài liệu, {counts.skills} skill, {counts.workflows}{' '}
                workflow) sẽ bị thay bằng dữ liệu trong file.
              </p>
              <p>Nên xuất bản sao lưu hiện tại trước khi thay thế.</p>
            </>
          ),
        options: [
          { value: 'cancel', label: 'Hủy', variant: 'ghost' },
          { value: 'export', label: 'Xuất sao lưu hiện tại trước' },
          { value: 'go', label: mode === 'merge' ? 'Hợp nhất' : 'Thay thế dữ liệu', variant: mode === 'merge' ? 'primary' : 'danger' },
        ],
      })
      if (choice === 'export') {
        await exportAndRecord()
        continue
      }
      if (choice !== 'go') return
      break
    }
    // Ảnh ghi vào kho TRƯỚC dữ liệu: ghi chú không bao giờ trỏ tới ảnh chưa có. Lỗi thì dừng, dữ liệu chưa đổi.
    const images = assetsFromBackup(parsed.assets, nowIso())
    if (images.assets.length > 0) {
      const written = await commitAssets(env, images.assets)
      if (!written.ok) {
        toast.error(`Chưa nhập được ảnh trong file, dữ liệu chưa thay đổi: ${describeFailure(written.failure)}`)
        return
      }
    }
    if (images.invalid.length > 0) toast.error(`Bỏ qua ${images.invalid.length} ảnh không hợp lệ trong file.`)
    const action = mode === 'merge' ? actions.mergeData(parsed.data, summary) : actions.replaceData(parsed.data, summary)
    const result = await run(action, { type: 'revision', expected })
    if (result.ok) {
      toast.success(mode === 'merge' ? 'Đã hợp nhất dữ liệu.' : 'Đã thay thế dữ liệu.')
      setParsed(null)
      setFileName('')
      return
    }
    if (result.failure.kind === 'revision_changed') {
      setNotice('Dữ liệu vừa thay đổi ở tab khác trong lúc bạn xem trước. Bản xem trước đã được tính lại; hãy kiểm tra và xác nhận lại.')
    } else {
      toast.error(describeFailure(result.failure))
    }
  }

  /** Xóa ảnh không còn ghi chú nào (kể cả trong thùng rác) nhắc tới. */
  async function cleanImages() {
    const ok = await dialogs.confirm({
      title: 'Dọn ảnh không còn dùng?',
      body: (
        <>
          <p>Ảnh không còn ghi chú nào (kể cả trong thùng rác) nhắc tới sẽ bị xóa khỏi trình duyệt này.</p>
          <p>Ảnh vừa chèn vào một ghi chú CHƯA lưu (ở tab khác) cũng bị xóa: hãy lưu các ghi chú đang soạn trước.</p>
        </>
      ),
      confirmLabel: 'Dọn ảnh',
      tone: 'danger',
    })
    if (!ok) return
    const result = await commitDeleteAssets(env, (latest, ids) => {
      const used = new Set(referencedAssetIds(latest.notes))
      return ids.filter((id) => !used.has(id))
    })
    if (result.ok) toast.success(result.deleted > 0 ? `Đã xóa ${result.deleted} ảnh không còn dùng.` : 'Không có ảnh nào thừa.')
    else toast.error(describeFailure(result.failure))
  }

  async function removeSamples() {
    const ok = await dialogs.confirm({
      title: 'Xóa nội dung minh họa?',
      body: (
        <p>
          Sẽ xóa vĩnh viễn {samples.notes} ghi chú, {samples.resources} tài liệu, {samples.skills} skill và {samples.workflows} workflow có nhãn "Ví dụ minh
          họa". Liên kết từ dữ liệu thật tới chúng sẽ được gỡ.
        </p>
      ),
      confirmLabel: 'Xóa nội dung minh họa',
      tone: 'danger',
    })
    if (!ok) return
    const result = await run(actions.removeSamples())
    if (result.ok) toast.success('Đã xóa nội dung minh họa.')
    else toast.error(describeFailure(result.failure))
  }

  async function clearAll() {
    const expected = data.meta.revision
    const ok = await dialogs.confirm({
      title: 'Xóa toàn bộ dữ liệu?',
      body: (
        <>
          <p>
            Sẽ xóa {counts.topics} chủ đề, {counts.notes} ghi chú, {counts.resources} tài liệu, {counts.skills} skill, {counts.workflows} workflow, phiên học và
            nhật ký hoạt động và mọi ảnh trong ghi chú trong trình duyệt này (kể cả mục trong thùng rác).
          </p>
          <p>Hãy xuất bản sao lưu trước nếu bạn có thể cần lại dữ liệu. Thao tác này không hoàn tác được.</p>
        </>
      ),
      confirmLabel: 'Xóa toàn bộ',
      tone: 'danger',
    })
    if (!ok) return
    const result = await run(actions.clearAll(), { type: 'revision', expected })
    if (result.ok) {
      // Ảnh nằm ở store riêng: xóa luôn (dưới khóa ghi) để không còn ảnh riêng tư và giải phóng dung lượng.
      const images = await commitDeleteAssets(env, (_latest, ids) => ids)
      if (images.ok) toast.success('Đã xóa toàn bộ dữ liệu.')
      else toast.error(`Đã xóa dữ liệu nhưng chưa xóa được ảnh: ${describeFailure(images.failure)}`)
    }
    else if (result.failure.kind === 'revision_changed') toast.error('Dữ liệu vừa thay đổi ở tab khác nên chưa xóa. Hãy xem lại rồi thử lại.')
    else toast.error(describeFailure(result.failure))
  }

  return (
    <PageSection id="data">
      <SectionHeader
        id="data-title"
        title="Dữ liệu và cài đặt"
        description="Dữ liệu chỉ nằm trong trình duyệt này. Xuất bản sao lưu để giữ an toàn hoặc chuyển sang máy khác."
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Dữ liệu nằm ở đâu">
          <p>
            Lưu trong IndexedDB của trình duyệt này, trên máy này. Chưa đồng bộ giữa các thiết bị hay trình duyệt khác; xóa dữ liệu duyệt web sẽ làm mất dữ
            liệu.
          </p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted">Đang lưu</dt>
            <dd data-testid="data-counts">
              {counts.topics} chủ đề, {counts.notes} ghi chú, {counts.resources} tài liệu, {counts.skills} skill, {counts.workflows} workflow
            </dd>
            <dt className="text-muted">Dung lượng</dt>
            <dd>{estimate ? `${formatBytes(estimate.usage)} đã dùng, trình duyệt cho phép tới khoảng ${formatBytes(estimate.quota)}` : 'Trình duyệt không cho biết'}</dd>
            <dt className="text-muted">Sao lưu lần cuối</dt>
            <dd data-testid="last-backup">{data.meta.lastBackupAt ? formatDateTime(data.meta.lastBackupAt) : 'Chưa sao lưu lần nào'}</dd>
            <dt className="text-muted">Lưu lần cuối</dt>
            <dd>
              {formatDateTime(data.meta.savedAt)} (bản ghi số {data.meta.revision})
            </dd>
            <dt className="text-muted">Chế độ</dt>
            <dd>{writable ? 'Ghi được (có khóa ghi giữa các tab)' : 'Chỉ đọc'}</dd>
          </dl>
        </Panel>

        <SyncPanel />

        <AutoBackupPanel />

        <Panel title="Sao lưu và khôi phục">
          <p className="text-sm text-muted">Đây là bản sao lưu dữ liệu website, không phải gói skill để cài vào Claude.</p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              icon={<Download size={16} aria-hidden />}
              onClick={() => void exportAndRecord()}
            >
              Xuất bản sao lưu (JSON)
            </Button>
            <Button icon={<Download size={16} aria-hidden />} disabled={alive(data.notes).length === 0} onClick={() => void exportNotesZip()}>
              Xuất ghi chú (.zip Markdown)
            </Button>
            <label className={`inline-flex cursor-pointer items-center gap-2 rounded-md border border-line bg-white px-4 py-2 text-[0.95rem] font-medium hover:border-accent hover:text-accent-strong ${!writable ? 'pointer-events-none opacity-50' : ''}`}>
              <Upload size={16} aria-hidden />
              Chọn file để nhập
              <input
                type="file"
                accept="application/json,.json"
                className="sr-only"
                data-testid="import-file"
                disabled={!writable}
                onChange={(e) => {
                  void onFile(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
            </label>
          </div>
          {notice ? <Alert tone="warning">{notice}</Alert> : null}
          {parsed && !parsed.ok ? (
            <Alert tone="error" title={`Không nhập được ${fileName}`}>
              <ul className="list-disc pl-5" data-testid="import-errors">
                {parsed.errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </Alert>
          ) : null}
          {parsed?.ok ? (
            <div className="space-y-3 rounded-md border border-line p-3" data-testid="import-preview">
              <p className="text-sm">
                File <strong className="break-anywhere">{fileName}</strong>
                {parsed.exportedAt ? `, xuất lúc ${formatDateTime(parsed.exportedAt)}` : ''}
                {parsed.fromVersion !== 3 ? `, định dạng phiên bản ${parsed.fromVersion} (đã chuyển đổi)` : ''}: {parsed.counts.topics} chủ đề, {parsed.counts.notes} ghi chú,{' '}
                {parsed.counts.resources} tài liệu, {parsed.counts.skills} skill, {parsed.counts.workflows} workflow
                {Object.keys(parsed.assets).length > 0 ? `, ${Object.keys(parsed.assets).length} ảnh` : ''}.
              </p>
              {parsed.sanitized.removedSkillLinks + parsed.sanitized.clearedTopicRefs > 0 ? (
                <p className="text-sm text-amber-800">
                  Đã gỡ {parsed.sanitized.removedSkillLinks} liên kết skill và {parsed.sanitized.clearedTopicRefs} liên kết chủ đề trỏ tới mục không có trong file.
                </p>
              ) : null}
              <fieldset className="space-y-1.5">
                <legend className="text-sm font-medium">Cách nhập</legend>
                <label className="flex items-start gap-2 text-sm">
                  <input type="radio" name="import-mode" checked={mode === 'merge'} onChange={() => setMode('merge')} className="mt-1 accent-[var(--color-accent)]" />
                  <span>Hợp nhất: giữ dữ liệu hiện tại, thêm mục mới và cập nhật mục có bản mới hơn trong file.</span>
                </label>
                <label className="flex items-start gap-2 text-sm">
                  <input type="radio" name="import-mode" checked={mode === 'replace'} onChange={() => setMode('replace')} className="mt-1 accent-[var(--color-accent)]" />
                  <span>Thay thế: xóa toàn bộ dữ liệu hiện tại và dùng dữ liệu trong file.</span>
                </label>
              </fieldset>
              {mergePreview ? (
                <ul className="text-sm text-muted" data-testid="merge-preview">
                  {(Object.keys(mergePreview.counts) as CollectionName[]).map((c) => (
                    <li key={c}>
                      {COLLECTION_LABEL[c]}: thêm {mergePreview.counts[c].added}, cập nhật {mergePreview.counts[c].updated}, giữ nguyên {mergePreview.counts[c].unchanged}
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className="flex gap-2">
                <Button variant={mode === 'merge' ? 'primary' : 'danger'} onClick={confirmImport}>
                  {mode === 'merge' ? 'Hợp nhất dữ liệu' : 'Thay thế dữ liệu'}
                </Button>
                <Button variant="ghost" onClick={() => setParsed(null)}>
                  Bỏ chọn file
                </Button>
              </div>
            </div>
          ) : null}
        </Panel>

        <Panel title="Giao diện và soạn thảo">
          <fieldset className="space-y-1.5" data-testid="theme-setting">
            <legend className="text-sm text-muted">Màu nền của ứng dụng trên thiết bị này</legend>
            {(
              [
                ['system', 'Theo hệ điều hành'],
                ['light', 'Sáng'],
                ['dark', 'Tối'],
              ] as Array<[ThemePref, string]>
            ).map(([value, label]) => (
              <label key={value} className="flex items-center gap-2 text-sm">
                <input type="radio" name="theme" checked={theme === value} onChange={() => chooseTheme(value)} className="accent-[var(--color-accent)]" />
                {label}
              </label>
            ))}
          </fieldset>
          <label className="flex items-start gap-2 text-sm" data-testid="autosave-setting">
            <input type="checkbox" checked={autosave} onChange={(e) => chooseAutosave(e.target.checked)} className="mt-1 accent-[var(--color-accent)]" />
            <span>
              Tự lưu ghi chú khi ngừng gõ khoảng 1,5 giây (trên thiết bị này). Tắt thì ghi chú chỉ lưu khi bạn bấm "Lưu ghi chú" hoặc Ctrl+S.
            </span>
          </label>
        </Panel>

        <Panel title="Kết nối AI">
          <p className="flex items-center gap-2 font-medium">
            <PlugZap size={16} aria-hidden />
            {AI_STATUS.label}
          </p>
          <p className="text-sm text-muted">
            {AI_STATUS.detail} Nội dung ghi chép không được gửi tới dịch vụ bên ngoài. Khi thêm AI thật, việc gọi dịch vụ và API key sẽ nằm ở server (xem README).
          </p>
        </Panel>

        <Panel title="Nội dung minh họa">
          <p className="text-sm">
            Đang có {samples.notes} ghi chú, {samples.resources} tài liệu, {samples.skills} skill và {samples.workflows} workflow có nhãn "Ví dụ minh họa".
            Chúng không được tính vào số liệu.
          </p>
          <Button disabled={!writable || samples.notes + samples.resources + samples.skills + samples.workflows === 0} onClick={removeSamples}>
            Xóa nội dung minh họa
          </Button>
        </Panel>

        <Panel title="Ảnh trong ghi chú">
          <p className="text-sm">
            Ảnh được nén trên máy và lưu trong trình duyệt này. Xóa ghi chú không tự xóa ảnh (để khôi phục nguyên vẹn); dọn ảnh khi cần giải phóng dung lượng.
          </p>
          <Button disabled={!writable} onClick={cleanImages}>
            Dọn ảnh không còn dùng
          </Button>
        </Panel>

        {backups.length > 0 || legacyOriginal ? (
          <Panel title="Bản gốc được giữ trong trình duyệt">
            <p className="text-sm text-muted">
              Bản dữ liệu cũ (thời lưu bằng localStorage) hoặc không đọc được, được giữ nguyên khi chuyển sang IndexedDB, chuyển đổi phiên bản hoặc khi phát hiện lỗi.
            </p>
            <ul className="space-y-1.5 text-sm">
              {legacyOriginal ? (
                <li className="flex flex-wrap items-center justify-between gap-2">
                  <code className="break-anywhere">duydev-ai-lab:data (localStorage)</code>
                  <Button size="sm" onClick={() => downloadText('duydev-ai-lab_data_localStorage.json', legacyOriginal)}>
                    Tải về
                  </Button>
                </li>
              ) : null}
              {backups.map((key) => (
                <li key={key} className="flex flex-wrap items-center justify-between gap-2">
                  <code className="break-anywhere">{key}</code>
                  <Button
                    size="sm"
                    onClick={() => {
                      const raw = storage?.getItem(key)
                      if (raw) downloadText(`${key.replace(/[^a-z0-9-]+/gi, '_')}.json`, raw)
                    }}
                  >
                    Tải về
                  </Button>
                </li>
              ))}
            </ul>
          </Panel>
        ) : null}

        <section className="rounded-lg border border-rose-200 bg-rose-50/60 p-5 lg:col-span-2">
          <h3 className="font-semibold text-rose-900">Xóa toàn bộ dữ liệu</h3>
          <p className="mt-2 text-sm text-rose-900/90">Xóa mọi chủ đề, ghi chú, tài liệu, skill, workflow, phiên học và nhật ký trong trình duyệt này.</p>
          <Button variant="danger" className="mt-3" disabled={!writable} onClick={clearAll}>
            Xóa toàn bộ dữ liệu
          </Button>
        </section>
      </div>
    </PageSection>
  )
}
