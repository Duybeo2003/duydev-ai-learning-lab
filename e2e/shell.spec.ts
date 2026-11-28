import { expect, expectNoHorizontalOverflow, screenshotPath, test } from './helpers.ts'

/** Bố cục ứng dụng mới (M1): Hôm nay là màn hình mở đầu, điều hướng theo trang, sáng/tối. */
test.describe('Bố cục ứng dụng (M1)', () => {
  test('mở app vào trang Hôm nay: việc tiếp theo, ghi nhanh, cần ôn nằm trong màn hình đầu; chụp sáng và tối', async ({ page }, info) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1, name: 'Học AI qua từng dự án thực tế' })).toBeVisible()
    const viewport = page.viewportSize()!
    for (const id of ['current-topic', 'today-capture-form']) {
      const box = await page.getByTestId(id).boundingBox()
      expect(box, id).not.toBeNull()
      expect(box!.y, `${id} bắt đầu trong màn hình đầu`).toBeLessThan(viewport.height)
    }
    await expectNoHorizontalOverflow(page)
    const height = await page.evaluate(() => document.documentElement.scrollHeight)
    test.info().annotations.push({ type: 'chiều dài trang Hôm nay', description: `${(height / viewport.height).toFixed(1)} màn hình (${height}px)` })
    await page.screenshot({ path: screenshotPath(`today-${info.project.name}`), fullPage: true })
    await page.screenshot({ path: screenshotPath(`today-top-${info.project.name}`) })

    await page.goto('/#/data')
    await page.getByRole('radio', { name: 'Tối' }).check()
    await expect(page.locator('html')).toHaveClass(/dark/)
    await page.goto('/')
    await expect(page.getByTestId('current-topic')).toBeVisible()
    await page.screenshot({ path: screenshotPath(`today-dark-${info.project.name}`), fullPage: true })
  })

  test('trình soạn dài: thanh "Lưu" dính đáy luôn thấy được, không bị thanh tab (điện thoại) che', async ({ page }) => {
    await page.goto('/#/notes/new')
    const save = page.getByRole('button', { name: 'Lưu ghi chú' })
    await expect(save).toBeVisible()
    const saveBox = (await save.boundingBox())!
    expect(saveBox.y + saveBox.height, 'nút Lưu nằm trong khung nhìn khi chưa cuộn').toBeLessThanOrEqual(page.viewportSize()!.height)
    const tabs = page.getByRole('navigation', { name: 'Điều hướng', exact: true })
    if (await tabs.isVisible()) {
      const tabBox = (await tabs.boundingBox())!
      expect(saveBox.y + saveBox.height, 'nút Lưu nằm trên thanh tab').toBeLessThanOrEqual(tabBox.y)
    }
    // Bấm được thật (không có phần tử nào chặn).
    await page.getByLabel('Tiêu đề').fill('[Dữ liệu thử] Lưu từ thanh dính')
    await save.click({ trial: true })
  })
})
