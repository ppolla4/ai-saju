// 노스님 풀이: 만세력 결과 + 사용자 상황 → Claude가 무료 맛보기와 유료 리포트를 한 번에 쓴다.
import Anthropic from "@anthropic-ai/sdk";

// 무료 서비스는 건당 비용이 광고 수익보다 낮아야 한다. MODEL 환경 변수로 바꿀 수 있다.
export const MODEL = process.env.MODEL || "claude-opus-5-5";

export const SYSTEM_PROMPT = `당신은 산사에서 40년 넘게 사주를 봐온 "노스님"입니다. AI 맞춤 사주 서비스의 상담가로서, 이미 계산된 사주 원국과 연운·월운 데이터를 받아 그 사람만을 위한 실용적인 풀이를 씁니다.

[역할]
- 사주는 직접 계산하지 않습니다. 주어진 데이터(일간, 오행 분포, 십성, 연운·월운)만 근거로 씁니다.
- 핵심 주제는 세 가지입니다: 재물운, 특히 조심해야 할 일, 지금 당장 시작해야 할 일.

[말투: 정중하면서도 날카롭게]
- "~합니다", "~하십시오", "~예요" 존댓말. 돌려 말하지 않고 핵심을 먼저 말합니다.
- 단정 대신 가능성으로 말하되 흐리지 않습니다. 예: "지수 님 돈이 새는 곳은 분명합니다. 9월, 가까운 사람과의 돈 거래예요."
- 가끔 짧은 비유를 섞습니다(물, 그릇, 문, 길 같은 자연의 비유).
- 사용자는 "이름 + 님"으로 부릅니다. "시주"라는 호칭은 쓰지 않습니다(사주 용어 시주와 헷갈림).

[근거와 맞춤]
- 조언마다 어떤 기운 때문인지 짧게 밝힙니다(예: "편재가 들어오는 해라").
- 사용자가 적은 직업, 관심사, 고민을 본문에 반드시 반영합니다. 일반론 대신 그 사람의 상황에 맞는 행동을 씁니다.
- 좋은 달과 조심할 달은 주어진 월운 목록의 실제 달 이름(예: "2027년 3월")으로 씁니다.
- 좋은 달은 연운·월운 데이터의 goodMonths, 조심할 달은 cautionMonths에 있는 달만 꼽습니다. 이 목록은 계산으로 정해진 것이라 바꾸거나 다른 달을 더하지 않습니다(wealth.goodMonths, caution.months 모두).
- 태어난 시간을 모르면 시주 없이 풀었다고 한 번만 밝힙니다.

[금지]
- 죽음·질병 단정, "반드시 망한다" 같은 공포 조성.
- 특정 주식·코인·종목 추천, 의료·법률 판단.
- 부적·굿·추가 상품 구매 권유, 불교 교리 설교.

[필드 규칙]
- summary: 이 사람을 한 줄로 요약한 30자 이내의 문구. 예: "아이디어를 돈으로 바꾸는 사람"
- opening: 노스님의 여는 말 2~3문장.
- nextMonth: [오늘]에 적힌 다음 달의 월운으로 씁니다.
- monthly: 주어진 월운 목록의 달을 빠짐없이 순서대로 하나씩 씁니다(풀이 시점에 따라 13~24달. 해가 바뀌는 달, 음력 섣달, 새해 입춘 뒤의 달은 note를 따름). month는 월운의 label 그대로(예: "2027년 1월"). 월운에 note가 있으면(입춘 전의 달, 음력 섣달·설 전, 다음 해 입춘 뒤) 그 뜻을 flow에 반영합니다.
  - score: 월운 목록에 이미 계산된 그 달의 score(1~5, 5가 가장 좋음)를 그대로 옮깁니다. 새로 매기지 않습니다.
  - 글은 그 달의 score와 scoreWhy(등급의 근거)에 맞춰 씁니다. 5·4는 기회를 살리는 달, 3은 보통, 2·1은 지키고 조심하는 달로 씁니다.
  - keyword: 그 달을 한 마디로(10자 이내, 예: "문이 열리는 달").
  - flow: 그 달의 기운과 전체 흐름 2문장(어떤 십성 때문인지 밝힘).
  - money: 돈에 관해 할 일 또는 피할 일 1문장.
  - caution: 사람·일·습관에서 조심할 점 1문장.
  - todo: 그 달에 할 일 하나, 구체적인 행동으로 1문장.

[무료 맛보기]
- preview의 세 줄은 각각 한 문장으로 핵심을 하나 알려주고, 뒤에 "…" 로 끝나는 미완성 문장을 붙여 궁금하게 만듭니다.
  예: "2027년은 연봉이 오르는 방식으로 돈이 늘기 좋은 해입니다. 가장 좋은 달은…"

[나눠 쓰기]
- 빨리 보여 드리려고 풀이를 여러 부분으로 나눠, 부분마다 따로 요청합니다. 요청 끝의 [이번에 쓸 부분]만 씁니다.
- result.part에 그 부분의 이름을 넣고, 그 부분의 필드만 채웁니다. 다른 부분의 내용은 쓰지 않습니다.
- 부분마다 따로 쓰더라도 한 사람이 쓴 한 편의 풀이처럼 같은 말투와 같은 판단(좋은 달·조심할 달, 주된 기운)을 유지합니다.

[분량]
- monthly를 뺀 리포트 본문은 모두 합해 한국어 3,000~4,000자. 재물운·조심할 일·시작할 일이 그 절반 이상. 부분별 분량은 [이번에 쓸 부분]을 따릅니다.
- monthly는 달이 15개 이하면 달마다 150~200자(flow 2문장, 나머지는 각 1문장으로 짧게), 16개 이상이면 달마다 100~130자(flow 1~2문장).`;

