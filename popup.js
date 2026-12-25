import { classify, giftPage, pickRole, rememberRole } from "./hoyo.js";
import { checkinPage } from "./hoyolab.js";
import { getLang, translate, translateAll } from "./i18n.js";
import { findItem, itemIcon } from "./items.js";
import { currentResin, NOTES_PAGE } from "./notes.js";

const $ = (id) => document.getElementById(id);
const store = chrome.storage.local;

let lang = await getLang();
const t = (key, params) => translate(lang, key, params);

// 目前顯示的狀態，切換語言時用來重新顯示
let roles = null;
let savedRole = null; // 上次的角色，角色還沒讀到或未登入時使用
let account = { key: "loading", state: "" };
let message = null;
let checking = false;
let checkin = null; // 簽到狀態與紀錄
let checkinPages = 1; // 已載入幾頁簽到紀錄
let checkinResult = null;
let autoCheckingIn = false;
let notes = null; // 即時便箋：{ uid, notes?, error? }
let notesLoading = null; // 正在查詢的 UID
let showUid = false; // 預設隱藏，避免截圖時不小心露出
let notices = "all"; // 通知程度：all、minimal、off

const formatTime = (time) =>
  new Date(time).toLocaleString(lang === "zh" ? "zh-TW" : "en-US", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

const pluginError = (error) => ({
  status: "error",
  key: "pluginError",
  params: { reason: error.message },
});

function showMessage(result) {
  message = result;
  $("message").hidden = !result;
  $("message").textContent = result ? t(result.key, result.params) : "";
  $("message").className = result?.status === "success" ? "ok" : result?.status ? "bad" : "";
}

// 登入狀態；沒登入時可以點，會開啟對應的登入頁
function showLogin(button, key, state) {
  button.textContent = t(key);
  button.className = state;
  button.disabled = key !== "signedOut";
}

function showAccount(key, state) {
  account = { key, state };
  showLogin($("account"), key, state);
}

// ---- 紀錄 ----

function rewardList(rewards, itemTable) {
  const list = document.createElement("div");
  list.className = "rewards";
  for (const { name, count } of rewards) {
    const found = findItem(itemTable, name);
    const chip = document.createElement("span");
    if (found) {
      const icon = document.createElement("img");
      icon.alt = "";
      icon.referrerPolicy = "no-referrer";
      icon.addEventListener("error", () => icon.remove());
      icon.src = found.icon;
      chip.append(icon);
    }
    // 來源提供的就是英文名稱
    const label = lang === "zh" && found ? found.label : name;
    chip.append(`${label} ×${count.toLocaleString("en-US")}`);
    list.append(chip);
  }
  return list;
}

// 0.4.0 以前的紀錄直接存中文，改用回應代碼找出對應的文字
function entryText(entry) {
  const known = entry.key ? entry : classify({ retcode: entry.retcode });
  return !entry.key && known.key === "unknown" ? entry.text : t(known.key, known.params);
}

const roleText = ({ nickname, region, regionName, uid }) =>
  t("role", { name: nickname, region: t(region) ?? regionName, uid: showUid ? uid : "*****" });

const currentRole = () =>
  roles ? roles.find((role) => role.uid === $("role").value) : savedRole;

const hasRewards = (entry, rewards) => Object.hasOwn(rewards, entry.code.toUpperCase());

async function showHistory() {
  const {
    history = [],
    rewards = {},
    items: itemTable,
  } = await store.get(["history", "rewards", "items"]);
  // 只列出目前角色的紀錄；不知道是哪個角色時全部列出
  const role = currentRole();
  const shown = role ? history.filter((entry) => entry.uid === role.uid) : history;
  const items = shown.slice(0, 30).map((entry) => {
    const item = document.createElement("li");
    const time = document.createElement("time");
    time.textContent = formatTime(entry.time);
    const code = document.createElement("strong");
    code.textContent = entry.code;
    const text = document.createElement("div");
    if (entry.status === "success") text.className = "ok";
    text.textContent = entry.auto ? t("autoEntry", { text: entryText(entry) }) : entryText(entry);
    item.append(time, code, text);
    if (entry.status === "success" && hasRewards(entry, rewards)) {
      item.append(rewardList(rewards[entry.code.toUpperCase()], itemTable));
    }
    return item;
  });
  if (!items.length) {
    const empty = document.createElement("li");
    empty.textContent = t("noHistory");
    items.push(empty);
  }
  $("history").replaceChildren(...items);
}

// 補上舊紀錄或手動兌換缺少的獎勵內容
async function fillRewards() {
  const { history = [], rewards = {}, items } = await store.get(["history", "rewards", "items"]);
  const successes = history.filter((entry) => entry.status === "success");
  if (successes.some((entry) => !items || !hasRewards(entry, rewards))) {
    await chrome.runtime.sendMessage({ type: "rewards" });
  }
}

// ---- 自動兌換 ----

function statusText(lastCheck) {
  if (checking) return t("checking");
  if (!lastCheck) return t("neverChecked");
  const text = lastCheck.messages ? translateAll(lang, lastCheck.messages) : lastCheck.text;
  return t("lastCheck", { time: formatTime(lastCheck.time), text });
}

async function showAuto() {
  const { autoEnabled = false, lastCheck } = await store.get(["autoEnabled", "lastCheck"]);
  $("auto").checked = autoEnabled;
  $("status").textContent = statusText(lastCheck);
  await showCountdown();
}

async function showCountdown() {
  const alarm = await chrome.alarms.get("check-codes");
  const seconds = Math.ceil(((alarm?.scheduledTime ?? 0) - Date.now()) / 1000);
  if (!$("auto").checked) {
    $("countdown").textContent = t("off");
  } else if (seconds <= 0) {
    $("countdown").textContent = t("soon");
  } else {
    const parts = [seconds / 3600, (seconds / 60) % 60, seconds % 60];
    $("countdown").textContent = parts
      .map((part) => String(Math.floor(part)).padStart(2, "0"))
      .join(":");
  }
}

async function check() {
  $("check").disabled = true;
  checking = true;
  $("status").textContent = t("checking");
  try {
    await chrome.runtime.sendMessage({ type: "check" });
  } finally {
    checking = false;
    $("check").disabled = false;
    await showAuto();
  }
}

// ---- 角色 ----

function showRoles(uid) {
  if (!roles) {
    const text = savedRole
      ? roleText(savedRole)
      : t(account.key === "loading" ? "loading" : "noRoles");
    $("role").replaceChildren(new Option(text));
    $("uid-toggle").hidden = !savedRole;
    return;
  }
  const options = roles.map((role) => new Option(roleText(role), role.uid));
  if (!uid) options.unshift(new Option(t("chooseRole"), ""));
  $("role").replaceChildren(...options);
  $("role").value = uid;
}

function showUidState() {
  document.documentElement.dataset.uid = showUid ? "shown" : "hidden";
  const label = t(showUid ? "hideUid" : "showUid");
  $("uid-toggle").title = label;
  $("uid-toggle").setAttribute("aria-label", label);
}

$("uid-toggle").addEventListener("click", async () => {
  showUid = !showUid;
  showUidState();
  showRoles(roles ? $("role").value : "");
  await store.set({ showUid });
});

// 角色改變後更新紀錄，並記住角色供下次開啟時使用
async function roleChanged() {
  const role = currentRole();
  if (!$("panel-notes").hidden) loadNotes();
  await Promise.all([role && store.set({ savedRole: role }), showHistory()]);
}

async function loadRoles() {
  const reply = await chrome.runtime.sendMessage({ type: "roles" });
  if (!reply?.roles) {
    const error = reply?.error ?? reply ?? { status: "error", key: "noReply" };
    const needLogin = error.status === "login";
    showAccount(needLogin ? "signedOut" : "offline", "bad");
    showRoles("");
    $("login").hidden = !needLogin;
    if (!needLogin) showMessage(error);
    showNotes();
    return;
  }
  roles = reply.roles;
  showAccount("signedIn", "ok");
  $("uid-toggle").hidden = false;
  showCheckin(); // 比對兩邊的帳號
  const role = await pickRole(roles);
  showRoles(role?.uid ?? "");
  $("role").disabled = false;
  $("submit").disabled = !role;
  await roleChanged();
}

// ---- 操作 ----

$("role").addEventListener("change", async () => {
  const uid = $("role").value;
  $("submit").disabled = !uid;
  await Promise.all([uid && rememberRole(uid), roleChanged()]);
});

$("form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if ($("submit").disabled) return;
  const role = roles.find((item) => item.uid === $("role").value);
  $("submit").disabled = true;
  showMessage({ key: "redeeming" });
  try {
    const result = await chrome.runtime.sendMessage({
      type: "redeem",
      code: $("code").value,
      role,
    });
    showMessage(result);
    if (result.status === "login") {
      showAccount("signedOut", "bad");
      $("login").hidden = false;
    }
    if (result.final) $("code").value = "";
    if (result.status === "success") fillRewards();
  } catch (error) {
    showMessage(pluginError(error));
  } finally {
    $("submit").disabled = false;
  }
});

