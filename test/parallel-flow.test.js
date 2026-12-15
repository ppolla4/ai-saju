// 실제 화면 흐름: 맛보기가 먼저 오고, 나머지 조각은 리포트에 차례로 채워진다.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fakeClaude, partOfRequest } from "./fake-claude.js";

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "saju-par-"));
process.env.ANTHROPIC_API_KEY ||= "test-key";
process.env.DAILY_LIMIT ||= "10";
const { default: app } = await import("../server.js");
const { loadReport } = await import("../store.js");

const server = app.listen(0);
server.keepAliveTimeout = 1;
const base = `http://localhost:${server.address().port}`;
test.after(() => server.close());

const body = { name: "지수", gender: "female", birthDate: "1992-03-15", birthTime: "09:30", calendar: "solar", lang: "ko" };
const post = () => fetch(`${base}/api/reading`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

test("맛보기는 첫 조각이 끝나면 바로 오고, 나머지는 /api/report로 채워진다", async () => {
  // 월운 조각은 늦게 끝나게 해서 '쓰는 중' 상태를 본다.
  app.locals.anthropic = fakeClaude({ delay: (p) => (partOfRequest(p).kind === "monthly" ? 150 : 5) });
  const res = await post();
  const json = await res.json();
  assert.equal(res.status, 200);
  assert.equal(json.locked, false);
  assert.equal(json.reading.summary, "요약 한 줄");
  assert.ok(json.pending.length > 0);

  const pdfWhileWriting = fetch(`${base}/report/${json.id}`); // 다 될 때까지 기다렸다가 완성본
  let report;
  for (let i = 0; i < 50; i += 1) {
    report = await (await fetch(`${base}/api/report/${json.id}`)).json();
    if (!report.pending.length) break;
    await new Promise((r) => setTimeout(r, 20));
  }
  assert.deepEqual(report.pending, []);
  assert.equal(report.reading.report.monthly.length, json.flow.months.length);
  assert.ok(report.reading.report.monthly.every(Boolean));
  assert.equal(report.reading.report.wealth.howToGrow, "불리는 법 문장입니다.");
  const page = await pdfWhileWriting;
  assert.equal(page.status, 200);
  assert.equal(((await page.text()).match(/class="mcard"/g) || []).length, json.flow.months.length);
});

test("조각 하나가 계속 실패하면 남은 조각으로 표시하고, 다시 열 때 그 조각만 이어 쓴다", async () => {
  let broken = true;
  const client = fakeClaude({
    respond: (p) => (broken && partOfRequest(p).kind === "caution" ? { stop_reason: "end_turn", content: [{ type: "text", text: "x" }] } : null),
  });
  app.locals.anthropic = client;
  const json = await (await post()).json();
  let record;
  for (let i = 0; i < 50; i += 1) {
    await new Promise((r) => setTimeout(r, 20));
    record = await loadReport(json.id);
    if (record.pending.length === 1) break;
  }
  assert.deepEqual(record.pending, ["caution"]);
  await new Promise((r) => setTimeout(r, 30));

  broken = false;
  const before = client.calls.length;
  await fetch(`${base}/api/report/${json.id}`); // 다시 열면 이어 쓰기 시작
  for (let i = 0; i < 50 && (await loadReport(json.id)).pending.length; i += 1) await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual((await loadReport(json.id)).pending, []);
  assert.deepEqual(client.calls.slice(before).map((p) => partOfRequest(p).kind), ["caution"]);
});

test("'올해 안에'가 \"x\"로 오면 그 조각을 다시 쓰고, 예전 리포트도 열 때 고친다", async () => {
  const { sampleResult } = await import("./fake-claude.js");
  let xCount = 0;
  const client = fakeClaude({
    respond: (p) => {
      const part = partOfRequest(p);
      if (part.kind !== "action" || xCount >= 1) return null;
      xCount += 1;
      const data = sampleResult(part);
      data.startNow.thisYear = "x";
      return { stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ result: data }) }] };
    },
  });
  app.locals.anthropic = client;
  const json = await (await post()).json();
  for (let i = 0; i < 50 && (await loadReport(json.id)).pending.length; i += 1) await new Promise((r) => setTimeout(r, 20));
  const record = await loadReport(json.id);
  assert.equal(record.reading.report.startNow.thisYear, "올해 안에 할 일 문장입니다.");
  assert.equal(client.calls.filter((p) => partOfRequest(p).kind === "action").length, 2); // 한 번 더 씀

  // 이 검사 전에 'x'로 저장된 리포트는 열 때 그 조각만 다시 쓴다.
  const { updateReport } = await import("../store.js");
  await updateReport(json.id, (r) => ({ reading: { ...r.reading, report: { ...r.reading.report, startNow: { ...r.reading.report.startNow, thisYear: "x" } } } }));

  const again = fakeClaude();
  app.locals.anthropic = again;
  const page = await (await fetch(`${base}/report/${json.id}`)).text();
  assert.deepEqual(again.calls.map((p) => partOfRequest(p).kind), ["action"]);
  assert.match(page, /올해 안에 할 일 문장입니다/);
  assert.doesNotMatch(page, /<p>x<\/p>/);
  assert.deepEqual((await loadReport(json.id)).pending, []);
});

