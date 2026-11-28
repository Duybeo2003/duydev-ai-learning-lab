import { createNote, createSkill, expect, expectToast, openNoteMeta, readStore, recordSkillRun, test } from './helpers.ts'

test.describe('Kiểm chứng skill gắn với lần thử và bản nội dung', () => {
  test('chỉ lần thử có dùng skill + Đạt mới kiểm chứng được; không tự suy ra; sửa nội dung thì cần kiểm chứng lại', async ({ page }) => {
    await page.goto('/')
    const id = await createSkill(page, {
      name: 'Review pull request',
      platforms: 'Claude Code',
      instructions: '---\nname: reviewing-pull-requests\ndescription: Reviews pull requests for bugs.\n---\n\n# Review\n1. Đọc diff',
    })
    await expect(page.getByTestId('verification-none')).toBeVisible()

    // Chưa có lần thử: "Đã kiểm chứng" bị khóa trong trình soạn.
    await page.goto(`/#/skills/${id}/edit`)
    await expect(page.getByLabel('Trạng thái', { exact: true }).locator('option', { hasText: 'Đã kiểm chứng' })).toBeDisabled()

    // Lần thử ĐỐI CHỨNG đạt: vẫn không kiểm chứng được.
    await page.goto(`/#/skills/${id}`)
    await recordSkillRun(page, { mode: 'Đối chứng (không dùng skill)', outcome: 'Đạt', result: 'Không dùng skill vẫn tìm được 1 lỗi' })
    await expect(page.getByRole('button', { name: 'Dùng lần thử này để kiểm chứng' })).toHaveCount(0)
    await expect(page.getByText('Ý tưởng', { exact: true }).first()).toBeVisible()

    // Lần thử CÓ DÙNG SKILL đạt: trạng thái KHÔNG tự đổi.
    await recordSkillRun(page, { mode: 'Có dùng skill', outcome: 'Đạt', result: 'Tìm đúng 2 lỗi trong diff' })
    await expect(page.getByTestId('verification-none')).toBeVisible()
    await expect(page.getByTestId('run-summary')).toContainText('Có dùng skill: 1 lần (1 đạt). Đối chứng: 1 lần.')

    // Người dùng chủ động kiểm chứng bằng lần thử hợp lệ.
    await page.getByRole('button', { name: 'Dùng lần thử này để kiểm chứng' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Kiểm chứng bằng lần thử này' }).click()
    await expect(page.getByTestId('verification-ok')).toContainText('Đã kiểm chứng trên bản nội dung r1')
    const verifying = page.getByTestId('skill-run').filter({ hasText: 'Dùng để kiểm chứng' })
    await expect(verifying.getByRole('button', { name: 'Xóa' })).toBeDisabled()
    await page.goto('/#/overview')
    await expect(page.getByTestId('stat-skills-value')).toHaveText('1')

    // Sửa mô tả: không mất kiểm chứng.
    await page.goto(`/#/skills/${id}/edit`)
    await page.getByLabel('Mô tả', { exact: true }).fill('Tìm lỗi logic trong pull request.')
    await page.getByRole('button', { name: 'Lưu skill' }).click()
    await expect(page.getByTestId('verification-ok')).toBeVisible()

    // Sửa nội dung hướng dẫn: hộp thoại báo trước → Đang thử + Cần kiểm chứng lại; lịch sử còn.
    await page.goto(`/#/skills/${id}/edit`)
    await page.getByLabel('Nội dung hướng dẫn (SKILL.md)', { exact: true }).fill('---\nname: reviewing-pull-requests\ndescription: Reviews pull requests.\n---\n\n# Review\n1. Đọc diff\n2. Chạy test')
    await expect(page.getByTestId('instructions-changed')).toContainText('Bản cũ đã có lần thử nên sẽ được giữ')
    await page.getByRole('button', { name: 'Lưu skill' }).click()
    const warn = page.getByRole('dialog', { name: 'Nội dung đã kiểm chứng sẽ đổi' })
    await expect(warn).toBeVisible()
    await warn.getByRole('button', { name: 'Lưu và cần kiểm chứng lại' }).click()
    await expectToast(page, 'Nội dung mới cần kiểm chứng lại')
    await expect(page.getByText('Cần kiểm chứng lại').first()).toBeVisible()
    await expect(page.getByText('Đang thử', { exact: true }).first()).toBeVisible()
    await expect(page.getByTestId('revision-list').locator('li')).toHaveCount(2)
    await expect(page.getByTestId('skill-run')).toHaveCount(2)
    await expect(page.getByTestId('skill-run').first()).toContainText('(bản cũ)')
    await expect(page.getByRole('button', { name: 'Dùng lần thử này để kiểm chứng' })).toHaveCount(0)
    await page.goto('/#/overview')
    await expect(page.getByTestId('stat-skills-value')).toHaveText('0')
  })
})

test.describe('Liên kết kiến thức và xóa skill', () => {
  test('liên kết skill với ghi chú (hai phía) và với bước workflow; skill vào thùng rác giữ liên kết; xóa vĩnh viễn chỉ gỡ liên kết, giữ nội dung', async ({ page }) => {
    await page.goto('/')
    const skillId = await createSkill(page, { name: 'Tóm tắt cuộc họp' })
    const note1 = await createNote(page, { title: 'Ghi chú họp 1', body: 'Nội dung họp 1 giữ nguyên' })
    const note2 = await createNote(page, { title: 'Ghi chú họp 2', body: 'Nội dung họp 2 giữ nguyên' })

    // Phía bài học: chọn skill trong trình soạn.
    await page.goto(`/#/notes/${note1}/edit`)
    await openNoteMeta(page)
    await page.getByLabel('Skill liên quan', { exact: true }).selectOption({ label: 'Tóm tắt cuộc họp' })
    await page.getByRole('button', { name: 'Lưu ghi chú' }).click()
    await expect(page.getByTestId('note-skills')).toContainText('Tóm tắt cuộc họp')

    // Phía skill: hộp thoại "Liên kết bài học".
    await page.goto(`/#/skills/${skillId}`)
    await page.getByRole('button', { name: 'Liên kết bài học' }).click()
    const linkDialog = page.getByRole('dialog')
    await linkDialog.getByLabel('Ghi chú họp 2').check()
    await linkDialog.getByRole('button', { name: 'Lưu liên kết' }).click()
    await expect(page.getByTestId('skill-linked-notes')).toContainText('Ghi chú họp 1')
    await expect(page.getByTestId('skill-linked-notes')).toContainText('Ghi chú họp 2')
    await page.goto(`/#/notes/${note2}`)
    await expect(page.getByTestId('note-skills')).toContainText('Tóm tắt cuộc họp')

    // Bước workflow tham chiếu skill.
    await page.goto('/#/workflows/new')
    await page.getByLabel('Tên workflow').fill('Quy trình biên bản họp')
    await page.getByRole('button', { name: 'Thêm bước Xử lý' }).click()
    await page.getByRole('button', { name: 'Thêm bước AI' }).click()
    const steps = page.getByTestId('step-editor')
    await steps.nth(0).getByLabel('Tên bước').fill('Ghi âm cuộc họp')
    await steps.nth(1).getByLabel('Tên bước').fill('Tóm tắt bằng AI')
    await steps.nth(1).getByLabel('Prompt').fill('Tóm tắt cuộc họp thành 5 ý.')
    await steps.nth(1).getByLabel('Skill liên quan tới bước').selectOption({ label: 'Tóm tắt cuộc họp' })
    await page.getByRole('button', { name: 'Lưu workflow' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Quy trình biên bản họp' })).toBeVisible()
    const workflowUrl = page.url()
    await expect(page.getByTestId('diagram-skill-chip')).toContainText('Tóm tắt cuộc họp')
    await expect(page.getByTestId('step-detail').nth(1).getByRole('link', { name: 'Tóm tắt cuộc họp' })).toBeVisible()
    await page.goto(`/#/skills/${skillId}`)
    await expect(page.getByTestId('skill-linked-steps')).toContainText('Quy trình biên bản họp')

    // Chuyển skill vào thùng rác: hộp thoại nêu đúng số liên kết; liên kết còn nguyên để khôi phục.
    const before = await readStore(page)
    await page.getByRole('button', { name: 'Xóa', exact: true }).click()
    await expect(page.getByTestId('delete-skill-impact')).toContainText('2 ghi chú và 1 bước trong 1 workflow')
    await page.getByRole('dialog').getByRole('button', { name: 'Chuyển vào thùng rác' }).click()
    await expectToast(page, 'Đã chuyển skill vào thùng rác.')
    const trashed = await readStore(page)
    expect(trashed.notes.filter((n) => n.skillIds.includes(skillId))).toHaveLength(2)
    await page.goto(`/#/notes/${note1}`)
    await expect(page.getByTestId('note-skills')).toContainText('(trong thùng rác)')

    // Xóa vĩnh viễn từ Thùng rác: hộp thoại nêu số liên kết sẽ gỡ; chỉ gỡ liên kết, nội dung giữ nguyên.
    await page.goto('/#/trash')
    await page.getByTestId('trash-list').getByRole('button', { name: 'Xóa vĩnh viễn' }).click()
    await expect(page.getByRole('dialog')).toContainText('2 liên kết ở ghi chú, 1 liên kết ở bước workflow')
    await page.getByRole('dialog').getByRole('button', { name: 'Xóa vĩnh viễn' }).click()
    await expectToast(page, 'Đã xóa vĩnh viễn "Tóm tắt cuộc họp".')
    const after = await readStore(page)
    const strip = (o: Record<string, unknown>): Record<string, unknown> => {
      const { skillIds: _s, updatedAt: _u, steps, ...rest } = o
      return { ...rest, steps: Array.isArray(steps) ? steps.map((s) => strip(s as Record<string, unknown>)) : steps }
    }
    const rec = (items: unknown[]) => items as Array<Record<string, unknown>>
    expect(rec(after.notes).map(strip)).toEqual(rec(before.notes).map(strip))
    expect(rec(after.workflows).map(strip)).toEqual(rec(before.workflows).map(strip))
    expect(after.notes.every((n) => !n.skillIds.includes(skillId))).toBe(true)
    expect(after.skills.some((s) => s.id === skillId)).toBe(false)

    await page.goto(`/#/notes/${note1}`)
    await expect(page.getByText('Nội dung họp 1 giữ nguyên')).toBeVisible()
    await expect(page.getByText('Chưa liên kết skill nào.')).toBeVisible()
    await page.goto(workflowUrl)
    await expect(page.getByTestId('step-detail')).toHaveCount(2)
    await expect(page.getByText('Tóm tắt cuộc họp thành 5 ý.')).toBeVisible()
    await expect(page.getByTestId('diagram-skill-chip')).toHaveCount(0)
  })
})

test.describe('Workflow', () => {
  test('tạo workflow có bước AI (prompt), rẽ nhánh, người kiểm tra; xem sơ đồ; ghi lần chạy Thành công', async ({ page }) => {
    await page.goto('/#/workflows/new')
    await page.getByLabel('Tên workflow').fill('Phân loại email hỗ trợ')
    await page.getByLabel('Công cụ sử dụng').fill('n8n, Gmail')
    await page.getByLabel('Trigger (điều gì khởi động)', { exact: true }).fill('Có email mới vào hộp thư hỗ trợ')
    await page.getByLabel('Input (dữ liệu đầu vào)', { exact: true }).fill('Tiêu đề và nội dung email')
    await page.getByLabel('Output (kết quả mong muốn)', { exact: true }).fill('Email được gắn nhãn đúng')
    for (const kind of ['Xử lý', 'AI', 'Rẽ nhánh', 'Người kiểm tra']) {
      await page.getByRole('button', { name: `Thêm bước ${kind}` }).click()
    }
    const steps = page.getByTestId('step-editor')
    await steps.nth(0).getByLabel('Tên bước').fill('Lấy email mới')
    await steps.nth(1).getByLabel('Tên bước').fill('Phân loại bằng AI')
    await steps.nth(1).getByLabel('Prompt').fill('Phân loại email vào: lỗi, câu hỏi, góp ý. Trả về JSON.')
    await steps.nth(2).getByLabel('Tên bước').fill('Có cần trả lời gấp?')
    await steps.nth(2).getByLabel('Điều kiện').fill('Nhãn là "lỗi"')
    await steps.nth(2).getByLabel('Nếu đúng').fill('Báo cho tôi qua chat')
    await steps.nth(2).getByLabel('Nếu sai').fill('Để trong hàng chờ')
    await steps.nth(3).getByLabel('Tên bước').fill('Tôi duyệt nhãn')
    await page.getByRole('button', { name: 'Lưu workflow' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Phân loại email hỗ trợ' })).toBeVisible()
    await expect(page.getByTestId('diagram-step')).toHaveCount(4)
    await expect(page.getByTestId('workflow-diagram')).toContainText('Đúng: Báo cho tôi qua chat')
    await expect(page.getByTestId('step-detail')).toHaveCount(4)
    await expect(page.getByText('Phân loại email vào: lỗi, câu hỏi, góp ý. Trả về JSON.')).toBeVisible()
    await expect(page.getByText('Chưa có lần chạy nào được ghi lại')).toBeVisible()

    await page.getByRole('button', { name: 'Ghi lần chạy thử' }).click()
    const dialog = page.getByRole('dialog', { name: 'Ghi lần chạy thử' })
    await dialog.getByLabel('Chạy ở đâu').fill('n8n trên máy')
    await dialog.getByLabel('Kết quả thực tế').fill('3/3 email được gắn nhãn đúng')
    await dialog.getByLabel('Kết quả', { exact: true }).selectOption({ label: 'Thành công' })
    await dialog.getByRole('button', { name: 'Ghi lần chạy' }).click()
    await expectToast(page, 'Đã ghi lần chạy.')
    await expect(page.getByTestId('workflow-runs')).toContainText('3/3 email được gắn nhãn đúng')
    await page.goto('/#/overview')
    await expect(page.getByTestId('stat-workflows-value')).toHaveText('1')
  })
})
