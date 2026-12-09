import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "saju-"));
const { default: app } = await import("../server.js");
const { saveReport } = await import("../store.js");
const { calculateChart, yearFlow } = await import("../saju.js");

const sample = JSON.parse(fs.readFileSync(new URL("./fixtures/reading.json", import.meta.url), "utf8"));
const chart = calculateChart({ year: 1992, month: 3, day: 15, time: "09:30" });
const { _dayStem, ...publicChart } = chart;

const server = app.listen(0);
const base = `http://localhost:${server.address().port}`;
test.after(() => server.close());

test("저장된 리포트는 링크로 바로 열린다", async () => {
  const saved = await saveReport({ name: "지수", chart: publicChart, flow: yearFlow(_dayStem, 2027), reading: sample });

  const page = await fetch(`${base}/report/${saved.id}`);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /지수 님의<br>2027년 사주 풀이/);
  assert.match(html, /경\(庚\)/);
  assert.match(html, /2027년 1월 ~ 2028년 1월 월별 운세/);
  assert.equal((html.match(/class="mcard"/g) || []).length, 13);
});

test("없는 리포트나 이상한 id는 404", async () => {
  assert.equal((await fetch(`${base}/report/00000000-0000-0000-0000-000000000000`)).status, 404);
  assert.equal((await fetch(`${base}/report/..%2F..%2Fpackage`)).status, 404);
});

test("하루 횟수 제한: 3번까지 허용하고 다음 날 초기화", async () => {
  const { createDailyLimit } = await import("../limit.js");
  let now = new Date("2026-11-22T10:00:00Z");
  const limit = createDailyLimit(3, () => now);
  assert.deepEqual([1, 2, 3, 4].map(() => limit.take("1.2.3.4")), [true, true, true, false]);
  assert.equal(limit.take("5.6.7.8"), true);
  now = new Date("2026-11-23T10:00:00Z");
  assert.equal(limit.take("1.2.3.4"), true);
});

test("PDF 쪽수 세기: /Type /Page만 세고 /Pages는 빼기", async () => {
  const { countPages } = await import("../pdf.js");
  const fake = "<< /Type /Pages /Count 2 >> << /Type /Page /Parent 1 0 R >> << /Type/Page >>";
  assert.equal(countPages(Buffer.from(fake, "latin1")), 2);
});

test("빈 칸·'x' 자리표시는 PDF에 보이지 않는다", async () => {
  const { reportHtml } = await import("../render.js");
  const { isBlank, emptyFields } = await import("../reading.js");
  assert.equal(isBlank("x"), true);
  assert.equal(isBlank(" X "), true);
  assert.equal(isBlank("…"), true);
  assert.equal(isBlank("3·8", "lucky.numbers"), false);
  assert.equal(isBlank("올해 안에 통장을 나누십시오."), false);
  assert.deepEqual(emptyFields("action", { startNow: { thisWeek: ["좋은 행동입니다."], thisMonth: [], thisYear: "x" } }), ["startNow.thisMonth", "startNow.thisYear"]);
  const reading = structuredClone(sample);
  reading.report.startNow.thisYear = "x";
  const html = reportHtml({ name: "지수", chart: publicChart, flow: yearFlow(_dayStem, 2027), reading, lang: "ko", issuedAt: "2026-12-05" });
  assert.doesNotMatch(html, /<p>x<\/p>/);
});