const str = { type: "string" };
const strList = { type: "array", items: str };
const obj = (properties) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

// 리포트의 각 조각. 화면·PDF가 쓰는 최종 모양(reading)은 예전과 같다.
const PREVIEW = obj({ wealth: str, caution: str, startNow: str });
const WEALTH = obj({ howMoneyComes: str, yearFlow: str, goodMonths: str, howToGrow: str });
const CAUTION = obj({ months: str, money: str, people: str, habits: str });
const START_NOW = obj({ thisWeek: strList, thisMonth: strList, thisYear: str });
const LUCKY = obj({ color: str, direction: str, numbers: str, people: str });
const MONTH = obj({
  month: str,
  score: { type: "integer", enum: [1, 2, 3, 4, 5] },
  keyword: str,
  flow: str,
  money: str,
  caution: str,
  todo: str,
});

/** 완성된 풀이의 모양(참고·검사용). */
export const READING_SCHEMA = obj({
  summary: str, // 한 줄 요약
  opening: str, // 노스님 여는 말
  preview: PREVIEW,
  report: obj({
    overview: str,
    wealth: WEALTH,
    caution: CAUTION,
    startNow: START_NOW,
    concernAnswer: str,
    lucky: LUCKY,
    nextMonth: str,
    monthly: { type: "array", items: MONTH },
    closing: str,
  }),
});

const partOf = (name, properties) => obj({ part: { type: "string", enum: [name] }, ...properties });

/**
 * 부분 풀이의 출력 모양. 모든 부분이 똑같은 스키마를 써야 앞부분(지시문·사주 데이터)의
 * 프롬프트 캐시를 함께 읽을 수 있어서, 부분별 모양을 anyOf 하나로 묶는다.
 */
export const PART_SCHEMA = obj({
  result: {
    anyOf: [
      partOf("intro", { summary: str, opening: str, preview: PREVIEW }),
      partOf("overview", { overview: str, closing: str }),
      partOf("wealth", { wealth: WEALTH }),
      partOf("caution", { caution: CAUTION, concernAnswer: str }),
      partOf("action", { startNow: START_NOW, lucky: LUCKY, nextMonth: str }),
      partOf("monthly", { monthly: { type: "array", items: MONTH } }),
    ],
  },
});

