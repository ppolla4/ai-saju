import { TEXT, ATTR } from "./i18n.js";
import { pickLang, sectionLabels, ui, element, tenGod, ganChar } from "./labels.js";

const $ = (id) => document.getElementById(id);

// ---------- 언어 ----------
const ORIGINAL = new Map();
for (const node of document.querySelectorAll("[data-i18n]")) ORIGINAL.set(node, node.innerHTML);
const ATTR_NAMES = ["placeholder", "alt", "aria-label"];
const attrKey = (name) => `orig${name.replace("-", "")}`;
for (const name of ATTR_NAMES) {
  for (const node of document.querySelectorAll(`[data-i18n-${name}]`)) node.dataset[attrKey(name)] = node.getAttribute(name);
}

function initialLang() {
  const fromUrl = new URLSearchParams(location.search).get("lang");
  if (fromUrl) return pickLang(fromUrl);
  try {
    const saved = localStorage.getItem("lang");
    if (saved) return pickLang(saved);
  } catch {}
  const nav = (navigator.language || "ko").slice(0, 2);
  return nav === "ja" ? "ja" : nav === "ko" ? "ko" : "en";
}
let lang = initialLang();

function applyLang(next) {
  lang = pickLang(next);
  document.documentElement.lang = lang;
  for (const [node, ko] of ORIGINAL) node.innerHTML = lang === "ko" ? ko : TEXT[lang][ko] ?? ko;
  for (const name of ATTR_NAMES) {
    for (const node of document.querySelectorAll(`[data-i18n-${name}]`)) {
      const ko = node.dataset[attrKey(name)];
      node.setAttribute(name, lang === "ko" ? ko : ATTR[lang][ko] ?? ko);
    }
  }
  for (const b of document.querySelectorAll("[data-lang]")) b.setAttribute("aria-pressed", String(b.dataset.lang === lang));
  document.title = lang === "ko" ? "노스님 재물 풀이" : TEXT[lang]["노스님 재물 풀이"];
  drawMonths();
  payTexts();
  try { localStorage.setItem("lang", lang); } catch {}
}

document.querySelectorAll("[data-lang]").forEach((b) => b.addEventListener("click", () => applyLang(b.dataset.lang)));
const form = $("form");
const ELEMENT_COLOR = { 목: "var(--wood)", 화: "var(--fire)", 토: "var(--earth)", 금: "var(--metal)", 수: "var(--water)" };

// 윤달은 음력일 때만 고를 수 있다.
for (const radio of form.calendar) {
  radio.addEventListener("change", () => {
    form.leapMonth.disabled = form.calendar.value !== "lunar";
    if (form.leapMonth.disabled) form.leapMonth.checked = false;
  });
}

form.timeUnknown.addEventListener("change", () => {
  form.birthTime.disabled = form.timeUnknown.checked;
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  track({ e: "click", name: "start" });
  $("error").hidden = true;
  const data = new FormData(form);
  const body = {
    name: data.get("name"),
    gender: data.get("gender"),
    birthDate: data.get("birthDate"),
    birthTime: form.timeUnknown.checked ? null : data.get("birthTime") || null,
    calendar: data.get("calendar"),
    leapMonth: form.leapMonth.checked,
    city: data.get("city"),
    ratHourRule: data.get("ratHourRule"),
    job: data.get("job"),
    interests: data.getAll("interests"),
    concern: data.get("concern"),
    lang,
  };

  $("submit").disabled = true;
  form.hidden = true;
  $("landing").hidden = true;
  $("loading").hidden = false;
  try {
    const res = await fetch("/api/reading", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || ui(lang).genericError);
    render(json);
  } catch (err) {
    form.hidden = false;
    $("landing").hidden = false;
    $("error").textContent = err.message;
    $("error").hidden = false;
  } finally {
    $("loading").hidden = true;
    $("submit").disabled = false;
  }
});

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

let current = null;

