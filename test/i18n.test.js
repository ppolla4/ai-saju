import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { ganChar, ganzhi, element, tenGod, pickLang, methodLines } from "../public/labels.js";
import { TEXT, ATTR } from "../public/i18n.js";
import { buildUserMessage } from "../reading.js";
import { reportHtml } from "../render.js";
import { calculateChart, yearFlow } from "../saju.js";
import { parseInput } from "../server.js";

test("용어 변환", () => {
  assert.equal(ganChar("경(庚)", "en"), "庚 Gyeong");
  assert.equal(ganChar("경(庚)", "ja"), "庚");
  assert.equal(ganChar("경(庚)", "ko"), "경(庚)");
  assert.equal(ganzhi("정미(丁未)", "en"), "丁未 Jeong-mi");
  assert.equal(element("수", "ja"), "水");
  assert.equal(tenGod("편재", "en"), "Indirect Wealth");
  assert.equal(pickLang("fr"), "ko");
});

test("index.html의 번역 키가 영어·일본어 사전에 모두 있다", () => {
  const html = fs.readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  const keys = [...html.matchAll(/<(\w+)\b[^>]*\bdata-i18n>([\s\S]*?)<\/\1>/g)].map((m) => m[2]);
  assert.ok(keys.length > 80);
  for (const k of keys) {
    assert.ok(TEXT.en[k], `en 누락: ${k}`);
    assert.ok(TEXT.ja[k], `ja 누락: ${k}`);
  }
  assert.deepEqual(Object.keys(ATTR.en).sort(), Object.keys(ATTR.ja).sort());
});

test("언어는 입력에서 받고, 모르는 값은 한국어", () => {
  const base = { name: "A", gender: "female", birthDate: "1992-03-15" };
  assert.equal(parseInput({ ...base, lang: "ja" }).lang, "ja");
  assert.equal(parseInput({ ...base, lang: "xx" }).lang, "ko");
  assert.throws(() => parseInput({ lang: "en" }), /Please enter your name/);
});

test("영어·일본어 풀이 요청에는 언어 규칙이 붙는다", () => {
  const chart = calculateChart({ year: 1992, month: 3, day: 15, time: "09:30" });
  const args = { profile: {}, chart, flow: {}, today: {} };
  assert.match(buildUserMessage({ ...args, lang: "en" }), /출력 언어: 영어/);
  assert.match(buildUserMessage({ ...args, lang: "ja" }), /出力言語: 日本語/);
  assert.doesNotMatch(buildUserMessage(args), /출력 언어/);
});

test("영어 PDF 리포트는 영어 제목과 용어를 쓴다", () => {
  const reading = JSON.parse(fs.readFileSync(new URL("./fixtures/reading.json", import.meta.url), "utf8"));
  const { _dayStem, ...chart } = calculateChart({ year: 1992, month: 3, day: 15, time: "09:30" });
  const html = reportHtml({ name: "Alex", chart, flow: yearFlow(_dayStem, 2027), reading, lang: "en" });
  assert.match(html, /Alex's<br>2027 Saju Reading/);
  assert.match(html, /How money comes to you/);
  assert.match(html, /庚 Gyeong/);
  assert.match(html, /<html lang="en">/);
});

test("원국 아래 계산 방식은 서머타임 → 시각 보정 → 기준 순으로 줄을 나눈다", () => {
  assert.deepEqual(methodLines("전주 경도 보정 −31분 · 보정 시각 10:48 · 자시 일변경 · 절기는 한국 시각 기준"), [
    ["전주 경도 보정 −31분", "보정 시각 10:48"],
    ["자시 일변경", "절기는 한국 시각 기준"],
  ]);
  assert.deepEqual(methodLines("서머타임 기간이라 1시간 뺌 · 서울 경도 보정 −32분 · 보정 시각 08:27 · 야자시 · 절기는 한국 시각 기준"), [
    ["서머타임 기간이라 1시간 뺌"],
    ["서울 경도 보정 −32분", "보정 시각 08:27"],
    ["야자시", "절기는 한국 시각 기준"],
  ]);
  assert.deepEqual(methodLines("태어난 시간 모름: 시주 없이 계산 · 절기는 한국 시각 기준"), [["태어난 시간 모름: 시주 없이 계산", "절기는 한국 시각 기준"]]);
});
