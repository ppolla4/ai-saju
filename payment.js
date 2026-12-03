// 토스페이먼츠 결제. 키가 없으면 결제 없이 전체 풀이를 연다(출시 전·개발용).
// 환경 변수: TOSS_CLIENT_KEY(화면용), TOSS_SECRET_KEY(서버 전용, 절대 화면에 내보내지 않음), PRICE(기본 9800)
export const PRICE = Number(process.env.PRICE) || 9800;

// 붙여 넣을 때 섞인 공백·따옴표를 걷어 낸다.
const clean = (v) => String(v ?? "").trim().replace(/^["']|["']$/g, "").trim();
const CLIENT_RE = /^(test|live)_ck_/;
const SECRET_RE = /^(test|live)_sk_/;

/** 키 상태 점검. 값은 내보내지 않고 무엇이 틀렸는지만 알려 준다. */
export function keyProblems(env = process.env) {
  const ck = clean(env.TOSS_CLIENT_KEY);
  const sk = clean(env.TOSS_SECRET_KEY);
  const problems = [];
  if (!ck && !sk) return problems;
  if (!CLIENT_RE.test(ck)) {
    problems.push(SECRET_RE.test(ck) ? "TOSS_CLIENT_KEY에 시크릿 키가 들어 있음" : /_gck_/.test(ck) ? "TOSS_CLIENT_KEY가 결제위젯 키(gck)임" : "TOSS_CLIENT_KEY가 test_ck_/live_ck_로 시작하지 않음");
  }
  if (!SECRET_RE.test(sk)) {
    problems.push(CLIENT_RE.test(sk) ? "TOSS_SECRET_KEY에 클라이언트 키가 들어 있음" : /_gsk_/.test(sk) ? "TOSS_SECRET_KEY가 결제위젯 키(gsk)임" : "TOSS_SECRET_KEY가 test_sk_/live_sk_로 시작하지 않음");
  }
  if (CLIENT_RE.test(ck) && SECRET_RE.test(sk) && ck.slice(0, 4) !== sk.slice(0, 4)) problems.push("테스트 키와 라이브 키가 섞여 있음");
  return problems;
}

export function paymentConfig(env = process.env) {
  const ck = clean(env.TOSS_CLIENT_KEY);
  const enabled = Boolean(ck && clean(env.TOSS_SECRET_KEY));
  return { enabled, price: PRICE, clientKey: enabled ? ck : null };
}

export class PaymentError extends Error {}

/**
 * 결제 승인. 금액을 서버에서 다시 확인한 뒤 토스에 승인을 요청한다.
 * @returns {Promise<{paymentKey: string, method: string, approvedAt: string, totalAmount: number}>}
 */
export async function confirmPayment({ paymentKey, orderId, amount }, { env = process.env, fetchImpl = fetch } = {}) {
  if (Number(amount) !== PRICE) throw new PaymentError("결제 금액이 맞지 않아요.");
  const auth = Buffer.from(`${clean(env.TOSS_SECRET_KEY)}:`).toString("base64");
  const res = await fetchImpl("https://api.tosspayments.com/v1/payments/confirm", {
    method: "POST",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
    body: JSON.stringify({ paymentKey, orderId, amount: PRICE }),
  });
  const json = await res.json();
  if (!res.ok || json.status !== "DONE") {
    throw new PaymentError(json.message || "결제를 승인하지 못했어요.");
  }
  return { paymentKey: json.paymentKey, method: json.method, approvedAt: json.approvedAt, totalAmount: json.totalAmount };
}
