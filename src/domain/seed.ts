import { contentHash } from './hash'
import { normalizeVi } from './search'
import type { AppData, ID, ISODateTime, LocalDate, Note, Resource, Skill, Topic, Workflow, WorkflowStep } from './types'

/**
 * Dữ liệu khởi đầu. Docs chính thức về Claude Skills được đọc ngày 2026-11-25 (docs/mvp-plan.md mục 9).
 * Lộ trình là khung chủ đề thật (đều "Chưa bắt đầu"); chỉ 3 mục minh họa có isSample = true.
 */
export interface SuggestedTopic {
  title: string
  description: string
  nextAction: string
  resources: string[]
}

const DOCS = {
  overview: 'https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview',
  bestPractices: 'https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices',
  skillsGuide: 'https://platform.claude.com/docs/en/build-with-claude/skills-guide',
  claudeCodeSkills: 'https://code.claude.com/docs/en/skills',
  spec: 'https://agentskills.io/specification',
  whatAreSkills: 'https://support.claude.com/en/articles/12512176-what-are-skills',
  createCustomSkills: 'https://support.claude.com/en/articles/12512198-creating-custom-skills',
  engineeringBlog: 'https://www.anthropic.com/engineering/equipping-agents-for-the-real-world-with-agent-skills',
  skillsExplained: 'https://claude.com/blog/skills-explained',
  effectiveAgents: 'https://www.anthropic.com/engineering/building-effective-agents',
  mcpIntro: 'https://modelcontextprotocol.io/docs/getting-started/intro',
  skillsRepo: 'https://github.com/anthropics/skills',
}