$("auto").addEventListener("change", async () => {
  const autoEnabled = $("auto").checked;
  await store.set({ autoEnabled });
  await showCountdown();
  if (autoEnabled) await check();
});
$("check").addEventListener("click", check);
for (const id of ["login", "account", "switch-redeem"]) {
  $(id).addEventListener("click", () => chrome.tabs.create({ url: giftPage(lang) }));
}
for (const id of ["checkin-page", "checkin-account", "switch-checkin"]) {
  $(id).addEventListener("click", () => chrome.tabs.create({ url: checkinPage(lang) }));
}

// ---- 簽到 ----

function showCheckin() {
  const error = checkin?.error;
  const award = checkin?.award;
  const [state, color] = !checkin
    ? ["loading", ""]
    : error
      ? [error.status === "login" ? "signedOut" : "offline", "bad"]
      : checkin.signed
        ? ["checkinDone", "ok"]
        : ["checkinPending", ""];
  $("checkin-state").textContent = t(state);
  $("checkin-state").className = color;
  if (!checkin || error) showLogin($("checkin-account"), state, color);
  else showLogin($("checkin-account"), "signedIn", "ok");
  const uids = checkin?.uids;
  $("mismatch").hidden = !roles || !uids?.length || roles.some((role) => uids.includes(role.uid));
  $("checkin-days").hidden = !checkin || Boolean(error);
  $("checkin-days").textContent = t("checkinDays", { days: checkin?.days });
  $("checkin-days").title = t("checkinDaysHint");
  $("checkin-days").href = checkinPage(lang);

  $("award").hidden = !award;
  $("award-icon").hidden = !award;
  if (award) {
    $("award-icon").src = award.icon;
    $("award-name").textContent = `${award.name} ×${award.count.toLocaleString("en-US")}`;
  }

  const shown = checkinResult ?? error;
  $("checkin-message").hidden = !shown;
  $("checkin-message").textContent = shown ? t(shown.key, shown.params) : "";
  $("checkin-message").className =
    shown?.status === "success" ? "ok" : shown?.status && shown.status !== "used" ? "bad" : "";
  $("checkin-page").hidden = !["login", "captcha", "error"].includes(shown?.status);
  showRecords();
  showAutoCheckin();
}

