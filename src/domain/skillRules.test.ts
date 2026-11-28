import { describe, expect, it } from 'vitest'
import { newSkill, newSkillRun } from './factories'
import {
  applyInstructionsChange,
  changeStatus,
  eligibleVerificationRuns,
  needsReverification,
  setVerification,
  skillInvariantErrors,
} from './skillRules'
import type { Skill, SkillTestRun } from './types'

const NOW = '2026-11-25T08:00:00.000Z'
let n = 0
const makeId = () => `rev-${++n}`

function skillWithRun(run: Partial<SkillTestRun> = {}): { skill: Skill; run: SkillTestRun } {
  const base = newSkill({ name: 'Tóm tắt', instructions: 'Bước 1: đọc tài liệu.' }, NOW)
  const created = { ...base, revisions: base.revisions.map((r) => ({ ...r })) }
  const fixed: Skill = {
    ...created,
    revisions: [{ ...created.revisions[0], instructions: created.instructions }],
  }
  const r: SkillTestRun = { ...newSkillRun(fixed), ...run }
  return { skill: { ...fixed, testRuns: [r] }, run: r }
}

describe('kiểm chứng skill gắn với lần thử', () => {
  it('lần thử có dùng skill + Đạt trên bản hiện tại thì kiểm chứng được', () => {
    const { skill, run } = skillWithRun()
    const verified = setVerification(skill, run.id, NOW)
    expect(verified.status).toBe('verified')
    expect(verified.verifiedRunId).toBe(run.id)
    expect(skillInvariantErrors(verified)).toEqual([])
  })
  it('lần thử đối chứng (baseline) hoặc không Đạt thì không kiểm chứng được', () => {
    const baseline = skillWithRun({ mode: 'baseline' })
    expect(() => setVerification(baseline.skill, baseline.run.id, NOW)).toThrow(/đối chứng/)
    const failed = skillWithRun({ outcome: 'partial' })
    expect(() => setVerification(failed.skill, failed.run.id, NOW)).toThrow(/Đạt/)
    expect(eligibleVerificationRuns(baseline.skill)).toHaveLength(0)
  })
  it('không tự suy ra: có lần thử Đạt nhưng trạng thái vẫn giữ nguyên', () => {
    const { skill } = skillWithRun()
    expect(skill.status).toBe('idea')
    expect(skill.verifiedRunId).toBeNull()
  })
  it('đặt "verified" mà không có lần thử hợp lệ thì vi phạm quy tắc', () => {
    const { skill } = skillWithRun({ mode: 'baseline' })
    const errors = skillInvariantErrors({ ...skill, status: 'verified', verifiedRunId: skill.testRuns[0].id })
    expect(errors.length).toBeGreaterThan(0)
  })
})

describe('bản nội dung và kiểm chứng lại', () => {
  it('bản hiện tại chưa có lần thử: sửa nội dung thì cập nhật tại chỗ', () => {
    const skill = newSkill({ name: 'A', instructions: 'v1' }, NOW)
    const result = applyInstructionsChange(skill, 'v2', '0.2', NOW, makeId)
    expect(result.contentChanged).toBe(true)
    expect(result.createdRevision).toBe(false)
    expect(result.skill.revisions).toHaveLength(1)
    expect(skillInvariantErrors(result.skill)).toEqual([])
  })
  it('bản hiện tại đã có lần thử: giữ bản cũ (chỉ đọc), tạo bản mới', () => {
    const { skill } = skillWithRun({ mode: 'baseline' })
    const result = applyInstructionsChange(skill, 'Bước 1: đọc kỹ tài liệu.', '0.2', NOW, makeId)
    expect(result.createdRevision).toBe(true)
    expect(result.skill.revisions).toHaveLength(2)
    expect(result.skill.revisions[0].instructions).toBe('Bước 1: đọc tài liệu.')
    expect(result.skill.revisions[1].label).toBe('r2')
    expect(result.skill.testRuns[0].revisionId).toBe(skill.revisions[0].id)
    expect(skillInvariantErrors(result.skill)).toEqual([])
  })
  it('đã kiểm chứng mà đổi nội dung: mất kiểm chứng, chuyển "Đang thử", giữ lịch sử, cần kiểm chứng lại', () => {
    const { skill, run } = skillWithRun()
    const verified = setVerification(skill, run.id, NOW)
    const result = applyInstructionsChange(verified, 'Nội dung khác', verified.version, NOW, makeId)
    expect(result.lostVerification).toBe(true)
    expect(result.skill.status).toBe('testing')
    expect(result.skill.verifiedRunId).toBeNull()
    expect(result.skill.previousVerification).toEqual({ runId: run.id, revisionId: skill.currentRevisionId, endedAt: NOW })
    expect(needsReverification(result.skill)).toBe(true)
    expect(result.skill.testRuns).toHaveLength(1)
    // Lần thử cũ không kiểm chứng được bản mới.
    expect(() => setVerification(result.skill, run.id, NOW)).toThrow(/bản nội dung cũ/)
  })
  it('chỉ đổi ký tự xuống dòng hoặc nhãn phiên bản thì không mất kiểm chứng', () => {
    const { skill, run } = skillWithRun()
    const verified = setVerification(skill, run.id, NOW)
    const result = applyInstructionsChange(verified, `${verified.instructions}\r\n`, '9.9', NOW, makeId)
    expect(result.contentChanged).toBe(false)
    expect(result.skill.status).toBe('verified')
  })
  it('người dùng tự đổi trạng thái khỏi "Đã kiểm chứng": lưu lịch sử, không hiện "cần kiểm chứng lại" vì nội dung chưa đổi', () => {
    const { skill, run } = skillWithRun()
    const verified = setVerification(skill, run.id, NOW)
    const changed = changeStatus(verified, 'needs_fix', NOW)
    expect(changed.verifiedRunId).toBeNull()
    expect(changed.previousVerification?.runId).toBe(run.id)
    expect(needsReverification(changed)).toBe(false)
  })
})