export const SUGGESTED_TOPICS: SuggestedTopic[] = [
  {
    title: 'Nền tảng AI và mô hình ngôn ngữ',
    description:
      'LLM là gì, token, context window, cách mô hình tạo câu trả lời và các giới hạn như hallucination (bịa thông tin).',
    nextAction: 'Ghi bài học đầu tiên: LLM xử lý văn bản theo token như thế nào.',
    resources: [],
  },
  {
    title: 'Viết prompt và thiết kế đầu ra',
    description:
      'Cấu trúc một prompt rõ ràng, ví dụ mẫu (few-shot) và yêu cầu đầu ra có cấu trúc như JSON để bước sau xử lý được.',
    nextAction: 'Viết 3 phiên bản prompt cho cùng một việc và so sánh kết quả.',
    resources: [],
  },
  {
    title: 'API, HTTP, JSON và webhook',
    description:
      'HTTP method, status code, header, JSON; webhook là cách một hệ thống tự gọi sang hệ thống khác khi có sự kiện.',
    nextAction: 'Gọi thử một API công khai bằng curl và ghi lại response.',
    resources: [],
  },
  {
    title: 'Làm quen công cụ tự động hóa',
    description: 'Trigger, các bước (node) và cách ánh xạ dữ liệu giữa các bước trong công cụ như n8n, Make hoặc Zapier.',
    nextAction: 'Cài một công cụ và chạy workflow đầu tiên chưa dùng AI.',
    resources: [],
  },
  {
    title: 'Xây dựng workflow có bước xử lý bằng AI',
    description: 'Thêm bước gọi mô hình AI vào workflow: truyền input, nhận output có cấu trúc, ghi lại prompt đã dùng.',
    nextAction: 'Thêm một bước AI tóm tắt nội dung vào một workflow đơn giản đã có.',
    resources: [],
  },
  {
    title: 'Kiểm tra đầu ra, xử lý lỗi và theo dõi vận hành',
    description:
      'Kiểm tra định dạng output, thử lại (retry), phương án dự phòng, ghi log và cảnh báo khi workflow gặp lỗi.',
    nextAction: 'Liệt kê các lỗi có thể xảy ra trong một workflow đã xây và cách xử lý từng lỗi.',
    resources: [],
  },
  {
    title: 'Claude Skills là gì và khi nào cần sử dụng',
    description:
      'Skill là thư mục có SKILL.md và tài nguyên tùy chọn; Claude tự nạp skill khi phù hợp với yêu cầu. Nạp theo 3 mức: metadata (~100 token) → nội dung SKILL.md → tài nguyên. Khác prompt ở chỗ dùng lại được qua nhiều cuộc trò chuyện.',
    nextAction: 'Đọc trang Agent Skills overview và ghi bài: 3 mức nạp skill và những nơi skill hoạt động.',
    resources: [DOCS.overview, DOCS.whatAreSkills, DOCS.engineeringBlog],
  },
  {
    title: 'Phân biệt Prompt, Skill, MCP và Workflow',
    description:
      'Prompt: chỉ dẫn trong một cuộc trò chuyện. Skill: quy trình hoặc kiến thức chuyên môn dùng lại được. MCP: chuẩn mở kết nối ứng dụng AI với hệ thống bên ngoài ("MCP kết nối dữ liệu, Skill dạy cách dùng dữ liệu đó"). Workflow: LLM và công cụ được điều phối theo luồng định sẵn.',
    nextAction: 'Lập bảng so sánh 4 khái niệm, mỗi khái niệm kèm một ví dụ trong công việc của bạn.',
    resources: [DOCS.skillsExplained, DOCS.effectiveAgents, DOCS.mcpIntro],
  },
  {
    title: 'Cấu trúc và cách viết một skill',
    description:
      'Frontmatter bắt buộc có name và description; description viết ở ngôi thứ ba, nêu skill làm gì và khi nào dùng. Phần thân dưới 500 dòng; tham chiếu file khác chỉ sâu 1 cấp; có thể kèm scripts/, references/, assets/.',
    nextAction: 'Viết bản nháp SKILL.md cho một việc bạn lặp lại hằng tuần và lưu vào mục Skills của tôi.',
    resources: [`${DOCS.overview}#skill-structure`, DOCS.bestPractices, DOCS.spec, DOCS.claudeCodeSkills],
  },
  {
    title: 'Cách thử nghiệm, đánh giá và cải tiến skill',
    description:
      'Xây đánh giá trước với ít nhất 3 tình huống; đo kết quả khi chưa dùng skill (baseline), viết hướng dẫn tối thiểu, chạy lại và so sánh. Thử với các model định dùng; quan sát cách Claude dùng skill để cải tiến.',
    nextAction: 'Viết 3 tình huống thử cho skill nháp và ghi kết quả baseline (không dùng skill).',
    resources: [`${DOCS.bestPractices}#evaluation-and-iteration`, DOCS.createCustomSkills],
  },
  {
    title: 'Áp dụng skill vào công việc thực tế và AI Automation',
    description:
      'Đóng gói các quy trình lặp lại thành skill; kết hợp với MCP và workflow. Bảo mật: chỉ dùng skill từ nguồn tin cậy, kiểm tra script, không đặt API key trong skill.',
    nextAction: 'Chọn một bước trong workflow của bạn có thể dùng skill và gắn liên kết bước ↔ skill.',
    resources: [`${DOCS.overview}#security-considerations`, DOCS.skillsGuide, DOCS.skillsRepo],
  },
  {
    title: 'Dự án thực hành phục vụ công việc cá nhân',
    description:
      'Chọn một việc lặp lại trong công việc IT và tự động hóa trọn vẹn: từ trigger tới output, có kiểm tra và xử lý lỗi.',
    nextAction: 'Liệt kê 3 việc lặp lại mỗi tuần có thể tự động hóa.',
    resources: [],
  },
]

/**
 * Việc khởi đầu gợi ý cho từng chủ đề (checklist). Tất cả đều CHƯA xong — chỉ là khung, không phải tiến độ.
 * Việc đầu tiên trùng với nextAction cũ của chủ đề.
 */