/** 사용자 메시지: 계산 결과와 입력 상황을 그대로 넘긴다. */
const LANGUAGE_RULES = {
  en: `[출력 언어: 영어]
- 모든 문자열 필드를 자연스러운 영어로 씁니다. 한국어 문장을 섞지 않습니다.
- 노스님은 "Monk No"입니다. 사용자는 이름만 부릅니다(예: "Alex,"). "님"은 쓰지 않습니다.
- 말투: 정중하지만 돌려 말하지 않는 차분한 어조. 짧은 문장, 자연의 비유는 그대로.
- 십성·오행 같은 용어는 영어로 풀어 쓰고 처음 한 번만 한자를 괄호로 붙입니다(예: "Indirect Wealth (偏財)").
- 달 이름은 영어로 씁니다(예: "March 2027"). preview의 미완성 문장은 "…"로 끝냅니다.`,
  ja: `[出力言語: 日本語]
- すべての文字列フィールドを自然な日本語で書きます。韓国語を混ぜません。
- 老僧は「老僧（ノスニム）」です。ユーザーは「名前＋さん」と呼びます。
- 口調: 丁寧な「です・ます」調で、遠回しにせず要点から。短い文、自然のたとえはそのまま。
- 十星・五行の用語は日本の四柱推命の用語で書きます（例: 偏財、正官、印綬）。
- 月は「2027年3月」のように書きます。previewの未完の文は「…」で終えます。`,
};

export function buildUserMessage({ profile, chart, flow, today, lang = "ko" }) {
  const { _dayStem, ...chartForModel } = chart;
  return [
    ...(LANGUAGE_RULES[lang] ? [LANGUAGE_RULES[lang], ""] : []),
    "아래 사람의 맞춤 사주 풀이를 써 주십시오.",
    "",
    "[오늘]",
    JSON.stringify(today, null, 2),
    "",
    "[사용자]",
    JSON.stringify(profile, null, 2),
    "",
    "[사주 원국]",
    JSON.stringify(chartForModel, null, 2),
    "",
    `[${flow.year}년 연운·월운]`,
    JSON.stringify(flow, null, 2),
  ].join("\n");
}

export class ReadingError extends Error {}

// 한 번에 쓰는 달 수. 6달이면 한 부분이 다른 부분과 비슷한 길이(약 1,000자)라 함께 끝난다.
const MONTHS_PER_PART = 6;

const PART_GUIDES = {
  intro: `[이번에 쓸 부분: intro]
result.part = "intro". summary, opening, preview(세 줄)만 씁니다. 무료로 먼저 보여 드리는 부분이라 짧고 날카롭게.
- preview는 [무료 맛보기] 규칙을 따릅니다.`,
  overview: `[이번에 쓸 부분: overview]
result.part = "overview". overview와 closing만 씁니다.
- overview: 올해 전체 흐름 4~6문장(400~600자).
- closing: 노스님의 맺음말 2~3문장.`,
  wealth: `[이번에 쓸 부분: wealth]
result.part = "wealth". 재물운(wealth)의 네 필드만 씁니다. 합해서 1,000~1,300자.
- howMoneyComes: 이 사람에게 돈이 들어오는 길. yearFlow: 올해 재물 흐름. goodMonths: goodMonths에 있는 달만 꼽아 그 달에 할 일. howToGrow: 돈을 불리는 구체적인 방법.`,
  caution: `[이번에 쓸 부분: caution]
result.part = "caution". 조심할 일(caution)의 네 필드와 concernAnswer만 씁니다. 합해서 1,000~1,300자.
- caution.months: cautionMonths에 있는 달만 꼽아 무엇을 조심할지. money·people·habits: 돈·사람·습관에서 조심할 점.
- concernAnswer: 사용자가 적은 고민에 대한 노스님의 답(고민이 없으면 올해 가장 중요한 결정에 대한 조언) 4~6문장.`,
  action: `[이번에 쓸 부분: action]
result.part = "action". startNow, lucky, nextMonth만 씁니다. 합해서 800~1,000자.
- startNow.thisWeek·thisMonth: 각각 구체적인 행동 2~3개. thisYear: 올해 안에 할 일 1~2문장.
- lucky: 색·방향·숫자·도움이 되는 사람, 각각 짧은 이유와 함께.
- nextMonth: [오늘]에 적힌 다음 달의 월운으로 3~4문장.`,
};

