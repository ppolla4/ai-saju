// 토스페이먼츠 결제. 키가 없으면 결제 없이 전체 풀이를 연다(출시 전·개발용).
// 환경 변수: TOSS_CLIENT_KEY(화면용), TOSS_SECRET_KEY(서버 전용, 절대 화면에 내보내지 않음), PRICE(기본 9800)
export const PRICE = Number(process.env.PRICE) || 9800;

export function paymentConfig(env = process.env) {
  const enabled = Boolean(env.TOSS_CLIENT_KEY && env.TOSS_SECRET_KEY);
  return { enabled, price: PRICE, clientKey: enabled ? env.TOSS_CLIENT_KEY : null };
}

export class PaymentError extends Error {}

/**
 * 결제 승인. 금액을 서버에서 다시 확인한 뒤 토스에 승인을 요청한다.
 * @returns {Promise<{paymentKey: string, method: string, approvedAt: string, totalAmount: number}>}
 */
export async function confirmPayment({ paymentKey, orderId, amount }, { env = process.env, fetchImpl = fetch } = {}) {
  if (Number(amount) !== PRICE) throw new PaymentError("결제 금액이 맞지 않아요.");
  const auth = Buffer.from(`${env.TOSS_SECRET_KEY}:`).toString("base64");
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
