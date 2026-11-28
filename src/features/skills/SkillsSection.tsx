import { useEffect, useMemo, useState } from 'react'
import { alive } from '../../domain/trash'
import { Plus, Search } from 'lucide-react'
import { Badge, SampleBadge } from '../../components/ui/Badge'
import { Button, LinkButton } from '../../components/ui/Button'
import { Select, inputClass } from '../../components/ui/Field'
import { EmptyState, SectionHeader } from '../../components/ui/Layout'
import { SKILL_STATUS } from '../../domain/labels'
import { EMPTY_SKILL_FILTERS, collectPlatforms, filterSkills, isSkillFilterActive, type SkillFilters } from '../../domain/search'
import { needsReverification } from '../../domain/skillRules'
import { excerpt } from '../../domain/format'
import type { AppData, Skill, SkillStatus } from '../../domain/types'
import { useAppData } from '../../state/AppDataProvider'
import { replaceHashSilently } from '../../router/hashRouter'
import { PageSection } from '../../components/layout/Page'

const PAGE = 30

function filtersFromQuery(query: URLSearchParams | null): SkillFilters {
  if (!query) return EMPTY_SKILL_FILTERS
  const status = query.get('status') ?? ''
  return {
    q: query.get('q') ?? '',
    status: (status in SKILL_STATUS ? status : '') as SkillFilters['status'],
    platform: query.get('platform') ?? '',
    topicId: query.get('topic') ?? '',
  }
}

function filtersToHash(f: SkillFilters): string {
  const q = new URLSearchParams()
  if (f.q) q.set('q', f.q)
  if (f.status) q.set('status', f.status)
  if (f.platform) q.set('platform', f.platform)
  if (f.topicId) q.set('topic', f.topicId)
  const s = q.toString()
  return s ? `#/skills?${s}` : '#/skills'
}

/** Số bài học và bước workflow đang liên kết với một skill. */
export function skillLinkCounts(data: AppData, skillId: string) {
  const notes = alive(data.notes).filter((n) => n.skillIds.includes(skillId))
  const steps = alive(data.workflows).flatMap((w) => w.steps.filter((s) => s.skillIds.includes(skillId)).map((s) => ({ workflow: w, step: s })))
  const workflows = new Set(steps.map((x) => x.workflow.id)).size
  return { notes, steps, workflows }
}

