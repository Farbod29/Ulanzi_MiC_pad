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

Needs Node 20+, Yarn, and Xcode Command Line Tools (`xcode-select --install`).

Clone and activate in one shot:

```bash
git clone https://github.com/Farbod29/Ulanzi_MiC_pad.git
cd Ulanzi_MiC_pad
./install.sh
```

`./install.sh` installs dependencies, builds `NodeMic.app` and `AppMute.app` into `~/Applications`, copies the runtime to `~/Library/Application Support/UlanziMicPad`, starts the driver, and turns on login auto-run.

Activate permissions once:

1. **Accessibility**: turn on `NodeMic`
2. **Input Monitoring**: turn on `NodeMic`
3. First `APP MUTE` may ask for **System Audio Recording**: allow `AppMute`

If the deck paints but keys do nothing, those three toggles are the usual cause. Login startup does not inherit Terminal permissions. After a rebuild, remove `NodeMic` from Accessibility and add `~/Applications/NodeMic.app` again.

Config file: `~/.ulanzi-desk.json`. The `app` value must match the macOS app name, for example `Cursor` or `Google Chrome`.

### Mac startup

`./install.sh` already enables login auto-run. To reinstall or update after a `git pull`:

```bash
./install.sh
```

Same thing:

```bash
yarn setup
```

This copies the runtime to `~/Library/Application Support/UlanziMicPad`, installs a LaunchAgent, and starts the driver at login. The copy is required because macOS blocks LaunchAgents from reading Desktop, Documents, and Downloads. Log: `~/Library/Logs/ulanzi-desk.log`.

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

- Target keys open that app. Pressing the same app again only brings it forward
- The wide display is MUTE / UNMUTE for the selected app
- `MASTER` mutes or unmutes the mic for every app
- `APP MUTE` mutes the selected app mic path and its speaker
- `COPY` sends Cmd+C
- `FOCUS` brings the current target forward
- `PASTE` sends Cmd+V
- Open `Ulanzi Mic Pad.app` to drag keys into a new order and mute or unmute each app

AU05:

- Mic starts dictation in the frontmost app. Press again to stop
- Middle check key stops dictation if needed, then sends with Enter
- X cancels dictation so you can record again
- Knob left/right cycles targets and wraps from the last app back to the first

Default dictation shortcuts:

- Cursor: `Cmd+Shift+Space`
- Claude: `Cmd+D`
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

Node 20 به بالا، Yarn و Xcode Command Line Tools لازم است (`xcode-select --install`).

کلون و فعال‌سازی با یک دستور:

```bash
git clone https://github.com/Farbod29/Ulanzi_MiC_pad.git
cd Ulanzi_MiC_pad
./install.sh
```

`./install.sh` وابستگی‌ها را نصب می‌کند، `NodeMic.app` و `AppMute.app` را در `~/Applications` می‌سازد، برنامه را در `~/Library/Application Support/UlanziMicPad` کپی می‌کند، درایور را اجرا می‌کند و استارتاپ لاگین را روشن می‌کند.

یک بار این اجازه‌ها را بده:

1. **Accessibility**: `NodeMic` را روشن کن
2. **Input Monitoring**: `NodeMic` را روشن کن
3. اولین `APP MUTE` ممکن است **System Audio Recording** بخواهد: `AppMute` را اجازه بده

اگر صفحه دک روشن شد ولی کلیدها کار نکرد، معمولاً همین سه تا خاموش‌اند. استارتاپ لاگین اجازه Terminal را به ارث نمی‌برد. بعد از rebuild، `NodeMic` را از Accessibility حذف کن و دوباره `~/Applications/NodeMic.app` را اضافه کن.

فایل تنظیمات: `~/.ulanzi-desk.json`. مقدار `app` باید همان اسم اپ در مک باشد، مثلاً `Cursor` یا `Google Chrome`.

### استارتاپ مک

`./install.sh` استارتاپ لاگین را هم روشن می‌کند. بعد از `git pull` دوباره همین را بزن:

```bash
./install.sh
```

یا:

```bash
yarn setup
```

این دستور برنامه را در `~/Library/Application Support/UlanziMicPad` کپی می‌کند، LaunchAgent می‌سازد و موقع لاگین بالا می‌آورد. کپی لازم است چون macOS به LaunchAgent اجازه خواندن Desktop و Documents و Downloads را نمی‌دهد. لاگ: `~/Library/Logs/ulanzi-desk.log`.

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

- کلید هدف همان اپ را باز می‌کند. زدن دوباره فقط همان اپ را جلو می‌آورد
- نمایشگر عریض MUTE / UNMUTE اپ انتخاب‌شده است
- `MASTER` میکروفون همه اپ‌ها را میوت یا آن‌میوت می‌کند
- `APP MUTE` میکروفون و اسپیکر اپ انتخاب‌شده را میوت می‌کند
- `COPY` همان Cmd+C را می‌فرستد
- `FOCUS` اپ فعلی را جلو می‌آورد
- `PASTE` همان Cmd+V را می‌فرستد
- `Ulanzi Mic Pad.app` را باز کن تا دکمه‌ها را بکشی و هر اپ را جدا میوت یا آن‌میوت کنی

AU05:

- میکروفون دیکته اپ جلویی را شروع می‌کند. دوباره بزنی ضبط قطع می‌شود
- دکمه وسط، اگر ضبط روشن باشد اول قطع می‌کند، بعد با Enter می‌فرستد
- ضربدر دیکته را کنسل می‌کند تا از اول ضبط کنی
- ولوم چپ و راست هدف‌ها را حلقه‌ای عوض می‌کند و از آخر به اول برمی‌گردد

شورتکات پیش‌فرض دیکته:

- Cursor: `Cmd+Shift+Space`
- Claude: `Cmd+D`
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
