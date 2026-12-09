// 관리자 대시보드(/admin). ADMIN_PASSWORD 환경 변수가 있어야 열리고, 없으면 페이지 자체가 없는 것처럼 404를 준다.
// 브라우저 기본 로그인 창(HTTP Basic 인증)을 쓴다. 아이디는 아무거나, 비밀번호만 맞으면 된다. 반드시 HTTPS에서만 쓴다.
import express from "express";
import fs from "node:fs/promises";
import { createHash, timingSafeEqual } from "node:crypto";
import { summarize, kstDay, costSettings } from "./metrics.js";

const MAX_FAILS = 10; // IP당 하루 실패 허용 횟수
const DAY = 24 * 3600 * 1000;

const digest = (v) => createHash("sha256").update(String(v)).digest();

export function checkPassword(given, expected) {
  if (!expected || typeof given !== "string") return false;
  return timingSafeEqual(digest(given), digest(expected));
}

function parseBasic(header = "") {
  const m = /^Basic\s+(.+)$/i.exec(header);
  if (!m) return null;
  const text = Buffer.from(m[1], "base64").toString("utf8");
  const i = text.indexOf(":");
  return i < 0 ? null : text.slice(i + 1);
}

/** 기간 이름을 한국 날짜 범위로 바꾼다. */
export function rangeOf(name, now = Date.now()) {
  const today = kstDay(now);
  const back = (n) => kstDay(now - n * DAY);
  switch (name) {
    case "today": return { fromDay: today, toDay: today };
    case "7d": return { fromDay: back(6), toDay: today };
    case "month": return { fromDay: `${today.slice(0, 7)}-01`, toDay: today };
    case "90d": return { fromDay: back(89), toDay: today };
    default: return { fromDay: back(29), toDay: today };
  }
}

export function createAdminRouter({ env = process.env } = {}) {
  const router = express.Router();
  const fails = new Map(); // ip → { day, count }

  router.use((req, res, next) => {
    const password = env.ADMIN_PASSWORD;
    if (!password) return res.status(404).send("Not Found");
    res.set("Cache-Control", "no-store");
    res.set("X-Robots-Tag", "noindex, nofollow");
    res.set("X-Frame-Options", "DENY");
    const today = kstDay(Date.now());
    const f = fails.get(req.ip);
    if (f && f.day === today && f.count >= MAX_FAILS) {
      return res.status(429).send("로그인 시도가 너무 많아요. 내일 다시 시도해 주세요.");
    }
    if (checkPassword(parseBasic(req.get("authorization")), password)) return next();
    if (req.get("authorization")) {
      fails.set(req.ip, { day: today, count: (f?.day === today ? f.count : 0) + 1 });
    }
    res.set("WWW-Authenticate", 'Basic realm="nosnim-admin", charset="UTF-8"');
    res.status(401).send("관리자 비밀번호가 필요해요.");
  });

  router.get("/", async (req, res) => {
    res.type("html").send(await fs.readFile(new URL("./admin/dashboard.html", import.meta.url), "utf8"));
  });

  router.get("/api/summary", async (req, res) => {
    const range = rangeOf(String(req.query.range ?? "30d"));
    res.json(await summarize({ ...range, settings: costSettings(env) }));
  });

  return router;
}