function render(json) {
  current = json;
  const { url, pdfUrl, chart, reading } = json;
  $("report-link").href = url;
  $("pdf-link").href = pdfUrl;
  $("opening").textContent = reading.opening;
  $("summary").textContent = reading.summary;

  const table = $("pillars");
  table.replaceChildren();
  const t = ui(lang);
  const order = ["hour", "day", "month", "year"].map((k, i) => [k, t.pillarHeads[i]]);
  const head = el("tr");
  order.forEach(([, label]) => head.append(el("th", label)));
  table.append(head);
  for (const part of ["stem", "branch"]) {
    const tr = el("tr");
    for (const [key] of order) {
      const p = chart.pillars[key];
      const td = el("td", null, key === "day" && part === "stem" ? "me" : "");
      if (p) {
        td.append(el("span", ganChar(p[part].char, lang), "char"), el("span", `${element(p[part].element, lang)} · ${tenGod(p[part].tenGod, lang)}`, "god"));
      } else {
        td.append(el("span", "?", "char"), el("span", t.unknownTime, "god"));
      }
      tr.append(td);
    }
    table.append(tr);
  }

  $("method").textContent = `${t.solar} ${chart.solarDate}${chart.lunarDate && lang === "ko" ? ` · ${t.lunar} ${chart.lunarDate}` : ""}${lang === "ko" ? ` · ${chart.method}` : ""}`;

  const elements = $("elements");
  elements.replaceChildren();
  for (const [name, count] of Object.entries(chart.elements)) {
    const chip = el("span", `${element(name, lang)} ${count}`);
    chip.style.background = ELEMENT_COLOR[name];
    elements.append(chip);
  }

  $("pv-wealth").textContent = reading.preview.wealth;
  $("pv-caution").textContent = reading.preview.caution;
  $("pv-start").textContent = reading.preview.startNow;

  if (reading.report) renderReport(reading.report);
  payTexts();
  $("report").hidden = true;
  $("links").hidden = true;
  $("unlock").hidden = false;
  $("result").hidden = false;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function section(title, pairs) {
  const frag = document.createDocumentFragment();
  frag.append(el("h3", title));
  const dl = el("dl");
  for (const [label, value] of pairs) {
    if (label) dl.append(el("dt", label));
    const dd = el("dd");
    if (Array.isArray(value)) {
      const ol = el("ol");
      value.forEach((item) => ol.append(el("li", item)));
      dd.append(ol);
    } else {
      dd.textContent = value;
    }
    dl.append(dd);
  }
  frag.append(dl);
  return frag;
}

// "2027년 2월" → 화면 언어의 달 이름
function monthName(label) {
  const m = /^(\d{4})년 (\d{1,2})월$/.exec(String(label ?? ""));
  if (!m) return String(label ?? "");
  if (lang === "en") return new Date(Number(m[1]), Number(m[2]) - 1, 1).toLocaleString("en", { month: "long", year: "numeric" });
  if (lang === "ja") return `${m[1]}年${Number(m[2])}月`;
  return `${m[1]}년 ${Number(m[2])}월`;
}

function renderReport(r) {
  const L = sectionLabels(lang);
  const report = $("report");
  report.replaceChildren(
    section(`1. ${L.overview}`, [["", r.overview]]),
    section(`2. ${L.wealth}`, [
      [L.howMoneyComes, r.wealth.howMoneyComes],
      [L.yearFlow, r.wealth.yearFlow],
      [L.goodMonths, r.wealth.goodMonths],
      [L.howToGrow, r.wealth.howToGrow],
    ]),
    section(`3. ${L.caution}`, [
      [L.cautionMonths, r.caution.months],
      [L.money, r.caution.money],
      [L.people, r.caution.people],
      [L.habits, r.caution.habits],
    ]),
    section(`4. ${L.startNow}`, [
      [L.thisWeek, r.startNow.thisWeek],
      [L.thisMonth, r.startNow.thisMonth],
      [L.thisYear, r.startNow.thisYear],
    ]),
    section(`5. ${L.concern}`, [["", r.concernAnswer]]),
    section(`6. ${L.lucky}`, [
      [L.color, r.lucky.color],
      [L.direction, r.lucky.direction],
      [L.numbers, r.lucky.numbers],
      [L.helpers, r.lucky.people],
    ]),
    section(`7. ${L.nextMonth}`, [["", r.nextMonth]]),
  );
  if (Array.isArray(r.monthly) && r.monthly.length) {
    const months = current?.flow?.months ?? [];
    report.append(el("h3", `8. ${L.monthly(current?.flow?.year ?? "")}`));
    for (const [i, m] of r.monthly.slice(0, 12).entries()) {
      const card = el("div", null, "mcard");
      const head = el("p", null, "mhead");
      const score = Math.min(5, Math.max(1, Number(m.score) || 3));
      head.append(el("b", monthName(months[i]?.label ?? m.month)), el("span", "●".repeat(score) + "○".repeat(5 - score), "mdots"), el("span", m.keyword, "mkey"));
      card.append(head, el("p", m.flow));
      const list = el("dl", null, "mdl");
      for (const [k, v] of [["財", m.money], ["戒", m.caution], ["始", m.todo]]) list.append(el("dt", k), el("dd", v));
      card.append(list);
      report.append(card);
    }
  }
  report.append(el("p", r.closing, "monk"));
}

function reveal() {
  $("report").hidden = false;
  $("links").hidden = false;
  $("unlock").hidden = true;
  $("pay-note").hidden = true;
  $("report").scrollIntoView({ behavior: "smooth" });
}

$("unlock").addEventListener("click", () => {
  track({ e: "click", name: current?.locked ? "pay" : "report" });
  if (current?.locked) startPayment();
  else reveal();
});

// ---------- 결제(토스페이먼츠) ----------
let pay = { paymentEnabled: false, price: 9800, clientKey: null };

function payTexts() {
  const t = ui(lang);
  const priceLine = $("price-line");
  priceLine.hidden = !pay.paymentEnabled;
  if (pay.paymentEnabled) priceLine.textContent = t.priceLine(pay.price);
  const refundLine = $("refund-line");
  refundLine.hidden = !pay.paymentEnabled;
  if (pay.paymentEnabled) refundLine.innerHTML = t.refundLine;
  if (current?.locked) {
    $("unlock").textContent = t.payButton(pay.price);
    $("pay-note").textContent = t.payNote;
    $("pay-note").hidden = false;
  }
}

function loadTossSdk() {
  if (window.TossPayments) return Promise.resolve(window.TossPayments);
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://js.tosspayments.com/v2/standard";
    script.onload = () => resolve(window.TossPayments);
    script.onerror = () => reject(new Error(ui(lang).payFailed));
    document.head.append(script);
  });
}

