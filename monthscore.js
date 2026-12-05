// 달마다 재물 흐름 등급(1~5)을 규칙으로 계산한다.
// 같은 사주면 언제 몇 번을 뽑아도 같은 등급·좋은 달·조심할 달이 나와야 하므로
// AI가 정하지 않고 여기서 정해서 넘긴다. AI는 이 등급에 맞춰 글만 쓴다.
//
// 규칙(쉬운 말로):
// 1) 일간(나)이 강한지 약한지 본다. 나와 같은 오행(비겁)과 나를 돕는 오행(인성)이
//    원국에 얼마나 있는지 세고, 태어난 달의 지지는 두 배로 친다.
// 2) 그 달 천간·지지의 십성마다 점수를 더한다. 강한 사람은 재성·식상 달에 돈이 붙고,
//    약한 사람은 인성·비견 달에 힘이 생겨 돈을 지킨다. 관살은 약한 사람에게 압박이다.
// 3) 그 달 지지가 원국 지지와 충(부딪힘)이면 깎고, 일지와 육합이면 조금 더한다.
// 4) 3점에서 시작해 더하고 반올림, 1~5로 자른다.

const ELEMENT_OF = {
  甲: "목", 乙: "목", 丙: "화", 丁: "화", 戊: "토", 己: "토", 庚: "금", 辛: "금", 壬: "수", 癸: "수",
  寅: "목", 卯: "목", 巳: "화", 午: "화", 辰: "토", 戌: "토", 丑: "토", 未: "토", 申: "금", 酉: "금", 亥: "수", 子: "수",
};
const MOTHER = { 목: "수", 화: "목", 토: "화", 금: "토", 수: "금" }; // 나를 낳아 주는 오행

const CLASH = new Set(["子午", "丑未", "寅申", "卯酉", "辰戌", "巳亥"].flatMap((p) => [p, p[1] + p[0]]));
const COMBINE = new Set(["子丑", "寅亥", "卯戌", "辰酉", "巳申", "午未"].flatMap((p) => [p, p[1] + p[0]]));
const BRANCH_KO = { 子: "자", 丑: "축", 寅: "인", 卯: "묘", 辰: "진", 巳: "사", 午: "오", 未: "미", 申: "신", 酉: "유", 戌: "술", 亥: "해" };
const PILLAR_KO = { year: "연지", month: "월지", day: "일지", hour: "시지" };

// 십성별 점수: [신강일 때, 신약일 때]
const TEN_GOD_POINTS = {
  정재: [1, 0.5], 편재: [1, 0.5],
  식신: [1, 0], 상관: [0.5, -0.5],
  정관: [0.5, -0.5], 편관: [0, -1],
  정인: [-0.5, 1], 편인: [-0.5, 0.5],
  비견: [-0.5, 1], 겁재: [-1, 0],
};
const TEN_GOD_MEANING = {
  정재: "정재(꾸준한 돈)", 편재: "편재(큰돈·기회)", 식신: "식신(재주로 버는 힘)", 상관: "상관(말·표현, 새는 돈)",
  정관: "정관(직장·책임)", 편관: "편관(압박·경쟁)", 정인: "정인(도움·문서)", 편인: "편인(공부·궁리)",
  비견: "비견(내 힘·동료)", 겁재: "겁재(경쟁·돈 나감)",
};

/** 받침이 있으면 "과", 없으면 "와". */
const wa = (word) => ((word.charCodeAt(word.length - 1) - 0xac00) % 28 ? "과" : "와");

const hanja = (text) => /\((.+)\)/.exec(text ?? "")?.[1] ?? "";

/** 일간 강약: 비겁·인성의 비율로 신강/신약을 정한다(월지는 두 배). */
export function dayMasterStrength(chart) {
  const dayStem = chart._dayStem;
  const me = ELEMENT_OF[dayStem];
  const helpers = new Set([me, MOTHER[me]]);
  let support = 0;
  let total = 0;
  for (const [name, p] of Object.entries(chart.pillars)) {
    if (!p) continue;
    const stem = hanja(p.stem.char);
    const branch = hanja(p.branch.char);
    if (name !== "day") {
      total += 1;
      if (helpers.has(ELEMENT_OF[stem])) support += 1;
    }
    const w = name === "month" ? 2 : 1;
    total += w;
    if (helpers.has(ELEMENT_OF[branch])) support += w;
  }
  const strong = support * 2 >= total;
  return { strong, support, total, label: strong ? "신강(일간이 힘 있음)" : "신약(일간이 힘 약함)" };
}

/** 한 달의 등급과 근거. */
export function scoreMonth(chart, month, strength = dayMasterStrength(chart)) {
  const col = strength.strong ? 0 : 1;
  let raw = 0;
  const why = [];
  for (const god of [month.stemTenGod, month.branchTenGod]) {
    raw += TEN_GOD_POINTS[god]?.[col] ?? 0;
    if (!why.includes(TEN_GOD_MEANING[god])) why.push(TEN_GOD_MEANING[god]);
  }
  const mb = hanja(month.ganzhi)[1];
  for (const [name, p] of Object.entries(chart.pillars)) {
    if (!p) continue;
    const b = hanja(p.branch.char);
    if (CLASH.has(mb + b)) {
      raw -= name === "day" ? 1 : 0.5;
      why.push(`${PILLAR_KO[name]} ${BRANCH_KO[b]}${wa(BRANCH_KO[b])} ${BRANCH_KO[mb]}${BRANCH_KO[b]}충(부딪힘)`);
    } else if (name === "day" && COMBINE.has(mb + b)) {
      raw += 0.5;
      why.push(`일지 ${BRANCH_KO[b]}${wa(BRANCH_KO[b])} 육합(잘 맞음)`);
    }
  }
  const score = Math.min(5, Math.max(1, Math.round(3 + raw)));
  return { score, why: why.join(", ") };
}

/** 좋은 달(높은 순 최대 3개, 4점 이상)과 조심할 달(낮은 순 최대 3개, 2점 이하). 동점이면 앞 달 먼저. */
function pickMonths(months) {
  const order = months.map((m, i) => ({ ...m, i }));
  const good = [...order].sort((a, b) => b.score - a.score || a.i - b.i).filter((m) => m.score >= 4).slice(0, 3);
  const caution = [...order].sort((a, b) => a.score - b.score || a.i - b.i).filter((m) => m.score <= 2).slice(0, 3);
  // 기준을 넘는 달이 없으면 그해에서 가장 높은/낮은 달을 쓴다(모두 같은 점수면 비워 둔다).
  const max = Math.max(...order.map((m) => m.score));
  const min = Math.min(...order.map((m) => m.score));
  const byOrder = (list) => list.sort((a, b) => a.i - b.i).map((m) => m.label);
  return {
    goodMonths: byOrder(good.length || max === min ? good : order.filter((m) => m.score === max).slice(0, 3)),
    cautionMonths: byOrder(caution.length || max === min ? caution : order.filter((m) => m.score === min).slice(0, 3)),
  };
}

/** yearFlow 결과에 달마다 score·scoreWhy와 좋은 달·조심할 달을 붙인 새 객체. */
export function withMonthScores(flow, chart) {
  const strength = dayMasterStrength(chart);
  const months = flow.months.map((m) => {
    const { score, why } = scoreMonth(chart, m, strength);
    return { ...m, score, scoreWhy: why };
  });
  return { ...flow, dayMasterStrength: strength.label, months, ...pickMonths(months) };
}
