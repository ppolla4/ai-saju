// 화면(app.js)과 PDF(render.js)가 같이 쓰는 언어별 문구와 사주 용어.
export const LANGS = ["ko", "en", "ja"];
export const pickLang = (value) => (LANGS.includes(value) ? value : "ko");

const SECTIONS = {
  ko: {
    overview: "한눈에 보는 나",
    wealth: "재물운", howMoneyComes: "돈이 들어오는 방식", yearFlow: "올해 흐름", goodMonths: "좋은 달", howToGrow: "맞는 돈 불리기",
    caution: "특히 조심해야 할 일", cautionMonths: "조심할 달", money: "돈", people: "사람", habits: "습관",
    startNow: "지금 당장 시작해야 할 일", thisWeek: "이번 주", thisMonth: "이번 달", thisYear: "올해 안에",
    concern: "내 고민에 대한 답",
    lucky: "행운 포인트", color: "색", direction: "방향", numbers: "숫자", helpers: "도움 되는 사람",
    nextMonth: "다음 달 미리보기",
    monthly: (from, to, n) => `${from ?? ""} ~ ${to ?? ""} 월별 운세`, monthlyWords: "달마다 노스님의 한 마디",
    monthlyLead: (from, to, n) => `막대가 진하고 길수록 돈의 흐름이 좋은 달, 붉은 인장은 조심할 달입니다. ${from ?? ""}부터 ${to ?? ""}까지 ${n}달을 봅니다. 절기 기준이라 각 달은 그 달 초순의 절입일부터 시작합니다.`,
  },
  en: {
    overview: "You at a glance",
    wealth: "Wealth", howMoneyComes: "How money comes to you", yearFlow: "This year's flow", goodMonths: "Good months", howToGrow: "Ways to grow money that suit you",
    caution: "What to watch out for", cautionMonths: "Months to be careful", money: "Money", people: "People", habits: "Habits",
    startNow: "What to start right now", thisWeek: "This week", thisMonth: "This month", thisYear: "Within the year",
    concern: "An answer to your worry",
    lucky: "Lucky points", color: "Colour", direction: "Direction", numbers: "Numbers", helpers: "People who help you",
    nextMonth: "Next month preview",
    monthly: (from, to, n) => `Your ${n} months, month by month`, monthlyWords: "A word from Monk No for each month",
    monthlyLead: (from, to, n) => `The darker and longer the bar, the better money flows that month; a red seal marks a month to be careful. We cover ${n} months. Months follow the solar terms, so each begins at its solar term in the first days of the month.`,
  },
  ja: {
    overview: "ひと目でわかるあなた",
    wealth: "金運", howMoneyComes: "お金の入り方", yearFlow: "今年の流れ", goodMonths: "良い月", howToGrow: "あなたに合うお金の増やし方",
    caution: "特に注意すべきこと", cautionMonths: "注意の月", money: "お金", people: "人", habits: "習慣",
    startNow: "今すぐ始めるべきこと", thisWeek: "今週", thisMonth: "今月", thisYear: "今年のうちに",
    concern: "あなたの悩みへの答え",
    lucky: "ラッキーポイント", color: "色", direction: "方角", numbers: "数字", helpers: "助けになる人",
    nextMonth: "来月のプレビュー",
    monthly: (from, to, n) => `${n}か月の運勢`, monthlyWords: "月ごとの老僧のひとこと",
    monthlyLead: (from, to, n) => `棒が濃く長いほどお金の流れが良い月、赤い印は注意の月です。${n}か月を見ます。節気基準のため、各月はその月の上旬の節入り日から始まります。`,
  },
};

