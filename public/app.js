const $ = (id) => document.getElementById(id);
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
    if (!res.ok) throw new Error(json.error || "오류가 났어요.");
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

function render({ url, pdfUrl, chart, reading }) {
  $("report-link").href = url;
  $("pdf-link").href = pdfUrl;
  $("opening").textContent = reading.opening;
  $("summary").textContent = reading.summary;

  const table = $("pillars");
  table.replaceChildren();
  const order = [["hour", "시"], ["day", "일"], ["month", "월"], ["year", "년"]];
  const head = el("tr");
  order.forEach(([, label]) => head.append(el("th", label)));
  table.append(head);
  for (const part of ["stem", "branch"]) {
    const tr = el("tr");
    for (const [key] of order) {
      const p = chart.pillars[key];
      const td = el("td", null, key === "day" && part === "stem" ? "me" : "");
      if (p) {
        td.append(el("span", p[part].char, "char"), el("span", `${p[part].element} · ${p[part].tenGod}`, "god"));
      } else {
        td.append(el("span", "?", "char"), el("span", "시간 모름", "god"));
      }
      tr.append(td);
    }
    table.append(tr);
  }

  $("method").textContent = `양력 ${chart.solarDate}${chart.lunarDate ? ` · 음력 ${chart.lunarDate}` : ""} · ${chart.method}`;

  const elements = $("elements");
  elements.replaceChildren();
  for (const [name, count] of Object.entries(chart.elements)) {
    const chip = el("span", `${name} ${count}`);
    chip.style.background = ELEMENT_COLOR[name];
    elements.append(chip);
  }

  $("pv-wealth").textContent = reading.preview.wealth;
  $("pv-caution").textContent = reading.preview.caution;
  $("pv-start").textContent = reading.preview.startNow;

  renderReport(reading.report);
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

function renderReport(r) {
  const report = $("report");
  report.replaceChildren(
    section("1. 한눈에 보는 나", [["", r.overview]]),
    section("2. 재물운", [
      ["돈이 들어오는 방식", r.wealth.howMoneyComes],
      ["올해 흐름", r.wealth.yearFlow],
      ["좋은 달", r.wealth.goodMonths],
      ["맞는 돈 불리기", r.wealth.howToGrow],
    ]),
    section("3. 특히 조심해야 할 일", [
      ["조심할 달", r.caution.months],
      ["돈", r.caution.money],
      ["사람", r.caution.people],
      ["습관", r.caution.habits],
    ]),
    section("4. 지금 당장 시작해야 할 일", [
      ["이번 주", r.startNow.thisWeek],
      ["이번 달", r.startNow.thisMonth],
      ["올해 안에", r.startNow.thisYear],
    ]),
    section("5. 내 고민에 대한 답", [["", r.concernAnswer]]),
    section("6. 행운 포인트", [
      ["색", r.lucky.color],
      ["방향", r.lucky.direction],
      ["숫자", r.lucky.numbers],
      ["도움 되는 사람", r.lucky.people],
    ]),
    section("7. 다음 달 미리보기", [["", r.nextMonth]]),
  );
  if (Array.isArray(r.monthly) && r.monthly.length) {
    report.append(el("h3", "8. 열두 달 운세"));
    for (const m of r.monthly) {
      const card = el("div", null, "mcard");
      const head = el("p", null, "mhead");
      const score = Math.min(5, Math.max(1, Number(m.score) || 3));
      head.append(el("b", m.month), el("span", "●".repeat(score) + "○".repeat(5 - score), "mdots"), el("span", m.keyword, "mkey"));
      card.append(head, el("p", m.flow));
      const list = el("dl", null, "mdl");
      for (const [k, v] of [["財", m.money], ["戒", m.caution], ["始", m.todo]]) list.append(el("dt", k), el("dd", v));
      card.append(list);
      report.append(card);
    }
  }
  report.append(el("p", r.closing, "monk"));
}

$("unlock").addEventListener("click", () => {
  $("report").hidden = false;
  $("links").hidden = false;
  $("unlock").hidden = true;
  $("report").scrollIntoView({ behavior: "smooth" });
});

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
{
  const flow = [2, 1, 3, 5, 3, 0, 2, 3, 5, 4, 0, 2];
  const box = $("months");
  flow.forEach((v, i) => {
    const cell = el("div", null, "m");
    const mark = el("span", v === 0 ? "戒" : null, v === 0 ? "m-seal" : "m-dot");
    if (v !== 0) {
      const size = 14 + v * 4;
      mark.style.width = mark.style.height = `${size}px`;
      mark.style.opacity = (0.18 + v * 0.16).toFixed(2);
    }
    cell.append(el("div", null, "m-box"), el("span", `${i + 1}월`, "m-label"));
    cell.firstChild.append(mark);
    box.append(cell);
  });
}