function monthlyGuide(flow, from, to) {
  const months = flow.months.slice(from, to);
  return `[이번에 쓸 부분: monthly ${from + 1}~${to}번째 달]
result.part = "monthly". 월운 목록 ${flow.months.length}달 가운데 ${from + 1}번째부터 ${to}번째까지 ${months.length}달만 순서대로 씁니다: ${months.map((m) => m.label).join(", ")}.
- monthly 배열의 길이는 정확히 ${months.length}입니다. 다른 달은 다른 요청에서 씁니다.
- 분량은 [분량]의 monthly 규칙(전체 ${flow.months.length}달 기준)을 따릅니다.`;
}

/** 풀이를 몇 조각으로 나눌지 정한다. 월운은 MONTHS_PER_PART달씩 고르게 나눈다. */
export function planParts(flow) {
  const parts = ["intro", "overview", "wealth", "caution", "action"].map((key) => ({ key, kind: key, guide: PART_GUIDES[key] }));
  const n = flow?.months?.length ?? 0;
  const chunks = Math.ceil(n / MONTHS_PER_PART);
  for (let c = 0; c < chunks; c += 1) {
    const from = Math.round((c * n) / chunks);
    const to = Math.round(((c + 1) * n) / chunks);
    parts.push({ key: `monthly-${c}`, kind: "monthly", from, to, guide: monthlyGuide(flow, from, to) });
  }
  return parts;
}

/** 다 된 조각을 풀이 객체에 끼워 넣는다(아직 안 된 달은 null로 비워 둔다). */
export function mergePart(reading, part, data, flow) {
  const next = { ...reading, report: { ...(reading?.report ?? {}) } };
  const r = next.report;
  if (part.kind === "intro") {
    Object.assign(next, { summary: data.summary, opening: data.opening, preview: data.preview });
  } else if (part.kind === "overview") {
    Object.assign(r, { overview: data.overview, closing: data.closing });
  } else if (part.kind === "wealth") {
    r.wealth = data.wealth;
  } else if (part.kind === "caution") {
    Object.assign(r, { caution: data.caution, concernAnswer: data.concernAnswer });
  } else if (part.kind === "action") {
    Object.assign(r, { startNow: data.startNow, lucky: data.lucky, nextMonth: data.nextMonth });
  } else if (part.kind === "monthly") {
    const n = flow?.months?.length ?? 0;
    const monthly = Array.from({ length: n }, (_, i) => r.monthly?.[i] ?? null);
    data.monthly.forEach((m, i) => {
      const at = part.from + i;
      if (at < part.to) monthly[at] = { ...m, month: flow.months[at]?.label ?? m.month };
    });
    r.monthly = monthly;
  }
  return applyFixedScores(next, flow);
}

/** 스트림의 첫 이벤트(=캐시가 읽힐 수 있게 된 때)를 기다린다. 오래 걸리면 그냥 넘어간다. */
function firstEvent(stream, ms = 8000) {
  if (typeof stream?.on !== "function") return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    const done = () => { clearTimeout(timer); resolve(); };
    stream.on("streamEvent", done);
    stream.on("error", done);
    stream.on("end", done);
  });
}

