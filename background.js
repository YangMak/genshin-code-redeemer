import { getRoles, giftPage, parseCode, pickRole, redeem } from "./hoyo.js";
import { checkIn, checkinPage, getCheckin, getRecords, getSigned } from "./hoyolab.js";
import { getLang, translate } from "./i18n.js";
import { fetchItems, findItem } from "./items.js";
import { getNotes } from "./notes.js";
import { fetchCodes } from "./sources.js";

const ALARM = "check-codes";
const CHECK_MINUTES = 180;
const REDEEM_GAP_MS = 6000; // 兩次兌換的間隔，避免請求太頻繁
const MAX_PER_RUN = 20;
const MAX_FAILURES = 5; // 同一組碼一直得到不明結果時，最多試幾次
const HISTORY_LIMIT = 200; // 每個角色最多保留幾筆紀錄
const MINUTE_MS = 60 * 1000;
const NOTES_CACHE_MS = 5 * MINUTE_MS;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

const CHECKIN_ALARM = "auto-checkin";
const CHECKIN_UTC_OFFSET_MS = 8 * HOUR_MS; // 官方在 UTC+8 的 00:00 換日
const CHECKIN_RETRY_MAX_MS = 3 * HOUR_MS;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const store = chrome.storage.local;

// ---- 紀錄 ----

// 處理過的碼，依角色分開：{ [uid]: { [大寫兌換碼]: status } }
async function getDone() {
  const { done, history = [] } = await store.get(["done", "history"]);
  if (done) return done;
  // 從 0.1.0 升級：沿用手動兌換的紀錄
  const migrated = {};
  for (const entry of history) {
    if (entry.final) (migrated[entry.uid] ??= {})[entry.code.toUpperCase()] = entry.status;
  }
  return migrated;
}

async function writeRecord(entry) {
  const done = await getDone();
  const { history = [], failures = {} } = await store.get(["history", "failures"]);
  const code = entry.code.toUpperCase();
  const failureKey = `${entry.uid}:${code}`;
  let finished = entry.final;

  if (finished) {
    delete failures[failureKey];
  } else if (entry.auto && (entry.status === "error" || entry.status === "level")) {
    failures[failureKey] = (failures[failureKey] ?? 0) + 1;
    finished = failures[failureKey] >= MAX_FAILURES;
    if (finished) delete failures[failureKey];
  }
  if (finished) (done[entry.uid] ??= {})[code] = entry.status;

  const entries = [entry, ...history];
  const oldest = entries.filter((item) => item.uid === entry.uid)[HISTORY_LIMIT];
  await store.set({ done, failures, history: entries.filter((item) => item !== oldest) });
}

// 排隊寫入，避免手動與自動同時兌換時互相覆蓋
let writing = Promise.resolve();
function record(entry) {
  const result = writing.then(() => writeRecord(entry));
  writing = result.catch(() => {});
  return result;
}

// ---- 獎勵內容 ----

// 只影響顯示，失敗時不能中斷兌換
async function saveRewards({ codes, rewards }) {
  try {
    const { rewards: saved = {}, items, itemsTime = 0 } = await store.get([
      "rewards",
      "items",
      "itemsTime",
    ]);
    await store.set({ rewards: { ...saved, ...rewards }, rewardsTime: Date.now() });

    // 對照表沒有的物品可能是新版本才加入的，但一天最多重新下載一次
    const names = codes.flatMap((code) => rewards[code] ?? []).map((reward) => reward.name);
    const outdated =
      Date.now() - itemsTime > 24 * HOUR_MS && names.some((name) => !findItem(items, name));
    if (!items || outdated) await store.set({ items: await fetchItems(), itemsTime: Date.now() });
  } catch (error) {
    console.warn("無法更新獎勵內容", error);
  }
}

// 小視窗發現有紀錄缺少獎勵內容時呼叫，一小時最多查一次
async function refreshRewards() {
  const { items, rewardsTime = 0 } = await store.get(["items", "rewardsTime"]);
  if (items && Date.now() - rewardsTime < HOUR_MS) return;
  await saveRewards(await fetchCodes());
}

// ---- 兌換 ----

async function redeemManually(input, role) {
  const code = parseCode(input);
  if (!code) return { status: "invalid", final: false, key: "badInput" };
  if (!role?.uid || !role?.region) return { status: "error", final: false, key: "roleFirst" };

  const entry = { ...(await redeem(code, role)), code, uid: role.uid, time: Date.now() };
  await record(entry);
  return entry;
}

async function notify(id, key, params) {
  const lang = await getLang();
  await chrome.notifications.create(id, {
    type: "basic",
    iconUrl: "icon128.png",
    title: translate(lang, "appName"),
    message: translate(lang, key, params),
  });
}

