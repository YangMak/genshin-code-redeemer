import { classify, giftPage } from "./hoyo.js";
import { getLang, translate, translateAll } from "./i18n.js";
import { findItem } from "./items.js";

const $ = (id) => document.getElementById(id);
const store = chrome.storage.local;

let lang = await getLang();
const t = (key, params) => translate(lang, key, params);

// 目前顯示的狀態，切換語言時用來重新顯示
let roles = null;
let account = { key: "loading", state: "" };
let message = null;
let checking = false;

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

function showAccount(key, state) {
  account = { key, state };
  $("account").textContent = t(key);
  $("account").className = state;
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

const hasRewards = (entry, rewards) => Object.hasOwn(rewards, entry.code.toUpperCase());

async function showHistory() {
  const {
    history = [],
    rewards = {},
    items: itemTable,
  } = await store.get(["history", "rewards", "items"]);
  const items = history.slice(0, 30).map((entry) => {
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
    $("role").replaceChildren(new Option(t(account.key === "loading" ? "loading" : "noRoles")));
    return;
  }
  const options = roles.map((role) => {
    const region = t(role.region) ?? role.regionName;
    return new Option(t("role", { name: role.nickname, region, uid: role.uid }), role.uid);
  });
  if (!uid) options.unshift(new Option(t("chooseRole"), ""));
  $("role").replaceChildren(...options);
  $("role").value = uid;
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
    return;
  }
  roles = reply.roles;
  showAccount("signedIn", "ok");
  const { lastUid } = await store.get("lastUid");
  const saved = roles.length === 1 ? roles[0].uid : lastUid;
  const known = roles.some((role) => role.uid === saved);
  showRoles(known ? saved : "");
  $("role").disabled = false;
  $("submit").disabled = !known;
}

// ---- 操作 ----

$("role").addEventListener("change", async () => {
  const uid = $("role").value;
  $("submit").disabled = !uid;
  if (uid) await store.set({ lastUid: uid });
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
$("login").addEventListener("click", () => chrome.tabs.create({ url: giftPage(lang) }));

// ---- 分頁、語言與亮／暗模式 ----

const tabs = [$("tab-redeem"), $("tab-history")];

function selectTab(selected) {
  for (const tab of tabs) {
    const active = tab === selected;
    tab.setAttribute("aria-selected", active);
    tab.tabIndex = active ? 0 : -1;
    $(tab.getAttribute("aria-controls")).hidden = !active;
  }
}

for (const [index, tab] of tabs.entries()) {
  tab.addEventListener("click", () => selectTab(tab));
  tab.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const next = tabs[1 - index];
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
  $("code").setAttribute("aria-label", t("codeHint"));
  $("code").placeholder = t("codeHint");

  // 按鈕顯示要切換過去的語言，並用那個語言說明
  const [short, label, code] =
    lang === "zh" ? ["EN", "Switch to English", "en"] : ["中", "切換為中文", "zh-Hant"];
  $("lang").textContent = short;
  $("lang").title = label;
  $("lang").setAttribute("aria-label", label);
  $("lang").lang = code;

  showThemeLabel();
  showAccount(account.key, account.state);
  showRoles(roles ? $("role").value : "");
  showMessage(message);
  showHistory();
  showAuto();
}

$("lang").addEventListener("click", async () => {
  lang = lang === "zh" ? "en" : "zh";
  showLanguage();
  await store.set({ lang });
});

// 自動兌換進行時，紀錄會即時更新
chrome.storage.onChanged.addListener((changes) => {
  if (changes.history || changes.rewards || changes.items) showHistory();
  if (changes.lastCheck) showAuto();
});

$("version").textContent = `v${chrome.runtime.getManifest().version}`;
$("logo").addEventListener("error", () => {
  $("logo").src = "icon128.png"; // 官網圖示無法載入時改用插件圖示
}, { once: true });
showLanguage();
setInterval(showCountdown, 1000);
fillRewards();
loadRoles().catch((error) => showMessage(pluginError(error)));