async function startPayment() {
  try {
    const TossPayments = await loadTossSdk();
    const payment = TossPayments(pay.clientKey).payment({ customerKey: TossPayments.ANONYMOUS });
    const back = `${location.origin}${location.pathname}`;
    await payment.requestPayment({
      method: "CARD",
      amount: { currency: "KRW", value: pay.price },
      orderId: current.id,
      orderName: ui(lang).orderName,
      successUrl: `${back}?pay=success`,
      failUrl: `${back}?pay=fail`,
    });
  } catch (err) {
    // 사용자가 결제창을 닫은 경우도 여기로 온다.
    $("pay-note").textContent = err?.message || ui(lang).payFailed;
    $("pay-note").hidden = false;
  }
}

/** 결제창에서 돌아왔을 때: 서버 승인 → 전체 풀이 불러오기. */
async function finishPayment() {
  const params = new URLSearchParams(location.search);
  const state = params.get("pay");
  if (!state) return;
  history.replaceState(null, "", location.pathname);
  if (state === "fail") {
    $("error").textContent = params.get("message") || ui(lang).payFailed;
    $("error").hidden = false;
    form.scrollIntoView();
    return;
  }
  form.hidden = true;
  $("landing").hidden = true;
  $("loading").hidden = false;
  $("loading").querySelector("p").textContent = ui(lang).paying;
  try {
    const body = { paymentKey: params.get("paymentKey"), orderId: params.get("orderId"), amount: Number(params.get("amount")) };
    const ok = await fetch("/api/payment/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const okJson = await ok.json();
    if (!ok.ok) throw new Error(okJson.error || ui(lang).payFailed);
    const res = await fetch(`/api/report/${encodeURIComponent(body.orderId)}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || ui(lang).payFailed);
    render(json);
    reveal();
  } catch (err) {
    form.hidden = false;
    $("landing").hidden = false;
    $("error").textContent = err.message;
    $("error").hidden = false;
  } finally {
    $("loading").hidden = true;
  }
}

fetch("/api/config")
  .then((r) => r.json())
  .then((c) => { pay = c; payTexts(); })
  .catch(() => {})
  .finally(finishPayment);

$("again").addEventListener("click", () => {
  $("result").hidden = true;
  form.hidden = false;
  $("landing").hidden = false;
  window.scrollTo({ top: 0, behavior: "smooth" });
});

// 풀이 대상 연도(11월부터는 다음 해)를 첫 문구에 반영한다.
{
  const now = new Date();
  $("hook-year").textContent = now.getMonth() >= 10 ? now.getFullYear() + 1 : now.getFullYear();
}

// 랜딩의 열두 달 예시(실제 풀이와 무관한 고정 예시).
function drawMonths() {
  const flow = [2, 1, 3, 5, 3, 0, 2, 3, 5, 4, 0, 2];
  const box = $("months");
  box.replaceChildren();
  flow.forEach((v, i) => {
    const cell = el("div", null, "m");
    const mark = el("span", v === 0 ? "戒" : null, v === 0 ? "m-seal" : "m-dot");
    if (v !== 0) {
      const size = 14 + v * 4;
      mark.style.width = mark.style.height = `${size}px`;
      mark.style.opacity = (0.18 + v * 0.16).toFixed(2);
    }
    cell.append(el("div", null, "m-box"), el("span", ui(lang).monthLabel(i + 1), "m-label"));
    cell.firstChild.append(mark);
    box.append(cell);
  });
}

applyLang(lang);

// 전화번호는 HTML 원문에 두지 않고 섞어 둔 값을 화면에서 풀어 보여 준다(수집 봇 방지, 심사용으로 항상 표시).
{
  const slot = $("show-phone");
  const code = [46, 32, 35, 33, 58, 37, 35, 46, 35, 58, 39, 38, 39];
  if (slot) {
    const tel = code.slice().reverse().map((c) => String.fromCharCode(c ^ 23)).join("");
    const link = document.createElement("a");
    link.href = `tel:${tel.replaceAll("-", "")}`;
    link.textContent = tel;
    slot.replaceWith(link);
  }
}

// ---------- 홈 화면 설치(PWA) ----------
{
  const btn = $("install");
  const tip = $("install-tip");
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  let deferred = null;

  if ("serviceWorker" in navigator) {
    addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
  }
  // 안드로이드·데스크톱 크롬: 브라우저가 설치 가능하다고 알려 줄 때만 버튼을 보인다.
  addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e;
    btn.hidden = false;
  });
  addEventListener("appinstalled", () => { deferred = null; btn.hidden = true; track({ e: "install" }); });
  // 아이폰·아이패드: 설치 창이 없어서 '공유 → 홈 화면에 추가' 안내를 띄운다.
  if (ios && !standalone) btn.hidden = false;

  btn.addEventListener("click", async () => {
    track({ e: "click", name: "install" });
    if (deferred) {
      deferred.prompt();
      await deferred.userChoice.catch(() => null);
      deferred = null;
      btn.hidden = true;
    } else {
      tip.hidden = !tip.hidden;
    }
  });
  $("install-tip-close").addEventListener("click", () => { tip.hidden = true; });
}

// ---------- 방문·클릭 통계(관리자 대시보드용). 이름·생년월일 같은 입력값은 보내지 않는다. ----------
function track(data) {
  try {
    const body = JSON.stringify(data);
    if (navigator.sendBeacon?.("/api/t", new Blob([body], { type: "application/json" }))) return;
    fetch("/api/t", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
  } catch { /* 통계는 실패해도 괜찮다 */ }
}
{
  let first = true;
  try {
    first = !sessionStorage.getItem("nosnim-seen");
    sessionStorage.setItem("nosnim-seen", "1");
  } catch { /* 저장소를 못 쓰면 매번 첫 방문으로 친다 */ }
  const params = new URLSearchParams(location.search);
  track({
    e: "visit", path: location.pathname, ref: document.referrer, utm: params.get("utm_source") || params.get("ref") || "",
    first, app: matchMedia("(display-mode: standalone)").matches || navigator.standalone === true, lang,
  });
  $("pdf-link").addEventListener("click", () => track({ e: "click", name: "pdf" }));
  $("report-link").addEventListener("click", () => track({ e: "click", name: "report" }));
}