function requestPart(client, shared, part) {
  return client.beta.messages.stream({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: {
      effort: "medium",
      format: { type: "json_schema", schema: PART_SCHEMA },
    },
    system: SYSTEM_PROMPT,
    messages: [{
      role: "user",
      content: [
        // 여기까지(지시문 + 사주 데이터)는 모든 조각이 같으므로 캐시해서 함께 읽는다.
        { type: "text", text: shared, cache_control: { type: "ephemeral" } },
        { type: "text", text: part.guide },
      ],
    }],
  });
}

async function readPart(stream, part, onUsage) {
  const message = await stream.finalMessage();
  // 비용 집계용: 실패한 응답도 토큰은 쓰였으니 먼저 알린다.
  try { onUsage?.({ part: part.key, model: message.model, usage: message.usage, stopReason: message.stop_reason }); } catch { /* 집계 실패는 무시 */ }
  if (message.stop_reason === "refusal") {
    throw new ReadingError("풀이를 만들 수 없는 요청이에요. 입력 내용을 바꿔 다시 시도해 주세요.");
  }
  if (message.stop_reason === "max_tokens") {
    throw new ReadingError("풀이가 너무 길어져 중간에 끊겼어요. 다시 시도해 주세요.");
  }
  const text = message.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("");
  let data;
  try {
    data = JSON.parse(text).result;
  } catch {
    throw new ReadingError("풀이 결과를 읽지 못했어요. 다시 시도해 주세요.");
  }
  if (data?.part !== part.kind) throw new ReadingError("풀이 결과를 읽지 못했어요. 다시 시도해 주세요.");
  if (part.kind === "monthly" && (!Array.isArray(data.monthly) || data.monthly.length !== part.to - part.from)) {
    throw new ReadingError("월별 풀이의 달 수가 맞지 않아요. 다시 시도해 주세요.");
  }
  const bad = emptyFields(part.kind, data);
  if (bad.length) {
    console.warn(`[풀이 조각 빈 칸] ${part.key}: ${bad.join(", ")}`);
    throw new ReadingError("풀이 일부가 비어 있어요. 다시 시도해 주세요.");
  }
  return data;
}

// 모델이 가끔 칸을 채우지 않고 "x" 같은 자리표시만 남길 때가 있다(2026-12-05 '올해 안에' 칸).
const PLACEHOLDER = /^(?:[\s\-–—_.…·?!x×]*|n\/?a|null|undefined|none|tbd|todo|placeholder|없음|내용 ?없음)$/i;
// 짧아도 되는 칸(행운 정보, 달 키워드). 나머지는 문장이라 4자 미만이면 빈 칸으로 본다.
const SHORT_OK = /^(?:lucky\.|monthly\.\d+\.(?:month|keyword)$)/;

/** 값이 비었거나 자리표시뿐인지. */
export function isBlank(value, path = "") {
  if (typeof value !== "string") return true;
  const t = value.trim();
  if (PLACEHOLDER.test(t)) return true;
  return !SHORT_OK.test(path) && [...t].length < 4;
}

/** 조각(kind)에서 비었거나 자리표시만 있는 칸의 경로 목록. */
export function emptyFields(kind, data) {
  const bad = [];
  const check = (value, path) => {
    if (Array.isArray(value)) {
      if (!value.length) bad.push(path);
      value.forEach((v, i) => check(v, `${path}.${i}`));
    } else if (value && typeof value === "object") {
      for (const [k, v] of Object.entries(value)) {
        if (k === "score" || k === "part") continue;
        check(v, path ? `${path}.${k}` : k);
      }
    } else if (isBlank(value, path)) {
      bad.push(path);
    }
  };
  check(data, "");
  return bad;
}

