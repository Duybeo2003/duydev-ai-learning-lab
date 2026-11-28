#!/usr/bin/env node
/**
 * Kiểm tra skill dự án trong .claude/skills theo đặc tả Agent Skills:
 * - https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview#skill-structure
 * - https://agentskills.io/specification
 * Dùng thay cho skill-creator/scripts/quick_validate.py vì máy không có Python.
 */
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs'
import { join, basename } from 'node:path'

const root = join(process.cwd(), '.claude', 'skills')
const errors = []
const warnings = []

function frontmatter(text, file) {
  if (!text.startsWith('---\n') && !text.startsWith('---\r\n')) {
    errors.push(`${file}: thiếu YAML frontmatter ở dòng đầu`)
    return null
  }
  const norm = text.replace(/\r\n/g, '\n')
  const end = norm.indexOf('\n---', 4)
  if (end < 0) {
    errors.push(`${file}: frontmatter không có dòng kết thúc ---`)
    return null
  }
  const fields = {}
  for (const line of norm.slice(4, end).split('\n')) {
    const m = /^([A-Za-z][\w-]*):\s?(.*)$/.exec(line)
    if (m) fields[m[1]] = m[2].trim()
  }
  return { fields, body: norm.slice(end + 4) }
}

function checkSkill(dir) {
  const name = basename(dir)
  const file = join(dir, 'SKILL.md')
  if (!existsSync(file)) {
    errors.push(`${name}: thiếu SKILL.md`)
    return
  }
  const fm = frontmatter(readFileSync(file, 'utf8'), `${name}/SKILL.md`)
  if (!fm) return
  const { fields, body } = fm
  const n = fields.name ?? ''
  if (!n) errors.push(`${name}: thiếu trường name`)
  if (n.length > 64) errors.push(`${name}: name dài hơn 64 ký tự`)
  if (n && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(n))
    errors.push(`${name}: name chỉ được gồm chữ thường, số, dấu gạch nối (không ở đầu/cuối, không liên tiếp)`)
  if (/anthropic|claude/.test(n)) errors.push(`${name}: name chứa từ dành riêng "anthropic" hoặc "claude"`)
  if (n && n !== name) errors.push(`${name}: name "${n}" không khớp tên thư mục`)
  const d = fields.description ?? ''
  if (!d) errors.push(`${name}: thiếu description`)
  if (d.length > 1024) errors.push(`${name}: description dài ${d.length} ký tự (> 1024)`)
  if (d.length > 200) warnings.push(`${name}: description dài ${d.length} ký tự — vượt 200 ký tự của Help Center claude.ai (chỉ ảnh hưởng nếu tải lên claude.ai)`)
  if (/<[^>]+>/.test(d) || /<[^>]+>/.test(n)) errors.push(`${name}: name/description chứa thẻ XML`)
  const lines = body.split('\n').length
  if (lines >= 500) warnings.push(`${name}: phần thân dài ${lines} dòng (khuyến nghị < 500)`)

  const evalsDir = join(dir, 'evals')
  if (existsSync(evalsDir)) {
    for (const c of readdirSync(evalsDir)) {
      const caseDir = join(evalsDir, c)
      if (!statSync(caseDir).isDirectory()) continue
      for (const f of ['prompt.md', 'case.yaml']) {
        if (!existsSync(join(caseDir, f))) errors.push(`${name}/evals/${c}: thiếu ${f}`)
      }
      const yaml = existsSync(join(caseDir, 'case.yaml')) ? readFileSync(join(caseDir, 'case.yaml'), 'utf8') : ''
      if (!/schema_version:\s*"1\.1"/.test(yaml)) errors.push(`${name}/evals/${c}: case.yaml thiếu schema_version "1.1"`)
      if (!yaml.split(/\r?\n/).some((line) => line.trim() === `name: ${c}`))
        errors.push(`${name}/evals/${c}: name trong case.yaml phải là "${c}"`)
      const graders = existsSync(join(caseDir, 'graders')) ? readdirSync(join(caseDir, 'graders')) : []
      if (graders.length === 0) errors.push(`${name}/evals/${c}: chưa có grader`)
      for (const g of graders) {
        const t = readFileSync(join(caseDir, 'graders', g), 'utf8')
        if (!/^---\r?\ntype:/.test(t)) errors.push(`${name}/evals/${c}/graders/${g}: thiếu khối type/focus/weight`)
      }
    }
  }
  console.log(`✓ ${name}: name="${n}", description ${d.length} ký tự, thân ${lines} dòng`)
}

if (!existsSync(root)) {
  console.error('Không tìm thấy .claude/skills')
  process.exit(1)
}
for (const entry of readdirSync(root)) {
  const dir = join(root, entry)
  if (statSync(dir).isDirectory()) checkSkill(dir)
}
for (const w of warnings) console.log(`! Cảnh báo: ${w}`)
for (const e of errors) console.error(`✗ Lỗi: ${e}`)
if (errors.length > 0) process.exit(1)
console.log(`Kết quả: 0 lỗi, ${warnings.length} cảnh báo`)