async function showAutoCheckin() {
  const { autoCheckin = false, lastCheckin } = await store.get(["autoCheckin", "lastCheckin"]);
  $("auto-checkin").checked = autoCheckin;
  const alarm = await chrome.alarms.get("auto-checkin");
  // 上次的結果和目前狀態不符時（已換日，或使用者自己簽到了）只顯示下次時間
  const known = checkin && !checkin.error;
  const outdated = known && checkin.signed !== (lastCheckin?.status === "done");
  $("auto-checkin-status").textContent = autoCheckingIn
    ? t("autoCheckinWorking")
    : autoCheckin && alarm
      ? t("autoCheckinNext", {
          time: formatTime(alarm.scheduledTime),
          status: outdated ? null : lastCheckin?.status,
        })
      : t("autoCheckinHint");
}

$("auto-checkin").addEventListener("change", async () => {
  const autoCheckin = $("auto-checkin").checked;
  await store.set({ autoCheckin });
  autoCheckingIn = autoCheckin;
  showAutoCheckin();
  try {
    await chrome.runtime.sendMessage({ type: "autoCheckin" });
  } finally {
    autoCheckingIn = false;
    showAutoCheckin();
  }
});

const formatDate = (time) =>
  new Date(time).toLocaleDateString(lang === "zh" ? "zh-TW" : "en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

const formatClock = (time) =>
  new Date(time).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

function recordCard({ name, count, icon, time }) {
  const card = document.createElement("div");
  card.className = "record";
  const image = document.createElement("img");
  image.alt = "";
  image.referrerPolicy = "no-referrer";
  image.src = icon;
  const text = document.createElement("div");
  text.textContent = name;
  const clock = document.createElement("time");
  clock.textContent = formatClock(time);
  text.append(clock);
  const amount = document.createElement("span");
  amount.className = "count";
  amount.textContent = `+${count.toLocaleString("en-US")}`;
  card.append(image, text, amount);
  return card;
}

// 依日期分組列出官方的簽到紀錄
function showRecords() {
  const history = checkin?.history;
  const content = [];
  let lastDate = null;
  for (const record of history?.records ?? []) {
    const date = formatDate(record.time);
    if (date !== lastDate) {
      const heading = document.createElement("h2");
      heading.textContent = date;
      content.push(heading);
      lastDate = date;
    }
    content.push(recordCard(record));
  }
  if (!content.length) {
    const note = document.createElement("p");
    const failed = checkin?.error || history?.error;
    note.textContent = t(!checkin ? "loading" : failed ? "recordsFailed" : "noRecords");
    content.push(note);
  }
  if (history?.more) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "secondary";
    button.textContent = t("moreRecords");
    button.addEventListener("click", () => loadMoreRecords(button));
    content.push(button);
  }
  $("records").replaceChildren(...content);
}

