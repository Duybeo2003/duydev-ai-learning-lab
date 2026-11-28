import { DomainError } from './errors'
import { contentHash } from './hash'
import type { ID, ISODateTime, Skill, SkillRevision, SkillStatus, SkillTestRun } from './types'

/**
 * Quy tắc kiểm chứng skill (docs/mvp-plan.md mục 6):
 * status = 'verified' ⇔ verifiedRunId trỏ tới lần thử with_skill + success trên currentRevisionId.
 * Ứng dụng không bao giờ tự suy ra trạng thái "Đã kiểm chứng".
 */

const RESERVED_WORDS = ['anthropic', 'claude']

/** Cảnh báo (không chặn lưu) theo quy tắc name của Agent Skills. */
export function identifierWarnings(identifier: string): string[] {
  const id = identifier.trim()
  if (!id) return []
  const warnings: string[] = []
  if (id.length > 64) warnings.push('Dài hơn 64 ký tự.')
  if (!/^[a-z0-9-]+$/.test(id)) warnings.push('Chỉ nên gồm chữ thường không dấu, số và dấu gạch nối (-).')
  if (/^-|-$/.test(id) || id.includes('--'))
    warnings.push('Không bắt đầu/kết thúc bằng "-" và không có "--" liên tiếp (đặc tả agentskills.io).')
  for (const word of RESERVED_WORDS) {
    if (id.toLowerCase().includes(word)) warnings.push(`Không được chứa từ dành riêng "${word}".`)
  }
  return warnings
}

export function getCurrentRevision(skill: Skill): SkillRevision | undefined {
  return skill.revisions.find((r) => r.id === skill.currentRevisionId)
}

export function revisionRunCount(skill: Skill, revisionId: ID): number {
  return skill.testRuns.filter((run) => run.revisionId === revisionId).length
}

/** Lần thử có thể dùng để kiểm chứng bản nội dung hiện tại. */
export function isEligibleVerificationRun(skill: Skill, run: SkillTestRun): boolean {
  return run.mode === 'with_skill' && run.outcome === 'success' && run.revisionId === skill.currentRevisionId
}

export function eligibleVerificationRuns(skill: Skill): SkillTestRun[] {
  return skill.testRuns.filter((run) => isEligibleVerificationRun(skill, run))
}

export function verifyingRun(skill: Skill): SkillTestRun | undefined {
  if (skill.status !== 'verified' || !skill.verifiedRunId) return undefined
  return skill.testRuns.find((run) => run.id === skill.verifiedRunId)
}

/** Nội dung đã đổi sau lần kiểm chứng trước → hiện nhãn "Cần kiểm chứng lại". */
export function needsReverification(skill: Skill): boolean {
  return (
    skill.status !== 'verified' &&
    skill.previousVerification !== null &&
    skill.previousVerification.revisionId !== skill.currentRevisionId
  )
}

/** Danh sách lỗi nhất quán của một skill (rỗng = hợp lệ). Dùng ở reducer và khi nhập file. */
export function skillInvariantErrors(skill: Skill): string[] {
  const errors: string[] = []
  const revisionIds = new Set<ID>()
  for (const rev of skill.revisions) {
    if (revisionIds.has(rev.id)) errors.push(`Bản nội dung trùng ID: ${rev.id}`)
    revisionIds.add(rev.id)
    if (rev.hash !== contentHash(rev.instructions)) errors.push(`Bản ${rev.label}: hash không khớp nội dung`)
  }
  const current = getCurrentRevision(skill)
  if (!current) errors.push('Không tìm thấy bản nội dung hiện tại (currentRevisionId)')
  else if (current.hash !== contentHash(skill.instructions))
    errors.push(`Nội dung hướng dẫn hiện tại không khớp bản ${current.label}`)

  const exampleIds = new Set(skill.examples.map((e) => e.id))
  if (exampleIds.size !== skill.examples.length) errors.push('Ví dụ trùng ID')
  const runIds = new Set<ID>()
  for (const run of skill.testRuns) {
    if (runIds.has(run.id)) errors.push(`Lần thử trùng ID: ${run.id}`)
    runIds.add(run.id)
    if (!revisionIds.has(run.revisionId)) errors.push(`Lần thử ${run.testedOn}: không tìm thấy bản nội dung đã thử`)
    if (run.exampleId !== null && !exampleIds.has(run.exampleId))
      errors.push(`Lần thử ${run.testedOn}: ví dụ không tồn tại`)
  }

  if (skill.status === 'verified') {
    const run = skill.testRuns.find((r) => r.id === skill.verifiedRunId)
    if (!run) errors.push('"Đã kiểm chứng" phải gắn với một lần thử đã ghi')
    else if (!isEligibleVerificationRun(skill, run))
      errors.push('"Đã kiểm chứng" phải gắn với lần thử có dùng skill, kết quả Đạt, trên bản nội dung hiện tại')
  } else if (skill.verifiedRunId !== null) {
    errors.push('verifiedRunId chỉ được đặt khi trạng thái là "Đã kiểm chứng"')
  }
  if (skill.previousVerification && !revisionIds.has(skill.previousVerification.revisionId)) {
    errors.push('Lịch sử kiểm chứng trỏ tới bản nội dung không tồn tại')
  }
  return errors
}

