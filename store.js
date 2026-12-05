// 리포트 저장소(시제품용 파일 저장). 실제 서비스에서는 DB로 바꾼다.
// 리포트 id는 추측할 수 없는 UUID라서, 링크를 아는 사람만 열 수 있다.
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

const DIR = process.env.DATA_DIR || "data/reports";
const ID_RE = /^[0-9a-f-]{36}$/;
const file = (id) => path.join(DIR, `${id}.json`);

// 임시 파일에 다 쓴 뒤 이름을 바꿔서, 쓰는 도중에 읽어도 반쯤 쓴 파일을 보지 않게 한다.
async function writeAtomic(target, text) {
  const tmp = `${target}.${randomUUID()}.tmp`;
  await fs.writeFile(tmp, text);
  await fs.rename(tmp, target);
}

export async function saveReport(record) {
  await fs.mkdir(DIR, { recursive: true });
  const id = randomUUID();
  const full = { id, createdAt: new Date().toISOString(), ...record };
  await writeAtomic(file(id), JSON.stringify(full));
  return full;
}

export async function loadReport(id) {
  if (!ID_RE.test(id)) return null;
  try {
    return JSON.parse(await fs.readFile(file(id), "utf8"));
  } catch {
    return null;
  }
}

const queues = new Map();

/**
 * 저장된 리포트에 필드를 덧붙인다(결제 완료 표시, 다 쓴 풀이 조각 등).
 * patch는 객체이거나 (기존 리포트) => 객체 함수. 같은 리포트의 수정은 차례로 처리해서
 * 풀이 조각들이 동시에 끝나도 서로 덮어쓰지 않는다.
 */
export function updateReport(id, patch) {
  const prev = queues.get(id) ?? Promise.resolve();
  const job = prev.then(async () => {
    const record = await loadReport(id);
    if (!record) return null;
    const next = { ...record, ...(typeof patch === "function" ? patch(record) : patch) };
    await writeAtomic(file(id), JSON.stringify(next));
    return next;
  });
  const tail = job.catch(() => {});
  queues.set(id, tail);
  tail.then(() => { if (queues.get(id) === tail) queues.delete(id); });
  return job;
}

/**
 * 개인정보처리방침의 보유 기간을 지킨다: 발행 1년이 지난 리포트는 입력·풀이를 지우고,
 * 결제 기록(전자상거래법 5년)만 남긴다. 결제 기록도 5년이 지나면 파일을 지운다.
 */
export async function purgeOld(now = Date.now()) {
  let names = [];
  try {
    names = await fs.readdir(DIR);
  } catch {
    return 0;
  }
  const YEAR = 365 * 24 * 3600 * 1000;
  let changed = 0;
  for (const name of names.filter((n) => n.endsWith(".json"))) {
    const id = name.slice(0, -5);
    const record = await loadReport(id);
    if (!record?.createdAt) continue;
    const age = now - Date.parse(record.createdAt);
    if (age > 5 * YEAR || (age > YEAR && !record.payment)) {
      await fs.rm(file(id), { force: true });
      changed += 1;
    } else if (age > YEAR && record.profile) {
      const { id: keep, createdAt, paid, payment } = record;
      await writeAtomic(file(id), JSON.stringify({ id: keep, createdAt, paid, payment, purged: true }));
      changed += 1;
    }
  }
  return changed;
}
