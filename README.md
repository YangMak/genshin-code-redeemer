# 原神兌換碼小幫手

中文 | [English](README.en.md)

自動尋找並兌換《原神》兌換碼的 Chrome 插件，使用你瀏覽器現有的 HoYoverse 登入狀態，不需要輸入帳號密碼。

> [!IMPORTANT]
> 這是玩家自製的非官方工具，與 HoYoverse 無關，也未獲其認可。自動兌換是否符合服務條款由官方認定，使用前請自行評估帳號風險。

## 功能

- **自動兌換**：開啟後，每 3 小時及每次開啟 Chrome 時檢查新的兌換碼（預設關閉）
- **手動兌換**：貼上兌換碼或官方兌換網址即可兌換
- **切換帳號**：可從插件開啟官方兌換頁換帳號登入，並會記住每個帳號上次選的角色
- **兌換紀錄**：依目前選的角色顯示結果，以及獲得的物品、數量和圖示
- **隱藏 UID**：預設以 `*****` 顯示，按眼睛圖示可切換
- **不重複嘗試**：已兌換、過期或無效的碼會記住，不再重試
- **桌面通知**：兌換成功或登入過期時提醒，可改成只提醒登入過期，或全部關閉
- **多角色**：可選擇要兌換到哪個伺服器的角色
- **亮／暗模式**：預設跟隨系統，也可以手動切換
- **中文／English**：預設跟隨 Chrome 的語言，也可以按右上角的按鈕切換

僅支援國際服（HoYoverse 帳號），不支援中國大陸伺服器。

## 畫面

| 兌換 | 紀錄 |
|:---:|:---:|
| <img src="docs/redeem.png" width="320" alt="兌換分頁：角色選單、下次檢查倒數、自動兌換開關、手動輸入欄、通知選單與切換帳號按鈕" /> | <img src="docs/history.png" width="320" alt="紀錄分頁：目前角色每組兌換碼的結果與獲得的物品" /> |

兌換成功後，獎勵會寄到遊戲內信箱：

<img src="docs/mailbox.jpg" width="640" alt="遊戲內信箱收到兌換碼獎勵" />

## 安裝

需要 Chrome 123 以上版本。

1. 到 [Releases](https://github.com/YangMak/genshin-code-redeemer/releases/latest) 下載 `genshin-code-redeemer-v版本號.zip`，並解壓縮。
2. 在 Chrome 開啟 `chrome://extensions`，打開右上角的「開發人員模式」。
3. 按「載入未封裝項目」，選擇含有 `manifest.json` 的資料夾。

請保留該資料夾，刪除後插件就無法使用。

## 使用方式

1. 點插件圖示。若顯示尚未登入，按「前往官方兌換頁登入」，登入後重新打開插件。
2. 選擇角色。這也是自動兌換的對象。
3. 選擇兌換方式：
   - **自動**：打開「自動兌換」，插件會立刻檢查一次，之後定時檢查。
   - **手動**：按「立即檢查新碼」兌換目前所有新的碼，或自行貼上兌換碼。

獎勵會寄到遊戲內信箱。

### 更新

插件不會自動更新。下載新版 ZIP，用裡面的檔案覆蓋原本的資料夾，再到 `chrome://extensions` 按插件卡片上的重新載入。兌換紀錄會保留。

## 運作方式

1. 從兩個兌換碼 API 取得清單，合併並去除重複。其中一個無法連線時，會使用另一個。
2. 排除這個角色已處理過的碼。
3. 逐一兌換，每組間隔 6 秒，每次最多 20 組。
4. 記錄結果。遇到登入過期、連線失敗或連續兩次結果不明時會暫停，留待下次檢查。

## 隱私

- 不會讀取或儲存你的密碼和 cookie 內容。登入狀態由瀏覽器附在請求中，只會送往 HoYoverse。
- 角色 UID 和兌換碼只會在兌換時送往 HoYoverse。
- 兌換紀錄和設定只存在你的電腦上，沒有任何追蹤或統計。
- 第三方網站只用來下載公開資料，但和瀏覽一般網站一樣，對方看得到你的 IP 位址。

### 會連線的網站

| 網站 | 用途 |
|---|---|
| `api-account-os.hoyoverse.com` | 查詢帳號下的角色 |
| `public-operation-hk4e.hoyoverse.com` | 兌換 |
| `hoyo-codes.seria.moe` | 兌換碼與獎勵清單 |
| `api.ennead.cc` | 兌換碼與獎勵清單 |
| `gi.yatta.moe` | 物品的繁中名稱與圖示 |
| `genshin.hoyoverse.com` | 小視窗顯示的原神圖示 |

### 權限

| 權限 | 用途 |
|---|---|
| `storage` | 儲存設定、兌換紀錄和物品名稱 |
| `alarms` | 定時檢查新的兌換碼 |
| `notifications` | 顯示桌面通知 |

## 已知限制

- Chrome 沒有開啟時不會檢查，下次開啟時才會補查。
- 效期很短的碼（例如前瞻直播）可能來不及自動兌換。
- API 尚未收錄的碼需要手動貼上。
- 物品內容來自第三方清單，實際獎勵以遊戲內信箱為準。
- 使用的兌換端點沒有公開文件，官方改版後可能失效。

## 專案結構

使用原生 JavaScript，沒有相依套件，也不需要建置。

| 檔案 | 內容 |
|---|---|
| `manifest.json` | 插件設定與權限 |
| `background.js` | 排程、自動兌換、紀錄與通知 |
| `hoyo.js` | HoYoverse 請求與結果判斷 |
| `sources.js` | 兌換碼來源 |
| `items.js` | 物品名稱與圖示 |
| `popup.html`、`popup.css`、`popup.js` | 小視窗介面 |
| `theme.js` | 亮／暗模式 |
| `i18n.js` | 中文與英文的介面文字 |
| `_locales` | Chrome 擴充功能頁顯示的名稱與說明 |

## 致謝

- [hoyo-codes](https://github.com/seriaati/hoyo-codes) 與 [hoyoverse-api](https://github.com/torikushiii/hoyoverse-api)：兌換碼清單
- [Project Yatta](https://gi.yatta.moe)：物品名稱與圖示
- [genshin.py](https://github.com/seriaati/genshin.py)：兌換參數與錯誤代碼的參考
- [HoYo.Daily](https://github.com/Axyss/HoYo.Daily)：啟發了這個插件的做法與介面風格

## 授權與版權

本專案的程式碼採用 [MIT 授權](LICENSE)，不適用於第三方資料與遊戲素材。

《原神》、遊戲內物品名稱與圖示的著作權和商標權均屬 HoYoverse 所有。插件本身不包含遊戲圖片，圖示在使用時從原神官網與 Project Yatta 載入；`docs` 資料夾的截圖含有遊戲畫面，僅用於說明，不適用 MIT 授權。

如果你是相關資料的權利人或網站維護者，希望調整使用方式，請開 Issue 告知。
