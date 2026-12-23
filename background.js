import { getRoles, giftPage, parseCode, pickRole, redeem } from "./hoyo.js";
import { getLang, translate } from "./i18n.js";
import { fetchItems, findItem } from "./items.js";
import { fetchCodes } from "./sources.js";

const ALARM = "check-codes";
const CHECK_MINUTES = 180;
const REDEEM_GAP_MS = 6000; // 兩次兌換的間隔，避免請求太頻繁
const MAX_PER_RUN = 20;
const MAX_FAILURES = 5; // 同一組碼一直得到不明結果時，最多試幾次
const HISTORY_LIMIT = 200; // 每個角色最多保留幾筆紀錄
const HOUR_MS = 60 * 60 * 1000;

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

// 使用者選的通知程度：all（全部）、minimal（只通知需要登入）、off（關閉）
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

// ---- 事件 ----

async function ensureAlarm() {
  if (!(await chrome.alarms.get(ALARM))) {
    await chrome.alarms.create(ALARM, { periodInMinutes: CHECK_MINUTES });
  }
}
ensureAlarm();

chrome.runtime.onInstalled.addListener(runAutomatically);
chrome.runtime.onStartup.addListener(runAutomatically);
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM) return runAutomatically();
});

chrome.notifications.onClicked.addListener(async (id) => {
  chrome.notifications.clear(id);
  if (id === "login") chrome.tabs.create({ url: giftPage(await getLang()) });
});

const handlers = {
  roles: () => getRoles(),
  redeem: ({ code, role }) => redeemManually(code, role),
  check: () => runCheck(),
  rewards: () => refreshRewards(),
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