export function SkillsSection({ query }: { query: URLSearchParams | null }) {
  const { data } = useAppData()
  const queryKey = query?.toString() ?? null
  const [filters, setFilters] = useState<SkillFilters>(() => filtersFromQuery(query))
  const [limit, setLimit] = useState(PAGE)

  useEffect(() => {
    if (queryKey !== null) setFilters(filtersFromQuery(new URLSearchParams(queryKey)))
  }, [queryKey])

  const update = (next: SkillFilters) => {
    setFilters(next)
    setLimit(PAGE)
    replaceHashSilently(filtersToHash(next))
  }
  const results = useMemo(() => filterSkills(data.skills, filters), [data.skills, filters])
  const platforms = useMemo(() => collectPlatforms(data.skills), [data.skills])

  return (
    <PageSection id="skills">
      <SectionHeader
        id="skills-title"
        title="Skills của tôi"
        description="Lưu nội dung skill, ví dụ và kết quả thử nghiệm do bạn ghi lại. Ứng dụng không chạy skill."
        actions={
          <LinkButton href="#/skills/new" size="sm" variant="primary" icon={<Plus size={16} aria-hidden />}>
            Thêm skill
          </LinkButton>
        }
      />
      {alive(data.skills).length === 0 ? (
        <EmptyState title="Chưa có skill nào" actions={<LinkButton href="#/skills/new" variant="primary">Thêm skill đầu tiên</LinkButton>}>
          Ghi lại một quy trình bạn hay lặp lại dưới dạng skill: mô tả, nội dung hướng dẫn, ví dụ và kết quả thử nghiệm.
        </EmptyState>
      ) : (
        <>
          <div className="mb-4 grid gap-3 rounded-lg border border-line bg-white p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]" role="search">
            <div className="relative sm:col-span-2 lg:col-span-1">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
              <input
                type="search"
                aria-label="Tìm skill"
                placeholder="Tìm theo tên, mô tả, nội dung hướng dẫn…"
                value={filters.q}
                onChange={(e) => update({ ...filters, q: e.target.value })}
                className={`${inputClass} pl-9`}
              />
            </div>
            <Select aria-label="Lọc skill theo trạng thái" value={filters.status} onChange={(e) => update({ ...filters, status: e.target.value as '' | SkillStatus })}>
              <option value="">Mọi trạng thái</option>
              {(Object.keys(SKILL_STATUS) as SkillStatus[]).map((s) => (
                <option key={s} value={s}>
                  {SKILL_STATUS[s].label}
                </option>
              ))}
            </Select>
            <Select aria-label="Lọc skill theo nền tảng" value={filters.platform} onChange={(e) => update({ ...filters, platform: e.target.value })}>
              <option value="">Mọi nền tảng</option>
              {platforms.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>
            <Select aria-label="Lọc skill theo chủ đề" value={filters.topicId} onChange={(e) => update({ ...filters, topicId: e.target.value })}>
              <option value="">Mọi chủ đề</option>
              <option value="none">Chưa phân loại</option>
              {data.topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </Select>
            <div className="flex items-center justify-end gap-3 text-sm text-muted sm:col-span-2 lg:col-span-4">
              <span data-testid="skills-count">
                Hiển thị {results.length}/{alive(data.skills).length} skill
              </span>
              {isSkillFilterActive(filters) ? (
                <Button size="sm" variant="ghost" onClick={() => update(EMPTY_SKILL_FILTERS)}>
                  Xóa bộ lọc
                </Button>
              ) : null}
            </div>
          </div>
          {results.length === 0 ? (
            <EmptyState title="Không có skill phù hợp với bộ lọc" actions={<Button onClick={() => update(EMPTY_SKILL_FILTERS)}>Xóa bộ lọc</Button>} />
          ) : (
            <>
              <ul className="divide-y divide-line border-y border-line" data-testid="skills-list">
                {results.slice(0, limit).map((skill) => (
                  <SkillRow key={skill.id} skill={skill} data={data} />
                ))}
              </ul>
              {results.length > limit ? (
                <div className="mt-4 text-center">
                  <Button onClick={() => setLimit((l) => l + PAGE)}>Xem thêm {Math.min(PAGE, results.length - limit)} skill</Button>
                </div>
              ) : null}
            </>
          )}
        </>
      )}
    </PageSection>
  )
}

function SkillRow({ skill, data }: { skill: Skill; data: AppData }) {
  const withSkill = skill.testRuns.filter((r) => r.mode === 'with_skill')
  const passed = withSkill.filter((r) => r.outcome === 'success').length
  const links = skillLinkCounts(data, skill.id)
  return (
    <li className="py-4" data-testid="skill-row">
      <div className="flex flex-wrap items-center gap-2">
        <a href={`#/skills/${skill.id}`} className="text-lg font-semibold leading-snug text-ink underline-offset-2 hover:underline break-anywhere">
          {skill.name}
        </a>
        <Badge tone={SKILL_STATUS[skill.status].tone}>{SKILL_STATUS[skill.status].label}</Badge>
        {needsReverification(skill) ? <Badge tone="amber">Cần kiểm chứng lại</Badge> : null}
        {skill.isSample ? <SampleBadge /> : null}
      </div>
      <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted">
        {skill.identifier ? <code className="text-ink/80">{skill.identifier}</code> : null}
        <span>Phiên bản {skill.version || 'chưa ghi'}</span>
        {skill.platforms.length > 0 ? <span>{skill.platforms.join(', ')}</span> : null}
      </p>
      {skill.description ? <p className="mt-1.5 text-[0.95rem] text-ink/80 break-anywhere">{excerpt(skill.description, 180)}</p> : null}
      <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
        <span>
          Lần thử có dùng skill: {passed}/{withSkill.length} đạt
        </span>
        <span>
          Liên kết: {links.notes.length} bài học, {links.steps.length} bước workflow
        </span>
      </p>
    </li>
  )
}