export const STARTER_TASKS: Record<string, string[]> = {
  'Nền tảng AI và mô hình ngôn ngữ': [
    'Ghi bài học đầu tiên: LLM xử lý văn bản theo token như thế nào.',
    'Thử đếm token của cùng một đoạn văn bằng tiếng Việt và tiếng Anh, ghi lại khác biệt.',
    'Ghi 3 ví dụ AI trả lời sai (hallucination) bạn từng gặp và cách bạn kiểm tra lại.',
  ],
  'Viết prompt và thiết kế đầu ra': [
    'Viết 3 phiên bản prompt cho cùng một việc và so sánh kết quả.',
    'Yêu cầu đầu ra JSON theo một cấu trúc cố định và tự kiểm tra lại.',
    'Lưu prompt tốt nhất vào ghi chú kèm lý do nó tốt hơn.',
  ],
  'API, HTTP, JSON và webhook': [
    'Gọi thử một API công khai bằng curl và ghi lại response.',
    'Gửi một request POST có body JSON.',
    'Đọc tài liệu một dịch vụ có webhook và ghi lại payload mẫu.',
  ],
  'Làm quen công cụ tự động hóa': [
    'Cài một công cụ và chạy workflow đầu tiên chưa dùng AI.',
    'Ghi lại các khái niệm trigger, node, credential của công cụ đó.',
    'Xuất workflow ra file và lưu đường dẫn vào ghi chú.',
  ],
  'Xây dựng workflow có bước xử lý bằng AI': [
    'Thêm một bước AI tóm tắt nội dung vào một workflow đơn giản đã có.',
    'Yêu cầu bước AI trả về JSON và thêm bước kiểm tra định dạng.',
    'Ghi lại chi phí hoặc giới hạn gọi API của bước AI.',
  ],
  'Kiểm tra đầu ra, xử lý lỗi và theo dõi vận hành': [
    'Liệt kê các lỗi có thể xảy ra trong một workflow đã xây và cách xử lý từng lỗi.',
    'Thêm thử lại (retry) và thông báo lỗi cho một bước gọi API.',
    'Ghi kết quả 3 lần chạy thật và đánh giá.',
  ],
  'Claude Skills là gì và khi nào cần sử dụng': [
    'Đọc trang Agent Skills overview và ghi bài: 3 mức nạp skill và những nơi skill hoạt động.',
    'Đọc bài "What are Skills?" trên Help Center và ghi điểm khác với prompt thường.',
    'Liệt kê 3 việc của bạn có thể đóng gói thành skill.',
  ],
  'Phân biệt Prompt, Skill, MCP và Workflow': [
    'Lập bảng so sánh 4 khái niệm, mỗi khái niệm kèm một ví dụ trong công việc của bạn.',
    'Đọc bài "Building effective agents" và ghi lại các mẫu workflow.',
    'Đọc phần giới thiệu MCP và ghi khi nào nên dùng MCP thay vì skill.',
  ],
  'Cấu trúc và cách viết một skill': [
    'Viết bản nháp SKILL.md cho một việc bạn lặp lại hằng tuần và lưu vào mục Skills của tôi.',
    'Đối chiếu frontmatter với Agent Skills specification.',
    'Rút gọn phần thân theo Skill authoring best practices.',
  ],
  'Cách thử nghiệm, đánh giá và cải tiến skill': [
    'Viết 3 tình huống thử cho skill nháp và ghi kết quả baseline (không dùng skill).',
    'Thử lại 3 tình huống khi dùng skill và ghi từng lần thử.',
    'Sửa skill theo kết quả và ghi lại thay đổi.',
  ],
  'Áp dụng skill vào công việc thực tế và AI Automation': [
    'Chọn một bước trong workflow của bạn có thể dùng skill và gắn liên kết bước ↔ skill.',
    'Đọc phần security considerations và ghi các rủi ro cần tránh.',
    'Dùng skill trong một việc thật và ghi kết quả.',
  ],
  'Dự án thực hành phục vụ công việc cá nhân': [
    'Liệt kê 3 việc lặp lại mỗi tuần có thể tự động hóa.',
    'Chọn 1 việc, vẽ workflow từ trigger tới output.',
    'Làm bản đầu tiên chạy được và ghi bài học rút ra.',
  ],
}

export function topicFromSuggestion(s: SuggestedTopic, id: ID, now: ISODateTime, makeId: () => ID): Topic {
  const starter = STARTER_TASKS[s.title] ?? [s.nextAction]
  return {
    id,
    title: s.title,
    description: s.description,
    goal: '',
    status: 'not_started',
    nextAction: s.nextAction,
    tasks: starter.map((title) => ({ id: makeId(), title, done: false, doneAt: null })),
    resources: [...s.resources],
    createdAt: now,
    updatedAt: now,
  }
}

/** Chủ đề gợi ý chưa có trong lộ trình (so tên không phân biệt dấu/hoa thường). */
export function missingSuggestedTopics(topics: Topic[]): SuggestedTopic[] {
  const existing = new Set(topics.map((t) => normalizeVi(t.title.trim())))
  return SUGGESTED_TOPICS.filter((s) => !existing.has(normalizeVi(s.title)))
}

