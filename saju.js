// 만세력 계산: 생년월일시 → 사주팔자, 오행 분포, 십성, 대상 연도의 연운·월운.
// AI는 이 결과만 받아서 풀이하고, 사주 자체를 계산하지 않는다.
import lunar from "lunar-javascript";
import KoreanLunarCalendar from "korean-lunar-calendar";
import { correctBirthTime, formatClock, DEFAULT_CITY } from "./birthtime.js";

const { Solar, Lunar, LunarUtil } = lunar;

const STEM_KO = { 甲: "갑", 乙: "을", 丙: "병", 丁: "정", 戊: "무", 己: "기", 庚: "경", 辛: "신", 壬: "임", 癸: "계" };
const BRANCH_KO = { 子: "자", 丑: "축", 寅: "인", 卯: "묘", 辰: "진", 巳: "사", 午: "오", 未: "미", 申: "신", 酉: "유", 戌: "술", 亥: "해" };
const ELEMENT_KO = { 木: "목", 火: "화", 土: "토", 金: "금", 水: "수" };
const TEN_GOD_KO = {
  比肩: "비견", 劫财: "겁재", 食神: "식신", 伤官: "상관", 偏财: "편재",
  正财: "정재", 七杀: "편관", 正官: "정관", 偏印: "편인", 正印: "정인",
};
const DAY_MASTER_IMAGE = {
  甲: "큰 나무", 乙: "풀과 꽃", 丙: "태양", 丁: "촛불", 戊: "큰 산",
  己: "논밭의 흙", 庚: "단단한 쇠", 辛: "보석", 壬: "큰 강", 癸: "빗물",
};

const ko = (char) => STEM_KO[char] ?? BRANCH_KO[char] ?? char;
const ganzhiKo = (gz) => `${ko(gz[0])}${ko(gz[1])}(${gz})`;
const tenGod = (dayStem, stem) => (stem === dayStem ? "비견" : TEN_GOD_KO[LunarUtil.SHI_SHEN[dayStem + stem]]);
const branchMainStem = (branch) => LunarUtil.ZHI_HIDE_GAN[branch][0];
const elementOfStem = (stem) => ELEMENT_KO[LunarUtil.WU_XING_GAN[stem]];
const elementOfBranch = (branch) => ELEMENT_KO[LunarUtil.WU_XING_ZHI[branch]];

export const RAT_HOUR_RULES = {
  yajasi: "야자시(밤 11시대는 그날 일주에 다음 날 자시)",
  jasi: "자시 일변경(밤 11시부터 다음 날 일주)",
  midnight: "자정 일변경(자정에 날짜를 바꿈)",
};
export const DEFAULT_RAT_HOUR_RULE = "yajasi";

/** 사용자에게 그대로 보여줄 수 있는 입력 오류. */
export class ChartInputError extends Error {}

