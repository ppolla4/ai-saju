import express from "express";
import Anthropic from "@anthropic-ai/sdk";
import { calculateChart, ChartInputError, DEFAULT_RAT_HOUR_RULE, RAT_HOUR_RULES, targetYear, todayInfo, yearFlow } from "./saju.js";
import { CITIES, DEFAULT_CITY } from "./birthtime.js";
import { generateReading, ReadingError } from "./reading.js";
import { loadReport, saveReport } from "./store.js";
import { createDailyLimit } from "./limit.js";
import { reportHtml } from "./render.js";
import { pickLang, ui } from "./public/labels.js";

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
app.use(express.static("public"));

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
  const flow = yearFlow(chart._dayStem, targetYear());
  try {
    const today = todayInfo(chart._dayStem);
    const reading = await generateReading({ profile: input.profile, chart, flow, today, lang }, client);
    const { _dayStem, ...publicChart } = chart;
    const saved = await saveReport({ name: input.profile.name, lang, profile: input.profile, chart: publicChart, flow, reading });
    res.json({ id: saved.id, url: `/report/${saved.id}`, pdfUrl: `/report/${saved.id}.pdf`, chart: publicChart, flow, reading });
  } catch (err) {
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

async function findReport(id, res) {
  const record = await loadReport(id);
  if (!record) res.status(404).send("리포트를 찾을 수 없어요.");
  return record;
}

const issued = (record) => record.createdAt.slice(0, 10);

app.get("/report/:file", async (req, res) => {
  const isPdf = req.params.file.endsWith(".pdf");
  const record = await findReport(req.params.file.replace(/\.pdf$/, ""), res);
  if (!record) return;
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
}

export default app;