export const UI = {
  ko: {
    pillarHeads: ["시", "일", "월", "년"], pillarSuffix: "주", unknownTime: "시간 모름", solar: "양력", lunar: "음력",
    monthLabel: (n) => `${n}월`, genericError: "오류가 났어요.",
    scoreTags: { 5: "돈이 붙는 달", 4: "좋은 달", 3: "보통", 2: "아껴 쓸 달", 1: "戒 조심할 달" },
    payButton: (p) => `노스님의 전체 풀이 열기 · ${p.toLocaleString("ko-KR")}원`, priceLine: (p) => `전체 풀이 ${p.toLocaleString("ko-KR")}원 · 결제 즉시 웹과 PDF로`,
    payNote: "결제 즉시 전체 풀이·PDF 열람, 열람 후 환불 제한", paying: "결제를 확인하고 있습니다…",
    writingPart: "노스님이 이 부분을 쓰고 계십니다…", writingFailed: "일부 풀이를 쓰지 못했어요. 잠시 뒤 새로고침해 주세요.",
    payFailed: "결제가 끝나지 않았어요. 다시 시도해 주세요.", orderName: "노스님 사주 풀이",
    refundLine: '전체 풀이를 열기 전 7일 이내에는 전액 환불, 열람 후에는 환불이 제한됩니다.<br><a href="/refund.html">환불 정책</a> · <a href="/terms.html">이용약관</a>',
    coverEyebrow: "노스님 재물 풀이", coverTitle: (name, year) => `${name} 님의<br>${year}년 사주 풀이`,
    coverSub: (image, char, gz) => `${image}, ${char} 일간 · ${gz}년`, issued: "발행", noTime: "태어난 시간 모름(시주 제외)",
    disclaimer: "사주 풀이는 참고용입니다. 중요한 결정은 본인의 판단으로 하십시오. 본 풀이는 한국천문연구원(KASI) 음양력 자료와 24절기 입절 시각에 근거한 만세력으로 사주 원국을 산출하고(출생지 경도 보정·서머타임 반영 지방평균시 기준), 명리학의 음양오행·십성 이론에 따라 AI가 해석·작성합니다.",
    docTitle: (name, year) => `${name} 님의 ${year}년 맞춤 사주`, pdfName: (name, year) => `${name}_${year}_사주리포트.pdf`,
  },
  en: {
    pillarHeads: ["Hour", "Day", "Month", "Year"], pillarSuffix: "", unknownTime: "Time unknown", solar: "Solar", lunar: "Lunar",
    monthLabel: (n) => new Date(2000, n - 1, 1).toLocaleString("en", { month: "short" }), genericError: "Something went wrong.",
    scoreTags: { 5: "Money comes in", 4: "Good month", 3: "Steady", 2: "Spend carefully", 1: "戒 Be careful" },
    payButton: (p) => `Unlock the full reading · ₩${p.toLocaleString("en")}`, priceLine: (p) => `Full reading ₩${p.toLocaleString("en")} · web and PDF right after payment`,
    payNote: "Full reading & PDF open on payment. Limited refunds once opened.", paying: "Confirming your payment…",
    writingPart: "Monk No is still writing this part…", writingFailed: "Part of the reading could not be written. Please refresh in a moment.",
    payFailed: "The payment didn't go through. Please try again.", orderName: "Monk No Saju Reading",
    refundLine: 'Full refund within 7 days if the full reading has not been opened; refunds are limited once opened.<br><a href="/refund.html">Refund policy</a> · <a href="/terms.html">Terms</a> (Korean)',
    coverEyebrow: "Monk No's Wealth Reading", coverTitle: (name, year) => `${name}'s<br>${year} Saju Reading`,
    coverSub: (image, char, gz) => `Day Master ${char} · ${gz} year`, issued: "Issued", noTime: "Birth time unknown (hour pillar left out)",
    disclaimer: "Readings are for reference only. Make important decisions with your own judgement. The chart is computed with a Manseryeok calendar based on lunisolar data from the Korea Astronomy and Space Science Institute (KASI) and the exact onset times of the 24 solar terms (local mean time corrected for birthplace longitude and daylight saving), then interpreted and written by AI according to Myeongri theory of yin-yang, the Five Elements and the Ten Gods.",
    docTitle: (name, year) => `${name}'s ${year} Saju Reading`, pdfName: (name, year) => `${name}_${year}_saju_report.pdf`,
  },
  ja: {
    pillarHeads: ["時", "日", "月", "年"], pillarSuffix: "柱", unknownTime: "時刻不明", solar: "新暦", lunar: "旧暦",
    monthLabel: (n) => `${n}月`, genericError: "エラーが発生しました。",
    scoreTags: { 5: "お金が寄る月", 4: "良い月", 3: "ふつう", 2: "節約の月", 1: "戒 注意の月" },
    payButton: (p) => `老僧の鑑定をすべて見る · ${p.toLocaleString("ja")}ウォン`, priceLine: (p) => `鑑定全文 ${p.toLocaleString("ja")}ウォン · 決済後すぐWebとPDFで`,
    payNote: "決済後すぐ全文・PDF閲覧、閲覧後の返金は制限", paying: "決済を確認しています…",
    writingPart: "老僧がこの部分を書いています…", writingFailed: "一部の鑑定を書けませんでした。少し後で再読み込みしてください。",
    payFailed: "決済が完了しませんでした。もう一度お試しください。", orderName: "老僧の四柱推命鑑定",
    refundLine: '鑑定全文を開く前で決済から7日以内なら全額返金、閲覧後は返金が制限されます。<br><a href="/refund.html">返金ポリシー</a> · <a href="/terms.html">利用規約</a>（韓国語）',
    coverEyebrow: "老僧（ノスニム）の金運鑑定", coverTitle: (name, year) => `${name}さんの<br>${year}年 四柱推命鑑定`,
    coverSub: (image, char, gz) => `日主 ${char} · ${gz}年`, issued: "発行", noTime: "生まれた時刻不明（時柱なし）",
    disclaimer: "鑑定は参考用です。大切な決断はご自身の判断でなさってください。本鑑定は、韓国天文研究院（KASI）の陰陽暦資料と二十四節気の節入り時刻に基づく萬歳暦で命式を算出し（出生地の経度補正・サマータイムを反映した地方平均時基準）、命理学の陰陽五行・通変星（十星）理論に従ってAIが解釈・作成しています。",
    docTitle: (name, year) => `${name}さんの${year}年 四柱推命鑑定`, pdfName: (name, year) => `${name}_${year}_鑑定レポート.pdf`,
  },
};

