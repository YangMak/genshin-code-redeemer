// 中英文字。紀錄只存 { key, params }，顯示時才翻譯，所以切換語言後舊紀錄也會跟著變。
const TEXT = {
  zh: {
    appName: "原神兌換碼小幫手",
    title: "原神兌換碼小幫手",
    game: "原神",
    tabRedeem: "兌換",
    tabHistory: "紀錄",
    goLogin: "前往官方兌換頁登入",
    nextCheck: "下次檢查：",
    auto: "自動兌換",
    autoHint: "每 3 小時尋找並兌換新的碼",
    codeHint: "貼上兌換碼或兌換網址",
    redeem: "兌換",
    checkNow: "立即檢查新碼",
    unofficial: "非官方工具",
    report: "回報問題",
    toDark: "切換為暗色模式",
    toLight: "切換為亮色模式",
    roleLabel: "兌換到哪個角色",

    loading: "讀取中…",
    signedIn: "已登入",
    signedOut: "尚未登入",
    offline: "無法連線",
    noRoles: "無法讀取角色",
    chooseRole: "請選擇角色",
    role: ({ name, region, uid }) => `${name}（${region}，UID ${uid}）`,
    os_asia: "亞服",
    os_cht: "台港澳服",
    os_usa: "美服",
    os_euro: "歐服",
    off: "已關閉",
    soon: "即將檢查",
    neverChecked: "還沒有檢查過",
    lastCheck: ({ time, text }) => `上次檢查 ${time}：${text}`,
    checking: "檢查中，有新碼時每組間隔約 6 秒…",
    redeeming: "兌換中…",
    noHistory: "還沒有兌換紀錄",
    autoEntry: ({ text }) => `自動：${text}`,

    success: "兌換成功，獎勵會寄到遊戲內信箱",
    used: "這組碼已經兌換過了",
    usedSimilar: "這組碼或同類型的碼已經兌換過了",
    expired: "兌換碼已過期",
    usedUp: "兌換碼已達使用次數上限",
    invalid: "兌換碼無效",
    badFormat: "兌換碼格式錯誤",
    wrongRegion: "這組碼不適用於你的伺服器",
    notYet: "兌換碼尚未生效，請稍後再試",
    tooFast: "兌換太頻繁，請等幾秒再試",
    lowRank: "冒險等階不足",
    noCharacter: "此帳號沒有綁定原神角色",
    needLogin: "尚未登入或登入已過期，請先到官方兌換頁登入",
    unknown: ({ message, code }) => `未知的回應：${message || "無訊息"}（${code ?? "無代碼"}）`,
    timeout: "連線逾時",
    network: ({ reason }) => `連線失敗：${reason}`,
    pluginError: ({ reason }) => `插件發生錯誤：${reason}`,
    noReply: "插件沒有回應，請重新載入",
    badInput: "請輸入正確的兌換碼或兌換網址",
    roleFirst: "請先選擇角色",

    autoRoleFirst: "請先選擇要自動兌換的角色",
    noNewCodes: "沒有新的兌換碼",
    summary: ({ tried, redeemed }) => `試了 ${tried} 組新碼，成功 ${redeemed} 組`,
    paused: "連續兩次沒有確定結果，先暫停，下次再試",
    sourcesDown: "兌換碼來源都連不上",
    checkFailed: ({ reason }) => `檢查失敗：${reason}`,
    redeemedNotice: ({ codes }) => `成功兌換 ${codes.length} 組：${codes.join("、")}`,
    loginNotice: "HoYoverse 登入已過期，自動兌換已暫停。點這裡前往登入。",
  },
  en: {
    appName: "Genshin Code Redeemer",
    title: "Code Redeemer",
    game: "Genshin Impact",
    tabRedeem: "Redeem",
    tabHistory: "History",
    goLogin: "Sign in on the official page",
    nextCheck: "Next check:",
    auto: "Auto redeem",
    autoHint: "Redeems new codes every 3 hours",
    codeHint: "Paste a code or redeem link",
    redeem: "Redeem",
    checkNow: "Check for new codes",
    unofficial: "Unofficial tool",
    report: "Report an issue",
    toDark: "Switch to dark mode",
    toLight: "Switch to light mode",
    roleLabel: "Character to redeem for",

    loading: "Loading…",
    signedIn: "Signed in",
    signedOut: "Not signed in",
    offline: "Can't connect",
    noRoles: "Can't load characters",
    chooseRole: "Choose a character",
    role: ({ name, region, uid }) => `${name} (${region}, UID ${uid})`,
    os_asia: "Asia",
    os_cht: "TW/HK/MO",
    os_usa: "America",
    os_euro: "Europe",
    off: "Off",
    soon: "Any moment",
    neverChecked: "Not checked yet",
    lastCheck: ({ time, text }) => `Last check ${time}: ${text}`,
    checking: "Checking… about 6 seconds between new codes",
    redeeming: "Redeeming…",
    noHistory: "No codes redeemed yet",
    autoEntry: ({ text }) => `Auto: ${text}`,

    success: "Redeemed. Rewards will arrive in your in-game mail",
    used: "This code has already been redeemed",
    usedSimilar: "This code, or one of the same type, has already been redeemed",
    expired: "This code has expired",
    usedUp: "This code has reached its usage limit",
    invalid: "Invalid code",
    badFormat: "The code format is incorrect",
    wrongRegion: "This code doesn't work on your server",
    notYet: "This code isn't active yet. Try again later",
    tooFast: "Too many attempts. Wait a few seconds and try again",
    lowRank: "Your Adventure Rank is too low",
    noCharacter: "This account has no Genshin Impact character",
    needLogin: "Not signed in, or your session has expired. Sign in on the official page first",
    unknown: ({ message, code }) =>
      `Unknown response: ${message || "no message"} (${code ?? "no code"})`,
    timeout: "Connection timed out",
    network: ({ reason }) => `Connection failed: ${reason}`,
    pluginError: ({ reason }) => `Extension error: ${reason}`,
    noReply: "The extension didn't respond. Reload it and try again",
    badInput: "Enter a valid code or redeem link",
    roleFirst: "Choose a character first",

    autoRoleFirst: "Choose a character for auto redeem first",
    noNewCodes: "No new codes",
    summary: ({ tried, redeemed }) =>
      `Tried ${tried} new ${tried === 1 ? "code" : "codes"}, ${redeemed} redeemed`,
    paused: "Paused after two unclear results. Will try again next time",
    sourcesDown: "Can't reach any code source",
    checkFailed: ({ reason }) => `Check failed: ${reason}`,
    redeemedNotice: ({ codes }) =>
      `Redeemed ${codes.length} ${codes.length === 1 ? "code" : "codes"}: ${codes.join(", ")}`,
    loginNotice: "Your HoYoverse session has expired, so auto redeem is paused. Click to sign in.",
  },
};

/** 使用者選過的語言；沒有選過時跟隨 Chrome。 */
export async function getLang() {
  const { lang } = await chrome.storage.local.get("lang");
  if (lang && Object.hasOwn(TEXT, lang)) return lang;
  return chrome.i18n.getUILanguage().startsWith("zh") ? "zh" : "en";
}

export function translate(lang, key, params = {}) {
  const text = TEXT[lang][key];
  return typeof text === "function" ? text(params) : text;
}

/** 翻譯一次檢查的結果，可能由好幾句組成。 */
export function translateAll(lang, messages) {
  return messages
    .map(({ key, params }) => translate(lang, key, params))
    .join(lang === "zh" ? "。" : ". ");
}
