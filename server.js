import express from "express";
import Anthropic from "@anthropic-ai/sdk";
import { calculateChart, ChartInputError, DEFAULT_RAT_HOUR_RULE, RAT_HOUR_RULES, readingPeriod, todayInfo, yearFlow } from "./saju.js";
import { CITIES, DEFAULT_CITY } from "./birthtime.js";
import { startReading, planParts, mergePart, blankParts, ReadingError } from "./reading.js";
import { withMonthScores } from "./monthscore.js";
import { loadReport, saveReport, updateReport, purgeOld } from "./store.js";
import { paymentConfig, keyProblems, confirmPayment, PaymentError } from "./payment.js";
import { createDailyLimit } from "./limit.js";
import { reportHtml } from "./render.js";
import { pickLang, ui } from "./public/labels.js";
import { record as track, purgeOldMetrics, costUsd, visitorId, isBot, sourceOf, CLICK_NAMES } from "./metrics.js";
import { createAdminRouter } from "./admin.js";

const app = express();
// 프록시(클라우드 호스팅) 뒤에서 실제 방문자 IP를 쓰려면 TRUST_PROXY=1
if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY) || true);
// 무료 서비스라 AI 비용을 지키기 위해 IP당 하루 풀이 횟수를 제한한다.
const dailyLimit = createDailyLimit(Number(process.env.DAILY_LIMIT) || 3);
// mongdol2.com, www.mongdol2.com 등 다른 주소로 들어오면 대표 주소로 보낸다.
const CANONICAL_HOST = process.env.CANONICAL_HOST;
app.get("/healthz", (req, res) => res.send("ok"));
app.use((req, res, next) => {
  if (!CANONICAL_HOST || !req.hostname || req.hostname === CANONICAL_HOST) return next();
  if (!req.hostname.endsWith("mongdol2.com")) return next();
  res.redirect(301, `https://${CANONICAL_HOST}${req.originalUrl}`);
});
app.use(express.json({ limit: "20kb" }));
// 관리자 대시보드(ADMIN_PASSWORD가 있을 때만 열림)
app.use("/admin", createAdminRouter());
app.use(express.static("public"));

// ---------- 방문·클릭·설치 기록(관리자 대시보드용) ----------
const trackLimit = createDailyLimit(500);
const short = (v, max) => String(v ?? "").slice(0, max);
app.post("/api/t", (req, res) => {
  res.status(204).end();
  const ua = req.get("user-agent") ?? "";
  if (isBot(ua) || !trackLimit.take(req.ip)) return;
  const b = req.body ?? {};
  const vid = visitorId(req.ip, ua);
  if (b.e === "visit") {
    const src = sourceOf({ ref: short(b.ref, 300), utm: short(b.utm, 40), host: req.hostname });
    track("visit", { vid, path: short(b.path, 60), src, first: b.first === true, app: b.app === true, lang: short(b.lang, 2) });
  } else if (b.e === "click" && CLICK_NAMES.includes(b.name)) {
    track("click", { vid, name: b.name });
  } else if (b.e === "install") {
    track("install", { vid });
  }
});