const SAMPLE_SKILL_INSTRUCTIONS = `---
name: summarizing-study-materials
description: Tóm tắt tài liệu học tập thành ý chính, thuật ngữ và câu hỏi ôn tập. Dùng khi người dùng dán tài liệu và muốn ghi thành bài học.
---

# Tóm tắt tài liệu học tập

## Đầu ra
Trả về Markdown theo đúng mẫu:

\`\`\`markdown
## Tóm tắt
- 5–7 ý chính bằng tiếng Việt, giữ nguyên thuật ngữ tiếng Anh

## Thuật ngữ
- **thuật ngữ**: giải thích một câu, chỉ dựa trên tài liệu

## Câu hỏi ôn tập
1. 3–5 câu hỏi kiểm tra mức hiểu, không hỏi học thuộc
\`\`\`

## Quy tắc
- Chỉ dùng thông tin có trong tài liệu được cung cấp.
- Nếu tài liệu thiếu hoặc không rõ, ghi ở dòng cuối "Cần kiểm tra: …" thay vì đoán.`

const SUMMARY_PROMPT = `Bạn là trợ lý học tập. Tóm tắt tài liệu dưới đây thành 5–7 ý chính bằng tiếng Việt,
giữ nguyên thuật ngữ tiếng Anh. Chỉ dùng thông tin có trong tài liệu; nếu thiếu thông tin, ghi rõ "Cần kiểm tra".

<tai_lieu>
{{noi_dung_tai_lieu}}
</tai_lieu>`

const STUDY_AIDS_PROMPT = `Từ tài liệu và bản tóm tắt dưới đây, trả về JSON đúng mẫu:
{"terms": [{"term": "...", "definition": "..."}], "questions": ["..."]}
- Tối đa 8 thuật ngữ, giải thích một câu, chỉ dựa trên tài liệu.
- 3–5 câu hỏi ôn tập kiểm tra mức hiểu.
Không thêm chữ nào ngoài JSON.

<tai_lieu>{{noi_dung_tai_lieu}}</tai_lieu>
<tom_tat>{{ban_tom_tat}}</tom_tat>`

function step(id: ID, partial: Partial<WorkflowStep> & Pick<WorkflowStep, 'kind' | 'title'>): WorkflowStep {
  return {
    id,
    tool: '',
    description: '',
    prompt: '',
    condition: '',
    ifTrue: '',
    ifFalse: '',
    onError: '',
    skillIds: [],
    ...partial,
  }
}

