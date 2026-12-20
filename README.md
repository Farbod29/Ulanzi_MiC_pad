# ulanzi-desk

درایور مک برای **Ulanzi D200** و **Ulanzi AU05 Vibe Key**. Ulanzi Studio لازم نیست.

## سخت‌افزار

| دستگاه | نقش | USB |
| --- | --- | --- |
| D200 | ۱۳ کلید LCD + پنجره عریض | `2207:0019` |
| AU05 | میکروفون + ۳ کلید + ولوم | دانگل `FFF1:00DD` |

کلید میکروفون AU05 اپ انتخاب‌شده روی D200 را جلو می‌آورد و شورتکات دیکته همان اپ را می‌زند. میوت جدا روی کلید `LIVE` است.

## اجرا روی مک

```bash
# Ulanzi Studio را کامل ببند
cd ~/Desktop/code/ulanzi-desk
yarn
yarn devices
yarn start
```

دو کامند استارتاپ:

```bash
~/Desktop/code/ulanzi-desk/scripts/start-desk.sh
~/Desktop/code/ulanzi-desk/scripts/ready-mic.sh
```

اولین بار macOS برای Input Monitoring و Accessibility اجازه می‌خواهد. کانفیگ اینجاست:

`~/.ulanzi-desk.json`

نام `app` باید همان اسم اپ در `/Applications` باشد، مثلا `Cursor` یا `Google Chrome`.

## کنترل‌ها

D200:

- کلیدهای هدف: اپ را باز می‌کند و همان را هدف میکروفون می‌گذارد
- `LIVE` / `MUTED`: میوت
- `FOCUS`: همان هدف را جلو می‌آورد
- `NEXT`: هدف بعدی
- پنجره عریض: وضعیت میوت + اسم هدف

AU05:

- میکروفون: اپ هدف را باز می‌کند و دیکته را روشن/خاموش می‌کند
- Cursor: `Cmd+Shift+Space`
- Antigravity: `Ctrl+M`
- ChatGPT: `Ctrl+Shift+D`

شورتکات‌ها در `~/.ulanzi-desk.json` قابل تغییرند.

- تیک: فوکوس هدف + Enter
- ضربدر: Escape
- ولوم: چپ/راست هدف را عوض می‌کند، فشار = فوکوس

## تست بدون سخت‌افزار

```bash
yarn test
```

پروتکل D200 از کارهای MIT مربوط به Companion/strmdck آمده. پروتکل AU05 از مستندات MIT پروژه‌های vibed / vibekey-driver / ulanzi-au05-keys.
