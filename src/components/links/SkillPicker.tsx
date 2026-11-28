import { useId } from 'react'
import { X } from 'lucide-react'
import type { ID, Skill } from '../../domain/types'
import { inputClass } from '../ui/Field'

/** Chọn nhiều skill liên quan (dùng ở bài học và từng bước workflow). */
export function SkillPicker({
  skills,
  value,
  onChange,
  label = 'Skill liên quan',
}: {
  skills: Skill[]
  value: ID[]
  onChange: (ids: ID[]) => void
  label?: string
}) {
  const id = useId()
  const selected = value.map((sid) => skills.find((s) => s.id === sid)).filter((s): s is Skill => Boolean(s))
  const available = skills.filter((s) => s.deletedAt === null && !value.includes(s.id))
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {selected.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5" aria-label={`${label} đã chọn`}>
          {selected.map((skill) => (
            <li key={skill.id} className="inline-flex items-center gap-1 rounded-full bg-accent-soft py-0.5 pl-2.5 pr-1 text-sm text-accent-strong">
              <span className="max-w-56 truncate">{skill.name}{skill.deletedAt ? " (thùng rác)" : ""}</span>
              <button
                type="button"
                className="rounded-full p-0.5 hover:bg-white/70"
                aria-label={`Bỏ liên kết skill ${skill.name}`}
                onClick={() => onChange(value.filter((v) => v !== skill.id))}
              >
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {skills.length === 0 ? (
        <p className="text-sm text-muted">
          Chưa có skill nào. Tạo skill ở mục{' '}
          <a href="#/skills" className="text-accent-strong underline">
            Skills của tôi
          </a>
          .
        </p>
      ) : (
        <select
          id={id}
          value=""
          onChange={(e) => {
            if (e.target.value) onChange([...value, e.target.value])
          }}
          className={inputClass}
          disabled={available.length === 0}
        >
          <option value="">{available.length === 0 ? 'Đã chọn tất cả skill' : 'Thêm skill…'}</option>
          {available.map((skill) => (
            <option key={skill.id} value={skill.id}>
              {skill.name}
              {skill.isSample ? ' (ví dụ minh họa)' : ''}
            </option>
          ))}
        </select>
      )}
    </div>
  )
}
