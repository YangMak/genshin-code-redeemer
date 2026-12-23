import { GIFT_PAGE } from "./hoyo.js";
import { findItem } from "./items.js";

const $ = (id) => document.getElementById(id);
const store = chrome.storage.local;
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
  $("login").hidden = result?.status !== "login";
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
  const { autoEnabled = true, lastCheck } = await store.get(["autoEnabled", "lastCheck"]);
  $("auto").checked = autoEnabled;
  $("status").textContent = lastCheck
    ? `上次檢查 ${formatTime(lastCheck.time)}：${lastCheck.text}`
    : "還沒有檢查過";
}

async function loadRoles() {
  const reply = await chrome.runtime.sendMessage({ type: "roles" });
  if (!reply?.roles) {
    $("role").replaceChildren(new Option("無法讀取角色"));
    showMessage(reply?.error ?? reply ?? { status: "error", text: "插件沒有回應，請重新載入" });
    return;
  }
  roles = reply.roles;
  const options = roles.map(
    (role) => new Option(`${role.nickname}（${role.regionName}，UID ${role.uid}）`, role.uid),
  );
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
  if (autoEnabled) await check();
});
$("check").addEventListener("click", check);
$("login").addEventListener("click", () => chrome.tabs.create({ url: GIFT_PAGE }));

// 自動兌換進行時，紀錄會即時更新
chrome.storage.onChanged.addListener((changes) => {
  if (changes.history || changes.rewards || changes.items) showHistory();
  if (changes.lastCheck) showAuto();
});

showHistory();
showAuto();
fillRewards();
loadRoles().catch((error) =>
  showMessage({ status: "error", text: `插件發生錯誤：${error.message}` }),
);
