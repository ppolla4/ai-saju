// 풀이 결과 → PDF용 리포트 HTML, 결제 후 발송 이메일 HTML.
// 두 함수 모두 순수 함수라서 서버, 이메일 발송, 미리보기 스크립트에서 같이 쓴다.

const esc = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const ELEMENT_COLOR = { 목: "#4f7a43", 화: "#b8432b", 토: "#a7792b", 금: "#7d7f86", 수: "#2f5f8a" };
const ORDER = [["hour", "시"], ["day", "일"], ["month", "월"], ["year", "년"]];

function pillarTable(chart) {
  const head = ORDER.map(([, label]) => `<th>${label}주</th>`).join("");
  const row = (part) =>
    ORDER.map(([key]) => {
      const p = chart.pillars[key];
      if (!p) return `<td><b>?</b><small>시간 모름</small></td>`;
      const me = key === "day" && part === "stem" ? ' class="me"' : "";
      return `<td${me}><b>${esc(p[part].char)}</b><small>${esc(p[part].element)} · ${esc(p[part].tenGod)}</small></td>`;
    }).join("");
  return `<table class="pillars"><tr>${head}</tr><tr>${row("stem")}</tr><tr>${row("branch")}</tr></table>`;
}

function elementChips(chart) {
  return Object.entries(chart.elements)
    .map(([name, count]) => `<span style="background:${ELEMENT_COLOR[name]}">${name} ${count}</span>`)
    .join("");
}

const dl = (pairs) =>
  `<dl>${pairs
    .map(([label, value]) => {
      const body = Array.isArray(value) ? `<ol>${value.map((v) => `<li>${esc(v)}</li>`).join("")}</ol>` : `<p>${esc(value)}</p>`;
      return `${label ? `<dt>${esc(label)}</dt>` : ""}<dd>${body}</dd>`;
    })
    .join("")}</dl>`;

const SCORE_TAG = { 5: "돈이 붙는 달", 4: "좋은 달", 3: "보통", 2: "아껴 쓸 달", 1: "戒 조심할 달" };

/** 열두 달 흐름을 먹 농담 막대로 한눈에. */
function monthChart(monthly) {
  return `<div class="mchart">${monthly
    .map((m) => {
      const s = Math.min(5, Math.max(1, Number(m.score) || 3));
      const bar = s === 1 ? `<i class="bar seal" style="width:8%"></i>` : `<i class="bar" style="width:${s * 20}%;opacity:${(0.25 + s * 0.15).toFixed(2)}"></i>`;
      return `<div class="mrow"><span class="ml">${esc(m.month.replace(/^\d{4}년 /, ""))}</span><span class="track">${bar}</span><span class="mt s${s}">${SCORE_TAG[s]}</span><span class="mk">${esc(m.keyword)}</span></div>`;
    })
    .join("")}</div>`;
}

function monthCards(monthly) {
  return monthly
    .map((m) => {
      const s = Math.min(5, Math.max(1, Number(m.score) || 3));
      return `<article class="mcard">
      <header><span class="mname">${esc(m.month)}</span><span class="dots">${"●".repeat(s)}<em>${"○".repeat(5 - s)}</em></span><span class="mkey">${esc(m.keyword)}</span></header>
      <p>${esc(m.flow)}</p>
      <dl class="mdl"><dt>財</dt><dd>${esc(m.money)}</dd><dt>戒</dt><dd>${esc(m.caution)}</dd><dt>始</dt><dd>${esc(m.todo)}</dd></dl>
    </article>`;
    })
    .join("\n");
}

/**
 * A4 PDF용 리포트. Playwright 등으로 page.pdf()를 돌리면 그대로 PDF가 된다.
 * @param {{name: string, chart: object, flow: object, reading: object, issuedAt?: string}} data
 */
