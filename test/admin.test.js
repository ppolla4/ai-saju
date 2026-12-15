import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "saju-admin-"));
process.env.DATA_DIR = path.join(tmp, "reports");
process.env.METRICS_DIR = path.join(tmp, "metrics");
process.env.ADMIN_PASSWORD = "correct horse";
const { default: app } = await import("../server.js");
const { record, summarize, costUsd, sourceOf, kstDay, visitorId, purgeOldMetrics } = await import("../metrics.js");
const { rangeOf } = await import("../admin.js");

const server = app.listen(0);
const base = `http://localhost:${server.address().port}`;
test.after(() => server.close());
const auth = (pw) => ({ Authorization: `Basic ${Buffer.from(`admin:${pw}`).toString("base64")}` });

test("관리자 페이지는 비밀번호 없이 열리지 않는다", async () => {
  const none = await fetch(`${base}/admin/`);
  assert.equal(none.status, 401);
  assert.match(none.headers.get("www-authenticate"), /Basic/);
  assert.equal((await fetch(`${base}/admin/api/summary`)).status, 401);
  assert.equal((await fetch(`${base}/admin/`, { headers: auth("wrong") })).status, 401);
  const ok = await fetch(`${base}/admin/`, { headers: auth("correct horse") });
  assert.equal(ok.status, 200);
  assert.match(await ok.text(), /노스님사주 관리자/);
  assert.equal(ok.headers.get("cache-control"), "no-store");
});

test("ADMIN_PASSWORD가 없으면 관리자 페이지가 아예 없다", async () => {
  const saved = process.env.ADMIN_PASSWORD;
  delete process.env.ADMIN_PASSWORD;
  try {
    assert.equal((await fetch(`${base}/admin/`, { headers: auth("") })).status, 404);
  } finally {
    process.env.ADMIN_PASSWORD = saved;
  }
});

test("AI 비용을 모델 가격대로 계산한다", () => {
  // Opus 5.5: 입력 $4, 출력 $20 / 100만 토큰
  assert.equal(costUsd("claude-opus-5-5", { input_tokens: 1_000_000, output_tokens: 0 }), 4);
  assert.equal(costUsd("claude-opus-5-5", { input_tokens: 5000, output_tokens: 10000 }), 0.22);
  assert.equal(costUsd("claude-sonnet-5-5", { output_tokens: 1_000_000 }), 10);
  assert.equal(costUsd("모르는-모델", { input_tokens: 1_000_000 }), 4);
});

test("유입 경로를 알아보기 쉬운 이름으로 바꾼다", () => {
  assert.equal(sourceOf({ ref: "https://m.facebook.com/x" }), "facebook");
  assert.equal(sourceOf({ ref: "https://l.instagram.com/" }), "instagram");
  assert.equal(sourceOf({ ref: "https://www.threads.net/@ppolla2" }), "threads");
  assert.equal(sourceOf({ ref: "" }), "직접 방문");
  assert.equal(sourceOf({ ref: "https://saju.mongdol2.com/" }), "직접 방문");
  assert.equal(sourceOf({ ref: "https://m.facebook.com", utm: "FB_ad" }), "fb_ad");
});

test("방문자 번호는 IP를 숨기고 날마다 바뀐다", () => {
  const a = visitorId("1.2.3.4", "ua", Date.parse("2026-12-03T03:00:00Z"));
  assert.equal(a, visitorId("1.2.3.4", "ua", Date.parse("2026-12-03T05:00:00Z")));
  assert.notEqual(a, visitorId("1.2.3.4", "ua", Date.parse("2026-12-05T03:00:00Z")));
  assert.doesNotMatch(a, /1\.2\.3\.4/);
});