// 使用者選的通知程度：all（全部）、minimal（只通知需要使用者處理的）、off（關閉）
async function getNotices() {
  const { notices = "all" } = await store.get("notices");
  return notices;
}

// 登入過期只提醒一次，重新登入後才會再提醒
async function remindLogin() {
  const { loginReminded } = await store.get("loginReminded");
  if (loginReminded || (await getNotices()) === "off") return;
  await store.set({ loginReminded: true });
  await notify("login", "loginNotice");
}

/** 回傳要顯示的訊息：[{ key, params }]。 */
async function checkCodes() {
  const { roles, error } = await getRoles();
  if (error) {
    if (error.status === "login") await remindLogin();
    return [error];
  }
  await store.remove("loginReminded");

  const role = await pickRole(roles);
  if (!role) return [{ key: "autoRoleFirst" }];

  const done = (await getDone())[role.uid] ?? {};
  const listed = await fetchCodes();
  await saveRewards(listed);
  const codes = listed.codes.filter((code) => !Object.hasOwn(done, code));
  if (!codes.length) return [{ key: "noNewCodes" }];

  const redeemed = [];
  let tried = 0;
  let unclear = 0; // 連續沒有確定結果的次數
  let stopped = null;
  for (const code of codes.slice(0, MAX_PER_RUN)) {
    if (tried > 0) await sleep(REDEEM_GAP_MS);
    const result = await redeem(code, role);
    if (result.status === "login") {
      await remindLogin();
      stopped = result;
      break;
    }
    if (result.retcode === undefined) {
      stopped = result; // 連線問題，下次再試
      break;
    }
    tried++;
    await record({ ...result, code, uid: role.uid, time: Date.now(), auto: true });
    if (result.status === "success") redeemed.push(code);
    unclear = result.final ? 0 : unclear + 1;
    if (unclear >= 2) {
      stopped = { key: "paused" };
      break;
    }
  }

  if (redeemed.length && (await getNotices()) === "all") {
    const region = translate(await getLang(), role.region) ?? role.regionName;
    await notify("redeemed", "redeemedNotice", { region, codes: redeemed });
  }
  const summary = { key: "summary", params: { tried, redeemed: redeemed.length } };
  return stopped ? [summary, stopped] : [summary];
}

// 同時間只跑一次；重複觸發會等同一次的結果
let running = null;
function runCheck() {
  running ??= checkCodes()
    .catch((error) => [
      error.key ? { key: error.key } : { key: "checkFailed", params: { reason: error.message } },
    ])
    .then(async (results) => {
      const messages = results.map(({ key, params }) => ({ key, params }));
      const lastCheck = { time: Date.now(), messages };
      await store.set({ lastCheck });
      return lastCheck;
    })
    .finally(() => {
      running = null;
    });
  return running;
}

async function runAutomatically() {
  const { autoEnabled = false } = await store.get("autoEnabled");
  if (autoEnabled) await runCheck();
}

// ---- 簽到 ----

// 重複觸發時等同一次的結果，不會送出兩次簽到
let checkingIn = null;
function runCheckIn() {
  checkingIn ??= checkIn().finally(() => {
    checkingIn = null;
  });
  return checkingIn;
}

const checkinDay = () => Math.floor((Date.now() + CHECKIN_UTC_OFFSET_MS) / DAY_MS);

async function isAutoCheckin() {
  const { autoCheckin = false } = await store.get("autoCheckin");
  return autoCheckin;
}

// 需要使用者處理時提醒。problem 相同就不再提醒，恢復正常後才會重來
async function remindCheckin(problem, id, key) {
  const { checkinReminded } = await store.get("checkinReminded");
  if (checkinReminded === problem || (await getNotices()) === "off") return;
  await store.set({ checkinReminded: problem });
  await notify(id, key);
}

/** 今天還沒簽到才簽。回傳 done、login、captcha、retry，或 null（中途被關閉）。 */
async function tryCheckIn() {
  const today = checkinDay();
  const { signed, today: officialDate, error } = await getSigned();
  // 電腦時鐘較快時官方還沒換日，查到的是前一天的狀態，要稍後再查一次
  const localDate = new Date(Date.now() + CHECKIN_UTC_OFFSET_MS).toISOString().slice(0, 10);
  const tooEarly = officialDate < localDate;
  let status = error?.status ?? (signed ? "used" : null);
  let award;
  if (!status) {
    // 今天已經被要求人機驗證時不再送出，等使用者自己簽到
    const { captchaDay } = await store.get("captchaDay");
    if (captchaDay === today) return "captcha";
    if (!(await isAutoCheckin())) return null;
    const { result, checkin } = await runCheckIn();
    status = result.status;
    award = checkin.award;
  }

  if (status === "login") {
    await remindCheckin("login", "checkin-login", "checkinLoginNotice");
    return "login";
  }
  if (status === "captcha") {
    await store.set({ captchaDay: today });
    await remindCheckin(`captcha-${today}`, "checkin-captcha", "checkinCaptchaNotice");
    return "captcha";
  }
  if (status !== "success" && status !== "used") return "retry";

  await store.remove("checkinReminded");
  if (status === "success" && (await getNotices()) === "all") {
    await notify("checkin", "checkinNotice", { award });
  }
  return tooEarly ? "retry" : "done";
}