export function reportHtml({ name, chart, flow, reading, issuedAt }) {
  const r = reading.report;
  const monthly = Array.isArray(r.monthly) ? r.monthly : [];
  const sections = [
    ["한눈에 보는 나", dl([["", r.overview]])],
    ["재물운", dl([["돈이 들어오는 방식", r.wealth.howMoneyComes], ["올해 흐름", r.wealth.yearFlow], ["좋은 달", r.wealth.goodMonths], ["맞는 돈 불리기", r.wealth.howToGrow]])],
    ["특히 조심해야 할 일", dl([["조심할 달", r.caution.months], ["돈", r.caution.money], ["사람", r.caution.people], ["습관", r.caution.habits]])],
    ["지금 당장 시작해야 할 일", dl([["이번 주", r.startNow.thisWeek], ["이번 달", r.startNow.thisMonth], ["올해 안에", r.startNow.thisYear]])],
    ["내 고민에 대한 답", dl([["", r.concernAnswer]])],
    ["행운 포인트", dl([["색", r.lucky.color], ["방향", r.lucky.direction], ["숫자", r.lucky.numbers], ["도움 되는 사람", r.lucky.people]])],
    ["다음 달 미리보기", dl([["", r.nextMonth]])],
  ];
  const seal = { 1: "我", 2: "財", 3: "戒", 4: "始", 5: "問", 6: "福", 7: "來" };

  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><title>${esc(name)} 님의 ${flow.year}년 맞춤 사주</title>
<link href="https://fonts.googleapis.com/css2?family=Song+Myung&family=Gowun+Batang:wght@400;700&family=Gowun+Dodum&display=swap" rel="stylesheet">
<style>
  @page { size: A4; margin: 16mm 16mm 18mm; }
  * { box-sizing: border-box; }
  body { margin: 0; color: #1f1c19; font: 10.5pt/1.8 "Gowun Dodum", sans-serif; }
  h1, h2, h3, .t { font-family: "Song Myung", "Gowun Batang", serif; font-weight: 400; }
  p, dd, li { font-family: "Gowun Batang", serif; }
  .cover { position: relative; height: 263mm; display: flex; flex-direction: column; justify-content: center; text-align: center;
           background: #f3eee4; padding: 0 16mm; break-after: page; overflow: hidden; }
  .cover .bg { position: absolute; right: -8mm; top: 6mm; font: 150pt/1 "Song Myung", serif; color: rgba(31,28,25,.05); }
  .cover .vert { position: absolute; left: 10mm; top: 14mm; writing-mode: vertical-rl; text-orientation: upright; letter-spacing: .4em; color: #a99e8a; font: 11pt "Song Myung", serif; }
  .eyebrow { color: #a8321f; letter-spacing: .3em; font-size: 9pt; margin: 0; }
  h1 { font-size: 30pt; line-height: 1.35; margin: 6mm 0 3mm; }
  .cover .sub { color: #57514a; margin: 0 0 10mm; }
  .pillars { width: 100%; border-collapse: separate; border-spacing: 3mm 0; table-layout: fixed; text-align: center; }
  .pillars th { font-weight: 400; font-size: 9pt; color: #57514a; padding: 1.5mm; }
  .pillars td { border-left: 1px solid #1f1c19; border-right: 1px solid #1f1c19; padding: 2.5mm 1mm; background: #f7f3eb; }
  .pillars tr:nth-child(2) td { border-top: 1px solid #1f1c19; }
  .pillars tr:nth-child(3) td { border-bottom: 1px solid #1f1c19; }
  .pillars td.me b { color: #a8321f; }
  .pillars b { display: block; font: 17pt/1.3 "Song Myung", serif; }
  .pillars small { font-size: 8pt; color: #57514a; }
  .chips { margin-top: 5mm; }
  .chips span { display: inline-block; color: #fff; font-size: 8.5pt; padding: .8mm 3mm; border-radius: 1mm; margin: 0 1mm; }
  .summary { font: 700 15pt/1.6 "Gowun Batang", serif; margin: 9mm 0 0; }
  .stamp { display: inline-grid; place-items: center; width: 16mm; height: 16mm; margin: 8mm auto 0; background: #a8321f; color: #f3eee4;
           font: 12pt/1.1 "Song Myung", serif; border-radius: 1mm; transform: rotate(-4deg); }
  .meta { margin-top: 8mm; font-size: 8pt; color: #57514a; }
  .quote { font: 12pt/1.9 "Gowun Batang", serif; background: #1f1c19; color: #f3eee4; padding: 6mm 7mm; border-radius: 1mm; margin: 0 0 6mm; }
  h2 { display: flex; align-items: center; gap: 3mm; font-size: 16pt; margin: 8mm 0 3mm; padding-bottom: 2mm; border-bottom: 1px solid #1f1c19; break-after: avoid; }
  h2 .no { display: inline-grid; place-items: center; width: 9mm; height: 9mm; border: 1.5px solid #a8321f; color: #a8321f; border-radius: 1mm; font-size: 12pt; }
  .page { break-before: page; }
  dt { font-weight: 700; margin-top: 3mm; color: #57514a; font-size: 9.5pt; break-after: avoid; }
  dd { margin: 0; break-inside: avoid; }
  dd p { margin: 1mm 0 0; }
  ol { margin: 1mm 0 0; padding-left: 6mm; }
  li { margin-bottom: 1mm; }
  .lead { color: #57514a; font-size: 9.5pt; margin: 0 0 4mm; }
  .mchart { border-top: 1px solid #1f1c19; }
  .mrow { display: grid; grid-template-columns: 14mm 1fr 26mm 38mm; align-items: center; gap: 3mm; height: 11mm; border-bottom: 1px solid #d6ccb8; }
  .ml { font: 12pt "Song Myung", serif; }
  .track { height: 3mm; background: #e2dacb; }
  .bar { display: block; height: 100%; background: #1f1c19; }
  .bar.seal { background: #a8321f; opacity: 1; }
  .mt { font-size: 9pt; color: #57514a; text-align: right; }
  .mt.s5 { color: #1f1c19; font-weight: 700; }
  .mt.s1 { color: #a8321f; font-weight: 700; }
  .mk { font: 9.5pt "Gowun Batang", serif; color: #1f1c19; }
  .mgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm; }
  .mcard { break-inside: avoid; border: 1px solid #d6ccb8; border-radius: 1mm; padding: 3mm 4mm; background: #fbf8f1; font-size: 9.5pt; line-height: 1.7; }
  .mcard header { display: flex; align-items: baseline; gap: 3mm; margin-bottom: 1.5mm; }
  .mname { font: 13pt "Song Myung", serif; }
  .dots { color: #1f1c19; font-size: 8pt; letter-spacing: .5mm; }
  .dots em { font-style: normal; color: #c9c1b2; }
  .mkey { margin-left: auto; color: #a8321f; font-size: 8.5pt; text-align: right; }
  .mcard p { margin: 0 0 2mm; }
  .mdl { display: grid; grid-template-columns: 7mm 1fr; gap: 1mm 2mm; margin: 0; }
  .mdl dt { margin: 0; color: #a8321f; font: 11pt "Song Myung", serif; }
  .mdl dd { font-size: 9.5pt; }
  .closing { margin-top: 8mm; }
  .disclaimer { margin-top: 6mm; font-size: 8pt; color: #57514a; text-align: center; }
</style></head>
<body>
  <section class="cover">
    <span class="bg" aria-hidden="true">財</span>
    <span class="vert" aria-hidden="true">老僧之言</span>
    <p class="eyebrow">노스님 재물 풀이</p>
    <h1>${esc(name)} 님의<br>${flow.year}년 사주 풀이</h1>
    <p class="sub">${esc(chart.dayMaster.image)}, ${esc(chart.dayMaster.char)} 일간 · ${esc(flow.ganzhi)}년</p>
    ${pillarTable(chart)}
    <div class="chips">${elementChips(chart)}</div>
    <p class="summary">"${esc(reading.summary)}"</p>
    <span class="stamp">老<br>僧</span>
    <p class="meta">양력 ${esc(chart.solarDate)}${chart.lunarDate ? ` · 음력 ${esc(chart.lunarDate)}` : ""}${chart.timeKnown ? "" : " · 태어난 시간 모름(시주 제외)"}${chart.method ? `<br>${esc(chart.method)}` : ""}${issuedAt ? ` · 발행 ${esc(issuedAt)}` : ""}</p>
  </section>
  <p class="quote">${esc(reading.opening)}</p>
  ${sections.map(([title, body], i) => `<h2><span class="no">${seal[i + 1]}</span>${esc(title)}</h2>${body}`).join("\n  ")}
  ${monthly.length ? `<h2><span class="no">月</span>${flow.year}년 열두 달 운세</h2>
  <p class="lead">막대가 진하고 길수록 돈의 흐름이 좋은 달, 붉은 인장은 조심할 달입니다. 절기 기준이라 각 달은 그 달 초순의 절입일부터 시작합니다.</p>
  ${monthChart(monthly)}
  <h2><span class="no">月</span>달마다 노스님의 한 마디</h2>
  <div class="mgrid">${monthCards(monthly)}</div>` : ""}
  <p class="quote closing">${esc(r.closing)}</p>
  <p class="disclaimer">사주 풀이는 참고용입니다. 중요한 결정은 본인의 판단으로 하십시오. 풀이 내용은 AI가 작성합니다.<br>여수몽돌이 · saju.mongdol2.com</p>
</body></html>`;
}

/**
 * 결제 후 발송 이메일. 메일 프로그램 호환을 위해 표 레이아웃 + 인라인 스타일만 쓴다.
 * 본문에는 요약과 핵심 세 가지만 넣고, 전체 리포트는 PDF 첨부 + 웹 링크로 준다.
 * @param {{name: string, chart: object, flow: object, reading: object, reportUrl: string}} data
 */
export function emailHtml({ name, chart, flow, reading, reportUrl }) {
  const r = reading.report;
  const firstLine = (text) => esc(String(text).split(/(?<=[.!?。])\s/)[0]);
  const block = (tag, color, title, text) => `
        <tr><td style="padding:14px 0;border-bottom:1px dashed #ddd4c2;">
          <div style="font-size:12px;font-weight:700;color:${color};margin-bottom:4px;">${tag}</div>
          <div style="font-size:15px;font-weight:700;margin-bottom:4px;">${esc(title)}</div>
          <div style="font-size:14px;line-height:1.7;color:#3c3830;">${text}</div>
        </td></tr>`;

  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(name)} 님, 노스님의 풀이가 도착했습니다</title></head>
<body style="margin:0;padding:0;background:#f4efe4;">
<div style="display:none;max-height:0;overflow:hidden;">${esc(reading.summary)} — ${flow.year}년 재물운과 조심할 달을 확인하세요.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4efe4;">
  <tr><td align="center" style="padding:24px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fbf8f1;border:1px solid #ddd4c2;border-radius:12px;font-family:'Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:#23201b;">
      <tr><td style="padding:28px 28px 8px;text-align:center;">
        <div style="font-size:12px;letter-spacing:4px;color:#a7792b;">노스님의 맞춤 사주</div>
        <h1 style="font-family:Georgia,'Nanum Myeongjo',serif;font-size:24px;margin:10px 0 6px;">${esc(name)} 님, 풀이가 도착했습니다</h1>
        <div style="font-size:13px;color:#6d665a;">${esc(chart.dayMaster.image)}(${esc(chart.dayMaster.char)}) 일간 · ${flow.year}년 ${esc(flow.ganzhi)}</div>
      </td></tr>
      <tr><td style="padding:16px 28px;">
        <div style="font-family:Georgia,'Nanum Myeongjo',serif;font-size:18px;font-weight:700;text-align:center;padding:16px;background:#f4efe4;border-radius:8px;">"${esc(reading.summary)}"</div>
      </td></tr>
      <tr><td style="padding:0 28px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          ${block("재물운", "#a7792b", "좋은 달", firstLine(r.wealth.goodMonths))}
          ${block("조심할 일", "#8a2f1d", "조심할 달", firstLine(r.caution.months))}
          ${block("시작할 일", "#2f5f8a", "이번 주에 할 일", `<ol style="margin:0;padding-left:18px;">${r.startNow.thisWeek.map((t) => `<li style="margin-bottom:4px;">${firstLine(t)}</li>`).join("")}</ol>`)}
        </table>
      </td></tr>
      <tr><td style="padding:24px 28px;text-align:center;">
        <a href="${esc(reportUrl)}" style="display:inline-block;background:#8a2f1d;color:#ffffff;text-decoration:none;font-weight:700;font-size:16px;padding:14px 28px;border-radius:8px;">전체 리포트 보기</a>
        <div style="font-size:12px;color:#6d665a;margin-top:10px;">전체 리포트는 PDF로도 첨부해 드렸습니다.</div>
      </td></tr>
      <tr><td style="padding:0 28px 24px;">
        <div style="font-family:Georgia,'Nanum Myeongjo',serif;font-size:14px;border-left:3px solid #a7792b;padding-left:12px;color:#3c3830;">${esc(r.closing)}</div>
      </td></tr>
    </table>
    <div style="max-width:560px;font-size:11px;color:#6d665a;line-height:1.6;padding:14px 8px;font-family:sans-serif;">
      사주 풀이는 참고용이며, 중요한 결정은 스스로 판단하세요.<br>
      이 메일은 노스님의 맞춤 사주 결제 고객에게 발송되었습니다.
    </div>
  </td></tr>
</table>
</body></html>`;
}