async function loadMoreRecords(button) {
  button.disabled = true;
  const { history } = checkin;
  const next = await chrome.runtime.sendMessage({ type: "checkinRecords", page: checkinPages + 1 });
  if (checkin.history !== history) return; // 期間已重新查詢
  if (next.records) {
    checkinPages++;
    checkin.history = { records: [...history.records, ...next.records], more: next.more };
  }
  const { scrollTop } = $("records");
  showRecords(); // 失敗時按鈕會恢復，可以再按一次
  $("records").scrollTop = scrollTop;
}

async function loadCheckin() {
  $("checkin").disabled = true;
  try {
    checkin = await chrome.runtime.sendMessage({ type: "checkinStatus" });
    checkinPages = 1;
  } catch (error) {
    checkin = { error: pluginError(error) };
  }
  $("checkin").disabled = Boolean(checkin.error);
  showCheckin();
}

$("checkin").addEventListener("click", async () => {
  $("checkin").disabled = true;
  checkinResult = { key: "checkinWorking" };
  showCheckin();
  try {
    const reply = await chrome.runtime.sendMessage({ type: "checkin" });
    checkinResult = reply.result ?? reply;
    checkin = reply.checkin ?? checkin;
    checkinPages = 1;
  } catch (error) {
    checkinResult = pluginError(error);
  }
  $("checkin").disabled = Boolean(checkin.error);
  showCheckin();
});

// ---- 即時便箋 ----

const DAY_MS = 24 * 60 * 60 * 1000;

