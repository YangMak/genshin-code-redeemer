# Teyvat Daily

[中文](README.md) | English

A Chrome extension for Genshin Impact with real-time notes, daily check-in, and automatic code redemption. It uses your browser's existing sign-in, so you never enter your account or password in the extension.

Formerly "Genshin Code Redeemer", renamed in v0.7.0.

> [!IMPORTANT]
> This is an unofficial, player-made tool. It is not affiliated with or endorsed by HoYoverse. Whether automatic check-in and redemption comply with the terms of service is for HoYoverse to decide, so consider the risk to your account before using it.

## Features

- **Real-time notes**: shows Original Resin, Realm Currency, the Parametric Transformer, commissions, weekly boss discounts and expeditions
- **Daily check-in**: check in with one click, or turn on auto check-in, which runs at about 00:01 (UTC+8) each day and catches up when Chrome next starts (off by default)
- **Check-in history**: shows the official records, including check-ins not made with this extension
- **Auto redeem**: when turned on, checks for new codes every 3 hours and each time Chrome starts (off by default)
- **Manual redeem**: paste a code or an official redeem link
- **Switching accounts**: opens the official pages so you can sign in to another account, and remembers the character you last chose for each one
- **Redeem history**: shows the results for the selected character, with the items, amounts and icons you received
- **Hidden UID**: shown as `*****` by default. Use the eye icon to switch
- **No repeat attempts**: codes that are already redeemed, expired or invalid are remembered and not tried again
- **Desktop notifications**: tells you about successful check-ins and redemptions, expired sign-ins and human verification. You can limit them to when you're needed or turn them off
- **Multiple characters**: choose which character to redeem for and see notes for. Check-in is once a day for the whole account, on any server
- **Light and dark mode**: follows your system by default, or switch manually
- **English and Chinese**: follows Chrome's language by default, or switch with the button at the top right

Only the global version (HoYoverse accounts) is supported. Mainland China servers are not.

## Screenshots

| Notes | Check-in |
|:---:|:---:|
| <img src="docs/notes-en.png" width="320" alt="Notes tab with Original Resin, Realm Currency, transformer, commissions, weekly bosses and expeditions" /> | <img src="docs/checkin-en.png" width="320" alt="Check-in tab with today's status and reward, auto check-in switch, history button and check in button" /> |

| Redeem | Redeem history |
|:---:|:---:|
| <img src="docs/redeem-en.png" width="320" alt="Redeem tab with the next check countdown, auto redeem switch, code field, history button and check button" /> | <img src="docs/history-en.png" width="320" alt="Redeem history with the result and items received for each of the selected character's codes" /> |

Code rewards are sent to your in-game mail:

<img src="docs/mailbox.jpg" width="640" alt="In-game mailbox with code redemption rewards" />

## Installation

Requires Chrome 123 or later.

