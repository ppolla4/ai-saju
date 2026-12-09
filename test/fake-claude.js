// 테스트용 가짜 Claude: 요청 끝의 [이번에 쓸 부분]을 보고 그 조각만 돌려준다.
import { EventEmitter } from "node:events";

export function partOfRequest(params) {
  const guide = params.messages[0].content.at(-1).text;
  const kind = /result\.part = "(\w+)"/.exec(guide)[1];
  const range = /monthly (\d+)~(\d+)번째 달/.exec(guide);
  return { kind, from: range ? Number(range[1]) - 1 : 0, to: range ? Number(range[2]) : 0 };
}

export function sampleResult({ kind, from, to }, score = 3) {
  const t = (s) => `${s} 문장입니다.`;
  switch (kind) {
    case "intro": return { part: kind, summary: "요약 한 줄", opening: t("여는 말"), preview: { wealth: "재물 맛보기…", caution: "조심 맛보기…", startNow: "시작 맛보기…" } };
    case "overview": return { part: kind, overview: t("전체 흐름"), closing: t("맺음말") };
    case "wealth": return { part: kind, wealth: { howMoneyComes: t("들어오는 길"), yearFlow: t("올해 흐름"), goodMonths: t("좋은 달"), howToGrow: t("불리는 법") } };
    case "caution": return { part: kind, caution: { months: t("조심할 달"), money: t("돈"), people: t("사람"), habits: t("습관") }, concernAnswer: t("고민 답") };
    case "action": return { part: kind, startNow: { thisWeek: [t("이번 주 할 일")], thisMonth: [t("이번 달 할 일")], thisYear: t("올해 안에 할 일") }, lucky: { color: "a", direction: "b", numbers: "3", people: "d" }, nextMonth: t("다음 달") };
    default: return { part: kind, monthly: Array.from({ length: to - from }, (_, i) => ({ month: `달${from + i}`, score, keyword: "k", flow: t("흐름"), money: t("돈"), caution: t("조심"), todo: t("할 일") })) };
  }
}

/**
 * @param {object} [o] respond(params, n): 돌려줄 message(기본은 그 조각의 정상 결과), delay(params): 응답 지연 ms
 */
export function fakeClaude({ respond, delay = () => 0 } = {}) {
  const calls = [];
  const log = [];
  return {
    calls,
    log,
    beta: {
      messages: {
        stream: (params) => {
          const n = calls.push(params);
          const kind = partOfRequest(params).kind;
          log.push(`start:${kind}`);
          const emitter = new EventEmitter();
          setTimeout(() => emitter.emit("streamEvent", { type: "message_start" }), 1);
          const message = respond?.(params, n) ?? { stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ result: sampleResult(partOfRequest(params)) }) }] };
          emitter.finalMessage = () => new Promise((resolve) => setTimeout(() => { log.push(`end:${kind}`); resolve(message); }, 2 + delay(params)));
          return emitter;
        },
      },
    },
  };
}
