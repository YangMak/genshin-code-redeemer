import { parseCode } from "./hoyo.js";
import { parseReward } from "./items.js";

// 第三方、由玩家維護的兌換碼清單。只讀取清單，不會送出任何帳號資料。
// 獎勵內容不一致時，以排在前面的來源為準。
const SOURCES = [
  {
    url: "https://hoyo-codes.seria.moe/codes?game=genshin",
    read: (body) =>
      body.codes.map((item) => ({
        code: item.code,
        active: item.status === "OK",
        rewards: (item.rewards ?? "").split(";"),
      })),
  },
  {
    url: "https://api.ennead.cc/mihoyo/genshin/codes",
    read: (body) => [
      ...body.active.map((item) => ({ ...item, active: true })),
      ...(body.inactive ?? []).map((item) => ({ ...item, active: false })),
    ],
  },
];

async function readSource({ url, read }) {
  const response = await fetch(url, {
    credentials: "omit",
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return read(await response.json());
}

/**
 * 合併所有來源（代碼統一轉大寫）；全部失敗時丟出錯誤。
 * codes 是目前有效的碼，rewards 是 { [兌換碼]: [{ name, count }] }，含已過期的碼。
 */
export async function fetchCodes() {
  const results = await Promise.allSettled(SOURCES.map(readSource));
  const working = results.filter((result) => result.status === "fulfilled");
  if (!working.length) throw Object.assign(new Error("No code source"), { key: "sourcesDown" });

  const codes = new Set();
  const rewards = {};
  for (const item of working.flatMap((result) => result.value)) {
    const code = parseCode(item.code)?.toUpperCase();
    if (!code) continue;
    if (item.active) codes.add(code);
    const list = (item.rewards ?? []).filter((text) => text?.trim()).map(parseReward);
    if (list.length) rewards[code] ??= list;
  }
  return { codes: [...codes], rewards };
}