// 서버가 돌려주는 안내 문구(언어별).
const MSG = {
  ko: {
    name: "이름(또는 닉네임)을 적어 주세요.", gender: "성별을 골라 주세요.", date: "생년월일을 YYYY-MM-DD 형식으로 적어 주세요.",
    year: "1920년부터 2025년 사이의 생년만 볼 수 있어요.", time: "태어난 시간을 HH:MM 형식으로 적어 주세요.",
    badDate: "날짜를 확인해 주세요. 없는 날짜일 수 있어요.", limit: "오늘은 풀이를 충분히 받으셨어요. 내일 다시 찾아 주세요.",
    nokey: "서버에 Claude API 키가 설정되지 않았어요(ANTHROPIC_API_KEY).", busy: "요청이 몰려 있어요. 잠시 후 다시 시도해 주세요.",
    fail: "풀이 중 오류가 났어요. 다시 시도해 주세요.",
  },
  en: {
    name: "Please enter your name or a nickname.", gender: "Please choose a gender.", date: "Please enter your date of birth as YYYY-MM-DD.",
    year: "Birth years from 1920 to 2025 only.", time: "Please enter the time of birth as HH:MM.",
    badDate: "Please check the date. It may not exist.", limit: "You have had enough readings for today. Please come back tomorrow.",
    nokey: "The server has no Claude API key set (ANTHROPIC_API_KEY).", busy: "We're busy right now. Please try again shortly.",
    fail: "Something went wrong with the reading. Please try again.",
  },
  ja: {
    name: "お名前（ニックネーム）を入力してください。", gender: "性別を選んでください。", date: "生年月日を YYYY-MM-DD の形式で入力してください。",
    year: "1920年から2025年生まれの方のみご利用いただけます。", time: "生まれた時刻を HH:MM の形式で入力してください。",
    badDate: "日付をご確認ください。存在しない日付の可能性があります。", limit: "本日の鑑定回数の上限に達しました。また明日お越しください。",
    nokey: "サーバーに Claude API キーが設定されていません（ANTHROPIC_API_KEY）。", busy: "ただいま混み合っています。しばらくしてからお試しください。",
    fail: "鑑定中にエラーが発生しました。もう一度お試しください。",
  },
};
const msg = (lang, key) => MSG[pickLang(lang)][key];

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const clip = (value, max) => String(value ?? "").trim().slice(0, max);

/** 입력 검증. 잘못된 값이면 사용자에게 보여줄 한국어 메시지를 던진다. */
export function parseInput(body) {
  const lang = pickLang(body.lang);
  const name = clip(body.name, 20);
  if (!name) throw new ReadingError(msg(lang, "name"));
  const gender = body.gender === "male" ? "남성" : body.gender === "female" ? "여성" : null;
  if (!gender) throw new ReadingError(msg(lang, "gender"));
  const match = DATE_RE.exec(body.birthDate ?? "");
  if (!match) throw new ReadingError(msg(lang, "date"));
  const [year, month, day] = match.slice(1).map(Number);
  if (year < 1920 || year > 2025) throw new ReadingError(msg(lang, "year"));
  const time = body.birthTime ? String(body.birthTime) : null;
  if (time && !TIME_RE.test(time)) throw new ReadingError(msg(lang, "time"));
  const calendar = body.calendar === "lunar" ? "lunar" : "solar";
  const leapMonth = calendar === "lunar" && body.leapMonth === true;
  const city = CITIES[body.city] ? body.city : DEFAULT_CITY;
  const ratHourRule = RAT_HOUR_RULES[body.ratHourRule] ? body.ratHourRule : DEFAULT_RAT_HOUR_RULE;

  return {
    lang,
    birth: { year, month, day, time, calendar, leapMonth, city, ratHourRule },
    profile: {
      name,
      gender,
      birth: `${body.birthDate} ${time ?? "(시간 모름)"} ${calendar === "lunar" ? (leapMonth ? "음력 윤달" : "음력") : "양력"} · ${city} 출생`,
      job: clip(body.job, 30) || "적지 않음",
      interests: Array.isArray(body.interests) ? body.interests.map((i) => clip(i, 10)).slice(0, 5) : [],
      concern: clip(body.concern, 100) || "적지 않음",
    },
  };
}

const client = new Anthropic();