/** Tạo dữ liệu khởi đầu: 12 chủ đề (thật) + 1 bài học, 1 skill, 1 workflow minh họa. */
export function createInitialData(now: ISODateTime, today: LocalDate, makeId: () => ID): AppData {
  const topics = SUGGESTED_TOPICS.map((s) => topicFromSuggestion(s, makeId(), now, makeId))
  const topicByTitle = (title: string) => topics.find((t) => t.title === title)?.id ?? null

  const sampleNote: Note = {
    id: makeId(),
    title: 'Ví dụ: Gọi API và đọc JSON response',
    topicId: topicByTitle('API, HTTP, JSON và webhook'),
    tags: ['http', 'json', 'curl'],
    studyDate: today,
    sources: ['https://developer.mozilla.org/en-US/docs/Web/HTTP'],
    kind: 'note',
    journalDate: null,
    body: `## Nội dung kiến thức

Một lần gọi API gồm **request** (method, URL, header, body) và **response** (status code, header, body).

- \`GET\` lấy dữ liệu, \`POST\` gửi dữ liệu mới.
- Status \`2xx\` là thành công, \`4xx\` là lỗi phía người gọi, \`5xx\` là lỗi phía máy chủ.
- Body thường là **JSON**: cặp khóa–giá trị, mảng, chuỗi, số, \`true/false\`, \`null\`.

## Ví dụ hoặc đoạn mã

Gọi API bằng curl (\`-i\` để xem cả status và header):

\`\`\`bash
curl -i https://api.github.com/zen
\`\`\`

Ví dụ cấu trúc JSON (tự đặt để minh họa, không phải kết quả thật):

\`\`\`json
{ "id": 42, "title": "Học HTTP", "done": false, "tags": ["api", "json"] }
\`\`\`

## Điều tôi đã hiểu

- Phân biệt được request và response.
- Biết đọc status code để đoán lỗi nằm ở đâu.

## Điều còn thắc mắc

- Khác nhau giữa 401 và 403 là gì?
- Khi nào nên dùng PUT thay vì PATCH?

## Thẻ ôn tập

Mỗi dòng dạng \`Câu hỏi :: Trả lời\` là một thẻ để ôn ở mục Ôn tập.

Status 4xx nghĩa là gì? :: Lỗi phía người gọi (request sai, thiếu quyền…).
Status 5xx nghĩa là gì? :: Lỗi phía máy chủ.

## Bài thực hành và kết quả

Bài tập: tự gọi một API công khai, ghi lại status code và một trường trong JSON.

Kết quả: _(điền sau khi tự chạy)_

## Việc cần làm tiếp theo

- Thử gửi request POST có body JSON.
- Đọc về webhook.`,
    skillIds: [],
    status: 'draft',
    pinned: false,
    favorite: false,
    review: null,
    deletedAt: null,
    isSample: true,
    createdAt: now,
    updatedAt: now,
  }

  const revisionId = makeId()
  const exampleId = makeId()
  const sampleSkill: Skill = {
    id: makeId(),
    name: 'Tóm tắt tài liệu học tập',
    identifier: 'summarizing-study-materials',
    description: 'Tóm tắt tài liệu thành ý chính, thuật ngữ và câu hỏi ôn tập để ghi thành bài học.',
    purpose: 'Mọi bài học tạo từ tài liệu có cùng cấu trúc, dễ ôn lại.',
    platforms: ['Claude Code', 'claude.ai'],
    whenToUse: '- Khi dán một bài viết hoặc tài liệu kỹ thuật cần ghi thành bài học.\n- Khi cần danh sách thuật ngữ và câu hỏi ôn tập.',
    instructions: SAMPLE_SKILL_INSTRUCTIONS,
    revisions: [
      {
        id: revisionId,
        label: 'r1',
        hash: contentHash(SAMPLE_SKILL_INSTRUCTIONS),
        version: '0.1',
        instructions: SAMPLE_SKILL_INSTRUCTIONS,
        savedAt: now,
      },
    ],
    currentRevisionId: revisionId,
    resources: [DOCS.bestPractices, DOCS.spec],
    examples: [
      {
        id: exampleId,
        title: 'Đoạn giới thiệu webhook',
        input:
          'Webhook là cơ chế để một hệ thống tự gửi HTTP POST tới URL bạn đăng ký khi có sự kiện, ví dụ khi có đơn hàng mới. Payload thường là JSON. Bên nhận cần trả về status 2xx để xác nhận đã nhận.',
        expected:
          '- Có đủ 3 phần: Tóm tắt, Thuật ngữ, Câu hỏi ôn tập.\n- Thuật ngữ có webhook, HTTP POST, payload.\n- Không thêm thông tin ngoài đoạn văn.',
      },
    ],
    testRuns: [],
    version: '0.1',
    limitations: 'Chưa thử nghiệm thực tế.',
    improvements: 'Viết 3 tình huống đánh giá, chạy baseline (không dùng skill) rồi so sánh với khi dùng skill.',
    status: 'drafting',
    verifiedRunId: null,
    previousVerification: null,
    topicId: topicByTitle('Cấu trúc và cách viết một skill'),
    deletedAt: null,
    isSample: true,
    createdAt: now,
    updatedAt: now,
  }

  const sampleWorkflow: Workflow = {
    id: makeId(),
    name: 'Ghi bài học từ tài liệu',
    problem:
      'Đọc tài liệu xong thường quên ghi lại, hoặc ghi không theo cấu trúc nên khó ôn. Cần một quy trình biến tài liệu thành bài học có tóm tắt, thuật ngữ và câu hỏi ôn tập.',
    status: 'building',
    topicId: topicByTitle('Xây dựng workflow có bước xử lý bằng AI'),
    tools: ['AI Learning Lab (form nhập tay)', 'LLM API qua server (chưa kết nối)', 'localStorage'],
    trigger: 'Tôi dán nội dung tài liệu vào màn hình "Ghi bài từ tài liệu".',
    input: 'Văn bản tài liệu (bài viết, ghi chú khóa học, transcript), nguồn hoặc URL, chủ đề dự kiến.',
    steps: [
      step(makeId(), {
        kind: 'action',
        title: 'Nhập nội dung tài liệu',
        tool: 'Form trong AI Learning Lab',
        description: 'Dán văn bản và ghi nguồn. Không để trống nội dung.',
      }),
      step(makeId(), {
        kind: 'ai',
        title: 'AI đề xuất bản tóm tắt',
        tool: 'LLM API qua server (chưa kết nối)',
        description: 'Đề xuất 5–7 ý chính. Kết quả chỉ là đề xuất, cần người kiểm tra.',
        prompt: SUMMARY_PROMPT,
        onError: 'Hết thời gian chờ hoặc lỗi API: báo lỗi, giữ dữ liệu đã nhập, chuyển sang nhập tay.',
        skillIds: [sampleSkill.id],
      }),
      step(makeId(), {
        kind: 'ai',
        title: 'AI rút ra thuật ngữ và câu hỏi ôn tập',
        tool: 'LLM API qua server (chưa kết nối)',
        description: 'Yêu cầu output JSON để bước sau kiểm tra được định dạng.',
        prompt: STUDY_AIDS_PROMPT,
        onError: 'JSON sai định dạng: không lưu tự động, chuyển sang chỉnh sửa tay.',
        skillIds: [sampleSkill.id],
      }),
      step(makeId(), {
        kind: 'condition',
        title: 'Kết quả AI hợp lệ?',
        condition: 'Output đúng định dạng JSON đã yêu cầu và không rỗng.',
        ifTrue: 'Chuyển sang bước kiểm tra.',
        ifFalse: 'Báo lỗi định dạng hoặc "Chưa kết nối AI"; chuyển sang nhập tay.',
      }),
      step(makeId(), {
        kind: 'human_review',
        title: 'Tôi kiểm tra, chỉnh sửa',
        description:
          'Đối chiếu với tài liệu gốc, sửa tóm tắt, bỏ thuật ngữ sai, thêm câu hỏi. Tick "Tôi đã kiểm tra" trước khi lưu.',
      }),
      step(makeId(), {
        kind: 'action',
        title: 'Lưu thành bài học',
        tool: 'AI Learning Lab (localStorage)',
        description: 'Tạo bài học trạng thái Nháp gồm các phần Tóm tắt, Thuật ngữ, Câu hỏi ôn tập.',
      }),
      step(makeId(), {
        kind: 'action',
        title: 'Gắn với chủ đề trong lộ trình',
        description: 'Chọn chủ đề; bài học được tính vào chủ đề đó.',
      }),
    ],
    output: 'Một bài học trong Sổ tay gồm tóm tắt, thuật ngữ và câu hỏi ôn tập, gắn với chủ đề trong lộ trình.',
    errorHandling:
      '- **Chưa kết nối AI:** bỏ qua bước AI, nhập tay.\n- **AI lỗi hoặc hết thời gian chờ:** báo lỗi, giữ nguyên dữ liệu đã nhập.\n- **Output sai định dạng:** không lưu tự động; chuyển sang chỉnh sửa tay.\n- **Lưu thất bại:** giữ nguyên bản đang soạn, báo lỗi cụ thể.',
    testData:
      'Đoạn văn khoảng 200 từ giải thích webhook. Kỳ vọng: 5 ý tóm tắt, ít nhất 3 thuật ngữ (webhook, HTTP POST, payload), 3 câu hỏi ôn tập.',
    testRuns: [],
    lessons: '',
    deletedAt: null,
    isSample: true,
    createdAt: now,
    updatedAt: now,
  }

  const sampleResource: Resource = {
    id: makeId(),
    title: 'Agent Skills overview (tài liệu chính thức)',
    url: DOCS.overview,
    kind: 'docs',
    status: 'to_read',
    topicId: topicByTitle('Claude Skills là gì và khi nào cần sử dụng'),
    rating: 0,
    notes: 'Ví dụ: tài liệu cần đọc cho chủ đề Claude Skills. Bấm "Tạo ghi chú từ tài liệu" khi bắt đầu đọc.',
    highlights: [],
    deletedAt: null,
    isSample: true,
    createdAt: now,
    updatedAt: now,
  }

  return {
    schemaVersion: 3,
    meta: { revision: 0, savedAt: now, lastBackupAt: null, lastBackupRevision: null },
    topics,
    notes: [sampleNote],
    skills: [sampleSkill],
    workflows: [sampleWorkflow],
    resources: [sampleResource],
    sessions: [],
    cards: [],
    activity: [],
  }
}

export function emptyData(now: ISODateTime): AppData {
  return {
    schemaVersion: 3,
    meta: { revision: 0, savedAt: now, lastBackupAt: null, lastBackupRevision: null },
    topics: [],
    notes: [],
    skills: [],
    workflows: [],
    resources: [],
    sessions: [],
    cards: [],
    activity: [],
  }
}