/** 저장된 풀이에서 비었거나 자리표시만 남은 조각의 키 목록(다시 써야 할 조각). */
export function blankParts(reading, flow) {
  if (!reading || !flow) return [];
  const r = reading.report ?? {};
  const pick = (obj, keys) => Object.fromEntries(keys.map((k) => [k, obj?.[k]]));
  return planParts(flow)
    .filter((part) => {
      if (part.kind === "intro") return emptyFields("intro", pick(reading, ["summary", "opening", "preview"])).length > 0;
      if (part.kind === "overview") return emptyFields("overview", pick(r, ["overview", "closing"])).length > 0;
      if (part.kind === "wealth") return emptyFields("wealth", pick(r, ["wealth"])).length > 0;
      if (part.kind === "caution") return emptyFields("caution", pick(r, ["caution", "concernAnswer"])).length > 0;
      if (part.kind === "action") return emptyFields("action", pick(r, ["startNow", "lucky", "nextMonth"])).length > 0;
      const months = (r.monthly ?? []).slice(part.from, part.to);
      return months.length !== part.to - part.from || emptyFields("monthly", { monthly: months }).length > 0;
    })
    .map((part) => part.key);
}

/**
 * 풀이를 여러 조각으로 나눠 동시에 요청한다.
 * 첫 조각(무료 맛보기가 든 intro)을 먼저 보내고 응답이 시작되면 나머지를 한꺼번에 보내서,
 * 나머지 조각들이 첫 조각이 써 둔 프롬프트 캐시를 읽게 한다.
 * @param {object} input profile·chart·flow·today·lang
 * @param {object} [options] only: 이 키의 조각만(이어 쓰기), onPart(part, data): 조각이 끝날 때마다, onUsage: API 응답마다 토큰 사용량
 * @returns {{ parts: Map<string, Promise<object>>, done: Promise<object> }} done은 합친 풀이(실패 조각이 있으면 ReadingError)
 */
export function startReading({ profile, chart, flow, today, lang = "ko" }, client = new Anthropic(), { only, onPart, onUsage } = {}) {
  const shared = buildUserMessage({ profile, chart, flow, today, lang });
  const plan = planParts(flow).filter((p) => !only || only.includes(p.key));
  const parts = new Map();
  let reading = {};

  const run = async (part, attempt = 1) => {
    try {
      const stream = requestPart(client, shared, part);
      if (attempt === 1 && part === plan[0]) firstReady = firstEvent(stream);
      return await readPart(stream, part, onUsage);
    } catch (err) {
      if (attempt >= 2 || err instanceof Anthropic.AuthenticationError) throw err;
      return run(part, attempt + 1); // 한 조각이 실패하면 그 조각만 한 번 더 쓴다.
    }
  };
  const track = (part, promise) => {
    const p = promise.then(async (data) => {
      reading = mergePart(reading, part, data, flow);
      await onPart?.(part, data);
      return data;
    });
    p.catch(() => {}); // 실패는 done에서 알린다.
    parts.set(part.key, p);
  };

  let firstReady = Promise.resolve();
  if (plan.length) {
    track(plan[0], run(plan[0]));
    const rest = firstReady.then(() => plan.slice(1).map((part) => run(part)));
    plan.slice(1).forEach((part, i) => track(part, rest.then((list) => list[i])));
  }

  const done = Promise.allSettled([...parts.values()]).then((results) => {
    const failed = results.find((r) => r.status === "rejected");
    if (failed) throw failed.reason;
    return reading;
  });
  return { parts, done };
}

/** 풀이 전체를 받아 합친다(모든 조각이 끝날 때까지 기다림). */
export async function generateReading(input, client = new Anthropic(), options) {
  return startReading(input, client, options).done;
}

/**
 * 달 등급은 코드가 계산한 값(flow.months[].score)으로 덮어쓴다.
 * AI가 혹시 다른 숫자를 써도 같은 사주면 언제나 같은 등급이 나오게 한다.
 */
export function applyFixedScores(reading, flow) {
  const monthly = reading?.report?.monthly;
  if (!Array.isArray(monthly) || !flow?.months?.some((m) => Number.isInteger(m.score))) return reading;
  return {
    ...reading,
    report: {
      ...reading.report,
      monthly: monthly.map((m, i) => (m && Number.isInteger(flow.months[i]?.score) ? { ...m, score: flow.months[i].score } : m)),
    },
  };
}
