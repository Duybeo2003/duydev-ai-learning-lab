import { expect, expectNoHorizontalOverflow, openHome, screenshotPath, test } from './helpers.ts'

test.describe('Giao diện máy tính và điện thoại', () => {
  test('điều hướng (thanh bên trái / tab dưới + "Thêm"), không tràn ngang ở các trang, chụp ảnh từng trang', async ({ page }, info) => {
    const p = info.project.name
    await openHome(page)
    const sidebar = page.getByRole('navigation', { name: 'Điều hướng chính' })
    if (await sidebar.isVisible()) {
      await sidebar.getByRole('link', { name: 'Lộ trình' }).click()
      await expect(page).toHaveURL(/#\/roadmap$/)
      await expect(sidebar.getByRole('link', { name: 'Lộ trình' })).toHaveAttribute('aria-current', 'page')
      await sidebar.getByRole('link', { name: 'Ghi chú' }).click()
    } else {
      // Điện thoại: tab dưới cùng; Skills/Workflow/Thùng rác/Dữ liệu nằm trong "Thêm".
      const tabs = page.getByRole('navigation', { name: 'Điều hướng', exact: true })
      await tabs.getByRole('button', { name: 'Thêm' }).click()
      const sheet = page.getByRole('dialog', { name: 'Các mục khác' })
      await sheet.getByRole('link', { name: 'Thùng rác' }).click()
      await expect(page).toHaveURL(/#\/trash$/)
      await expect(sheet).toHaveCount(0)
      await tabs.getByRole('link', { name: 'Ghi chú' }).click()
      await expect(tabs.getByRole('link', { name: 'Ghi chú' })).toHaveAttribute('aria-current', 'page')
    }
    await expect(page).toHaveURL(/#\/notes$/)
    await expectNoHorizontalOverflow(page)

    await page.locator('#notes').getByRole('link', { name: 'Ví dụ: Gọi API và đọc JSON response' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Ví dụ: Gọi API')
    await expect(page.locator('pre code.hljs').first()).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await page.screenshot({ path: screenshotPath(`note-detail-${p}`), fullPage: true })

    await page.goto('/#/skills')
    await page.locator('#skills').getByRole('link', { name: 'Tóm tắt tài liệu học tập' }).click()
    await expect(page.getByTestId('verification-none')).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await page.screenshot({ path: screenshotPath(`skill-detail-${p}`), fullPage: true })

    await page.goto('/#/workflows')
    await page.locator('#workflows').getByRole('link', { name: 'Ghi bài học từ tài liệu' }).click()
    await expect(page.getByTestId('diagram-step')).toHaveCount(7)
    await expectNoHorizontalOverflow(page)
    await page.screenshot({ path: screenshotPath(`workflow-detail-${p}`), fullPage: true })

    for (const [route, name] of [
      ['/#/notes', 'page-notes'],
      ['/#/roadmap', 'page-roadmap'],
      ['/#/skills', 'page-skills'],
      ['/#/workflows', 'page-workflows'],
      ['/#/trash', 'page-trash'],
      ['/#/data', 'page-data'],
      ['/#/notes/new', 'note-editor'],
      ['/#/skills/new', 'skill-editor'],
      ['/#/workflows/new', 'workflow-editor'],
      ['/#/capture', 'capture'],
    ] as const) {
      await page.goto(route)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expectNoHorizontalOverflow(page)
      await page.screenshot({ path: screenshotPath(`${name}-${p}`), fullPage: true })
    }
  })
})