app.post("/api/reading", async (req, res) => {
  const lang = pickLang(req.body?.lang);
  let input;
  let chart;
  try {
    input = parseInput(req.body);
    chart = calculateChart(input.birth);
  } catch (err) {
    const message = err instanceof ReadingError || err instanceof ChartInputError ? err.message : msg(lang, "badDate");
    return res.status(400).json({ error: message });
  }

  if (!dailyLimit.take(req.ip)) {
    return res.status(429).json({ error: msg(lang, "limit") });
  }
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    return res.status(500).json({ error: msg(lang, "nokey") });
  }
  // 달 등급·좋은 달·조심할 달은 규칙으로 고정 계산해서 AI에 넘긴다(같은 사주면 늘 같은 등급).
  const period = readingPeriod();
  const flow = withMonthScores(yearFlow(chart._dayStem, period.year, period.from, period.to), chart);
  try {
    const today = todayInfo(chart._dayStem);
    const started = Date.now();
    const { _dayStem, ...publicChart } = chart;
    const pending = planParts(flow).map((p) => p.key);
    const saved = await saveReport({ name: input.profile.name, lang, profile: input.profile, chart: publicChart, flow, today, reading: {}, pending, paid: false });
    // 풀이는 여러 조각으로 동시에 쓰고, 무료 맛보기가 든 첫 조각(intro)이 끝나면 바로 응답한다.
    // 결제가 켜져 있으면 결제 전에는 맛보기(intro)만 쓰고, 나머지 조각은 결제가 확인된 뒤에 쓴다
    // (결제 안 한 방문자에게 전체 풀이 비용이 나가지 않게). 결제를 안 쓰면 바로 나머지도 쓴다.
    // 쓴 조각은 리포트에 저장되고, 화면은 /api/report/:id로 받아 간다.
    const pay = paymentConfig();
    const job = generateParts(saved.id, { profile: input.profile, chart, flow, today, lang }, pay.enabled ? ["intro"] : pending);
    await job.parts.get("intro");
    track("reading", { ok: true, lang, ms: Date.now() - started });
    const record = await loadReport(saved.id);
    const reading = record.reading;
    const base = { id: saved.id, url: `/report/${saved.id}`, pdfUrl: `/report/${saved.id}.pdf`, chart: publicChart, flow };
    if (!pay.enabled) return res.json({ ...base, reading, pending: record.pending, locked: false });
    // 결제 전에는 맛보기(요약·여는 말·세 마디)만 내보낸다.
    const { summary, opening, preview } = reading;
    res.json({ ...base, reading: { summary, opening, preview }, locked: true, price: pay.price });
  } catch (err) {
    track("reading", { ok: false, lang });
    if (err instanceof ReadingError) return res.status(502).json({ error: err.message });
    if (err instanceof Anthropic.AuthenticationError) {
      return res.status(500).json({ error: msg(lang, "nokey") });
    }
    if (err instanceof Anthropic.RateLimitError) {
      return res.status(429).json({ error: msg(lang, "busy") });
    }
    console.error(err);
    res.status(500).json({ error: msg(lang, "fail") });
  }
});

// 지금 쓰고 있는 리포트(id → 모든 조각이 끝나면 풀리는 약속)와 실패 횟수.
const writing = new Map();
const failures = new Map();
// 조각이 거듭 실패하면 비용이 새지 않게 이어 쓰기를 멈춘다(서버 재시작 시 초기화).
const MAX_RESUMES = 2;

/** 리포트 id의 풀이 조각들(keys)을 동시에 쓰고, 끝나는 대로 저장한다. */
function generateParts(id, input, keys) {
  const job = startReading(input, app.locals.anthropic ?? client, {
    only: keys,
    onUsage: ({ part, model, usage, stopReason }) => track("ai", {
      ok: stopReason === "end_turn", part, model, usd: costUsd(model, usage),
      in: usage?.input_tokens ?? 0, out: usage?.output_tokens ?? 0,
      cr: usage?.cache_read_input_tokens ?? 0, cw: usage?.cache_creation_input_tokens ?? 0,
    }),
    onPart: (part, data) => updateReport(id, (record) => ({
      reading: mergePart(record.reading, part, data, record.flow),
      pending: (record.pending ?? []).filter((k) => k !== part.key),
    })),
  });
  const done = job.done
    .catch((err) => {
      failures.set(id, (failures.get(id) ?? 0) + 1);
      console.error(`[풀이 조각 실패] ${id}`, err?.message ?? err);
    })
    .finally(() => writing.delete(id));
  writing.set(id, done);
  return job;
}

