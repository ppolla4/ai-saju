// 풀이 결과 → PDF용 리포트 HTML, 결제 후 발송 이메일 HTML.
// 두 함수 모두 순수 함수라서 서버, 이메일 발송, 미리보기 스크립트에서 같이 쓴다.

const esc = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

import { isBlank } from "./reading.js";
import { sectionLabels, ui, element, tenGod, ganChar, ganzhi, methodLines } from "./public/labels.js";

const ELEMENT_COLOR = { 목: "#4f7a43", 화: "#b8432b", 토: "#a7792b", 금: "#7d7f86", 수: "#2f5f8a" };
const ORDER = ["hour", "day", "month", "year"];

function pillarTable(chart, lang) {
  const t = ui(lang);
  const head = t.pillarHeads.map((label) => `<th>${label}${t.pillarSuffix}</th>`).join("");
  const row = (part) =>
    ORDER.map((key) => {
      const p = chart.pillars[key];
      if (!p) return `<td><b>?</b><small>${esc(t.unknownTime)}</small></td>`;
      const me = key === "day" && part === "stem" ? ' class="me"' : "";
      return `<td${me}><b>${esc(ganChar(p[part].char, lang))}</b><small>${esc(element(p[part].element, lang))} · ${esc(tenGod(p[part].tenGod, lang))}</small></td>`;
    }).join("");
  return `<table class="pillars"><tr>${head}</tr><tr>${row("stem")}</tr><tr>${row("branch")}</tr></table>`;
}

function elementChips(chart, lang) {
  return Object.entries(chart.elements)
    .map(([name, count]) => `<span style="background:${ELEMENT_COLOR[name]}">${esc(element(name, lang))} ${count}</span>`)
    .join("");
}

const dl = (pairs) =>
  `<dl>${pairs
    // 비었거나 "x" 같은 자리표시만 남은 칸은 보이지 않게 뺀다.
    .map(([label, value]) => [label, Array.isArray(value) ? value.filter((v) => !isBlank(v, "lucky.")) : value])
    .filter(([, value]) => (Array.isArray(value) ? value.length > 0 : !isBlank(value, "lucky.")))
    .map(([label, value]) => {
      const body = Array.isArray(value) ? `<ol>${value.map((v) => `<li>${esc(v)}</li>`).join("")}</ol>` : `<p>${esc(value)}</p>`;
      return `${label ? `<dt>${esc(label)}</dt>` : ""}<dd>${body}</dd>`;
    })
    .join("")}</dl>`;

/** "2027년 2월" → 언어별 달 이름. 모델이 쓴 month 대신 계산된 월운 순서를 쓴다. */
/** short=true면 달만(baseYear와 다른 해면 "28년 1월"처럼 해를 짧게 붙임). */
function monthName(label, lang, short = false, baseYear = null) {
  const m = /^(\d{4})년 (\d{1,2})월$/.exec(String(label ?? ""));
  if (!m) return String(label ?? "");
  const [y, n] = [Number(m[1]), Number(m[2])];
  const other = short && baseYear != null && y !== baseYear;
  const yy = String(y).slice(2);
  if (lang === "en") return new Date(y, n - 1, 1).toLocaleString("en", { month: short ? "short" : "long", ...(short ? {} : { year: "numeric" }) }) + (other ? ` '${yy}` : "");
  if (lang === "ja") return short ? `${other ? `${yy}年` : ""}${n}月` : `${y}年${n}月`;
  return short ? `${other ? `${yy}년 ` : ""}${n}월` : `${y}년 ${n}월`;
}

/** 카드 제목용: 해와 달을 따로 감싸 휴대폰에서는 두 줄로 쌓는다(PDF에서는 한 줄). */
function monthTitle(label, lang) {
  const m = /^(\d{4})년 (\d{1,2})월$/.exec(String(label ?? ""));
  if (!m) return esc(String(label ?? ""));
  const [y, n] = [Number(m[1]), Number(m[2])];
  const parts =
    lang === "en" ? [new Date(y, n - 1, 1).toLocaleString("en", { month: "long" }), String(y)]
    : lang === "ja" ? [`${y}年`, `${n}月`]
    : [`${y}년`, `${n}월`];
  return parts.map((t) => `<span>${esc(t)}</span>`).join(" ");
}

