import { LANGS, networkError } from "./hoyo.js";
import { getLang } from "./i18n.js";

// HoYoLAB 每日簽到。端點與參數和官方簽到頁相同，使用瀏覽器在 hoyolab.com 的登入狀態。
const API = "https://sg-hk4e-api.hoyolab.com/event/sol";
const ROLES_URL = "https://api-account-os.hoyolab.com/binding/api/getUserGameRolesByLtoken";
const ACT_ID = "e202102251931481"; // 原神的簽到活動
const TIMEOUT_MS = 15000;
const PAGE_SIZE = 10;

const RESULTS = {
  [-100]: { status: "login", key: "checkinLogin" },
  [-5003]: { status: "used", key: "checkinAlready" },
  [-10002]: { status: "error", key: "noCharacter" },
};

export const checkinPage = (lang) =>
  `https://act.hoyolab.com/ys/event/signin-sea-v3/index.html?act_id=${ACT_ID}` +
  `&hyl_auth_required=true&hyl_presentation_style=fullscreen&lang=${LANGS[lang]}`;

function failure({ retcode, message }) {
  return (
    RESULTS[retcode] ?? { status: "error", key: "unknown", params: { message, code: retcode } }
  );
}

async function request(path, { post = false, params } = {}) {
  const query = new URLSearchParams({ lang: LANGS[await getLang()], act_id: ACT_ID, ...params });
  const response = await fetch(`${API}/${path}?${query}`, {
    credentials: "include",
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    ...(post && {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ act_id: ACT_ID }),
    }),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

/** 這個 HoYoLAB 帳號的原神 UID，用來比對兌換頁是否登入同一個帳號；查不到時回傳 null。 */
async function getUids() {
  try {
    const response = await fetch(`${ROLES_URL}?game_biz=hk4e_global`, {
      credentials: "include",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body = await response.json();
    return body.retcode === 0 ? body.data.list.map((role) => String(role.game_uid)) : null;
  } catch {
    return null; // 只影響提醒，不能中斷簽到
  }
}

/**
 * 官方的簽到紀錄，新的在前，包含不是用這個插件簽的。
 * 回傳 { records: [{ name, count, icon, time }], more } 或 { error }。
 */
export async function getRecords(page = 1) {
  try {
    const body = await request("award", { params: { current_page: page, page_size: PAGE_SIZE } });
    if (body.retcode !== 0) return { error: failure(body) };
    const list = body.data?.list ?? [];
    const records = list.map((item) => ({
      name: item.name,
      count: item.cnt,
      icon: item.img,
      time: Date.parse(`${item.created_at.replace(" ", "T")}+08:00`), // 官方使用 UTC+8
    }));
    return { records, more: list.length === PAGE_SIZE };
  } catch (error) {
    return { error: networkError(error) };
  }
}

/** 回傳 { signed, days, award, history, uids } 或 { error }；award 是今天的獎勵，history 同 getRecords。 */
export async function getCheckin() {
  try {
    const [info, home, history, uids] = await Promise.all([
      request("info"),
      request("home"),
      getRecords(),
      getUids(),
    ]);
    if (info.retcode !== 0) return { error: failure(info) };
    if (home.retcode !== 0) return { error: failure(home) };
    const { is_sign: signed, total_sign_day: days } = info.data;
    // 獎勵依本月累計簽到次數發放，不是依日期
    const award = home.data.awards[signed ? days - 1 : days];
    return {
      signed,
      days,
      history,
      uids,
      award: award && { name: award.name, count: award.cnt, icon: award.icon },
    };
  } catch (error) {
    return { error: networkError(error) };
  }
}

/** 只查今天簽到了沒，自動簽到用。回傳 { signed, today } 或 { error }；today 是官方的日期。 */
export async function getSigned() {
  try {
    const info = await request("info");
    if (info.retcode !== 0) return { error: failure(info) };
    return { signed: info.data.is_sign, today: info.data.today };
  } catch (error) {
    return { error: networkError(error) };
  }
}

async function sign() {
  try {
    const body = await request("sign", { post: true });
    if (body.retcode !== 0) return failure(body);
    // 需要人機驗證時也會回傳 0，但並沒有簽到
    const check = body.data?.gt_result ?? body.data;
    if (check?.is_risk || check?.risk_code) return { status: "captcha", key: "checkinCaptcha" };
    return { status: "success", key: "checkinSuccess" };
  } catch (error) {
    return networkError(error);
  }
}

/** 簽到後重新查詢，確認官方真的記錄了。回傳 { result, checkin }。 */
export async function checkIn() {
  const result = await sign();
  const checkin = await getCheckin();
  if (result.status === "success" && !checkin.signed) {
    return { result: { status: "error", key: "checkinUnclear" }, checkin };
  }
  return { result, checkin };
}
