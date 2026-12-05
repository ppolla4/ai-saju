import test from "node:test";
import assert from "node:assert/strict";
import { calculateChart, yearFlow } from "../saju.js";
import { withMonthScores, dayMasterStrength } from "../monthscore.js";
import { generateReading, buildUserMessage } from "../reading.js";

// 사용자가 두 번 뽑아 등급이 달랐던 사주: 경신·임오·경오·신사(1980-06-26 10:48)
const birth = { year: 1980, month: 6, day: 26, time: "10:48" };
const chart = calculateChart(birth);
const scored = () => withMonthScores(yearFlow(chart._dayStem, 2027), chart);

test("원국 확인: 경신·임오·경오·신사, 신약", () => {
  assert.deepEqual(Object.values(chart.pillars).map((p) => p.ganzhi.slice(0, 2)), ["경신", "임오", "경오", "신사"]);
  assert.equal(dayMasterStrength(chart).strong, false);
});

test("열세 달 등급은 규칙으로 정해지고 늘 같다", () => {
  const f = scored();
  assert.deepEqual(f.months.map((m) => m.score), [4, 3, 3, 4, 3, 2, 4, 5, 4, 5, 3, 1, 4]);
  assert.deepEqual(f.goodMonths, ["2027년 1월", "2027년 8월", "2027년 10월"]);
  assert.deepEqual(f.cautionMonths, ["2027년 6월", "2027년 12월"]);
  assert.match(f.months[11].scoreWhy, /자오충/);
  assert.deepEqual(scored(), f);
});

test("자시 방식만 바꿔도(사시 출생) 등급이 같다", () => {
  for (const ratHourRule of ["jasi", "midnight"]) {
    const c = calculateChart({ ...birth, ratHourRule });
    assert.deepEqual(withMonthScores(yearFlow(c._dayStem, 2027), c).months.map((m) => m.score), scored().months.map((m) => m.score));
  }
});

test("AI가 다른 등급을 써도 같은 사주면 결과 등급은 같다(2번 실행)", async () => {
  const flow = scored();
  const fake = (score) => ({
    beta: { messages: { stream: () => ({ finalMessage: async () => ({
      stop_reason: "end_turn",
      content: [{ type: "text", text: JSON.stringify({ summary: "x", report: { monthly: flow.months.map((m) => ({ month: m.label, score, keyword: "k" })) } }) }],
    }) }) } },
  });
  const profile = { name: "지수" };
  const a = await generateReading({ profile, chart, flow }, fake(1));
  const b = await generateReading({ profile, chart, flow }, fake(5));
  assert.deepEqual(a.report.monthly.map((m) => m.score), flow.months.map((m) => m.score));
  assert.deepEqual(b.report.monthly.map((m) => m.score), a.report.monthly.map((m) => m.score));
});

test("AI에 넘기는 메시지에 고정 등급과 좋은 달·조심할 달이 들어간다", () => {
  const text = buildUserMessage({ profile: { name: "지수" }, chart, flow: scored() });
  assert.match(text, /"score": 1/);
  assert.match(text, /"goodMonths"/);
  assert.match(text, /"cautionMonths"/);
});

test("여러 사주에서 등급이 1~5로 고르게 나뉜다(모두 같은 점수인 사주 없음)", () => {
  for (let i = 0; i < 120; i += 1) {
    const c = calculateChart({ year: 1950 + ((i * 7) % 60), month: 1 + ((i * 5) % 12), day: 1 + ((i * 11) % 28), time: `${String((i * 3) % 24).padStart(2, "0")}:10` });
    const scores = withMonthScores(yearFlow(c._dayStem, 2027), c).months.map((m) => m.score);
    assert.ok(scores.every((s) => s >= 1 && s <= 5));
    assert.ok(new Set(scores).size > 1);
  }
});