const withLabels = (monthly, flow) => monthly.slice(0, 24).map((m, i) => ({ ...m, label: flow?.months?.[i]?.label ?? m.month }));

/** 열두 달 흐름을 먹 농담 막대로 한눈에. */
function monthChart(monthly, lang, flow) {
  const tags = ui(lang).scoreTags;
  const baseYear = Number(flow?.year) || Number(/^(\d{4})/.exec(String(monthly[0]?.label ?? ""))?.[1]) || null;
  return `<div class="mchart">${monthly
    .map((m) => {
      const s = Math.min(5, Math.max(1, Number(m.score) || 3));
      const bar = s === 1 ? `<i class="bar seal" style="width:8%"></i>` : `<i class="bar" style="width:${s * 20}%;opacity:${(0.25 + s * 0.15).toFixed(2)}"></i>`;
      return `<div class="mrow"><span class="ml">${esc(monthName(m.label, lang, true, baseYear))}</span><span class="track">${bar}</span><span class="mt s${s}">${esc(tags[s])}</span><span class="mk">${esc(m.keyword)}</span></div>`;
    })
    .join("")}</div>`;
}

function monthCards(monthly, lang) {
  return monthly
    .map((m) => {
      const s = Math.min(5, Math.max(1, Number(m.score) || 3));
      return `<article class="mcard">
      <header><span class="mname">${monthTitle(m.label, lang)}</span><span class="dots">${"●".repeat(s)}<em>${"○".repeat(5 - s)}</em></span><span class="mkey">${esc(m.keyword)}</span></header>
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
export function reportHtml({ name, chart, flow, reading, issuedAt, lang = "ko" }) {
  const r = reading.report;
  const L = sectionLabels(lang);
  const t = ui(lang);
  const monthly = Array.isArray(r.monthly) ? withLabels(r.monthly, flow) : [];
  const sections = [
    [L.overview, dl([["", r.overview]])],
    [L.wealth, dl([[L.howMoneyComes, r.wealth.howMoneyComes], [L.yearFlow, r.wealth.yearFlow], [L.goodMonths, r.wealth.goodMonths], [L.howToGrow, r.wealth.howToGrow]])],
    [L.caution, dl([[L.cautionMonths, r.caution.months], [L.money, r.caution.money], [L.people, r.caution.people], [L.habits, r.caution.habits]])],
    [L.startNow, dl([[L.thisWeek, r.startNow.thisWeek], [L.thisMonth, r.startNow.thisMonth], [L.thisYear, r.startNow.thisYear]])],
    [L.concern, dl([["", r.concernAnswer]])],
    [L.lucky, dl([[L.color, r.lucky.color], [L.direction, r.lucky.direction], [L.numbers, r.lucky.numbers], [L.helpers, r.lucky.people]])],
    [L.nextMonth, dl([["", r.nextMonth]])],
  ];
  const seal = { 1: "我", 2: "財", 3: "戒", 4: "始", 5: "問", 6: "福", 7: "來" };

  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(t.docTitle(name, flow.year))}</title>
<link href="https://fonts.googleapis.com/css2?family=Song+Myung&family=Gowun+Batang:wght@400;700&family=Gowun+Dodum&family=Shippori+Mincho:wght@400;700&family=Zen+Kaku+Gothic+New&display=swap" rel="stylesheet">
<style>
  @page { size: A4; margin: 16mm 16mm 18mm; }
  * { box-sizing: border-box; }
  body { margin: 0; color: #0b3a40; font: 10.5pt/1.8 "Gowun Dodum", "Zen Kaku Gothic New", sans-serif; }
  h1, h2, h3, .t { font-family: "Song Myung", "Gowun Batang", "Shippori Mincho", serif; font-weight: 400; }
  p, dd, li { font-family: "Gowun Batang", "Shippori Mincho", serif; }
  .cover { position: relative; height: 263mm; display: flex; flex-direction: column; justify-content: center; text-align: center;
           background: #eef6f5; padding: 0 16mm; break-after: page; overflow: hidden; }
  .cover .bg { position: absolute; right: -8mm; top: 6mm; font: 150pt/1 "Song Myung", serif; color: rgba(251,240,214,.07); }
  .cover .vert { position: absolute; left: 10mm; top: 14mm; writing-mode: vertical-rl; text-orientation: upright; letter-spacing: .4em; color: #8fb8b2; font: 11pt "Song Myung", serif; }
  .eyebrow { color: #a8321f; letter-spacing: .3em; font-size: 9pt; margin: 0; }
  h1 { font-size: 30pt; line-height: 1.35; margin: 6mm 0 3mm; }
  .cover .sub { color: #4a6663; margin: 0 0 10mm; }
  .pillars { width: 100%; border-collapse: separate; border-spacing: 3mm 0; table-layout: fixed; text-align: center; }
  .pillars th { font-weight: 400; font-size: 9pt; color: #4a6663; padding: 1.5mm; }
  .pillars td { border-left: 1px solid #0b3a40; border-right: 1px solid #0b3a40; padding: 2.5mm 1mm; background: #f6fbfa; }
  .pillars tr:nth-child(2) td { border-top: 1px solid #0b3a40; }
  .pillars tr:nth-child(3) td { border-bottom: 1px solid #0b3a40; }
  .pillars td.me b { color: #a8321f; }
  .pillars b { display: block; font: 17pt/1.3 "Song Myung", serif; }
  .pillars small { font-size: 8pt; color: #4a6663; }
  .chips { margin-top: 5mm; }
  .chips span { display: inline-block; color: #fff; font-size: 8.5pt; padding: .8mm 3mm; border-radius: 1mm; margin: 0 1mm; }
  .summary { font: 700 15pt/1.6 "Gowun Batang", serif; margin: 9mm 0 0; }
  .stamp { display: inline-grid; place-items: center; width: 16mm; height: 16mm; margin: 8mm auto 0; background: #a8321f; color: #eef6f5;
           font: 12pt/1.1 "Song Myung", serif; border-radius: 1mm; transform: rotate(-4deg); }
  .meta { margin-top: 8mm; font-size: 8pt; color: #4a6663; }
  .meta .nw { white-space: nowrap; }
  .cover { background: radial-gradient(ellipse at 80% 0%, rgba(150,240,225,.22), transparent 55%), linear-gradient(135deg, #04262c 0%, #0a4f57 40%, #127a7a 75%, #2aa39a 100%);
           color: #fbf0d6; border-radius: 2mm; }
  .cover .eyebrow { color: #f6d77a; }
  .cover .sub, .cover .meta, .cover .pillars th, .cover .pillars small { color: #c7ded9; }
  .cover .pillars td { background: rgba(2,22,26,.45); border-color: #fbf0d6 !important; }
  .cover .pillars td.me b { color: #f6d77a; }
  .cover .stamp { color: #fbf0d6; box-shadow: 0 0 6mm rgba(220,90,50,.45); }
  .quote { font: 12pt/1.9 "Gowun Batang", serif; background: #0b3a40; color: #eef6f5; padding: 6mm 7mm; border-radius: 1mm; margin: 0 0 6mm; }
  h2 { display: flex; align-items: center; gap: 3mm; font-size: 16pt; margin: 8mm 0 3mm; padding-bottom: 2mm; border-bottom: 1px solid #0b3a40; break-after: avoid; }
  h2 .no { display: inline-grid; place-items: center; width: 9mm; height: 9mm; border: 1.5px solid #a8321f; color: #a8321f; border-radius: 1mm; font-size: 12pt; }
  .page { break-before: page; }
  /* PDF 자동 맞춤: 쪽수가 넘치면 pdf.js가 --fit을 1보다 작게 해 표지 뒤 본문 전체를 고르게 줄인다. */
  body > :not(.cover) { zoom: var(--fit, 1); }
  dt { font-weight: 700; margin-top: 3mm; color: #4a6663; font-size: 9.5pt; break-after: avoid; }
  dd { margin: 0; break-inside: avoid; }
  dd p { margin: 1mm 0 0; }
  ol { margin: 1mm 0 0; padding-left: 6mm; }
  li { margin-bottom: 1mm; }
  .lead { color: #4a6663; font-size: 9.5pt; margin: 0 0 4mm; }
  .mchart { border-top: 1px solid #0b3a40; }
  .mrow { display: grid; grid-template-columns: 18mm 1fr 26mm 38mm; align-items: center; gap: 3mm; height: 9.5mm; border-bottom: 1px solid #c6dedb; }
  .ml { font: 12pt "Song Myung", serif; }
  .track { height: 3mm; background: #d7e8e5; }
  .bar { display: block; height: 100%; background: #0b3a40; }
  .bar.seal { background: #a8321f; opacity: 1; }
  .mt { font-size: 9pt; color: #4a6663; text-align: right; }
  .mt.s5 { color: #0b3a40; font-weight: 700; }
  .mt.s1 { color: #a8321f; font-weight: 700; }
  .mk { font: 9.5pt "Gowun Batang", serif; color: #0b3a40; }
  .mgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 2.5mm; }
  .mcard { break-inside: avoid; border: 1px solid #c6dedb; border-radius: 1mm; padding: 2.5mm 3.5mm; background: #f8fcfb; font-size: 9pt; line-height: 1.6; }
  .mcard header { display: flex; align-items: baseline; gap: 3mm; margin-bottom: 1.5mm; }
  .mname { font: 13pt "Song Myung", serif; white-space: nowrap; }
  .dots { color: #0b3a40; font-size: 8pt; letter-spacing: .5mm; }
  .dots em { font-style: normal; color: #b2cfca; }
  .mkey { margin-left: auto; color: #a8321f; font-size: 8.5pt; text-align: right; word-break: keep-all; }
  .mcard p { margin: 0 0 1.5mm; }
  .mdl { display: grid; grid-template-columns: 7mm 1fr; gap: 1mm 2mm; margin: 0; }
  .mdl dt { margin: 0; color: #a8321f; font: 11pt "Song Myung", serif; }
  .mdl dd { font-size: 9.5pt; }
  .closing { margin-top: 8mm; }
  .disclaimer { margin-top: 6mm; font-size: 8pt; color: #4a6663; text-align: center; }
  /* 웹으로 볼 때(PDF 아님): 가운데 한 줄 기둥처럼 읽히도록 최대 너비와 양쪽 여백 */
  @media screen {
    html { background: #dcebe9; }
    body { max-width: 760px; margin: 0 auto; padding: 40px 48px 64px; background: #fdfefe; font-size: 17px; min-height: 100vh;
           box-shadow: 0 0 40px rgba(4,38,44,.12); }
    .cover { height: auto; min-height: 620px; padding: 56px 32px; margin: -8px -16px 32px; }
    .page { margin-top: 40px; }
  }
  @media screen and (max-width: 600px) {
    html { background: #fdfefe; }
    body { padding: 20px 16px 48px; box-shadow: none; font-size: 16px; }
    .cover { min-height: 0; padding: 40px 16px; margin: 0 0 24px; }
    .cover h1 { font-size: 26px; }
    .cover .bg { font-size: 110px; }
    .pillars { border-spacing: 4px 0; }
    .pillars b { font-size: 20px; }
    /* 휴대폰 두 칸 카드: 왼쪽에 해/달 두 줄, 오른쪽에 점과 별칭. 낱말 중간에서 끊지 않는다. */
    .mgrid { gap: 10px; }
    .mcard { padding: 12px; word-break: keep-all; overflow-wrap: anywhere; }
    .mcard header { display: grid; grid-template-columns: auto 1fr; column-gap: 8px; row-gap: 4px; align-items: start; margin-bottom: 8px; }
    .mname { grid-row: 1 / 3; line-height: 1.25; }
    .mname > span { display: block; }
    .dots { justify-self: end; white-space: nowrap; letter-spacing: 1px; line-height: 1.4; }
    .mkey { grid-column: 2; margin: 0; line-height: 1.35; }
    .mdl { grid-template-columns: 22px 1fr; gap: 4px 8px; }
  }
</style></head>
<body>
  <section class="cover">
    <span class="bg" aria-hidden="true">財</span>
    <span class="vert" aria-hidden="true">老僧之言</span>
    <p class="eyebrow">${esc(t.coverEyebrow)}</p>
    <h1>${t.coverTitle(esc(name), flow.year)}</h1>
    <p class="sub">${esc(t.coverSub(chart.dayMaster.image, ganChar(chart.dayMaster.char, lang), ganzhi(flow.ganzhi, lang)))}</p>
    ${pillarTable(chart, lang)}
    <div class="chips">${elementChips(chart, lang)}</div>
    <p class="summary">"${esc(reading.summary)}"</p>
    <span class="stamp">老<br>僧</span>
    <p class="meta">${esc(t.solar)} ${esc(chart.solarDate)}${chart.lunarDate && lang === "ko" ? ` · ${esc(t.lunar)} ${esc(chart.lunarDate)}` : ""}${chart.timeKnown ? "" : ` · ${esc(t.noTime)}`}${issuedAt ? ` · ${esc(t.issued)} ${esc(issuedAt)}` : ""}${chart.method && lang === "ko" ? `<br>${methodLines(chart.method).flat().map((item) => `<span class="nw">${esc(item)}</span>`).join(" · ")}` : ""}</p>
  </section>
  <p class="quote">${esc(reading.opening)}</p>
  ${sections.map(([title, body], i) => `<h2><span class="no">${seal[i + 1]}</span>${esc(title)}</h2>${body}`).join("\n  ")}
  ${monthly.length ? `<h2><span class="no">月</span>${esc(L.monthly(monthly[0]?.label, monthly.at(-1)?.label, monthly.length))}</h2>
  <p class="lead">${esc(L.monthlyLead(monthly[0]?.label, monthly.at(-1)?.label, monthly.length))}</p>
  ${monthChart(monthly, lang, flow)}
  <h2><span class="no">月</span>${esc(L.monthlyWords)}</h2>
  <div class="mgrid">${monthCards(monthly, lang)}</div>` : ""}
  <p class="quote closing">${esc(r.closing)}</p>
  <p class="disclaimer">${esc(t.disclaimer)}<br>여수몽돌이 · saju.mongdol2.com</p>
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
        <tr><td style="padding:14px 0;border-bottom:1px dashed #c6dedb;">
          <div style="font-size:12px;font-weight:700;color:${color};margin-bottom:4px;">${tag}</div>
          <div style="font-size:15px;font-weight:700;margin-bottom:4px;">${esc(title)}</div>
          <div style="font-size:14px;line-height:1.7;color:#1f3d3f;">${text}</div>
        </td></tr>`;

  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(name)} 님, 노스님의 풀이가 도착했습니다</title></head>
<body style="margin:0;padding:0;background:#eef6f5;">
<div style="display:none;max-height:0;overflow:hidden;">${esc(reading.summary)} — 재물운과 조심할 달을 확인하세요.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef6f5;">
  <tr><td align="center" style="padding:24px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#f8fcfb;border:1px solid #c6dedb;border-radius:12px;font-family:'Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:#0b3a40;">
      <tr><td style="padding:28px 28px 8px;text-align:center;">
        <div style="font-size:12px;letter-spacing:4px;color:#a7792b;">노스님의 맞춤 사주</div>
        <h1 style="font-family:Georgia,'Nanum Myeongjo',serif;font-size:24px;margin:10px 0 6px;">${esc(name)} 님, 풀이가 도착했습니다</h1>
        <div style="font-size:13px;color:#557370;">${esc(chart.dayMaster.image)}(${esc(chart.dayMaster.char)}) 일간 · ${flow.year}년 ${esc(flow.ganzhi)}</div>
      </td></tr>
      <tr><td style="padding:16px 28px;">
        <div style="font-family:Georgia,'Nanum Myeongjo',serif;font-size:18px;font-weight:700;text-align:center;padding:16px;background:#eef6f5;border-radius:8px;">"${esc(reading.summary)}"</div>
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
        <div style="font-size:12px;color:#557370;margin-top:10px;">전체 리포트는 PDF로도 첨부해 드렸습니다.</div>
      </td></tr>
      <tr><td style="padding:0 28px 24px;">
        <div style="font-family:Georgia,'Nanum Myeongjo',serif;font-size:14px;border-left:3px solid #a7792b;padding-left:12px;color:#1f3d3f;">${esc(r.closing)}</div>
      </td></tr>
    </table>
    <div style="max-width:560px;font-size:11px;color:#557370;line-height:1.6;padding:14px 8px;font-family:sans-serif;">
      사주 풀이는 참고용이며, 중요한 결정은 스스로 판단하세요.<br>
      이 메일은 노스님의 맞춤 사주 결제 고객에게 발송되었습니다.
    </div>
  </td></tr>
</table>
</body></html>`;
}