// 連線問題 5 分鐘後重試，之後間隔加倍；登入過期時每 3 小時看一次；其他等明天
function nextCheckin(status, retries) {
  if (status === "retry") {
    return Date.now() + Math.min(5 * MINUTE_MS * 2 ** (retries - 1), CHECKIN_RETRY_MAX_MS);
  }
  if (status === "login") return Date.now() + CHECKIN_RETRY_MAX_MS;
  const midnight = (checkinDay() + 1) * DAY_MS - CHECKIN_UTC_OFFSET_MS;
  return midnight + (1 + Math.random()) * MINUTE_MS; // 00:01 到 00:02 之間，避免都在同一秒送出
}

async function autoCheckIn() {
  if (!(await isAutoCheckin())) {
    await chrome.alarms.clear(CHECKIN_ALARM);
    return;
  }
  const status = await tryCheckIn().catch((error) => {
    console.warn("自動簽到失敗", error);
    return "retry";
  });
  if (!status || !(await isAutoCheckin())) {
    await chrome.alarms.clear(CHECKIN_ALARM);
    return;
  }
  const { lastCheckin } = await store.get("lastCheckin");
  const retries = status === "retry" ? (lastCheckin?.retries ?? 0) + 1 : 0;
  await chrome.alarms.create(CHECKIN_ALARM, { when: nextCheckin(status, retries) });
  await store.set({ lastCheckin: { time: Date.now(), status, retries } });
}

// 排隊執行，剛切換開關時也會以最後的設定為準
let autoCheckingIn = Promise.resolve();
function runAutoCheckIn() {
  const result = autoCheckingIn.then(autoCheckIn);
  autoCheckingIn = result.catch(() => {});
  return result;
}

// ---- 即時便箋 ----

// 只在小視窗需要時查詢，5 分鐘內重複打開會沿用上次的結果
async function loadNotes({ role, refresh }) {
  const { notes: saved } = await chrome.storage.session.get("notes");
  const age = Date.now() - saved?.notes.time;
  if (!refresh && saved?.uid === role.uid && age >= 0 && age < NOTES_CACHE_MS) {
    return { notes: saved.notes };
  }
  const result = await getNotes(role);
  if (result.notes) {
    await chrome.storage.session.set({ notes: { uid: role.uid, notes: result.notes } });
  }
  return result;
}

// ---- 事件 ----

async function ensureAlarm() {
  if (!(await chrome.alarms.get(ALARM))) {
    await chrome.alarms.create(ALARM, { periodInMinutes: CHECK_MINUTES });
  }
  // 簽到的鬧鐘只響一次，執行完才排下一次；先補上，中途被中斷時才不會停擺
  if ((await isAutoCheckin()) && !(await chrome.alarms.get(CHECKIN_ALARM))) {
    await chrome.alarms.create(CHECKIN_ALARM, { delayInMinutes: 1 });
  }
}
const alarmsReady = ensureAlarm();

for (const event of [chrome.runtime.onInstalled, chrome.runtime.onStartup]) {
  event.addListener(runAutomatically);
  event.addListener(() => alarmsReady.then(runAutoCheckIn));
}
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM) return runAutomatically();
  if (alarm.name === CHECKIN_ALARM) return alarmsReady.then(runAutoCheckIn);
});

chrome.notifications.onClicked.addListener(async (id) => {
  chrome.notifications.clear(id);
  if (id === "login") chrome.tabs.create({ url: giftPage(await getLang()) });
  if (id === "checkin-login" || id === "checkin-captcha") {
    chrome.tabs.create({ url: checkinPage(await getLang()) });
  }
});

const handlers = {
  roles: () => getRoles(),
  redeem: ({ code, role }) => redeemManually(code, role),
  check: () => runCheck(),
  rewards: () => refreshRewards(),
  checkinStatus: () => getCheckin(),
  checkinRecords: ({ page }) => getRecords(page),
  checkin: () => runCheckIn(),
  notes: (message) => loadNotes(message),
  autoCheckin: () => alarmsReady.then(runAutoCheckIn),
};

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const handler = handlers[message?.type];
  if (!handler) return false;
  handler(message).then(sendResponse, (error) =>
    sendResponse({
      status: "error",
      final: false,
      key: "pluginError",
      params: { reason: error.message },
    }),
  );
  return true; // 非同步回覆
});