const korean = new KoreanLunarCalendar();
const ymd = ({ year, month, day }) => `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

/** 한국천문연구원 기준 음력 → 양력. 없는 날짜(예: 그해에 없는 윤달)면 오류. */
function lunarToSolar(year, month, day, leapMonth) {
  const ok = korean.setLunarDate(year, month, day, leapMonth);
  const back = ok && korean.getLunarCalendar();
  if (!ok || back.year !== year || back.month !== month || back.day !== day || Boolean(back.intercalation) !== leapMonth) {
    throw new ChartInputError(leapMonth ? `${year}년에는 음력 윤${month}월 ${day}일이 없어요.` : "음력 날짜를 확인해 주세요. 없는 날짜일 수 있어요.");
  }
  return korean.getSolarCalendar();
}

/** 양력 → 한국천문연구원 기준 음력 표기. */
function solarToLunarText({ year, month, day }) {
  if (!korean.setSolarDate(year, month, day)) return null;
  const l = korean.getLunarCalendar();
  return `${l.year}년 ${l.intercalation ? "윤" : ""}${l.month}월 ${l.day}일`;
}

/**
 * @param {object} input
 * @param {number} input.year
 * @param {number} input.month
 * @param {number} input.day
 * @param {string|null} input.time  "HH:MM"(그때 한국 시계 시각) 또는 null(모름)
 * @param {"solar"|"lunar"} input.calendar  음력은 한국천문연구원 기준
 * @param {boolean} [input.leapMonth]  음력 윤달이면 true
 * @param {string} [input.city]  태어난 도시(경도 보정용, 기본 서울)
 * @param {"yajasi"|"jasi"|"midnight"} [input.ratHourRule]  밤 11시대 처리 방식
 */
export function calculateChart({ year, month, day, time, calendar = "solar", leapMonth = false, city = DEFAULT_CITY, ratHourRule = DEFAULT_RAT_HOUR_RULE }) {
  const timeKnown = Boolean(time);
  const rule = RAT_HOUR_RULES[ratHourRule] ? ratHourRule : DEFAULT_RAT_HOUR_RULE;
  const [hour, minute] = timeKnown ? time.split(":").map(Number) : [12, 0];
  const date = calendar === "lunar" ? lunarToSolar(year, month, day, Boolean(leapMonth)) : { year, month, day };
  const check = Solar.fromYmd(date.year, date.month, date.day);
  if (check.getYear() !== date.year || check.getMonth() !== date.month || check.getDay() !== date.day) {
    throw new ChartInputError("날짜를 확인해 주세요. 없는 날짜일 수 있어요.");
  }

  const fix = correctBirthTime({ ...date, hour, minute }, city);
  // 연·월주: 절기 시각(라이브러리는 중국 표준시 기준)과 같은 시간대로 맞춰서 판단한다.
  const b = fix.beijing;
  const seasonal = Solar.fromYmdHms(b.year, b.month, b.day, b.hour, b.minute, b.second).getLunar().getEightChar();
  // 일·시주: 태어난 도시의 지방시로 판단한다.
  const l = fix.local;
  const eight = Solar.fromYmdHms(l.year, l.month, l.day, l.hour, l.minute, l.second).getLunar().getEightChar();
  eight.setSect(rule === "jasi" ? 1 : 2);
  let hourGz = eight.getTime();
  if (rule === "midnight" && l.hour === 23) {
    // 자정 방식: 밤 11시대도 그날 0시의 자시와 같은 천간을 쓴다.
    hourGz = Solar.fromYmdHms(l.year, l.month, l.day, 0, 30, 0).getLunar().getEightChar().getTime();
  }
  const dayGz = timeKnown ? eight.getDay() : Solar.fromYmd(date.year, date.month, date.day).getLunar().getEightChar().getDay();
  const dayStem = dayGz[0];

  const raw = {
    year: seasonal.getYear(),
    month: seasonal.getMonth(),
    day: dayGz,
    hour: timeKnown ? hourGz : null,
  };

  const lm = Math.round(fix.longitudeMinutes);
  const method = timeKnown
    ? [
        fix.dst ? "서머타임 기간이라 1시간 뺌" : null,
        fix.meridian === 127.5 ? "당시 표준시(동경 127.5도) 적용" : null,
        `${fix.city} 경도 보정 ${lm <= 0 ? "−" : "+"}${Math.abs(lm)}분`,
        `보정 시각 ${formatClock(l)}`,
        RAT_HOUR_RULES[rule].split("(")[0],
        "절기는 한국 시각 기준",
      ].filter(Boolean).join(" · ")
    : "태어난 시간 모름: 시주 없이 계산 · 절기는 한국 시각 기준";

  const pillars = {};
  const elements = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 };
  for (const [name, gz] of Object.entries(raw)) {
    if (!gz) {
      pillars[name] = null;
      continue;
    }
    const [stem, branch] = gz;
    elements[elementOfStem(stem)] += 1;
    elements[elementOfBranch(branch)] += 1;
    pillars[name] = {
      ganzhi: ganzhiKo(gz),
      stem: { char: `${ko(stem)}(${stem})`, element: elementOfStem(stem), tenGod: tenGod(dayStem, stem) },
      branch: {
        char: `${ko(branch)}(${branch})`,
        element: elementOfBranch(branch),
        tenGod: tenGod(dayStem, branchMainStem(branch)),
      },
    };
  }
  pillars.day.stem.tenGod = "일간(나)";

  return {
    solarDate: ymd(date),
    lunarDate: solarToLunarText(date),
    timeKnown,
    correctedTime: timeKnown ? formatClock(l) : null,
    method,
    dayMaster: {
      char: `${ko(dayStem)}(${dayStem})`,
      element: elementOfStem(dayStem),
      image: DAY_MASTER_IMAGE[dayStem],
    },
    pillars,
    elements,
    _dayStem: dayStem,
  };
}

/** 풀이 대상 연도: 11월 이후면 다음 해를, 그 전이면 올해를 본다. */
export function targetYear(now = new Date()) {
  return now.getMonth() >= 10 ? now.getFullYear() + 1 : now.getFullYear();
}

/**
 * 결제(풀이) 시점에 따른 월별 운세 기간(사용자 결정 2026-12-05).
 * - 2026년(문 연 해) 12월: 그 12월부터 2028년 1월(음력 섣달)까지, 연운은 2027년. 14달
 * - 2027년부터: 그해 1월부터 결제한 달에서 1년 뒤 같은 달까지.
 *   예: 2027년 1월 → 2027.1~2028.1(13달), 5월 → 2027.1~2028.5(17달), 12월 → 2027.1~2028.12(24달, 2년치)
 */
export function readingPeriod(now = new Date()) {
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  if (y <= 2026) return { year: y + 1, from: { year: y, month: 12 }, to: { year: y + 2, month: 1 } };
  return { year: y, from: { year: y, month: 1 }, to: { year: y + 1, month: m } };
}

/** 설날(음력 1월 1일)의 양력 날짜(한국천문연구원 기준). */
function lunarNewYear(year) {
  return korean.setLunarDate(year, 1, 1, false) ? korean.getSolarCalendar() : null;
}

/**
 * 대상 연도의 연운과 from~to 월운(기본: 대상 연도 1월~음력 섣달이 든 다음 해 1월).
 * 각 달의 간지는 그 달 15일 기준 절기 월이고, 입춘 전·섣달·새해(다음 해 입춘 뒤) 달에는 note를 단다.
 */
export function yearFlow(dayStem, year, from = { year, month: 1 }, to = { year: year + 1, month: 1 }) {
  const yearGz = Solar.fromYmd(year, 6, 1).getLunar().getYearInGanZhiExact();
  const months = [];
  const seol = lunarNewYear(year + 1);
  const seolMonth = (year + 1) * 12; // 다음 해 1월(음력 섣달이 든 달, 0부터 센 달 번호)
  const end = to.year * 12 + to.month - 1;
  for (let k = from.year * 12 + from.month - 1; k <= end; k += 1) {
    const y = Math.floor(k / 12);
    const m = (k % 12) + 1;
    const lunar = Solar.fromYmd(y, m, 15).getLunar();
    const gz = lunar.getMonthInGanZhiExact();
    // 대상 연도 입춘 전의 달(지난해 12월, 1월)은 해의 간지가 아직 지난해다.
    const monthYearGz = lunar.getYearInGanZhiExact();
    const before = k < year * 12 + 1 && monthYearGz !== yearGz;
    const after = k > seolMonth && monthYearGz !== yearGz;
    months.push({
      label: `${y}년 ${m}월`,
      ...(before ? { note: `입춘 전이라 아직 지난해 ${ganzhiKo(monthYearGz)}년의 기운 아래에 있는 달` } : {}),
      ...(after ? { note: `입춘이 지나 새해 ${ganzhiKo(monthYearGz)}년의 기운으로 들어선 달` } : {}),
      ...(k === seolMonth ? { note: `음력 12월(섣달), ${ganzhiKo(yearGz)}년의 마지막 달${seol ? `. 설날은 ${y}년 ${seol.month}월 ${seol.day}일` : ""}` } : {}),
      ganzhi: ganzhiKo(gz),
      stemTenGod: tenGod(dayStem, gz[0]),
      branchTenGod: tenGod(dayStem, branchMainStem(gz[1])),
      element: `${elementOfStem(gz[0])}/${elementOfBranch(gz[1])}`,
    });
  }
  return {
    year,
    ganzhi: ganzhiKo(yearGz),
    stemTenGod: tenGod(dayStem, yearGz[0]),
    branchTenGod: tenGod(dayStem, branchMainStem(yearGz[1])),
    months,
  };
}

/** 오늘 날짜와 다음 달의 월운(다음 달 미리보기용). */
export function todayInfo(dayStem, now = new Date()) {
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 15);
  const gz = Solar.fromYmd(next.getFullYear(), next.getMonth() + 1, 15).getLunar().getMonthInGanZhiExact();
  return {
    date: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`,
    nextMonth: {
      label: `${next.getFullYear()}년 ${next.getMonth() + 1}월`,
      ganzhi: ganzhiKo(gz),
      stemTenGod: tenGod(dayStem, gz[0]),
      branchTenGod: tenGod(dayStem, branchMainStem(gz[1])),
    },
  };
}