1. Download `teyvat-daily-v<version>.zip` from [Releases](https://github.com/YangMak/teyvat-daily/releases/latest) and unzip it.
2. Open `chrome://extensions` in Chrome and turn on **Developer mode** at the top right.
3. Click **Load unpacked** and choose the folder that contains `manifest.json`.

Keep that folder. The extension stops working if you delete it.

## Usage

### Signing in

Notes and check-in use HoYoLAB, and redeeming uses the official redemption page. Both use the same HoYoverse account, but you sign in to each separately.

1. Click the extension icon. The top of the popup shows the sign-in status for **Check-in** and **Redeem**.
2. Click **Not signed in** to open the matching official page, sign in, then open the extension again.
3. Choose a character. Notes and auto redeem use this character.

### Notes

Notes are requested when you open the extension. Opening it again within 5 minutes reuses the last result, and **Refresh** updates it right away. Real-Time Notes must be turned on in your Battle Chronicle settings on HoYoLAB.

### Check-in

Click **Check in now**, or turn on **Auto check-in**. If HoYoLAB asks for human verification, the extension stops and tells you, and you check in on HoYoLAB yourself.

### Redeeming

- **Automatically**: turn on **Auto redeem**. The extension checks right away, then on a schedule.
- **Manually**: click **Check for new codes** to redeem every new code, or paste a code yourself.

Check-in and code rewards are both sent to your in-game mail.

### Updating

The extension does not update itself. Download the new ZIP, replace the files in your existing folder with the new ones, then click the reload button on the extension's card in `chrome://extensions`.

> [!WARNING]
> Don't click **Remove**, which deletes your redeem history and settings.
>
> When you update from v0.6.1 or earlier, Chrome treats the new version as a separate extension. Your redeem history and settings start over, so turn auto redeem on again. The old extension is turned off and can be removed. From v0.7.0 the extension ID is fixed, so later updates and folder changes keep everything.

## How it works

### Auto check-in

1. Between 00:01 and 00:02 (UTC+8) each day, and each time Chrome starts, it looks up whether you have checked in today.
2. It checks in only if you haven't, then looks again to confirm that HoYoLAB recorded it.
3. If the connection fails, it retries after 5 minutes, then at growing intervals of up to 3 hours.
4. If HoYoLAB asks for human verification, it doesn't try again that day.

### Auto redeem

1. Gets code lists from two APIs, then merges them and removes duplicates. If one is unavailable, it uses the other.
2. Skips codes already handled for the selected character.
3. Redeems codes one at a time, 6 seconds apart, up to 20 per check.
4. Records the results. It stops until the next check if your sign-in has expired, the connection fails, or two results in a row are unclear.

## Privacy

- The extension never reads or stores your password or the contents of your cookies. Your browser attaches your sign-in to requests, and only to those sent to HoYoverse, including HoYoLAB.
- Your character's UID is sent only to HoYoverse, when redeeming and looking up notes. Codes are sent only when redeeming.
- Your history and settings stay on your computer. There is no tracking or analytics.
- Third-party sites are used only to download public data. As with any website you visit, they can see your IP address.

### Sites it connects to

| Site | Purpose |
|---|---|
| `api-account-os.hoyoverse.com` | Looks up the characters on your account |
| `public-operation-hk4e.hoyoverse.com` | Redeems codes |
| `sg-hk4e-api.hoyolab.com` | Check-in, its status and history |
| `api-account-os.hoyolab.com` | Compares the check-in and redeem accounts |
| `sg-public-api.hoyolab.com` | Real-time notes |
| `hoyo-codes.seria.moe` | Codes and rewards |
| `api.ennead.cc` | Codes and rewards |
| `gi.yatta.moe` | Item icons and Chinese item names |
| `genshin.hoyoverse.com` | The Genshin Impact icon in the popup |
| Other `hoyoverse.com` image addresses | Icons for check-in rewards and expedition characters |

### Permissions

| Permission | Purpose |
|---|---|
| `storage` | Saves settings, history and item names |
| `alarms` | Checks in and looks for new codes on a schedule |
| `notifications` | Shows desktop notifications |

## Known limitations

- Check-in and code checks don't run while Chrome is closed. The extension catches up the next time Chrome starts.
- Notes come from HoYoLAB and may be slightly behind the game.
- Short-lived codes, such as those from preview livestreams, may expire before they are redeemed automatically.
- Codes the APIs don't list yet must be pasted manually.
- Reward details come from third-party lists. Your in-game mail shows what you actually received.
- The official endpoints it uses are undocumented and may stop working if HoYoverse changes them.

## Project structure

Plain JavaScript with no dependencies and no build step.

| File | Contents |
|---|---|
| `manifest.json` | Extension settings and permissions |
| `background.js` | Scheduling, auto check-in and redeem, history and notifications |
| `hoyo.js` | Character and redemption requests, result handling |
| `hoyolab.js` | HoYoLAB check-in |
| `notes.js` | Real-time notes |
| `sources.js` | Code sources |
| `items.js` | Item names and icons |
| `popup.html`, `popup.css`, `popup.js` | Popup interface |
| `theme.js` | Light and dark mode |
| `i18n.js` | Chinese and English interface text |
| `_locales` | Name and description shown on Chrome's extensions page |

## Credits

- [hoyo-codes](https://github.com/seriaati/hoyo-codes) and [hoyoverse-api](https://github.com/torikushiii/hoyoverse-api): code lists
- [Project Yatta](https://gi.yatta.moe): item names and icons
- [genshin.py](https://github.com/seriaati/genshin.py): reference for API parameters and error codes
- [HoYo.Daily](https://github.com/Axyss/HoYo.Daily): inspired the approach and interface style

## License and copyright

The code in this project is released under the [MIT License](LICENSE). The license does not cover third-party data or game assets.

Genshin Impact, its item names and its icons are the copyright and trademarks of HoYoverse. The extension itself contains no game images. Icons are loaded from HoYoverse sites and Project Yatta when you use it. Screenshots in the `docs` folder show game content for illustration only and are not covered by the MIT License.

If you own any of this material or run one of these sites and would like something changed, please open an issue.