test("결제가 켜져 있으면 맛보기만 내보낸다", async () => {
  process.env.TOSS_CLIENT_KEY = "test_ck_x";
  process.env.TOSS_SECRET_KEY = "test_sk_x";
  try {
    app.locals.anthropic = fakeClaude();
    const json = await (await post()).json();
    assert.equal(json.locked, true);
    assert.deepEqual(Object.keys(json.reading).sort(), ["opening", "preview", "summary"]);
    assert.equal((await fetch(`${base}/api/report/${json.id}`)).status, 402);
  } finally {
    delete process.env.TOSS_CLIENT_KEY;
    delete process.env.TOSS_SECRET_KEY;
  }
});

test("결제가 켜져 있으면 결제 전엔 맛보기 조각만 쓰고, 결제 확인 뒤에 나머지를 쓴다", async () => {
  process.env.TOSS_CLIENT_KEY = "test_ck_x";
  process.env.TOSS_SECRET_KEY = "test_sk_x";
  const realFetch = globalThis.fetch;
  // 토스 승인 API만 가짜로 돌려준다(나머지 요청은 실제 시험 서버로).
  globalThis.fetch = (url, opts) => (String(url).startsWith("https://api.tosspayments.com")
    ? Promise.resolve({ ok: true, json: async () => ({ status: "DONE", paymentKey: "k", method: "카드", approvedAt: "t", totalAmount: 9800 }) })
    : realFetch(url, opts));
  try {
    const client = fakeClaude();
    app.locals.anthropic = client;
    const json = await (await post()).json();
    assert.equal(json.locked, true);
    await new Promise((r) => setTimeout(r, 100)); // 결제 전에 뒤에서 더 쓰는 조각이 없는지 본다
    assert.deepEqual(client.calls.map((p) => partOfRequest(p).kind), ["intro"]);
    const before = await loadReport(json.id);
    assert.ok(before.pending.length > 0);
    assert.ok(!before.pending.includes("intro"));

    const ok = await fetch(`${base}/api/payment/confirm`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentKey: "k", orderId: json.id, amount: 9800 }) });
    assert.equal(ok.status, 200);
    for (let i = 0; i < 50 && (await loadReport(json.id)).pending.length; i += 1) await new Promise((r) => setTimeout(r, 20));
    const after = await loadReport(json.id);
    assert.deepEqual(after.pending, []);
    assert.equal(after.paid, true);
    assert.equal(after.reading.report.wealth.howToGrow, "불리는 법 문장입니다.");
    const kinds = client.calls.map((p) => partOfRequest(p).kind);
    assert.equal(kinds.filter((k) => k === "intro").length, 1); // 맛보기는 다시 쓰지 않는다
    assert.ok(kinds.includes("monthly"));
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.TOSS_CLIENT_KEY;
    delete process.env.TOSS_SECRET_KEY;
  }
});
