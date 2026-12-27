# Ulanzi Mic Pad

Open-source driver for the **Ulanzi D200** deck and **Ulanzi AU05** mic pad. Ulanzi Studio is not required.

درایور متن‌باز برای دک **Ulanzi D200** و میکروفون **Ulanzi AU05**. به Ulanzi Studio نیاز نیست.

Repo: [https://github.com/Farbod29/Ulanzi_MiC_pad](https://github.com/Farbod29/Ulanzi_MiC_pad)

## English

### Hardware

| Device | Role | USB |
| --- | --- | --- |
| D200 | 13 LCD keys + wide display | `2207:0019` |
| AU05 | mic, 3 keys, knob | dongle `FFF1:00DD` |

Quit Ulanzi Studio before starting. The two apps cannot own the same USB device.

### Run on Mac

Needs Node 20+ and Yarn.

```bash
git clone https://github.com/Farbod29/Ulanzi_MiC_pad.git
cd Ulanzi_MiC_pad
yarn
yarn devices
yarn start
```

First launch asks for **Input Monitoring** and **Accessibility**. If the deck paints but keys do nothing, enable the `node` binary in both lists.

Config file: `~/.ulanzi-desk.json`. The `app` value must match the macOS app name, for example `Cursor` or `Google Chrome`.

### Mac startup

```bash
yarn startup
```

This copies the runtime to `~/Library/Application Support/UlanziMicPad`, installs a LaunchAgent, and starts the driver at login. The copy is required because macOS blocks LaunchAgents from reading Desktop, Documents, and Downloads. Log: `~/Library/Logs/ulanzi-desk.log`.

If the deck starts at login but keys do nothing, add the `node` binary to Accessibility. A login agent does not inherit Terminal's permission.

Turn startup off:

```bash
yarn startup:off
```

The two boot commands, if you want to call them yourself:

```bash
./scripts/start-desk.sh
./scripts/ready-mic.sh
```

### Windows startup

Windows can place a shortcut in the Startup folder:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install-startup-windows.ps1
```

Remove it with `scripts\uninstall-startup-windows.ps1`.

App launching, dictation shortcuts, and mic volume control currently use macOS APIs. The Windows shortcut can start the process, but full key control is macOS-only for now.

### Controls

D200:

- Target keys open that app and make it the mic target
- `LIVE` / `MUTED` toggles mute
- `APP MUTE` mutes the selected app mic path and its speaker
- `COPY` sends Cmd+C
- `FOCUS` brings the current target forward
- `PASTE` sends Cmd+V

AU05:

- Mic starts dictation in the frontmost app
- Middle check key stops dictation if needed, then sends with Enter
- X cancels dictation so you can record again
- Knob left/right cycles targets and wraps from the last app back to the first

Default dictation shortcuts:

- Cursor: `Cmd+Shift+Space`
- ChatGPT: `Cmd+Shift+D`
- Antigravity: `Ctrl+M`

Change shortcuts in `~/.ulanzi-desk.json`.

### Test

```bash
yarn test
```

## فارسی

### سخت‌افزار

| دستگاه | نقش | USB |
| --- | --- | --- |
| D200 | ۱۳ کلید LCD و نمایشگر عریض | `2207:0019` |
| AU05 | میکروفون، ۳ کلید، ولوم | دانگل `FFF1:00DD` |

قبل از اجرا Ulanzi Studio را کامل ببند. هر دو برنامه نمی‌توانند هم‌زمان دستگاه USB را بگیرند.

### اجرا روی مک

Node 20 به بالا و Yarn لازم است.

```bash
git clone https://github.com/Farbod29/Ulanzi_MiC_pad.git
cd Ulanzi_MiC_pad
yarn
yarn devices
yarn start
```

بار اول macOS برای **Input Monitoring** و **Accessibility** اجازه می‌خواهد. اگر صفحه دک روشن شد ولی کلیدها کار نکرد، همان `node` را در هر دو لیست روشن کن.

فایل تنظیمات: `~/.ulanzi-desk.json`. مقدار `app` باید همان اسم اپ در مک باشد، مثلاً `Cursor` یا `Google Chrome`.

### استارتاپ مک

```bash
yarn startup
```

این دستور برنامه را در `~/Library/Application Support/UlanziMicPad` کپی می‌کند، LaunchAgent می‌سازد و موقع لاگین بالا می‌آورد. کپی لازم است چون macOS به LaunchAgent اجازه خواندن Desktop و Documents و Downloads را نمی‌دهد. لاگ: `~/Library/Logs/ulanzi-desk.log`.

اگر بعد از لاگین دک روشن شد ولی کلیدها کار نکرد، `node` را در Accessibility اضافه کن. ایجنت لاگین اجازه Terminal را به ارث نمی‌برد.

خاموش کردن استارتاپ:

```bash
yarn startup:off
```

اگر بخواهی خودت دستی اجرا کنی:

```bash
./scripts/start-desk.sh
./scripts/ready-mic.sh
```

### استارتاپ ویندوز

میانبر استارتاپ ویندوز با این دستور ساخته می‌شود:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install-startup-windows.ps1
```

حذف میانبر: `scripts\uninstall-startup-windows.ps1`.

باز کردن اپ، شورتکات دیکته و ولوم میکروفون فعلاً با API مک کار می‌کند. میانبر ویندوز می‌تواند پروسه را اجرا کند، ولی کنترل کامل کلیدها فعلاً فقط روی مک است.

### کنترل‌ها

D200:

- کلید هدف، همان اپ را باز می‌کند و مقصد میکروفون می‌گذارد
- `LIVE` / `MUTED` میوت را عوض می‌کند
- `APP MUTE` میکروفون و اسپیکر اپ انتخاب‌شده را میوت می‌کند
- `COPY` همان Cmd+C را می‌فرستد
- `FOCUS` اپ فعلی را جلو می‌آورد
- `PASTE` همان Cmd+V را می‌فرستد

AU05:

- میکروفون دیکته اپ جلویی را شروع می‌کند
- دکمه وسط، اگر ضبط روشن باشد اول قطع می‌کند، بعد با Enter می‌فرستد
- ضربدر دیکته را کنسل می‌کند تا از اول ضبط کنی
- ولوم چپ و راست هدف‌ها را حلقه‌ای عوض می‌کند و از آخر به اول برمی‌گردد

شورتکات پیش‌فرض دیکته:

- Cursor: `Cmd+Shift+Space`
- ChatGPT: `Cmd+Shift+D`
- Antigravity: `Ctrl+M`

شورتکات‌ها در `~/.ulanzi-desk.json` قابل تغییرند.

### تست

```bash
yarn test
```

## Protocol notes

D200 framing follows the MIT Companion/strmdck work. AU05 framing follows the MIT vibekey-driver and ulanzi-au05-keys notes.

License: MIT
