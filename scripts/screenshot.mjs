import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const base = process.env.PREVIEW_URL || "http://127.0.0.1:4173";
const out = "docs/screenshots";
await mkdir(out, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });

async function settle() {
  await page.waitForSelector('[data-testid="group-earlier"]', { timeout: 15000 });
  await page.waitForTimeout(400);
}

await page.goto(base, { waitUntil: "networkidle" });
await settle();
await page.screenshot({ path: out + "/01-history-three-groups.png", fullPage: false });

await page.click('[data-testid="history-collapse"]');
await page.waitForTimeout(300);
await page.screenshot({ path: out + "/02-history-collapsed.png", fullPage: false });
await page.click('[data-testid="history-expand"]');
await page.waitForTimeout(300);

await page.fill('input[placeholder="搜索标题"]', "会员");
await page.waitForTimeout(800);
await page.screenshot({ path: out + "/03-history-search.png", fullPage: false });
await page.fill('input[placeholder="搜索标题"]', "");
await page.waitForTimeout(800);

await page.click('[aria-label="更多操作"]');
await page.waitForSelector('[role="menu"]');
await page.screenshot({ path: out + "/04-row-menu.png", fullPage: false });
await page.click('text=重命名');
await page.waitForSelector('[aria-label="会话标题"]');
await page.fill('[aria-label="会话标题"]', "这是一个超过三十个字的历史会话标题用于验证前端截断提示是否正确显示");
await page.keyboard.press("Enter");
await page.waitForTimeout(300);
await page.screenshot({ path: out + "/05-rename-too-long.png", fullPage: false });
await page.keyboard.press("Escape");

await page.click('[data-testid="group-earlier"] button.conv-open');
await page.waitForTimeout(700);
await page.screenshot({ path: out + "/06-permission-notice.png", fullPage: false });

await browser.close();
console.log("screenshots done");
