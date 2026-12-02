// 출생 시각 보정: 시계 시각 → 실제 시각(UTC) → 절기 판단용 시각, 시주 판단용 지방시.
// 한국은 시대마다 표준시와 서머타임이 달랐고, 태어난 도시 경도에 따라 해의 위치도 다르다.

/** 태어난 도시와 경도(동경, 도). 목록에 없으면 가까운 도시를 고르게 한다. */
export const CITIES = {
  서울: 126.978, 인천: 126.705, 수원: 127.029, 춘천: 127.730, 강릉: 128.876,
  대전: 127.385, 세종: 127.289, 청주: 127.489, 전주: 127.148, 광주: 126.852,
  목포: 126.392, 대구: 128.601, 포항: 129.343, 울산: 129.311, 부산: 129.075,
  창원: 128.681, 진주: 128.108, 안동: 128.729, 여수: 127.662, 제주: 126.531,
};
export const DEFAULT_CITY = "서울";

/**
 * 한국 서머타임 기간(시계 시각 기준, 시작 이상 끝 미만). 이 기간엔 시계가 1시간 빨랐다.
 * 1948~1960년 끝 날짜는 자료마다 하루 정도 차이가 있다.
 */
const DST = [
  ["1948-06-01T00:00", "1948-09-13T00:00"],
  ["1949-04-03T00:00", "1949-09-11T00:00"],
  ["1950-04-01T00:00", "1950-09-10T00:00"],
  ["1951-05-06T00:00", "1951-09-09T00:00"],
  ["1955-05-05T00:00", "1955-09-09T00:00"],
  ["1956-05-20T00:00", "1956-09-30T00:00"],
  ["1957-05-05T00:00", "1957-09-22T00:00"],
  ["1958-05-04T00:00", "1958-09-21T00:00"],
  ["1959-05-03T00:00", "1959-09-20T00:00"],
  ["1960-05-01T00:00", "1960-09-18T00:00"],
  ["1987-05-10T02:00", "1987-10-11T03:00"],
  ["1988-05-08T02:00", "1988-10-09T03:00"],
];

/** 표준시 기준 경선(동경, 도): 1908~1911년과 1954~1961년엔 127.5도(UTC+8:30), 그 밖엔 135도(UTC+9). */
function standardMeridian(stamp) {
  if (stamp >= "1908-04-01T00:00" && stamp < "1912-01-01T00:00") return 127.5;
  if (stamp >= "1954-03-21T00:00" && stamp < "1961-08-10T00:00") return 127.5;
  return 135;
}

const pad = (n) => String(n).padStart(2, "0");
const toParts = (ms) => {
  const d = new Date(ms);
  return {
    year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(),
    hour: d.getUTCHours(), minute: d.getUTCMinutes(), second: d.getUTCSeconds(),
  };
};
export const formatClock = ({ hour, minute }) => `${pad(hour)}:${pad(minute)}`;

/**
 * @param {{year:number, month:number, day:number, hour:number, minute:number}} clock 한국에서 시계로 본 출생 시각
 * @param {string} city CITIES의 키
 * @returns {{ beijing: object, local: object, dst: boolean, meridian: number, longitudeMinutes: number }}
 *   beijing: 같은 순간의 중국 표준시(UTC+8). 계산 라이브러리의 절기 시각이 이 기준이라 연·월주 판단에 쓴다.
 *   local:   태어난 도시의 지방 평균시. 일주·시주 판단에 쓴다.
 */
export function correctBirthTime(clock, city = DEFAULT_CITY) {
  const longitude = CITIES[city] ?? CITIES[DEFAULT_CITY];
  const stamp = `${clock.year}-${pad(clock.month)}-${pad(clock.day)}T${pad(clock.hour)}:${pad(clock.minute)}`;
  const dst = DST.some(([start, end]) => stamp >= start && stamp < end);
  const meridian = standardMeridian(stamp);
  const clockMs = Date.UTC(clock.year, clock.month - 1, clock.day, clock.hour, clock.minute);
  const utcMs = clockMs - (dst ? 60 : 0) * 60_000 - meridian * 4 * 60_000;
  return {
    beijing: toParts(utcMs + 8 * 3_600_000),
    local: toParts(utcMs + longitude * 4 * 60_000),
    dst,
    meridian,
    longitudeMinutes: (longitude - meridian) * 4,
    city: CITIES[city] ? city : DEFAULT_CITY,
  };
}