export interface InstructionsChange {
  skill: Skill
  contentChanged: boolean
  createdRevision: boolean
  lostVerification: boolean
}

/**
 * Áp dụng nội dung hướng dẫn mới:
 * - nội dung không đổi (sau chuẩn hóa): giữ nguyên bản hiện tại;
 * - bản hiện tại đã có lần thử: giữ bản cũ (chỉ đọc), tạo bản mới;
 * - bản hiện tại chưa có lần thử: cập nhật tại chỗ;
 * - skill đang "Đã kiểm chứng" mà nội dung đổi: chuyển "Đang thử", lưu previousVerification.
 */
export function applyInstructionsChange(
  skill: Skill,
  nextInstructions: string,
  versionLabel: string,
  now: ISODateTime,
  makeId: () => ID,
): InstructionsChange {
  const current = getCurrentRevision(skill)
  const nextHash = contentHash(nextInstructions)
  if (current && current.hash === nextHash) {
    const untested = revisionRunCount(skill, current.id) === 0
    const revisions = untested
      ? skill.revisions.map((r) => (r.id === current.id ? { ...r, version: versionLabel, instructions: nextInstructions } : r))
      : skill.revisions
    return {
      skill: { ...skill, instructions: nextInstructions, revisions },
      contentChanged: false,
      createdRevision: false,
      lostVerification: false,
    }
  }

  const keepOld = !current || revisionRunCount(skill, current.id) > 0
  let revisions: SkillRevision[]
  let currentRevisionId: ID
  if (keepOld) {
    const revision: SkillRevision = {
      id: makeId(),
      label: `r${skill.revisions.length + 1}`,
      hash: nextHash,
      version: versionLabel,
      instructions: nextInstructions,
      savedAt: now,
    }
    revisions = [...skill.revisions, revision]
    currentRevisionId = revision.id
  } else {
    revisions = skill.revisions.map((r) =>
      r.id === current.id ? { ...r, hash: nextHash, version: versionLabel, instructions: nextInstructions, savedAt: now } : r,
    )
    currentRevisionId = current.id
  }

  const wasVerified = skill.status === 'verified' && skill.verifiedRunId !== null
  const next: Skill = {
    ...skill,
    instructions: nextInstructions,
    revisions,
    currentRevisionId,
  }
  if (wasVerified && current) {
    next.status = 'testing'
    next.previousVerification = { runId: skill.verifiedRunId as ID, revisionId: current.id, endedAt: now }
    next.verifiedRunId = null
  }
  return { skill: next, contentChanged: true, createdRevision: keepOld, lostVerification: wasVerified }
}

/** Đặt "Đã kiểm chứng" bằng một lần thử hợp lệ — ném DomainError nếu không hợp lệ. */
export function setVerification(skill: Skill, runId: ID, now: ISODateTime): Skill {
  const run = skill.testRuns.find((r) => r.id === runId)
  if (!run) throw new DomainError('Không tìm thấy lần thử để kiểm chứng.')
  if (run.mode !== 'with_skill') throw new DomainError('Lần thử đối chứng (không dùng skill) không dùng để kiểm chứng.')
  if (run.outcome !== 'success') throw new DomainError('Chỉ lần thử có kết quả Đạt mới dùng để kiểm chứng.')
  if (run.revisionId !== skill.currentRevisionId)
    throw new DomainError('Lần thử này dùng bản nội dung cũ — hãy thử lại trên bản hiện tại.')
  return { ...skill, status: 'verified', verifiedRunId: run.id, updatedAt: now }
}

/** Đổi trạng thái khác "Đã kiểm chứng": lưu lần kiểm chứng đang có vào lịch sử. */
export function changeStatus(skill: Skill, status: Exclude<SkillStatus, 'verified'>, now: ISODateTime): Skill {
  if (skill.status === 'verified' && skill.verifiedRunId) {
    return {
      ...skill,
      status,
      verifiedRunId: null,
      previousVerification: { runId: skill.verifiedRunId, revisionId: skill.currentRevisionId, endedAt: now },
    }
  }
  return { ...skill, status, verifiedRunId: null }
}

/** Ví dụ bị xóa → các lần thử dùng ví dụ đó giữ nguyên, exampleId = null. */
export function detachRemovedExamples(skill: Skill): Skill {
  const ids = new Set(skill.examples.map((e) => e.id))
  if (skill.testRuns.every((run) => run.exampleId === null || ids.has(run.exampleId))) return skill
  return {
    ...skill,
    testRuns: skill.testRuns.map((run) =>
      run.exampleId !== null && !ids.has(run.exampleId) ? { ...run, exampleId: null } : run,
    ),
  }
}
