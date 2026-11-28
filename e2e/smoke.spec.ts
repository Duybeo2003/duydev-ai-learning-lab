import { test, expect, openHome, screenshotPath, expectNoHorizontalOverflow } from './helpers.ts'

test('app mở vào trang Hôm nay, dữ liệu khởi đầu đúng và chụp ảnh giao diện', async ({ page }, info) => {
  await openHome(page)
  await expect(page.getByTestId('stat-topics-value')).toHaveText('0/12')
  await expect(page.getByTestId('stat-notes-value')).toHaveText('0')
  await expect(page.getByTestId('current-topic')).toContainText('Gợi ý bắt đầu: Nền tảng AI và mô hình ngôn ngữ')
  await expectNoHorizontalOverflow(page)
  const p = info.project.name
  await page.screenshot({ path: screenshotPath(`home-${p}`), fullPage: true })
  await page.screenshot({ path: screenshotPath(`home-top-${p}`) })
  await page.goto('/#/roadmap')
  await expect(page.getByTestId('roadmap-topic')).toHaveCount(12)
})
