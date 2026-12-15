// 관리자 대시보드용 통계 기록.
// 방문·클릭·앱 설치·AI 사용량·결제를 한 줄씩(JSON Lines) 월별 파일에 쌓고, 대시보드가 읽을 때 합산한다.
// 개인정보: IP·이름·생년월일은 저장하지 않는다. 방문자 구분은 '날짜별로 바뀌는 익명 번호'만 쓴다.
import fs from "node:fs/promises";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";

const DATA_DIR = process.env.DATA_DIR || "data/reports";
export const METRICS_DIR = process.env.METRICS_DIR || path.join(path.dirname(DATA_DIR), "metrics");

// ---------- 모델별 가격(USD / 100만 토큰). Claude 가격표 기준(2026-11). ----------
// cacheWrite는 5분 캐시 쓰기(입력가 × 1.25), cacheRead는 캐시 읽기 가격.
export const MODEL_PRICES = {
  "claude-opus-5-5": { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 },
  "claude-opus-5": { input: 5, output: 25, cacheWrite: 6.25, cacheRead: 0.5 },
  "claude-opus-4-8": { input: 5, output: 25, cacheWrite: 6.25, cacheRead: 0.5 },
  "claude-opus-4-7": { input: 5, output: 25, cacheWrite: 6.25, cacheRead: 0.5 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 },
  "claude-sonnet-5": { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.2 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01 },
};

/** 응답의 usage로 AI 비용(달러)을 계산한다. 모르는 모델은 Opus 5.5 가격으로 친다. */
export function costUsd(model, usage = {}) {
  const key = Object.keys(MODEL_PRICES).find((k) => String(model ?? "").startsWith(k)) ?? "claude-opus-5-5";
  const p = MODEL_PRICES[key];
  const n = (v) => Number(v) || 0;
  return (n(usage.input_tokens) * p.input + n(usage.output_tokens) * p.output
    + n(usage.cache_creation_input_tokens) * p.cacheWrite + n(usage.cache_read_input_tokens) * p.cacheRead) / 1e6;
}

// ---------- 비용 설정(환경 변수로 바꿀 수 있음) ----------
export function costSettings(env = process.env) {
  const num = (v, d) => (v != null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);
  return {
    usdKrw: num(env.USD_KRW, 1400), // 환율(원/달러)
    renderMonthlyUsd: num(env.RENDER_MONTHLY_USD, 7.25), // Render Starter $7 + 디스크 1GB $0.25
    domainYearlyKrw: num(env.DOMAIN_YEARLY_KRW, 20900), // 가비아 mongdol2.com 1년
    otherMonthlyKrw: num(env.OTHER_MONTHLY_KRW, 0), // 그 밖의 고정비(광고비 등)
    tossFeeRate: num(env.TOSS_FEE_RATE, 0.034), // 결제 수수료율(추정, 계약 수수료로 바꾸기)
  };
}

// ---------- 날짜(한국 시간) ----------
const KST = 9 * 3600 * 1000;
export const kstDay = (ms) => new Date(ms + KST).toISOString().slice(0, 10);
const monthOf = (day) => day.slice(0, 7);

// ---------- 익명 방문자 번호 ----------
let salt = null;
function getSalt() {
  if (salt) return salt;
  const file = path.join(METRICS_DIR, ".salt");
  try {
    if (existsSync(file)) salt = readFileSync(file, "utf8").trim();
  } catch { /* 새로 만든다 */ }
  if (!salt) {
    salt = randomBytes(16).toString("hex");
    try {
      mkdirSync(METRICS_DIR, { recursive: true });
      writeFileSync(file, salt);
    } catch { /* 저장 못 해도 동작은 한다 */ }
  }
  return salt;
}

/** 같은 날 같은 기기면 같은 번호, 날이 바뀌면 다른 번호. 원래 IP는 되살릴 수 없다. */
export function visitorId(ip, userAgent, now = Date.now()) {
  return createHash("sha256").update(`${getSalt()}|${kstDay(now)}|${ip}|${userAgent}`).digest("hex").slice(0, 16);
}

export const isBot = (ua = "") => /bot|crawl|spider|slurp|facebookexternalhit|preview|headless|lighthouse|python|curl|wget/i.test(ua);

// ---------- 유입 경로 분류 ----------
export function sourceOf({ ref, utm, host } = {}) {
  const u = String(utm ?? "").toLowerCase().trim();
  if (u) return u.replace(/[^a-z0-9_.-]/g, "").slice(0, 30) || "기타";
  let h = "";
  try { h = new URL(String(ref)).hostname.toLowerCase(); } catch { return "직접 방문"; }
  if (!h || (host && h === host) || h.endsWith("mongdol2.com")) return "직접 방문";
  const map = [["facebook", /facebook\.com$|fb\.com$|fb\.me$/], ["instagram", /instagram\.com$/], ["threads", /threads\.(net|com)$/],
    ["naver", /naver\.com$/], ["google", /google\./], ["daum", /daum\.net$|kakao\.com$/], ["youtube", /youtube\.com$|youtu\.be$/],
    ["토스", /tosspayments\.com$|toss\.im$/]];
  for (const [name, re] of map) if (re.test(h)) return name;
  return h.replace(/^www\./, "").slice(0, 40);
}