const ELEMENTS = { 목: ["Wood", "木"], 화: ["Fire", "火"], 토: ["Earth", "土"], 금: ["Metal", "金"], 수: ["Water", "水"] };
const TEN_GODS = {
  비견: ["Peer", "比肩"], 겁재: ["Rob Wealth", "劫財"], 식신: ["Eating God", "食神"], 상관: ["Hurting Officer", "傷官"],
  편재: ["Indirect Wealth", "偏財"], 정재: ["Direct Wealth", "正財"], 편관: ["Seven Killings", "偏官"], 정관: ["Direct Officer", "正官"],
  편인: ["Indirect Resource", "偏印"], 정인: ["Direct Resource", "印綬"], "일간(나)": ["Day Master (you)", "日主（あなた）"],
};
const ROMAN = {
  갑: "Gap", 을: "Eul", 병: "Byeong", 정: "Jeong", 무: "Mu", 기: "Gi", 경: "Gyeong", 신: "Sin", 임: "Im", 계: "Gye",
  자: "Ja", 축: "Chuk", 인: "In", 묘: "Myo", 진: "Jin", 사: "Sa", 오: "O", 미: "Mi", 유: "Yu", 술: "Sul", 해: "Hae",
};
const idx = (lang) => (lang === "en" ? 0 : 1);

export const sectionLabels = (lang) => SECTIONS[pickLang(lang)];
export const ui = (lang) => UI[pickLang(lang)];

/** 오행 이름(목·화·토·금·수) */
export function element(name, lang) {
  return lang === "ko" || !ELEMENTS[name] ? name : ELEMENTS[name][idx(lang)];
}

/** 십성 이름 */
export function tenGod(name, lang) {
  return lang === "ko" || !TEN_GODS[name] ? name : TEN_GODS[name][idx(lang)];
}

/** "경(庚)" → en "庚 Gyeong", ja "庚" */
export function ganChar(text, lang) {
  if (lang === "ko") return text;
  const m = /^(.)\((.)\)$/.exec(String(text));
  if (!m) return text;
  return lang === "en" ? `${m[2]} ${ROMAN[m[1]] ?? ""}`.trim() : m[2];
}

/** "정미(丁未)" → en "丁未 Jeong-mi", ja "丁未" */
export function ganzhi(text, lang) {
  if (lang === "ko") return text;
  const m = /^(.)(.)\((..)\)$/.exec(String(text));
  if (!m) return text;
  return lang === "en" ? `${m[3]} ${ROMAN[m[1]]}-${(ROMAN[m[2]] ?? "").toLowerCase()}` : m[3];
}

/**
 * 원국 아래 계산 방식 문구("… · … · …")를 줄 단위로 나눔.
 * 서머타임·표준시 줄(해당될 때만) → 경도 보정·보정 시각 줄 → 기준 줄(자시·자정 규칙, 절기 기준 등).
 * 각 항목은 화면에서 한 덩어리로 두어 "기준" 같은 글자가 따로 떨어지지 않게 함.
 */
export function methodLines(method) {
  const items = String(method ?? "").split(" · ").map((s) => s.trim()).filter(Boolean);
  const isRule = (s) => /자시|자정|절기|시간 모름/.test(s);
  const isZone = (s) => /서머타임|표준시/.test(s);
  const zone = items.filter(isZone);
  const time = items.filter((s) => !isZone(s) && !isRule(s));
  return [zone, time, items.filter(isRule)].filter((line) => line.length);
}
