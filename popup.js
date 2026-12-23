import { GIFT_PAGE } from "./hoyo.js";
import { findItem } from "./items.js";

const $ = (id) => document.getElementById(id);
const store = chrome.storage.local;
const REGIONS = { os_asia: "亞服", os_cht: "台港澳服", os_usa: "美服", os_euro: "歐服" };
let roles = [];

const formatTime = (time) =>
  new Date(time).toLocaleString("zh-TW", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

function showMessage(result) {
  const message = $("message");
  message.hidden = !result;
  message.textContent = result?.text ?? "";
  message.className = result?.status === "success" ? "ok" : result?.status ? "bad" : "";
}

function showAccount(text, state) {
  $("account").textContent = text;
  $("account").className = state;
}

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
    chip.append(`${found?.label ?? name} ×${count.toLocaleString()}`);
    list.append(chip);
  }
  return list;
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
    text.textContent = entry.auto ? `自動：${entry.text}` : entry.text;
    item.append(time, code, text);
    if (entry.status === "success" && hasRewards(entry, rewards)) {
      item.append(rewardList(rewards[entry.code.toUpperCase()], itemTable));
    }
    return item;
  });
  if (!items.length) {
    const empty = document.createElement("li");
    empty.textContent = "還沒有兌換紀錄";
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

async function showAuto() {
  const { autoEnabled = false, lastCheck } = await store.get(["autoEnabled", "lastCheck"]);
  $("auto").checked = autoEnabled;
  $("status").textContent = lastCheck
    ? `上次檢查 ${formatTime(lastCheck.time)}：${lastCheck.text}`
    : "還沒有檢查過";
  await showCountdown();
}

async function showCountdown() {
  const alarm = await chrome.alarms.get("check-codes");
  const seconds = Math.ceil(((alarm?.scheduledTime ?? 0) - Date.now()) / 1000);
  if (!$("auto").checked) {
    $("countdown").textContent = "已關閉";
  } else if (seconds <= 0) {
    $("countdown").textContent = "即將檢查";
  } else {
    const parts = [seconds / 3600, (seconds / 60) % 60, seconds % 60];
    $("countdown").textContent = parts
      .map((part) => String(Math.floor(part)).padStart(2, "0"))
      .join(":");
  }
}

async function loadRoles() {
  const reply = await chrome.runtime.sendMessage({ type: "roles" });
  if (!reply?.roles) {
    $("role").replaceChildren(new Option("無法讀取角色"));
    const error = reply?.error ?? reply ?? { status: "error", text: "插件沒有回應，請重新載入" };
    const needLogin = error.status === "login";
    showAccount(needLogin ? "尚未登入" : "無法連線", "bad");
    $("login").hidden = !needLogin;
    if (!needLogin) showMessage(error);
    return;
  }
  roles = reply.roles;
  showAccount("已登入", "ok");
  const options = roles.map((role) => {
    const region = REGIONS[role.region] ?? role.regionName;
    return new Option(`${role.nickname}（${region}，UID ${role.uid}）`, role.uid);
  });
  const { lastUid } = await store.get("lastUid");
  const saved = roles.length === 1 ? roles[0].uid : lastUid;
  const known = roles.some((role) => role.uid === saved);
  if (!known) options.unshift(new Option("請選擇角色", ""));
  $("role").replaceChildren(...options);
  $("role").value = known ? saved : "";
  $("role").disabled = false;
  $("submit").disabled = !known;
}

async function check() {
  $("check").disabled = true;
  $("status").textContent = "檢查中，有新碼時每組間隔約 6 秒…";
  try {
    await chrome.runtime.sendMessage({ type: "check" });
  } finally {
    $("check").disabled = false;
    await showAuto();
  }
}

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
  showMessage({ text: "兌換中…" });
  try {
    const result = await chrome.runtime.sendMessage({
      type: "redeem",
      code: $("code").value,
      role,
    });
    showMessage(result);
    if (result.status === "login") {
      showAccount("尚未登入", "bad");
      $("login").hidden = false;
    }
    if (result.final) $("code").value = "";
    if (result.status === "success") fillRewards();
  } catch (error) {
    showMessage({ status: "error", text: `插件發生錯誤：${error.message}` });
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
$("login").addEventListener("click", () => chrome.tabs.create({ url: GIFT_PAGE }));

// ---- 分頁與亮／暗模式 ----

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
  const label = dark ? "切換為亮色模式" : "切換為暗色模式";
  $("theme").title = label;
  $("theme").setAttribute("aria-label", label);
}

$("theme").addEventListener("click", () => {
  const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = theme;
  localStorage.setItem("theme", theme);
  showThemeLabel();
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
showThemeLabel();
showHistory();
showAuto();
setInterval(showCountdown, 1000);
fillRewards();
loadRoles().catch((error) =>
  showMessage({ status: "error", text: `插件發生錯誤：${error.message}` }),
);
