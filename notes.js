import { networkError } from "./hoyo.js";

// HoYoLAB 即時便箋，使用瀏覽器在 hoyolab.com 的登入狀態。
const API = "https://sg-public-api.hoyolab.com/event/game_record/app/genshin/api/dailyNote";
const TIMEOUT_MS = 15000;
const RESIN_MS = 8 * 60 * 1000; // 每 8 分鐘回復 1 點

/** 官方戰績頁，可以在這裡開啟即時便箋或完成驗證。 */
export const NOTES_PAGE = "https://act.hoyolab.com/app/community-game-records-sea/index.html#/ys";

const RESULTS = {
  [-100]: { status: "login", key: "notesLogin" },
  10001: { status: "login", key: "notesLogin" },
  10102: { status: "private", key: "notesPrivate" },
  10103: { status: "error", key: "noCharacter" },
  10104: { status: "error", key: "notesOther" },
  1034: { status: "captcha", key: "notesCaptcha" },
};

// 把官方的剩餘秒數換成固定的時刻，之後不用重新查詢也能推算
function parse(data, time) {
  const at = (seconds) => time + Number(seconds) * 1000;
  const { obtained, recovery_time: recovery } = data.transformer ?? {};
  const unit = ["Day", "Hour", "Minute", "Second"].find((name) => recovery?.[name] > 0);
  return {
    time,
    resin: {
      current: data.current_resin,
      max: data.max_resin,
      fullAt: at(data.resin_recovery_time),
    },
    coin: {
      current: data.current_home_coin,
      max: data.max_home_coin,
      fullAt: at(data.home_coin_recovery_time),
    },
    transformer: {
      obtained: Boolean(obtained),
      ready: Boolean(recovery?.reached),
      unit,
      count: recovery?.[unit],
    },
    tasks: {
      done: data.finished_task_num,
      total: data.total_task_num,
      claimed: data.is_extra_task_reward_received,
    },
    bosses: { left: data.remain_resin_discount_num, max: data.resin_discount_num_limit },
    expeditions: {
      max: data.max_expedition_num,
      list: data.expeditions.map((item) => ({
        icon: item.avatar_side_icon,
        doneAt: item.status === "Finished" ? time : at(item.remained_time),
      })),
    },
  };
}

/** 回傳 { notes } 或 { error }。 */
export async function getNotes({ uid, region }) {
  try {
    const response = await fetch(`${API}?${new URLSearchParams({ server: region, role_id: uid })}`, {
      credentials: "include",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const { retcode, message, data } = await response.json();
    if (retcode === 0) return { notes: parse(data, Date.now()) };
    const params = { message, code: retcode };
    return { error: RESULTS[retcode] ?? { status: "error", key: "unknown", params } };
  } catch (error) {
    return { error: networkError(error) };
  }
}

/** 推算現在的樹脂；超過上限（例如使用脆弱樹脂）時維持查到的數字。 */
export function currentResin({ current, max, fullAt }, now = Date.now()) {
  const missing = Math.max(0, Math.ceil((fullAt - now) / RESIN_MS));
  return Math.max(current, max - missing);
}