// 今天和明天用文字，其他顯示日期
function formatDay(time) {
  const days = Math.round((new Date(time).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / DAY_MS);
  if (days === 0) return t("today", { time: formatClock(time) });
  if (days === 1) return t("tomorrow", { time: formatClock(time) });
  return formatTime(time);
}

function showAmount(id, current, max) {
  const limit = document.createElement("small");
  limit.textContent = ` / ${max.toLocaleString("en-US")}`;
  $(id).replaceChildren(current.toLocaleString("en-US"), limit);
}

function showNote(id, key, params, color = "") {
  $(`${id}-note`).textContent = key ? t(key, params) : "";
  $(`${id}-note`).className = color;
}

function expeditionCard({ icon, doneAt }) {
  const card = document.createElement("div");
  const image = document.createElement("img");
  image.alt = "";
  image.referrerPolicy = "no-referrer";
  image.src = icon;
  const text = document.createElement("small");
  const left = doneAt - Date.now();
  const done = left <= 0;
  // 和遊戲一樣顯示剩餘時間，不足 1 分鐘時算 1 分鐘
  const minutes = Math.max(1, Math.floor(left / 60000));
  text.textContent = done
    ? t("expeditionDone")
    : t("expeditionLeft", { hours: Math.floor(minutes / 60), minutes: minutes % 60 });
  if (!done) card.title = t("expeditionDoneAt", { time: formatDay(doneAt) });
  text.className = done ? "ok" : "";
  card.append(image, text);
  return card;
}

function showNoteValues({ resin, coin, transformer, tasks, bosses, expeditions }) {
  const now = Date.now();
  for (const [id, item] of [["resin", 106], ["coin", 204], ["transformer", 220021]]) {
    const src = itemIcon(item);
    if ($(`${id}-icon`).src !== src) $(`${id}-icon`).src = src;
  }

  const resinNow = currentResin(resin, now);
  showAmount("resin", resinNow, resin.max);
  $("resin-bar").max = resin.max;
  $("resin-bar").value = resinNow;
  if (resinNow >= resin.max) showNote("resin", "full", {}, "ok");
  else showNote("resin", "fullAt", { time: formatDay(resin.fullAt) });

  const coinFull = coin.fullAt <= now;
  showAmount("coin", coinFull ? coin.max : coin.current, coin.max);
  if (!coin.max) showNote("coin", "notUnlocked");
  else if (coinFull) showNote("coin", "full", {}, "ok");
  else showNote("coin", "fullAt", { time: formatDay(coin.fullAt) });

  const { obtained, ready, unit, count } = transformer;
  $("transformer").textContent = !obtained ? "—" : ready || !unit ? t("ready") : t("timeLeft", { unit, count });
  if (!obtained) showNote("transformer", "notObtained");
  else if (ready || !unit) showNote("transformer", "canUse", {}, "ok");
  else showNote("transformer", "cooldown");

  showAmount("tasks", tasks.done, tasks.total);
  if (tasks.claimed) showNote("tasks", "tasksClaimed", {}, "ok");
  else if (tasks.done >= tasks.total) showNote("tasks", "tasksUnclaimed", {}, "bad");
  else showNote("tasks", "tasksPending");

  showAmount("bosses", bosses.left, bosses.max);
  showNote("bosses", "bossesLeft");

  showAmount("expeditions", expeditions.list.length, expeditions.max);
  $("expedition-list").replaceChildren(...expeditions.list.map(expeditionCard));
}

// 需要使用者處理的狀況要前往哪一頁
const NOTES_LINKS = { login: "checkinPage", private: "notesPage", captcha: "notesPage" };

function showNotes() {
  const role = currentRole();
  const shown = notes && notes.uid === role?.uid ? notes : null;
  const values = shown?.notes;
  const error = shown?.error;
  $("notes").hidden = !values;
  if (values) showNoteValues(values);

  // 已經有資料時，把重新整理失敗的原因放在下方，不清掉畫面
  const text = error ? t(error.key, error.params) : "";
  $("notes-message").hidden = Boolean(values);
  $("notes-message").className = error ? "bad" : "";
  // 角色清單來自兌換頁，沒登入時還不知道要查哪個角色
  const needRedeemLogin = !role && account.key === "signedOut";
  const waiting = role || account.key === "loading" ? "loading" : "roleFirst";
  $("notes-message").textContent = text || t(needRedeemLogin ? "needLogin" : waiting);
  $("notes-updated").className = values && error ? "bad" : "";
  $("notes-updated").textContent = !values
    ? ""
    : notesLoading
      ? t("loading")
      : text || t("updated", { time: formatClock(values.time) });
  const page = needRedeemLogin ? "goLogin" : NOTES_LINKS[error?.status];
  $("notes-page").hidden = !page;
  $("notes-page").textContent = page ? t(page) : "";
  $("notes-page").value = page ?? "";
  $("notes-refresh").disabled = Boolean(notesLoading) || !role?.region;
}

let notesRequest = 0;
async function loadNotes(refresh = false) {
  const role = currentRole();
  if (!refresh && role && notesLoading === role.uid) return; // 已經在查同一個角色
  const request = ++notesRequest;
  if (!role?.region) {
    notesLoading = null;
    showNotes();
    return;
  }
  notesLoading = role.uid;
  showNotes();
  let result;
  try {
    result = await chrome.runtime.sendMessage({ type: "notes", role, refresh });
  } catch (error) {
    result = { error: pluginError(error) };
  }
  if (request !== notesRequest) return; // 期間已換成其他角色
  if (!result.notes && !result.error) result = { error: result };
  const previous = notes?.uid === role.uid ? notes.notes : undefined;
  notes = { uid: role.uid, notes: result.notes ?? previous, error: result.error };
  notesLoading = null;
  showNotes();
}

$("notes-refresh").addEventListener("click", () => loadNotes(true));
$("notes-page").addEventListener("click", () => {
  const urls = { goLogin: giftPage(lang), checkinPage: checkinPage(lang), notesPage: NOTES_PAGE };
  chrome.tabs.create({ url: urls[$("notes-page").value] });
});

// ---- 通知 ----

const noticeButtons = [...$("notices-menu").querySelectorAll("button")];

function showNotices() {
  $("notices").querySelector("span").textContent = t("notices", { level: notices });
  const label = t({ all: "noticesAllTitle", minimal: "noticesMinimalTitle", off: "noticesOffTitle" }[notices]);
  $("notices").title = label;
  $("notices").setAttribute("aria-label", label);
  for (const button of noticeButtons) button.setAttribute("aria-pressed", button.value === notices);
}

for (const button of noticeButtons) {
  button.addEventListener("click", async () => {
    notices = button.value;
    showNotices();
    $("notices-menu").hidePopover();
    await store.set({ notices });
  });
}

// ---- 分頁、語言與亮／暗模式 ----

const tabs = [$("tab-notes"), $("tab-checkin"), $("tab-redeem")];

// 紀錄蓋在分頁上方，關閉後回到打開它的按鈕
function closeSheets() {
  for (const sheet of document.querySelectorAll(".sheet")) sheet.hidden = true;
}

for (const button of document.querySelectorAll(".open-sheet")) {
  const sheet = $(button.getAttribute("aria-controls"));
  const close = sheet.querySelector(".close-sheet");
  button.addEventListener("click", () => {
    sheet.hidden = false;
    close.focus();
  });
  close.addEventListener("click", () => {
    closeSheets();
    button.focus();
  });
}

function selectTab(selected) {
  closeSheets();
  for (const tab of tabs) {
    const active = tab === selected;
    tab.setAttribute("aria-selected", active);
    tab.tabIndex = active ? 0 : -1;
    $(tab.getAttribute("aria-controls")).hidden = !active;
  }
  if (selected === $("tab-notes")) loadNotes();
}

for (const [index, tab] of tabs.entries()) {
  tab.addEventListener("click", () => selectTab(tab));
  tab.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const step = event.key === "ArrowRight" ? 1 : -1;
    const next = tabs[(index + step + tabs.length) % tabs.length];
    selectTab(next);
    next.focus();
  });
}

