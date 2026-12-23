// 在畫面顯示前套用亮／暗模式，避免閃爍。沒有手動選過時跟隨系統設定。
const systemDark = matchMedia("(prefers-color-scheme: dark)").matches;
document.documentElement.dataset.theme =
  localStorage.getItem("theme") ?? (systemDark ? "dark" : "light");