const writeFailed = (record) => Boolean(record.pending?.length) && !writing.has(record.id) && (failures.get(record.id) ?? 0) > MAX_RESUMES;

/**
 * 아직 안 써진 조각이 있는데 쓰는 중이 아니면(서버 재시작, 조각 실패) 이어서 쓴다.
 * @returns {Promise|null} 쓰는 중이면 끝날 때 풀리는 약속
 */
function resumeWriting(record) {
  if (!record.pending?.length) return null;
  if (writing.has(record.id)) return writing.get(record.id);
  if (!record.today || writeFailed(record)) return null; // 이 방식 이전에 만든 리포트이거나 거듭 실패
  generateParts(record.id, { profile: record.profile, chart: record.chart, flow: record.flow, today: record.today, lang: record.lang ?? "ko" }, record.pending);
  return writing.get(record.id);
}

/**
 * 다 쓴 리포트인데 칸이 비었거나 "x" 같은 자리표시만 남았으면 그 조각을 다시 쓸 차례로 돌린다.
 * (조각을 검사하기 전에 저장된 리포트 고치기. 거듭 실패하면 MAX_RESUMES에서 멈춘다.)
 */
async function repairBlank(record) {
  if (record.pending?.length || !record.today || !isOpen(record) || writing.has(record.id)) return record;
  if ((failures.get(record.id) ?? 0) > MAX_RESUMES) return record;
  const keys = blankParts(record.reading, record.flow);
  if (!keys.length) return record;
  console.warn(`[빈 칸 다시 쓰기] ${record.id}: ${keys.join(", ")}`);
  return (await updateReport(record.id, { pending: keys })) ?? record;
}

app.get("/api/config", (req, res) => {
  const { enabled, price, clientKey } = paymentConfig();
  res.json({ paymentEnabled: enabled, price, clientKey, keyProblems: keyProblems() });
});

const isOpen = (record) => !paymentConfig().enabled || record.paid === true;

