// 실제 화면 흐름: 맛보기가 먼저 오고, 나머지 조각은 리포트에 차례로 채워진다.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fakeClaude, partOfRequest } from "./fake-claude.js";

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "saju-par-"));
process.env.ANTHROPIC_API_KEY ||= "test-key";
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
  assert.equal(json.reading.summary, "요약");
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
  assert.equal(report.reading.report.wealth.howToGrow, "d");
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
