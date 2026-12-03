import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "saju-pay-"));
const { default: app } = await import("../server.js");
const { saveReport, loadReport, purgeOld } = await import("../store.js");
const { confirmPayment, paymentConfig, PaymentError, PRICE } = await import("../payment.js");
const { calculateChart, yearFlow } = await import("../saju.js");

const sample = JSON.parse(fs.readFileSync(new URL("./fixtures/reading.json", import.meta.url), "utf8"));
const { _dayStem, ...chart } = calculateChart({ year: 1992, month: 3, day: 15, time: "09:30" });
const server = app.listen(0);
const base = `http://localhost:${server.address().port}`;
test.after(() => server.close());

const withKeys = () => {
  process.env.TOSS_CLIENT_KEY = "test_ck_x";
  process.env.TOSS_SECRET_KEY = "test_sk_x";
};
const noKeys = () => {
  delete process.env.TOSS_CLIENT_KEY;
  delete process.env.TOSS_SECRET_KEY;
};

test("가격은 9,800원, 키가 없으면 결제 꺼짐", () => {
  assert.equal(PRICE, 9800);
  assert.equal(paymentConfig({}).enabled, false);
  const on = paymentConfig({ TOSS_CLIENT_KEY: "ck", TOSS_SECRET_KEY: "sk" });
  assert.equal(on.enabled, true);
  assert.equal(on.clientKey, "ck");
  assert.ok(!JSON.stringify(on).includes("sk\""), "비밀 키는 화면 설정에 없다");
});

test("결제 승인: 금액이 다르면 토스에 묻지도 않고 거절", async () => {
  let called = false;
  await assert.rejects(confirmPayment({ paymentKey: "k", orderId: "o", amount: 100 }, { fetchImpl: () => (called = true) }), PaymentError);
  assert.equal(called, false);
});

test("결제 승인: 비밀 키로 Basic 인증해 토스에 요청", async () => {
  let req;
  const fetchImpl = async (url, init) => {
    req = { url, init };
    return { ok: true, json: async () => ({ status: "DONE", paymentKey: "k", method: "카드", approvedAt: "t", totalAmount: 9800 }) };
  };
  const result = await confirmPayment({ paymentKey: "k", orderId: "o", amount: 9800 }, { env: { TOSS_SECRET_KEY: "sk" }, fetchImpl });
  assert.equal(req.url, "https://api.tosspayments.com/v1/payments/confirm");
  assert.equal(req.init.headers.Authorization, `Basic ${Buffer.from("sk:").toString("base64")}`);
  assert.equal(result.totalAmount, 9800);
});

test("결제가 켜져 있으면 결제 전 리포트는 잠기고, 결제 후 열린다", async () => {
  withKeys();
  try {
    const saved = await saveReport({ name: "지수", lang: "ko", chart, flow: yearFlow(_dayStem, 2027), reading: sample, paid: false });
    assert.equal((await fetch(`${base}/api/report/${saved.id}`)).status, 402);
    assert.equal((await fetch(`${base}/report/${saved.id}`)).status, 402);
    const cfg = await (await fetch(`${base}/api/config`)).json();
    assert.deepEqual(cfg, { paymentEnabled: true, price: 9800, clientKey: "test_ck_x", keyProblems: [] });

    const { updateReport } = await import("../store.js");
    await updateReport(saved.id, { paid: true });
    const open = await fetch(`${base}/api/report/${saved.id}`);
    assert.equal(open.status, 200);
    assert.ok((await open.json()).reading.report);
  } finally {
    noKeys();
  }
});

test("결제가 꺼져 있으면 그대로 열린다", async () => {
  noKeys();
  const saved = await saveReport({ name: "지수", chart, flow: yearFlow(_dayStem, 2027), reading: sample, paid: false });
  assert.equal((await fetch(`${base}/api/report/${saved.id}`)).status, 200);
});

test("1년 지난 리포트는 입력을 지우고 결제 기록만 남긴다", async () => {
  const old = await saveReport({ name: "옛날", profile: { name: "옛날" }, chart, flow: {}, reading: sample });
  const paidOld = await saveReport({ name: "결제", profile: { name: "결제" }, chart, flow: {}, reading: sample, payment: { totalAmount: 9800 } });
  const later = Date.now() + 400 * 24 * 3600 * 1000;
  await purgeOld(later);
  assert.equal(await loadReport(old.id), null);
  const kept = await loadReport(paidOld.id);
  assert.equal(kept.purged, true);
  assert.equal(kept.profile, undefined);
  assert.equal(kept.payment.totalAmount, 9800);
  assert.equal((await fetch(`${base}/report/${paidOld.id}`)).status, 404);
});

test("결제 키 점검: 공백·따옴표는 걷어 내고, 바뀐 키·위젯 키는 알려 준다", async () => {
  const { keyProblems, paymentConfig } = await import("../payment.js");
  assert.deepEqual(keyProblems({ TOSS_CLIENT_KEY: " test_ck_abc\n", TOSS_SECRET_KEY: '"test_sk_def"' }), []);
  assert.equal(paymentConfig({ TOSS_CLIENT_KEY: " test_ck_abc\n", TOSS_SECRET_KEY: "test_sk_def" }).clientKey, "test_ck_abc");
  assert.match(keyProblems({ TOSS_CLIENT_KEY: "test_sk_x", TOSS_SECRET_KEY: "test_ck_y" }).join(), /시크릿 키가 들어 있음.*클라이언트 키가 들어 있음/);
  assert.match(keyProblems({ TOSS_CLIENT_KEY: "test_gck_x", TOSS_SECRET_KEY: "test_gsk_y" }).join(), /결제위젯 키/);
  assert.match(keyProblems({ TOSS_CLIENT_KEY: "live_ck_x", TOSS_SECRET_KEY: "test_sk_y" }).join(), /섞여/);
  assert.deepEqual(keyProblems({}), []);
});
