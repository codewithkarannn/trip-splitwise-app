# Trip Splitwise — Automated Screen-Recording Demo

A standalone Python + Playwright script that walks through every major feature of **Trip Splitwise** in a real browser window with smooth cursor movement, click ripples, and on-screen step captions. Just press **Record** in your screen recorder when prompted and get a clean, upload-ready demo video.

## One-Time Setup

```bash
cd demo
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
playwright install chromium
```

## Run the Demo

### 1. Standard Desktop Demo (`1280×720`, live site)
```bash
demo/.venv/bin/python demo/record_demo.py
```
A Chromium window opens with a **5-second countdown** so you can hit Record in QuickTime (`Cmd+Shift+5`), OBS, or Loom. Guest Login and the **Goa Weekend (Demo)** sandbox trip run completely automatically.

> **Tip:** If you ever want to record with your own Google account instead of Guest Login, run:
> ```bash
> demo/.venv/bin/python demo/record_demo.py --manual-login --profile-dir demo/.chrome-profile --wait-enter
> ```
> Future runs with `--profile-dir demo/.chrome-profile` skip login automatically.

### 2. Manual Start (Wait for `Enter` Key)
Best when you want time to position your recording window before starting:
```bash
demo/.venv/bin/python demo/record_demo.py --wait-enter
```

### 3. Mobile-First Demo (`390×844` Portrait)
Great for Reels, Shorts, or showing the mobile sticky app bar, bottom sheets, and floating `+ Add Expense` button:
```bash
demo/.venv/bin/python demo/record_demo.py --mode mobile
```

### 4. Auto-Save Video Directly (`.webm`)
If you prefer Playwright to record the browser tab directly without a separate screen recorder:
```bash
demo/.venv/bin/python demo/record_demo.py --record demo/out --countdown 1
```

## Useful Flags

| Flag | Default | Description |
|------|---------|-------------|
| `--url` | `https://splitwise.karanvishwakarma.in` | Target app URL (pass `http://localhost:4200` for local dev) |
| `--mode` | `desktop` | `desktop` (`1280×720`) or `mobile` (`390×844`) |
| `--pace` | `1.0` | Timing multiplier (`0.7` faster, `1.5` slower / deeper dive) |
| `--countdown` | `5` | Countdown seconds before actions start |
| `--wait-enter` | off | Pause until you press `Enter` in terminal |
| `--guest-name` | `Rohan Verma` | Display name used for the Guest login |
| `--manual-login` | off | Pause at `/login` to sign in with Google before countdown/demo starts |
| `--profile-dir DIR` | off | Persistent Chromium profile dir so you stay signed in across runs |
| `--caption-style` | `auto` | `intro` (auto-fading step card, default on mobile so nothing is covered), `pill` (persistent bar, default on desktop), or `none` |
| `--no-captions` | off | Hide all step captions (alias for `--caption-style none`) |
| `--no-cursor` | off | Hide the synthetic animated cursor and click ripple |
| `--mark-paid` | off | Click **"I've Paid — Mark as Done"** in the UPI QR modal |
| `--headless` | off | Run headless (useful with `--record` or smoke testing) |
| `--record DIR` | off | Save a Playwright `.webm` recording into `DIR` |

## Recording Tips
- On macOS, press **`Cmd + Shift + 5`** → **Record Selected Window** and select the Chromium window.
- Enable **Do Not Disturb** before recording to avoid notification banners.
- Use `--pace 1.2` if you plan to add a voiceover later.
- Guest sessions and the **Goa Weekend (Demo)** trip are isolated in Firebase Anonymous Auth — your real account data is never touched.
