import { getLang } from "./i18n.js";

// 與 HoYoverse 溝通的部分。端點與參數和官方兌換頁 genshin.hoyoverse.com/gift 相同。
const ROLES_URL =
  "https://api-account-os.hoyoverse.com/account/binding/api/getUserGameRolesByCookieToken";
const REDEEM_URL =
  "https://public-operation-hk4e.hoyoverse.com/common/apicdkey/api/webExchangeCdkey";
const GAME_BIZ = "hk4e_global";
export const LANGS = { zh: "zh-tw", en: "en" }; // 官方網站使用的語言代碼
const TIMEOUT_MS = 15000;

export const giftPage = (lang) => `https://genshin.hoyoverse.com/${LANGS[lang]}/gift`;

// final: true 代表結果已確定，之後不需要再試同一組碼。
const RESULTS = {
  0: { status: "success", final: true, key: "success" },
  [-2017]: { status: "used", final: true, key: "used" },
  [-2018]: { status: "used", final: true, key: "usedSimilar" },
  [-2001]: { status: "expired", final: true, key: "expired" },
  [-2006]: { status: "expired", final: true, key: "usedUp" },
  [-1065]: { status: "invalid", final: true, key: "invalid" },
  [-2003]: { status: "invalid", final: true, key: "badFormat" },
  [-2004]: { status: "invalid", final: true, key: "invalid" },
  [-2008]: { status: "region", final: true, key: "wrongRegion" },
  [-2014]: { status: "retry", final: false, key: "notYet" },
  [-2016]: { status: "retry", final: false, key: "tooFast" },
  [-2011]: { status: "level", final: false, key: "lowRank" },
  [-2021]: { status: "level", final: false, key: "lowRank" },
  [-1073]: { status: "error", final: false, key: "noCharacter" },
};
const LOGIN_CODES = new Set([-100, -1071, 10001]);
const NEED_LOGIN = { status: "login", final: false, key: "needLogin" };

/** 接受兌換碼本身或官方兌換網址；格式不對時回傳 null。 */
export function parseCode(input) {
  let text = String(input ?? "").trim();
  if (/^https?:\/\//i.test(text)) {
    try {
      text = new URL(text).searchParams.get("code")?.trim() ?? "";
    } catch {
      return null;
    }
  }
  return /^[A-Za-z0-9]{4,32}$/.test(text) ? text : null;
}

export function classify(body) {
  const retcode = body?.retcode;
  if (LOGIN_CODES.has(retcode)) return { ...NEED_LOGIN, retcode };
  if (Object.hasOwn(RESULTS, retcode)) return { ...RESULTS[retcode], retcode };
  return {
    status: "error",
    final: false,
    retcode,
    key: "unknown",
    params: { message: body?.message, code: retcode },
  };
}

async function getJson(base, params) {
  const query = new URLSearchParams({ ...params, lang: LANGS[await getLang()], game_biz: GAME_BIZ });
  const response = await fetch(`${base}?${query}`, {
    credentials: "include",
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export function networkError(error) {
  const message =
    error?.name === "TimeoutError"
      ? { key: "timeout" }
      : { key: "network", params: { reason: error?.message } };
  return { status: "error", final: false, ...message };
}

/** 回傳 { roles } 或 { error }。 */
export async function getRoles() {
  try {
    const body = await getJson(ROLES_URL);
    if (body.retcode !== 0) return { error: classify(body) };
    const roles = (body.data?.list ?? []).map((role) => ({
      uid: String(role.game_uid),
      region: role.region,
      regionName: role.region_name,
      nickname: role.nickname,
      level: role.level,
    }));
    return roles.length ? { roles } : { error: classify({ retcode: -1073 }) };
  } catch (error) {
    return { error: networkError(error) };
  }
}

// 選過的 UID，最近的在前面。切換帳號後，就能找回那個帳號上次選的角色。
async function getChosenUids() {
  const { chosenUids, lastUid } = await chrome.storage.local.get(["chosenUids", "lastUid"]);
  return chosenUids ?? (lastUid ? [lastUid] : []); // 0.5.0 以前只記一個 lastUid
}

export async function rememberRole(uid) {
  const others = (await getChosenUids()).filter((item) => item !== uid);
  await chrome.storage.local.set({ chosenUids: [uid, ...others] });
}

/** 找出目前帳號要使用的角色；有多個角色又沒選過時回傳 undefined。 */
export async function pickRole(roles) {
  if (roles.length === 1) return roles[0];
  const uid = (await getChosenUids()).find((item) => roles.some((role) => role.uid === item));
  return roles.find((role) => role.uid === uid);
}

export async function redeem(code, { uid, region }) {
  try {
    return classify(await getJson(REDEEM_URL, { uid, region, cdkey: code }));
  } catch (error) {
    return networkError(error);
  }
}