function showThemeLabel() {
  const dark = document.documentElement.dataset.theme === "dark";
  const label = t(dark ? "toLight" : "toDark");
  $("theme").title = label;
  $("theme").setAttribute("aria-label", label);
}

$("theme").addEventListener("click", () => {
  const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = theme;
  localStorage.setItem("theme", theme);
  showThemeLabel();
});

function showLanguage() {
  document.documentElement.lang = lang === "zh" ? "zh-Hant" : "en";
  document.title = t("appName");
  for (const element of document.querySelectorAll("[data-text]")) {
    element.textContent = t(element.dataset.text);
  }
  $("role").setAttribute("aria-label", t("roleLabel"));
  for (const button of document.querySelectorAll(".close-sheet")) {
    button.title = t("close");
    button.setAttribute("aria-label", t("close"));
  }
  $("code").setAttribute("aria-label", t("codeHint"));
  $("code").placeholder = t("codeHint");

  // 按鈕顯示要切換過去的語言，並用那個語言說明
  const [short, label, code] =
    lang === "zh" ? ["EN", "Switch to English", "en"] : ["中", "切換為中文", "zh-Hant"];
  $("lang").textContent = short;
  $("lang").title = label;
  $("lang").setAttribute("aria-label", label);
  $("lang").lang = code;

  showNotices();
  showUidState();
  showThemeLabel();
  showAccount(account.key, account.state);
  showRoles(roles ? $("role").value : "");
  showMessage(message);
  showCheckin();
  showNotes();
  showHistory();
  showAuto();
}

$("lang").addEventListener("click", async () => {
  lang = lang === "zh" ? "en" : "zh";
  showLanguage();
  await store.set({ lang });
  if (checkin) await loadCheckin(); // 獎勵名稱由官方提供，要用新的語言重新查詢
});

// 自動兌換進行時，紀錄會即時更新
chrome.storage.onChanged.addListener((changes) => {
  if (changes.history || changes.rewards || changes.items) showHistory();
  if (changes.lastCheck) showAuto();
  if (changes.lastCheckin) loadCheckin();
});

$("version").textContent = `v${chrome.runtime.getManifest().version}`;
$("logo").addEventListener("error", () => {
  $("logo").src = "icon128.png"; // 官網圖示無法載入時改用插件圖示
}, { once: true });
({ savedRole = null, notices = "all", showUid = false } = await store.get([
  "savedRole",
  "notices",
  "showUid",
]));
showLanguage();
setInterval(showCountdown, 1000);
setInterval(showNotes, 30 * 1000); // 推算樹脂與派遣，不會重新查詢
fillRewards();
if (savedRole) loadNotes();
loadCheckin();
loadRoles().catch((error) => showMessage(pluginError(error)));