/** 결제 승인: 토스 결제창이 successUrl로 돌려준 값을 서버에서 확인한다. orderId는 리포트 id. */
app.post("/api/payment/confirm", async (req, res) => {
  const { paymentKey, orderId, amount } = req.body ?? {};
  if (typeof paymentKey !== "string" || typeof orderId !== "string") return res.status(400).json({ error: "잘못된 요청이에요." });
  const record = await loadReport(orderId);
  if (!record) return res.status(404).json({ error: "리포트를 찾을 수 없어요." });
  if (record.paid) {
    resumeWriting(record);
    return res.json({ ok: true, id: record.id });
  }
  if (!paymentConfig().enabled) return res.status(400).json({ error: "결제가 아직 열려 있지 않아요." });
  try {
    const payment = await confirmPayment({ paymentKey, orderId, amount });
    const paid = await updateReport(record.id, { paid: true, payment });
    // 결제가 확인됐으니 이제 맛보기 말고 나머지 조각(전체 풀이)을 쓰기 시작한다.
    // 결제 뒤 전체 풀이가 끝날 때까지 걸린 시간을 남긴다(1분 안에 끝나야 함 → 관리자 대시보드에서 확인).
    const started = Date.now();
    resumeWriting(paid)?.then(async () => {
      const done = await loadReport(record.id);
      if (done?.pending?.length) return;
      const ms = Date.now() - started;
      track("full", { ms });
      if (ms > 60_000) console.warn(`[전체 풀이 1분 넘김] ${record.id}: ${Math.round(ms / 1000)}초`);
    }).catch(() => {});
    track("payment", { amount: payment.totalAmount, method: payment.method, test: /^test_/.test(String(process.env.TOSS_SECRET_KEY ?? "").trim().replace(/^["']/, "")) });
    res.json({ ok: true, id: record.id });
  } catch (err) {
    if (err instanceof PaymentError) return res.status(402).json({ error: err.message });
    console.error(err);
    res.status(500).json({ error: "결제 확인 중 오류가 났어요. 결제가 됐다면 고객센터로 알려 주세요." });
  }
});

/** 결제 후(또는 결제 미사용 시) 전체 풀이를 다시 불러온다. */
app.get("/api/report/:id", async (req, res) => {
  let record = await loadReport(req.params.id);
  if (!record || record.purged) return res.status(404).json({ error: "리포트를 찾을 수 없어요." });
  if (!isOpen(record)) return res.status(402).json({ error: "결제 후 볼 수 있어요.", locked: true });
  record = await repairBlank(record);
  resumeWriting(record);
  const pending = record.pending ?? [];
  res.json({ id: record.id, url: `/report/${record.id}`, pdfUrl: `/report/${record.id}.pdf`, chart: record.chart, flow: record.flow, reading: record.reading, pending, failed: writeFailed(record), lang: record.lang ?? "ko", locked: false });
});

async function findReport(id, res) {
  const record = await loadReport(id);
  if (!record || record.purged) {
    res.status(404).send("리포트를 찾을 수 없어요.");
    return null;
  }
  return record;
}

const issued = (record) => record.createdAt.slice(0, 10);

const WAIT_PAGE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="5"><title>풀이 마무리 중</title><p style="font-family:sans-serif;padding:24px">노스님이 풀이를 마무리하고 있습니다. 잠시 뒤 자동으로 다시 열립니다.</p>`;

app.get("/report/:file", async (req, res) => {
  const isPdf = req.params.file.endsWith(".pdf");
  let record = await findReport(req.params.file.replace(/\.pdf$/, ""), res);
  if (!record) return;
  if (!isOpen(record)) return res.status(402).type("html").send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>결제 후 열람</title><p style="font-family:sans-serif;padding:24px">결제 후 볼 수 있는 리포트예요. <a href="/">처음 화면으로</a></p>`);
  record = await repairBlank(record);
  // 아직 쓰는 조각이 있으면 다 될 때까지(최대 90초) 기다렸다가 완성본으로 만든다.
  const inProgress = resumeWriting(record);
  if (inProgress) {
    let timer;
    await Promise.race([inProgress, new Promise((r) => { timer = setTimeout(r, 90_000); })]);
    clearTimeout(timer);
    record = await loadReport(record.id);
  }
  if (record.pending?.length) return res.status(503).set("Retry-After", "5").type("html").send(WAIT_PAGE);
  const html = reportHtml({ ...record, lang: pickLang(record.lang), issuedAt: issued(record) });
  if (!isPdf) return res.type("html").send(html);
  try {
    const { renderPdf } = await import("./pdf.js");
    const pdf = await renderPdf(html);
    res.type("application/pdf");
    res.set("Content-Disposition", `attachment; filename="saju-report-${record.flow.year}.pdf"; filename*=UTF-8''${encodeURIComponent(ui(record.lang).pdfName(record.name, record.flow.year))}`);
    res.send(pdf);
  } catch (err) {
    console.error(err);
    res.status(500).send("PDF를 만들지 못했어요.");
  }
});

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) {
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, () => console.log(`노스님 사주 시제품: http://localhost:${port}`));
  for (const problem of keyProblems()) console.warn(`[결제 키 확인 필요] ${problem}`);
  // 보유 기간이 지난 리포트 정리(하루 한 번).
  const purge = () => Promise.all([purgeOld(), purgeOldMetrics()]).catch((err) => console.error(err));
  purge();
  setInterval(purge, 24 * 3600 * 1000).unref();
}

export default app;
