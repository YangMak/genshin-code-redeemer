// 與 HoYoverse 溝通的部分。端點與參數和官方兌換頁 genshin.hoyoverse.com/gift 相同。
export const GIFT_PAGE = "https://genshin.hoyoverse.com/zh-tw/gift";
const ROLES_URL =
  "https://api-account-os.hoyoverse.com/account/binding/api/getUserGameRolesByCookieToken";
const REDEEM_URL =
  "https://public-operation-hk4e.hoyoverse.com/common/apicdkey/api/webExchangeCdkey";
const GAME_BIZ = "hk4e_global";
const LANG = "zh-tw";
const TIMEOUT_MS = 15000;

// final: true 代表結果已確定，之後不需要再試同一組碼。
const RESULTS = {
  0: { status: "success", final: true, text: "兌換成功，獎勵會寄到遊戲內信箱" },
  [-2017]: { status: "used", final: true, text: "這組碼已經兌換過了" },
  [-2018]: { status: "used", final: true, text: "這組碼或同類型的碼已經兌換過了" },
  [-2001]: { status: "expired", final: true, text: "兌換碼已過期" },
  [-2006]: { status: "expired", final: true, text: "兌換碼已達使用次數上限" },
  [-1065]: { status: "invalid", final: true, text: "兌換碼無效" },
  [-2003]: { status: "invalid", final: true, text: "兌換碼格式錯誤" },
  [-2004]: { status: "invalid", final: true, text: "兌換碼無效" },
  [-2008]: { status: "region", final: true, text: "這組碼不適用於你的伺服器" },
  [-2014]: { status: "retry", final: false, text: "兌換碼尚未生效，請稍後再試" },
  [-2016]: { status: "retry", final: false, text: "兌換太頻繁，請等幾秒再試" },
  [-2011]: { status: "level", final: false, text: "冒險等階不足" },
  [-2021]: { status: "level", final: false, text: "冒險等階不足" },
  [-1073]: { status: "error", final: false, text: "此帳號沒有綁定原神角色" },
};
const LOGIN_CODES = new Set([-100, -1071, 10001]);
const NEED_LOGIN = {
  status: "login",
  final: false,
  text: "尚未登入或登入已過期，請先到官方兌換頁登入",
};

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
    text: `未知的回應：${body?.message || "無訊息"}（${retcode ?? "無代碼"}）`,
  };
}

async function getJson(base, params) {
  const response = await fetch(`${base}?${new URLSearchParams(params)}`, {
    credentials: "include",
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`伺服器回應 HTTP ${response.status}`);
  return response.json();
}

function networkError(error) {
  const reason = error?.name === "TimeoutError" ? "連線逾時" : error?.message;
  return { status: "error", final: false, text: `連線失敗：${reason}` };
}

/** 回傳 { roles } 或 { error }。 */
export async function getRoles() {
  try {
    const body = await getJson(ROLES_URL, { lang: LANG, game_biz: GAME_BIZ });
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

export async function redeem(code, { uid, region }) {
  try {
    return classify(
      await getJson(REDEEM_URL, { uid, region, lang: LANG, cdkey: code, game_biz: GAME_BIZ }),
    );
  } catch (error) {
    return networkError(error);
  }
}