test("방문·클릭·풀이·결제를 모아 원가와 이익을 낸다", async () => {
  const t = Date.parse("2026-11-10T03:00:00Z");
  await record("visit", { vid: "a", first: true, src: "facebook" }, t);
  await record("visit", { vid: "a", first: false, src: "직접 방문" }, t + 1000);
  await record("visit", { vid: "b", first: true, src: "threads", app: true }, t);
  await record("click", { vid: "a", name: "start" }, t);
  await record("click", { vid: "a", name: "pay" }, t);
  await record("install", { vid: "b" }, t);
  await record("ai", { ok: true, part: "intro", model: "claude-opus-5-5", usd: 0.3, in: 3000, out: 10000 }, t);
  await record("ai", { ok: true, part: "overview", model: "claude-opus-5-5", usd: 0.2, in: 2000, out: 10000 }, t);
  await record("ai", { ok: false, part: "wealth", model: "claude-opus-5-5", usd: 0.1 }, t);
  await record("reading", { ok: true, ms: 20000, lang: "ko" }, t);
  await record("reading", { ok: false, lang: "ko" }, t);
  await record("payment", { amount: 9800, test: false }, t);
  await record("full", { ms: 30000 }, t);
  await record("full", { ms: 62000 }, t);
  await record("payment", { amount: 9800, test: true }, t);

  const settings = { usdKrw: 1000, renderMonthlyUsd: 0, domainYearlyKrw: 0, otherMonthlyKrw: 0, tossFeeRate: 0.05 };
  const s = await summarize({ fromDay: "2026-11-10", toDay: "2026-11-10", settings });
  assert.equal(s.traffic.visitors, 2);
  assert.equal(s.traffic.pageviews, 3);
  assert.deepEqual(s.traffic.sources, [["facebook", 1], ["threads", 1]]);
  assert.equal(s.revenue, 9800);
  assert.equal(s.payments, 1);
  assert.deepEqual(s.test, { payments: 1, amount: 9800 });
  assert.equal(s.cost.ai, 600); // (0.5 + 0.1)달러 × 1000원
  assert.equal(s.cost.fee, 490);
  assert.equal(s.profit, 9800 - 600 - 490);
  assert.equal(s.perReading.aiKrw, 600);
  assert.equal(s.perReading.previewKrw, 300); // 맛보기(intro) 조각만
  assert.equal(s.readings.ok, 1);
  assert.equal(s.readings.failed, 1);
  assert.equal(s.perReading.calls, 3);
  assert.equal(s.perReading.failedCalls, 1);
  assert.equal(s.perReading.avgIn, 5000);
  assert.equal(s.perReading.avgSec, 20);
  assert.equal(s.perReading.fullAvgSec, 46);
  assert.equal(s.perReading.fullMaxSec, 62);
  assert.equal(s.perReading.fullOver60, 1);
  assert.equal(s.app.installs, 1);
  assert.equal(s.app.appOpenVisitors, 1);
  assert.equal(s.funnel.find((f) => f.key === "pay").value, 1);
  assert.equal(s.daily.length, 1);
  assert.equal(s.daily[0].clicks, 2);
  assert.deepEqual(s.daily[0].clickBy, { start: 1, pay: 1 });

  // 다른 날짜는 섞이지 않는다
  const other = await summarize({ fromDay: "2026-11-11", toDay: "2026-11-12", settings });
  assert.equal(other.traffic.visitors, 0);
  assert.equal(other.daily.length, 2);
});

test("화면에서 보낸 통계가 대시보드에 잡힌다", async () => {
  const post = (body) => fetch(`${base}/api/t`, { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "Mozilla/5.0 test" }, body: JSON.stringify(body) });
  assert.equal((await post({ e: "visit", path: "/", ref: "https://m.facebook.com/", first: true })).status, 204);
  await post({ e: "click", name: "start" });
  await post({ e: "click", name: "<script>" }); // 허용되지 않은 이름은 버린다
  await post({ e: "install" });
  await new Promise((r) => setTimeout(r, 50));
  const res = await fetch(`${base}/admin/api/summary?range=today`, { headers: auth("correct horse") });
  const s = await res.json();
  assert.equal(s.range.toDay, kstDay(Date.now()));
  assert.ok(s.traffic.visitors >= 1);
  assert.ok(s.clicks.start >= 1);
  assert.equal(s.clicks["<script>"], undefined);
  assert.ok(s.app.installs >= 1);
});

test("기간 이름을 한국 날짜로 바꾼다", () => {
  const now = Date.parse("2026-12-03T20:00:00Z"); // 한국 12월 4일 새벽 5시
  assert.deepEqual(rangeOf("today", now), { fromDay: "2026-12-04", toDay: "2026-12-04" });
  assert.deepEqual(rangeOf("7d", now), { fromDay: "2026-11-28", toDay: "2026-12-04" });
  assert.deepEqual(rangeOf("month", now), { fromDay: "2026-12-01", toDay: "2026-12-04" });
});

test("2년 지난 통계 파일은 지운다", async () => {
  fs.writeFileSync(path.join(process.env.METRICS_DIR, "events-2023-01.jsonl"), "");
  assert.equal(await purgeOldMetrics(Date.parse("2026-12-03T00:00:00Z")), 1);
  assert.ok(fs.existsSync(path.join(process.env.METRICS_DIR, "events-2026-11.jsonl")));
});

test("풀이 1건은 1건으로, AI 비용은 조각마다 모두 잡힌다", async () => {
  const { fakeClaude } = await import("./fake-claude.js");
  process.env.ANTHROPIC_API_KEY ||= "test-key";
  const client = fakeClaude();
  app.locals.anthropic = client;
  const body = { name: "지수", gender: "female", birthDate: "1992-03-15", birthTime: "09:30", calendar: "solar", lang: "ko" };
  const json = await (await fetch(`${base}/api/reading`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json();
  for (let i = 0; i < 100; i += 1) {
    const r = await (await fetch(`${base}/api/report/${json.id}`)).json();
    if (!r.pending?.length) break;
    await new Promise((res) => setTimeout(res, 20));
  }
  await new Promise((res) => setTimeout(res, 50));
  const s = await (await fetch(`${base}/admin/api/summary?range=today`, { headers: auth("correct horse") })).json();
  assert.equal(s.readings.ok, 1);
  assert.equal(s.perReading.calls, client.calls.length);
  assert.ok(client.calls.length > 1);
});
