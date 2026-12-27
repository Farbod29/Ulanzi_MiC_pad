# Ulanzi Mic Pad

Open-source, safe Mac control for the **Ulanzi D200** desk deck and **Ulanzi AU05** mic pad. This is a Europe-friendly USB hardware project: local drivers, no Ulanzi Studio, no cloud account, and no hidden telemetry. Plug in the desk, run the installer, and the keys, microphone, and per-app mute stay on your machine.

`#OpenSource` `#SafeSoftware` `#Ulanzi` `#USB` `#OpenSourceSafe` `#Europe`

Repo: [https://github.com/Farbod29/Ulanzi_MiC_pad](https://github.com/Farbod29/Ulanzi_MiC_pad)

<!-- Add your screenshot here -->
<!-- Example: ![Ulanzi D200 and AU05 on the desk](docs/images/desk.jpg) -->
<img width="1600" height="1200" alt="image" src="https://github.com/user-attachments/assets/d3626b59-e2df-4657-81cb-991685e893a5" />
<img width="1200" height="1600" alt="image" src="https://github.com/user-attachments/assets/8e81b1d8-4375-4005-bff6-38f7f7050603" />

<img width="1223" height="882" alt="image" src="https://github.com/user-attachments/assets/bb862df2-66d1-43f8-ade1-0bc7648be1c0" />


<!-- Add your demo video here -->
<!-- Example: [Watch the demo](docs/videos/demo.mp4) -->

## Why this exists

Ulanzi Studio is not required. The driver talks to the D200 and AU05 over USB HID, paints the LCD keys, and maps the desk controls to everyday Mac actions: open an app, dictate, copy, paste, and mute one app without silencing the rest of the system.

The project is MIT licensed and meant to be inspectable. USB IDs, permission prompts, and helper apps are documented below so you can see exactly what runs on your Mac.

## Hardware

| Device | Role | USB |
| --- | --- | --- |
| D200 | 13 LCD keys + wide display | `2207:0019` |
| AU05 | microphone, 3 keys, knob | dongle `FFF1:00DD` |

Quit Ulanzi Studio before starting. The two apps cannot own the same USB device.

<!-- Add your hardware photo here -->
<!-- Example: ![D200 LCD keys](docs/images/d200.jpg) -->

<!-- Add your AU05 photo here -->
<!-- Example: ![AU05 mic pad](docs/images/au05.jpg) -->

## Features

- Mac driver for the Ulanzi D200 and AU05
- LCD app keys with logos; pressing a key opens that app, pressing it again brings it forward
- Wide D200 button mutes or unmutes the **selected app only**: its speaker goes quiet, the rest of the Mac stays audible
- `APP MUTE` does the same selected-app mute
- `MASTER` mutes or unmutes the microphone for every app
- AU05 mic key starts and stops dictation in the frontmost app
- AU05 check key sends with Enter; X cancels dictation
- AU05 knob cycles targets and wraps from last to first
- `COPY` / `PASTE` send Cmd+C and Cmd+V
- `FOCUS` opens the selected app and speaks its name
- Optional short sounds for mic start, stop, confirm, and cancel
- Settings app at `Ulanzi Mic Pad.app` for layout, per-app mute, master mute, and sounds
- Login auto-run on Mac

## Run on Mac

Needs Node 20+, Yarn, and Xcode Command Line Tools (`xcode-select --install`).

```bash
git clone https://github.com/Farbod29/Ulanzi_MiC_pad.git
cd Ulanzi_MiC_pad
./install.sh
```

`./install.sh` installs dependencies, builds `NodeMic.app`, `AppMute.app`, and `Ulanzi Mic Pad.app` into `~/Applications`, copies the runtime to `~/Library/Application Support/UlanziMicPad`, starts the driver, and turns on login auto-run.

Activate permissions once:

1. **Accessibility**: turn on `NodeMic`
2. **Input Monitoring**: turn on `NodeMic`
3. First `APP MUTE` may ask for **System Audio Recording**: allow `AppMute`

If the deck paints but keys do nothing, those three toggles are the usual cause. Login startup does not inherit Terminal permissions. After a rebuild, remove `NodeMic` from Accessibility and add `~/Applications/NodeMic.app` again.

Config file: `~/.ulanzi-desk.json`. The `app` value must match the macOS app name, for example `Cursor` or `Google Chrome`.

Settings UI: [http://127.0.0.1:17321](http://127.0.0.1:17321)

<!-- Add your settings screenshot here -->
<!-- Example: ![Ulanzi Mic Pad settings](docs/images/settings.png) -->

## Mac startup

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

Manual start, if you want to call the scripts yourself:

```bash
./scripts/start-desk.sh
./scripts/ready-mic.sh
```

## Windows

Windows can place a shortcut in the Startup folder:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install-startup-windows.ps1
```

Remove it with `scripts\uninstall-startup-windows.ps1`.

App launching, dictation shortcuts, per-app speaker mute, and mic volume control currently use macOS APIs. The Windows shortcut can start the process, but full desk control is macOS-only for now.

## Controls

### D200

- Target keys open that app. Pressing the same app again only brings it forward
- The wide display shows the selected app and mutes or unmutes that app
- `MASTER` mutes or unmutes the mic for every app
- `APP MUTE` mutes the selected app mic path and its speaker
- `COPY` sends Cmd+C
- `FOCUS` brings the current target forward and says its name
- `PASTE` sends Cmd+V
- Open `Ulanzi Mic Pad.app` to drag keys into a new order and mute or unmute each app

### AU05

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

<!-- Add your controls demo video here -->
<!-- Example: [Desk controls walkthrough](docs/videos/controls.mp4) -->

## Safety

- No Ulanzi Studio dependency
- No cloud service and no account
- Helper apps stay on the Mac: `NodeMic` for keys, `AppMute` for per-app speaker mute
- macOS asks before Accessibility, Input Monitoring, and System Audio Recording
- Source is in this repo; you can read the USB protocol, mute path, and installer scripts

## Test

```bash
yarn test
```

## Support the project

If this desk driver saved you from Ulanzi Studio and made the D200 and AU05 actually useful on a Mac, a small donation keeps the hardware work going and helps cover the time spent making mute, dictation, and login startup reliable.

**Contact / donations:** [aprin.farbod@gmail.com](mailto:aprin.farbod@gmail.com)

### Donate with PayPal

PayPal can send a donation to `aprin.farbod@gmail.com`.

[![Donate with PayPal](https://www.paypalobjects.com/en_US/i/btn/btn_donate_LG.gif)](https://www.paypal.com/donate/?business=aprin.farbod%40gmail.com&currency_code=EUR)

Direct link: [https://www.paypal.com/donate/?business=aprin.farbod%40gmail.com&currency_code=EUR](https://www.paypal.com/donate/?business=aprin.farbod%40gmail.com&currency_code=EUR)

## Protocol notes

D200 framing follows the MIT Companion/strmdck work. AU05 framing follows the MIT vibekey-driver and ulanzi-au05-keys notes.

## License

MIT. Copyright (c) 2026 Farbod Aprin.
