// 만세력 채점 문제 8개(서머타임, 옛 표준시, 자시, 입춘 경계, 윤달, 한국 음력, 도시 경도).
// 출처: sajuaedam.kro.kr/kit/check 에 공개된 문제와 정답(2026-12-02 확인).
import test from "node:test";
import assert from "node:assert/strict";
import { calculateChart } from "../saju.js";

const four = (c) => ["year", "month", "day", "hour"].map((k) => c.pillars[k].ganzhi.slice(0, 2)).join(" ");

test("1. 1988년 서머타임: 1시간 빼고 서울 경도 보정 → 임진시", () => {
  const c = calculateChart({ year: 1988, month: 7, day: 15, time: "10:30", city: "서울" });
  assert.equal(four(c), "무진 기미 신미 임진");
  assert.equal(c.correctedTime, "08:57");
});

test("2. 1954~1961년 옛 표준시(동경 127.5도) → 임진시", () => {
  const c = calculateChart({ year: 1958, month: 3, day: 10, time: "07:20", city: "서울" });
  assert.equal(four(c), "무술 을묘 병술 임진");
  assert.equal(c.correctedTime, "07:17");
});

test("3. 밤 11시 40분: 자시 방식 세 가지", () => {
  const base = { year: 1995, month: 3, day: 10, time: "23:40", city: "서울" };
  assert.equal(four(calculateChart({ ...base, ratHourRule: "jasi" })), "을해 기묘 신축 무자");
  assert.equal(four(calculateChart({ ...base, ratHourRule: "yajasi" })), "을해 기묘 경자 무자");
  assert.equal(four(calculateChart({ ...base, ratHourRule: "midnight" })), "을해 기묘 경자 병자");
});

test("4. 입춘(2026-02-04 05:02) 직전 → 아직 을사년 축월", () => {
  const c = calculateChart({ year: 2026, month: 2, day: 4, time: "04:50", city: "서울" });
  assert.equal(four(c), "을사 기축 기유 병인");
});

test("5. 입춘 직후 → 병오년 인월, 시주는 보정 시각 04:37 기준 인시", () => {
  const c = calculateChart({ year: 2026, month: 2, day: 4, time: "05:10", city: "서울" });
  assert.equal(four(c), "병오 경인 기유 병인");
});

test("6. 음력 2023년 윤2월 10일 → 양력 2023-03-31", () => {
  const c = calculateChart({ year: 2023, month: 2, day: 10, leapMonth: true, time: "12:00", calendar: "lunar", city: "서울" });
  assert.equal(c.solarDate, "2023-03-31");
  assert.equal(four(c), "계묘 을묘 무자 무오");
});

test("7. 양력 2012-05-05는 한국 음력 윤3월 15일", () => {
  const c = calculateChart({ year: 2012, month: 5, day: 5, time: "12:00", city: "서울" });
  assert.equal(c.lunarDate, "2012년 윤3월 15일");
  assert.equal(four(c), "임진 을사 병인 갑오");
});

test("8. 같은 시각이라도 서울은 병진시, 부산은 정사시", () => {
  const base = { year: 1992, month: 10, day: 24, time: "09:30" };
  assert.equal(four(calculateChart({ ...base, city: "서울" })), "임신 경술 계유 병진");
  assert.equal(four(calculateChart({ ...base, city: "부산" })), "임신 경술 계유 정사");
});

test("그해에 없는 윤달은 알아듣게 거절한다", () => {
  assert.throws(
    () => calculateChart({ year: 2023, month: 3, day: 10, leapMonth: true, time: null, calendar: "lunar" }),
    /윤3월/,
  );
});

test("계산 방식이 결과에 적힌다", () => {
  const c = calculateChart({ year: 1988, month: 7, day: 15, time: "10:30", city: "서울" });
  assert.match(c.method, /서머타임/);
  assert.match(c.method, /서울 경도 보정 −32분/);
  assert.match(c.method, /야자시/);
});
