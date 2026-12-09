// HTML → PDF(A4). Playwright(Chromium)가 필요하다: npm i playwright && npx playwright install chromium
import { createRequire } from "node:module";

let browserPromise;

async function getBrowser() {
  const browser = await browserPromise;
  if (browser?.isConnected()) return browser;
  browserPromise = createRequire(import.meta.url)("playwright").chromium.launch();
  return browserPromise;
}

/** 리포트 PDF의 목표 쪽수. 풀이가 길어 넘치면 본문을 조금씩 줄여 이 안에 맞춘다. */
export const TARGET_PAGES = 7;
// 본문 축소 단계(1 = 원래 크기). 너무 작아지지 않도록 0.78에서 멈춘다.
const FIT_STEPS = [1, 0.96, 0.92, 0.88, 0.85, 0.82, 0.78];

/** PDF 바이트에서 쪽수를 센다(Chromium PDF는 쪽마다 /Type /Page 객체가 하나). */
export function countPages(pdf) {
  return (Buffer.from(pdf).toString("latin1").match(/\/Type\s*\/Page(?![s\w])/g) || []).length;
}

/**
 * HTML을 A4 PDF로. 쪽수가 maxPages를 넘으면 표지 뒤 본문(--fit)을 단계별로 줄여 다시 만든다.
 * 가장 작은 단계로도 넘치면 그 결과를 그대로 돌려준다.
 */
export async function renderPdf(html, { maxPages = TARGET_PAGES } = {}) {
  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    await page.setContent(html, { waitUntil: "networkidle" });
    let pdf;
    for (const fit of FIT_STEPS) {
      await page.evaluate((v) => document.documentElement.style.setProperty("--fit", String(v)), fit);
      pdf = await page.pdf({ format: "A4", printBackground: true });
      if (!maxPages || countPages(pdf) <= maxPages) break;
    }
    return pdf;
  } finally {
    await page.close();
  }
}
