import { useToast } from '../../components/ui/Toast'
import { describeFailure } from '../../storage/commit'
import { actions } from '../../state/actions'
import { useAppData } from '../../state/AppDataProvider'
import { exportBackup } from './download'

/** Xuất file sao lưu (kèm ảnh) rồi ghi mốc "sao lưu lần cuối". File vẫn được tải dù ghi mốc lỗi. */
export function useBackupExport() {
  const { data, run, writable, env } = useAppData()
  const toast = useToast()
  return async function exportAndRecord() {
    const { fileName: name, images, missing } = await exportBackup(data, env.store)
    const label = images > 0 ? `${name} (kèm ${images} ảnh)` : name
    if (missing.length > 0) toast.error(`${missing.length} ảnh được ghi chú nhắc tới nhưng không còn trong kho nên không có trong file.`)
    if (!writable) {
      toast.success(`Đã tạo file sao lưu ${label}.`)
      return
    }
    const result = await run(actions.recordBackup(data.meta.revision))
    if (result.ok) toast.success(`Đã tạo file sao lưu ${label}.`)
    else toast.error(`Đã tạo file ${name}, nhưng chưa ghi được mốc sao lưu: ${describeFailure(result.failure)}`)
  }
}
