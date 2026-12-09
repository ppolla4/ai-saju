// 휴대폰에서 생년월일·태어난 시각을 손가락으로 빠르게 고르는 단추와 아래에서 올라오는 선택판.
// 고른 값은 숨은 칸 birthDate(YYYY-MM-DD)와 birthTime(HH:MM)에 그대로 넣어, 서버로 보내는 형식은 예전과 같다.

const T = {
  ko: {
    year: "년", month: "월", day: "일", hour: "시", minute: "분",
    yearV: (y) => `${y}년`, monthV: (m) => `${m}월`, dayV: (d) => `${d}일`,
    hourV: (h) => `${h < 12 ? "오전" : "오후"} ${h % 12 || 12}시`, minuteV: (m) => `${pad(m)}분`,
    titles: { year: "태어난 해", month: "태어난 달", day: "태어난 날", hour: "태어난 시", minute: "태어난 분" },
    decade: (d) => `${d}년대`, am: "오전 (밤 12시~)", pm: "오후 (낮 12시~)",
    animals: ["쥐띠", "소띠", "범띠", "토끼띠", "용띠", "뱀띠", "말띠", "양띠", "원숭이띠", "닭띠", "개띠", "돼지띠"],
    exact: "1분 단위로 직접:", ok: "확인", close: "닫기", lunarNote: "음력은 30일까지 있어요.",
    missing: "태어난 해·달·날을 골라 주세요.", missingTime: "태어난 시를 고르거나 '시간을 몰라요'를 눌러 주세요.",
  },
  en: {
    year: "Year", month: "Month", day: "Day", hour: "Hour", minute: "Min",
    yearV: (y) => `${y}`, monthV: (m) => new Date(2000, m - 1, 1).toLocaleString("en", { month: "short" }), dayV: (d) => `${d}`,
    hourV: (h) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`, minuteV: (m) => `:${String(m).padStart(2, "0")}`,
    titles: { year: "Birth year", month: "Birth month", day: "Birth day", hour: "Birth hour", minute: "Minutes" },
    decade: (d) => `${d}s`, am: "AM (from midnight)", pm: "PM (from noon)",
    animals: ["Rat", "Ox", "Tiger", "Rabbit", "Dragon", "Snake", "Horse", "Goat", "Monkey", "Rooster", "Dog", "Pig"],
    exact: "Exact minute:", ok: "OK", close: "Close", lunarNote: "Lunar months have up to 30 days.",
    missing: "Please pick your birth year, month and day.", missingTime: "Please pick your birth hour, or tick 'I don't know the time'.",
  },
  ja: {
    year: "年", month: "月", day: "日", hour: "時", minute: "分",
    yearV: (y) => `${y}年`, monthV: (m) => `${m}月`, dayV: (d) => `${d}日`,
    hourV: (h) => `${h < 12 ? "午前" : "午後"}${h % 12 || 12}時`, minuteV: (m) => `${pad(m)}分`,
    titles: { year: "生まれた年", month: "生まれた月", day: "生まれた日", hour: "生まれた時", minute: "生まれた分" },
    decade: (d) => `${d}年代`, am: "午前（夜12時〜）", pm: "午後（昼12時〜）",
    animals: ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"],
    exact: "1分単位で入力:", ok: "OK", close: "閉じる", lunarNote: "旧暦は30日までです。",
    missing: "生まれた年・月・日を選んでください。", missingTime: "生まれた時を選ぶか、「時間が分かりません」にチェックしてください。",
  },
};

const MIN_YEAR = 1920;
const pad = (n) => String(n).padStart(2, "0");

export function initPicker(form, getLang) {
  const maxYear = new Date().getFullYear();
  const state = { year: null, month: null, day: null, hour: null, minute: null };
  let decade = 1980;
  let open = null;

  const t = () => T[getLang()] ?? T.ko;
  const isLunar = () => form.calendar.value === "lunar";
  const daysIn = () => (isLunar() || !state.year || !state.month ? (isLunar() ? 30 : 31) : new Date(state.year, state.month, 0).getDate());

  const sheet = document.getElementById("pick-sheet");
  const grid = sheet.querySelector(".ps-grid");
  const tabs = sheet.querySelector(".ps-tabs");
  const title = sheet.querySelector(".ps-title");
  const extra = sheet.querySelector(".ps-extra");
  const chips = [...form.querySelectorAll("[data-pick]")];

  function sync() {
    const { year, month, day, hour, minute } = state;
    form.birthDate.value = year && month && day ? `${year}-${pad(month)}-${pad(day)}` : "";
    form.birthTime.value = hour != null ? `${pad(hour)}:${pad(minute ?? 0)}` : "";
    const L = t();
    for (const chip of chips) {
      const key = chip.dataset.pick;
      const v = state[key];
      chip.querySelector("small").textContent = L[key];
      chip.querySelector("b").textContent = v == null ? "—" : L[`${key}V`](v);
      chip.classList.toggle("set", v != null);
      chip.classList.toggle("now", open === key);
    }
  }

  function button(text, value, selected, sub) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "ps-btn" + (selected ? " on" : "");
    b.dataset.value = value;
    b.textContent = text;
    if (sub) {
      const s = document.createElement("small");
      s.textContent = sub;
      b.append(s);
    }
    return b;
  }

  function heading(text) {
    const h = document.createElement("p");
    h.className = "ps-head";
    h.textContent = text;
    return h;
  }

  function draw() {
    const L = t();
    title.textContent = L.titles[open];
    sheet.querySelector(".ps-close").textContent = L.close;
    tabs.replaceChildren();
    grid.replaceChildren();
    extra.replaceChildren();
    grid.className = "ps-grid";
    if (open === "year") {
      for (let d = Math.floor(MIN_YEAR / 10) * 10; d <= maxYear; d += 10) {
        const b = button(L.decade(d), d, d === decade);
        b.className = "ps-tab" + (d === decade ? " on" : "");
        b.dataset.decade = d;
        tabs.append(b);
      }
      for (let y = decade; y < decade + 10; y++) {
        if (y < MIN_YEAR || y > maxYear) continue;
        grid.append(button(L.yearV(y), y, y === state.year, L.animals[(y - 4) % 12]));
      }
      grid.classList.add("cols-5");
      requestAnimationFrame(() => {
        const on = tabs.querySelector(".on");
        if (on) tabs.scrollLeft = on.offsetLeft - (tabs.clientWidth - on.offsetWidth) / 2;
      });
    } else if (open === "month") {
      for (let m = 1; m <= 12; m++) grid.append(button(L.monthV(m), m, m === state.month));
      grid.classList.add("cols-4");
    } else if (open === "day") {
      for (let d = 1; d <= daysIn(); d++) grid.append(button(String(d), d, d === state.day));
      grid.classList.add("cols-7");
      if (isLunar()) extra.append(heading(L.lunarNote));
    } else if (open === "hour") {
      grid.classList.add("cols-6");
      grid.append(heading(L.am));
      for (let h = 0; h < 24; h++) {
        if (h === 12) grid.append(heading(L.pm));
        grid.append(button(String(h % 12 || 12), h, h === state.hour));
      }
    } else if (open === "minute") {
      for (let m = 0; m < 60; m += 5) grid.append(button(pad(m), m, m === state.minute));
      grid.classList.add("cols-4");
      const label = document.createElement("label");
      label.className = "ps-exact";
      label.append(L.exact);
      const input = document.createElement("input");
      Object.assign(input, { type: "number", inputMode: "numeric", min: 0, max: 59, placeholder: "0~59" });
      if (state.minute != null && state.minute % 5) input.value = state.minute;
      const ok = button(L.ok, "exact", false);
      ok.addEventListener("click", () => {
        const n = Number(input.value);
        if (input.value !== "" && Number.isInteger(n) && n >= 0 && n <= 59) choose(n);
      });
      label.append(input, ok);
      extra.append(label);
    }
  }

  function show(key) {
    if (key === "hour" || key === "minute") {
      if (form.timeUnknown.checked) return;
    }
    open = key;
    if (key === "year" && state.year) decade = Math.floor(state.year / 10) * 10;
    draw();
    sync();
    sheet.hidden = false;
    document.body.classList.add("ps-open");
  }

  function hide() {
    open = null;
    sheet.hidden = true;
    document.body.classList.remove("ps-open");
    sync();
  }

  const NEXT = { year: "month", month: "day", day: "hour", hour: "minute", minute: null };

  function choose(value) {
    state[open] = value;
    if (open === "hour" && state.minute == null) state.minute = 0;
    if (state.day && state.day > daysIn()) state.day = null;
    let next = NEXT[open];
    if ((next === "hour" || next === "minute") && form.timeUnknown.checked) next = null;
    // 이미 고른 값을 고칠 때는 다음 칸으로 넘어가지 않는다.
    if (next && state[next] != null && next !== "minute") next = null;
    if (next) show(next);
    else hide();
  }

  tabs.addEventListener("click", (e) => {
    const b = e.target.closest("[data-decade]");
    if (!b) return;
    decade = Number(b.dataset.decade);
    draw();
  });
  grid.addEventListener("click", (e) => {
    const b = e.target.closest(".ps-btn");
    if (b) choose(Number(b.dataset.value));
  });
  sheet.querySelector(".ps-close").addEventListener("click", hide);
  sheet.querySelector(".ps-backdrop").addEventListener("click", hide);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && open) hide(); });
  for (const chip of chips) chip.addEventListener("click", () => show(chip.dataset.pick));

  form.timeUnknown.addEventListener("change", () => {
    for (const chip of chips) if (chip.dataset.pick === "hour" || chip.dataset.pick === "minute") chip.disabled = form.timeUnknown.checked;
  });
  for (const radio of form.calendar) radio.addEventListener("change", () => {
    if (state.day && state.day > daysIn()) state.day = null;
    sync();
  });

  sync();

  return {
    refresh: () => { if (open) draw(); sync(); },
    // 빠진 칸이 있으면 안내 문구를 돌려주고 그 칸을 연다.
    check() {
      const L = t();
      for (const key of ["year", "month", "day"]) if (state[key] == null) { show(key); return L.missing; }
      if (!form.timeUnknown.checked && state.hour == null) { show("hour"); return L.missingTime; }
      return null;
    },
  };
}
