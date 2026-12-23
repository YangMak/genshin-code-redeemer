# Genshin Code Redeemer

[中文](README.md) | English

A Chrome extension that finds and redeems Genshin Impact codes automatically. It uses your browser's existing HoYoverse sign-in, so you never enter your account or password.

> [!IMPORTANT]
> This is an unofficial, player-made tool. It is not affiliated with or endorsed by HoYoverse. Whether automatic redemption complies with the terms of service is for HoYoverse to decide, so consider the risk to your account before using it.

## Features

- **Auto redeem**: when turned on, checks for new codes every 3 hours and each time Chrome starts (off by default)
- **Manual redeem**: paste a code or an official redeem link
- **Switching accounts**: opens the official page so you can sign in to another account, and remembers the character you last chose for each one
- **History**: shows the results for the selected character, with the items, amounts and icons you received
- **Hidden UID**: shown as `*****` by default. Use the eye icon to switch
- **No repeat attempts**: codes that are already redeemed, expired or invalid are remembered and not tried again
- **Desktop notifications**: tells you when codes are redeemed or your sign-in expires. You can limit them to sign-in reminders or turn them off
- **Multiple characters**: choose which server's character to redeem for
- **Light and dark mode**: follows your system by default, or switch manually
- **English and Chinese**: follows Chrome's language by default, or switch with the button at the top right

Only the global version (HoYoverse accounts) is supported. Mainland China servers are not.

## Screenshots

| Redeem | History |
|:---:|:---:|
| <img src="docs/redeem-en.png" width="320" alt="Redeem tab with the character menu, next check countdown, auto redeem switch, code field, notification menu and switch account button" /> | <img src="docs/history-en.png" width="320" alt="History tab with the result and items received for each of the selected character's codes" /> |

Rewards are sent to your in-game mail:

<img src="docs/mailbox.jpg" width="640" alt="In-game mailbox with code redemption rewards" />

## Installation

Requires Chrome 123 or later.

1. Download `genshin-code-redeemer-v<version>.zip` from [Releases](https://github.com/YangMak/genshin-code-redeemer/releases/latest) and unzip it.
2. Open `chrome://extensions` in Chrome and turn on **Developer mode** at the top right.
3. Click **Load unpacked** and choose the folder that contains `manifest.json`.

Keep that folder. The extension stops working if you delete it.

## Usage

1. Click the extension icon. If it says you're not signed in, click **Sign in on the official page**, sign in, then open the extension again.
2. Choose a character. Auto redeem uses this character too.
3. Choose how to redeem:
   - **Automatically**: turn on **Auto redeem**. The extension checks right away, then on a schedule.
   - **Manually**: click **Check for new codes** to redeem every new code, or paste a code yourself.

Rewards are sent to your in-game mail.

### Updating

The extension does not update itself. Download the new ZIP, replace the files in your existing folder with the new ones, then click the reload button on the extension's card in `chrome://extensions`. Your history is kept.

## How it works

1. Gets code lists from two APIs, then merges them and removes duplicates. If one is unavailable, it uses the other.
2. Skips codes already handled for the selected character.
3. Redeems codes one at a time, 6 seconds apart, up to 20 per check.
4. Records the results. It stops until the next check if your sign-in has expired, the connection fails, or two results in a row are unclear.

## Privacy

- The extension never reads or stores your password or the contents of your cookies. Your browser attaches your sign-in to requests, and only to those sent to HoYoverse.
- Your character's UID and the code are sent only to HoYoverse, and only when redeeming.
- Your history and settings stay on your computer. There is no tracking or analytics.
- Third-party sites are used only to download public data. As with any website you visit, they can see your IP address.

### Sites it connects to

| Site | Purpose |
|---|---|
| `api-account-os.hoyoverse.com` | Looks up the characters on your account |
| `public-operation-hk4e.hoyoverse.com` | Redeems codes |
| `hoyo-codes.seria.moe` | Codes and rewards |
| `api.ennead.cc` | Codes and rewards |
| `gi.yatta.moe` | Item icons and Chinese item names |
| `genshin.hoyoverse.com` | The Genshin Impact icon in the popup |

### Permissions

| Permission | Purpose |
|---|---|
| `storage` | Saves settings, history and item names |
| `alarms` | Checks for new codes on a schedule |
| `notifications` | Shows desktop notifications |

## Known limitations

- Nothing is checked while Chrome is closed. The extension catches up the next time Chrome starts.
- Short-lived codes, such as those from preview livestreams, may expire before they are redeemed automatically.
- Codes the APIs don't list yet must be pasted manually.
- Reward details come from third-party lists. Your in-game mail shows what you actually received.
- The redemption endpoint is undocumented and may stop working if HoYoverse changes it.

## Project structure

Plain JavaScript with no dependencies and no build step.

| File | Contents |
|---|---|
| `manifest.json` | Extension settings and permissions |
| `background.js` | Scheduling, auto redeem, history and notifications |
| `hoyo.js` | HoYoverse requests and result handling |
| `sources.js` | Code sources |
| `items.js` | Item names and icons |
| `popup.html`, `popup.css`, `popup.js` | Popup interface |
| `theme.js` | Light and dark mode |
| `i18n.js` | Chinese and English interface text |
| `_locales` | Name and description shown on Chrome's extensions page |

## Credits

- [hoyo-codes](https://github.com/seriaati/hoyo-codes) and [hoyoverse-api](https://github.com/torikushiii/hoyoverse-api): code lists
- [Project Yatta](https://gi.yatta.moe): item names and icons
- [genshin.py](https://github.com/seriaati/genshin.py): reference for redemption parameters and error codes
- [HoYo.Daily](https://github.com/Axyss/HoYo.Daily): inspired the approach and interface style

## License and copyright

The code in this project is released under the [MIT License](LICENSE). The license does not cover third-party data or game assets.

Genshin Impact, its item names and its icons are the copyright and trademarks of HoYoverse. The extension itself contains no game images. Icons are loaded from the official Genshin Impact site and Project Yatta when you use it. Screenshots in the `docs` folder show game content for illustration only and are not covered by the MIT License.

If you own any of this material or run one of these sites and would like something changed, please open an issue.