// ---------- 기록 ----------
let chain = Promise.resolve();

/** 이벤트 한 줄을 남긴다. 기록이 실패해도 서비스는 멈추지 않는다. */
export function record(type, fields = {}, now = Date.now()) {
  const line = JSON.stringify({ t: now, type, ...fields }) + "\n";
  const file = path.join(METRICS_DIR, `events-${monthOf(kstDay(now))}.jsonl`);
  chain = chain
    .then(() => fs.mkdir(METRICS_DIR, { recursive: true }))
    .then(() => fs.appendFile(file, line))
    .catch((err) => console.error("[통계 기록 실패]", err.message));
  return chain;
}

// 화면에서 보내도 되는 클릭 이름(그 밖의 값은 버린다)
export const CLICK_NAMES = ["start", "pay", "pdf", "report", "install", "lang", "again"];

// ---------- 합산 ----------
async function readEvents(fromDay, toDay) {
  const months = new Set();
  for (let d = new Date(`${fromDay}T00:00:00Z`); d <= new Date(`${toDay}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1, 1)) {
    months.add(d.toISOString().slice(0, 7));
  }
  months.add(monthOf(toDay));
  const events = [];
  for (const m of months) {
    let text = "";
    try { text = await fs.readFile(path.join(METRICS_DIR, `events-${m}.jsonl`), "utf8"); } catch { continue; }
    for (const line of text.split("\n")) {
      if (!line) continue;
      try {
        const e = JSON.parse(line);
        const day = kstDay(e.t);
        if (day >= fromDay && day <= toDay) events.push({ ...e, day });
      } catch { /* 깨진 줄은 건너뛴다 */ }
    }
  }
  return events;
}

function daysBetween(fromDay, toDay) {
  const out = [];
  for (let d = new Date(`${fromDay}T00:00:00Z`); d <= new Date(`${toDay}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

/**
 * 기간 합계를 만든다. fromDay·toDay는 한국 날짜(YYYY-MM-DD).
 * 금액은 모두 원(KRW). 테스트 결제는 매출에서 빼고 따로 센다.
 */
export async function summarize({ fromDay, toDay, settings = costSettings() }) {
  const events = await readEvents(fromDay, toDay);
  const days = daysBetween(fromDay, toDay);
  const blank = () => ({ visitors: new Set(), pageviews: 0, readings: 0, readingFails: 0, payments: 0, revenue: 0, aiKrw: 0, previewKrw: 0, installs: 0, appOpens: new Set(), clicks: {} });
  const byDay = Object.fromEntries(days.map((d) => [d, blank()]));
  const all = blank();
  const sources = {};
  const full = [];
  const tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, ms: 0, n: 0, calls: 0, failedCalls: 0, models: {} };
  let testPayments = 0;
  let testAmount = 0;
  const langs = {};

  for (const e of events) {
    const d = byDay[e.day];
    if (!d) continue;
    const both = (fn) => { fn(d); fn(all); };
    switch (e.type) {
      case "visit":
        both((x) => { x.pageviews += 1; x.visitors.add(e.vid); if (e.app) x.appOpens.add(e.vid); });
        if (e.first) sources[e.src || "직접 방문"] = (sources[e.src || "직접 방문"] ?? 0) + 1;
        break;
      case "click":
        both((x) => { x.clicks[e.name] = (x.clicks[e.name] ?? 0) + 1; });
        break;
      case "install":
        both((x) => { x.installs += 1; });
        break;
      // 풀이 1건(맛보기가 나왔는지). 시간은 맛보기가 화면에 뜰 때까지.
      case "reading":
        both((x) => { if (e.ok) x.readings += 1; else x.readingFails += 1; });
        if (e.ok) {
          tokens.ms += e.ms ?? 0; tokens.n += 1;
          langs[e.lang ?? "ko"] = (langs[e.lang ?? "ko"] ?? 0) + 1;
        }
        break;
      // Claude API 호출 1번(풀이 1건은 여러 조각으로 나눠 여러 번 부른다). 실패한 호출도 비용은 든다.
      case "ai": {
        const krw = (Number(e.usd) || 0) * settings.usdKrw;
        both((x) => { x.aiKrw += krw; if (e.part === "intro") x.previewKrw += krw; });
        tokens.calls += 1;
        if (!e.ok) tokens.failedCalls += 1;
        tokens.input += e.in ?? 0; tokens.output += e.out ?? 0; tokens.cacheRead += e.cr ?? 0; tokens.cacheWrite += e.cw ?? 0;
        tokens.models[e.model] = (tokens.models[e.model] ?? 0) + 1;
        break;
      }
      // 결제 확인부터 전체 풀이가 다 써질 때까지 걸린 시간.
      case "full":
        full.push(Number(e.ms) || 0);
        break;
      case "payment":
        if (e.test) { testPayments += 1; testAmount += Number(e.amount) || 0; break; }
        both((x) => { x.payments += 1; x.revenue += Number(e.amount) || 0; });
        break;
      default:
    }
  }

  const fixedPerDay = (settings.renderMonthlyUsd * settings.usdKrw + settings.otherMonthlyKrw) * 12 / 365 + settings.domainYearlyKrw / 365;
  const n = days.length;
  const cost = {
    ai: Math.round(all.aiKrw),
    server: Math.round(settings.renderMonthlyUsd * settings.usdKrw * 12 / 365 * n),
    domain: Math.round(settings.domainYearlyKrw / 365 * n),
    other: Math.round(settings.otherMonthlyKrw * 12 / 365 * n),
    fee: Math.round(all.revenue * settings.tossFeeRate),
  };
  cost.total = cost.ai + cost.server + cost.domain + cost.other + cost.fee;
  const clicks = all.clicks;

  return {
    range: { fromDay, toDay, days: n },
    settings,
    revenue: all.revenue,
    payments: all.payments,
    test: { payments: testPayments, amount: testAmount },
    cost,
    profit: all.revenue - cost.total,
    perReading: {
      aiKrw: all.readings ? Math.round(all.aiKrw / all.readings) : null,
      // 맛보기(intro)만의 원가. 결제 안 한 방문자는 이것만 든다(나머지는 결제 뒤에 씀).
      previewKrw: all.readings ? Math.round(all.previewKrw / all.readings) : null,
      avgIn: all.readings ? Math.round((tokens.input + tokens.cacheRead + tokens.cacheWrite) / all.readings) : null,
      avgOut: all.readings ? Math.round(tokens.output / all.readings) : null,
      calls: tokens.calls,
      failedCalls: tokens.failedCalls,
      avgSec: tokens.n ? Math.round(tokens.ms / tokens.n / 1000) : null,
      fullAvgSec: full.length ? Math.round(full.reduce((a, b) => a + b, 0) / full.length / 1000) : null,
      fullMaxSec: full.length ? Math.round(Math.max(...full) / 1000) : null,
      fullOver60: full.filter((ms) => ms > 60_000).length,
      models: tokens.models,
    },
    perPayment: {
      costKrw: all.payments ? Math.round(cost.total / all.payments) : null,
      profitKrw: all.payments ? Math.round((all.revenue - cost.total) / all.payments) : null,
    },
    traffic: {
      visitors: [...all.visitors].length,
      pageviews: all.pageviews,
      sources: Object.entries(sources).sort((a, b) => b[1] - a[1]).slice(0, 10),
    },
    funnel: [
      { key: "visitors", label: "방문자", value: [...all.visitors].length },
      { key: "start", label: "풀이 시작 버튼", value: clicks.start ?? 0 },
      { key: "readings", label: "맛보기 풀이 완료", value: all.readings },
      { key: "pay", label: "결제 버튼", value: clicks.pay ?? 0 },
      { key: "payments", label: "결제 완료", value: all.payments },
      { key: "pdf", label: "PDF 저장", value: clicks.pdf ?? 0 },
    ],
    app: {
      installClicks: clicks.install ?? 0,
      installs: all.installs,
      appOpenVisitors: [...all.appOpens].length,
    },
    readings: { ok: all.readings, failed: all.readingFails, langs },
    clicks,
    daily: days.map((day) => {
      const x = byDay[day];
      const fee = Math.round(x.revenue * settings.tossFeeRate);
      const dayCost = Math.round(x.aiKrw + fixedPerDay + fee);
      return {
        day, visitors: x.visitors.size, pageviews: x.pageviews, readings: x.readings, payments: x.payments,
        revenue: x.revenue, cost: dayCost, profit: x.revenue - dayCost, installs: x.installs, aiKrw: Math.round(x.aiKrw),
        clicks: Object.values(x.clicks).reduce((a, b) => a + b, 0), clickBy: x.clicks,
      };
    }),
  };
}

/** 개인정보처리방침의 보유 기간(2년)이 지난 통계 파일을 지운다. */
export async function purgeOldMetrics(now = Date.now()) {
  const cutoff = kstDay(now - 2 * 365 * 24 * 3600 * 1000).slice(0, 7);
  let names = [];
  try { names = await fs.readdir(METRICS_DIR); } catch { return 0; }
  let removed = 0;
  for (const name of names) {
    const m = /^events-(\d{4}-\d{2})\.jsonl$/.exec(name);
    if (m && m[1] < cutoff) { await fs.rm(path.join(METRICS_DIR, name), { force: true }); removed += 1; }
  }
  return removed;
}
