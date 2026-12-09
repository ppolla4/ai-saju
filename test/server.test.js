import test from "node:test";
import assert from "node:assert/strict";
import { parseInput } from "../server.js";
import { generateReading, startReading, buildUserMessage, planParts, ReadingError, PART_SCHEMA } from "../reading.js";
import { fakeClaude, partOfRequest } from "./fake-claude.js";
import { calculateChart, yearFlow } from "../saju.js";

const valid = {
  name: "지수", gender: "female", birthDate: "1992-03-15", birthTime: "09:30",
  calendar: "solar", job: "직장인", interests: ["돈", "이직"], concern: "내년에 이직해도 될까요?",
};

test("정상 입력을 프로필과 생년 정보로 나눈다", () => {
  const { birth, profile } = parseInput(valid);
  assert.deepEqual(birth, {
    year: 1992, month: 3, day: 15, time: "09:30", calendar: "solar", leapMonth: false, city: "서울", ratHourRule: "yajasi",
  });
  const busan = parseInput({ ...valid, calendar: "lunar", leapMonth: true, city: "부산", ratHourRule: "jasi" }).birth;
  assert.equal(busan.leapMonth, true);
  assert.equal(busan.city, "부산");
  assert.equal(busan.ratHourRule, "jasi");
  assert.equal(profile.gender, "여성");
  assert.deepEqual(profile.interests, ["돈", "이직"]);
});

test("잘못된 입력은 한국어 메시지로 거절한다", () => {
  assert.throws(() => parseInput({ ...valid, name: "" }), ReadingError);
  assert.throws(() => parseInput({ ...valid, gender: "x" }), /성별/);
  assert.throws(() => parseInput({ ...valid, birthDate: "1992/03/15" }), /YYYY-MM-DD/);
  assert.throws(() => parseInput({ ...valid, birthTime: "25:00" }), /HH:MM/);
});

const chart = calculateChart({ year: 1992, month: 3, day: 15, time: "09:30" });
const flow = yearFlow(chart._dayStem, 2027);
const profile = parseInput(valid).profile;

test("풀이를 조각으로 나눈다: 본문 5조각 + 월운 6달씩", () => {
  const months = (n) => ({ months: Array.from({ length: n }, (_, i) => ({ label: `m${i}` })) });
  const ranges = (n) => planParts(months(n)).filter((p) => p.kind === "monthly").map((p) => [p.from, p.to]);
  assert.deepEqual(planParts(months(13)).slice(0, 5).map((p) => p.key), ["intro", "overview", "wealth", "caution", "action"]);
  assert.deepEqual(ranges(13), [[0, 4], [4, 9], [9, 13]]);
  assert.deepEqual(ranges(17), [[0, 6], [6, 11], [11, 17]]);
  assert.deepEqual(ranges(24), [[0, 6], [6, 12], [12, 18], [18, 24]]);
});

test("Claude 요청: 모든 조각이 같은 스키마·지시문·사주 데이터를 쓰고 그 앞부분을 캐시한다", async () => {
  const client = fakeClaude();
  const out = await generateReading({ profile, chart, flow }, client);
  assert.equal(client.calls.length, planParts(flow).length);
  for (const params of client.calls) {
    assert.equal(params.model, "claude-opus-5-5");
    assert.equal(params.fallbacks, "default");
    assert.equal(params.output_config.format.schema, PART_SCHEMA);
    assert.equal(params.output_config.effort, "medium");
    const [shared, guide] = params.messages[0].content;
    assert.deepEqual(shared.cache_control, { type: "ephemeral" });
    assert.equal(shared.text, client.calls[0].messages[0].content[0].text);
    assert.equal(guide.cache_control, undefined);
  }
  const shared = client.calls[0].messages[0].content[0].text;
  assert.match(shared, /경인\(庚寅\)/);
  assert.match(shared, /정미\(丁未\)/);
  assert.doesNotMatch(buildUserMessage({ profile, chart, flow }), /_dayStem/);
  // 합친 결과는 예전과 같은 모양
  assert.equal(out.summary, "요약 한 줄");
  assert.equal(out.report.overview, "전체 흐름 문장입니다.");
  assert.equal(out.report.wealth.howToGrow, "불리는 법 문장입니다.");
  assert.equal(out.report.concernAnswer, "고민 답 문장입니다.");
  assert.equal(out.report.nextMonth, "다음 달 문장입니다.");
  assert.equal(out.report.closing, "맺음말 문장입니다.");
  assert.equal(out.report.monthly.length, flow.months.length);
  assert.ok(out.report.monthly.every((m, i) => m.month === flow.months[i].label));
});

test("첫 조각(맛보기)을 먼저 보내고, 응답이 시작된 뒤 나머지를 한꺼번에 보낸다", async () => {
  const client = fakeClaude({ delay: (p) => (partOfRequest(p).kind === "intro" ? 30 : 5) });
  const job = startReading({ profile, chart, flow }, client);
  assert.equal(client.calls.length, 1); // 처음엔 intro 하나만
  assert.equal(partOfRequest(client.calls[0]).kind, "intro");
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(client.calls.length, planParts(flow).length); // 캐시가 써진 뒤 나머지가 동시에
  await job.done;
  // 나머지는 intro가 끝나기 전에 이미 시작됐다(= 병렬)
  assert.ok(client.log.indexOf("start:wealth") < client.log.indexOf("end:intro"));
});

test("조각이 끝날 때마다 알려 주고, 실패한 조각은 한 번 더 쓴다", async () => {
  let failedOnce = false;
  const client = fakeClaude({
    respond: (params) => {
      if (partOfRequest(params).kind === "wealth" && !failedOnce) {
        failedOnce = true;
        return { stop_reason: "end_turn", content: [{ type: "text", text: "not json" }] };
      }
      return null;
    },
  });
  const seen = [];
  const out = await generateReading({ profile, chart, flow }, client, { onPart: (part) => seen.push(part.key) });
  assert.equal(client.calls.length, planParts(flow).length + 1);
  assert.equal(out.report.wealth.howMoneyComes, "들어오는 길 문장입니다.");
  assert.deepEqual([...seen].sort(), planParts(flow).map((p) => p.key).sort());
});

test("only로 남은 조각만 이어 쓴다", async () => {
  const client = fakeClaude();
  const out = await generateReading({ profile, chart, flow }, client, { only: ["caution", "monthly-1"] });
  assert.deepEqual(client.calls.map((p) => partOfRequest(p).kind), ["caution", "monthly"]);
  assert.equal(out.report.concernAnswer, "고민 답 문장입니다.");
  assert.equal(out.report.monthly[0], null);
  assert.ok(out.report.monthly.filter(Boolean).length > 0);
});

test("거절, 잘림, 깨진 JSON, 다른 조각, 달 수 틀림은 두 번 시도 뒤 ReadingError로 바꾼다", async () => {
  const bad = (kind, body) => (p) => (partOfRequest(p).kind === kind ? body : null);
  const text = (t) => ({ stop_reason: "end_turn", content: [{ type: "text", text: t }] });
  for (const respond of [
    bad("intro", { stop_reason: "refusal", content: [] }),
    bad("wealth", { stop_reason: "max_tokens", content: [{ type: "text", text: "{" }] }),
    bad("caution", text("not json")),
    bad("action", text(JSON.stringify({ result: { part: "intro" } }))),
    bad("monthly", text(JSON.stringify({ result: { part: "monthly", monthly: [] } }))),
  ]) {
    await assert.rejects(generateReading({ profile, chart, flow }, fakeClaude({ respond })), ReadingError);
  }
});
