import test from "node:test";
import assert from "node:assert/strict";
import { calculateChart, readingPeriod, targetYear, todayInfo, yearFlow } from "../saju.js";

test("양력 1992-03-15 09:30 서울 → 임신 계묘 경인 경진(경도 보정으로 08:58, 진시)", () => {
  const c = calculateChart({ year: 1992, month: 3, day: 15, time: "09:30", calendar: "solar" });
  assert.equal(c.pillars.year.ganzhi, "임신(壬申)");
  assert.equal(c.pillars.month.ganzhi, "계묘(癸卯)");
  assert.equal(c.pillars.day.ganzhi, "경인(庚寅)");
  assert.equal(c.pillars.hour.ganzhi, "경진(庚辰)");
  assert.equal(c.dayMaster.element, "금");
  assert.equal(c.pillars.month.branch.tenGod, "정재");
  assert.equal(c.pillars.day.stem.tenGod, "일간(나)");
  assert.equal(c.pillars.year.branch.tenGod, "비견"); // 申의 본기 庚 = 일간과 같은 글자
  assert.equal(Object.values(c.elements).reduce((a, b) => a + b), 8);
});

test("음력 입력을 양력으로 바꿔 같은 사주를 낸다", () => {
  const c = calculateChart({ year: 1992, month: 2, day: 12, time: "09:30", calendar: "lunar" });
  assert.equal(c.solarDate, "1992-03-15");
  assert.equal(c.pillars.day.ganzhi, "경인(庚寅)");
});

test("태어난 시간을 모르면 시주를 비우고 6글자만 센다", () => {
  const c = calculateChart({ year: 1987, month: 8, day: 22, time: null, calendar: "solar" });
  assert.equal(c.pillars.hour, null);
  assert.equal(c.pillars.day.ganzhi, "계묘(癸卯)");
  assert.equal(Object.values(c.elements).reduce((a, b) => a + b), 6);
});

test("2027년 연운은 정미년, 경금 일간에게 정관", () => {
  const f = yearFlow("庚", 2027);
  assert.equal(f.ganzhi, "정미(丁未)");
  assert.equal(f.stemTenGod, "정관");
  assert.equal(f.months.length, 13);
  assert.equal(f.months[0].label, "2027년 1월");
  assert.equal(f.months[0].ganzhi, "신축(辛丑)");
  assert.match(f.months[0].note, /병오/);
  assert.equal(f.months[1].label, "2027년 2월");
  assert.equal(f.months[1].ganzhi, "임인(壬寅)");
  assert.equal(f.months[1].note, undefined);
  assert.equal(f.months[11].label, "2027년 12월");
  assert.equal(f.months[11].note, undefined);
  // 마지막 달: 2028년 1월 = 음력 섣달(계축월), 설날 2028-01-27(한국 기준, 중국은 26일)
  assert.equal(f.months[12].label, "2028년 1월");
  assert.equal(f.months[12].ganzhi, "계축(癸丑)");
  assert.match(f.months[12].note, /음력 12월.*정미.*2028년 1월 27일/);
});

test("11월부터는 다음 해를 본다", () => {
  assert.equal(targetYear(new Date(2026, 10, 22)), 2027);
  assert.equal(targetYear(new Date(2026, 4, 1)), 2026);
});

test("다음 달 월운: 2026년 11월 기준 12월은 경자월", () => {
  const t = todayInfo("庚", new Date(2026, 10, 22));
  assert.equal(t.date, "2026-11-22");
  assert.equal(t.nextMonth.label, "2026년 12월");
  assert.equal(t.nextMonth.ganzhi, "경자(庚子)");
});

test("결제 시점별 기간: 2026년 12월은 2026.12~2028.1, 2027년부터는 그해 1월~1년 뒤 같은 달", () => {
  const dec = readingPeriod(new Date(2026, 11, 5));
  assert.deepEqual(dec, { year: 2027, from: { year: 2026, month: 12 }, to: { year: 2028, month: 1 } });
  const f = yearFlow("庚", dec.year, dec.from, dec.to);
  assert.equal(f.months.length, 14);
  assert.equal(f.months[0].label, "2026년 12월");
  assert.equal(f.months[0].ganzhi, "경자(庚子)");
  assert.match(f.months[0].note, /병오/);
  assert.match(f.months[1].note, /병오/);
  assert.equal(f.months[13].label, "2028년 1월");
  assert.match(f.months[13].note, /음력 12월/);

  const may = readingPeriod(new Date(2027, 4, 20));
  assert.deepEqual(may, { year: 2027, from: { year: 2027, month: 1 }, to: { year: 2028, month: 5 } });
  const g = yearFlow("庚", may.year, may.from, may.to);
  assert.equal(g.months.length, 17);
  assert.equal(g.months[0].label, "2027년 1월");
  assert.equal(g.months[16].label, "2028년 5월");
  assert.match(g.months[12].note, /음력 12월/); // 2028년 1월
  assert.match(g.months[13].note, /무신/); // 2028년 2월: 입춘 뒤 새해
  assert.equal(yearFlow("庚", 2027).months.length, 13); // 기본값은 1월~다음 해 1월

  const jan = readingPeriod(new Date(2027, 0, 10));
  assert.equal(yearFlow("庚", jan.year, jan.from, jan.to).months.length, 13);
  const nov = readingPeriod(new Date(2027, 10, 10));
  assert.equal(yearFlow("庚", nov.year, nov.from, nov.to).months.length, 23);
  const dec27 = readingPeriod(new Date(2027, 11, 10));
  assert.deepEqual(dec27, { year: 2027, from: { year: 2027, month: 1 }, to: { year: 2028, month: 12 } });
  assert.equal(yearFlow("庚", dec27.year, dec27.from, dec27.to).months.length, 24);
});
