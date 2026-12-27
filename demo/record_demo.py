
#!/usr/bin/env python3
"""Automated, human-paced screen-recording walkthrough for Trip Splitwise.

Opens the live Trip Splitwise app in Chromium, injects clean on-screen step
captions and a smooth animated cursor with click ripples, and walks through
every major feature using Guest Login + the built-in Goa Weekend (Demo) trip.

Usage:
    demo/.venv/bin/python demo/record_demo.py
    demo/.venv/bin/python demo/record_demo.py --wait-enter
    demo/.venv/bin/python demo/record_demo.py --mode mobile
    demo/.venv/bin/python demo/record_demo.py --record demo/out --countdown 1
"""

from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path
from typing import Optional

from playwright.sync_api import (
    Error as PlaywrightError,
    Locator,
    Page,
    TimeoutError as PlaywrightTimeoutError,
    sync_playwright,
)

DEFAULT_URL = "https://splitwise.karanvishwakarma.in"
TOTAL_STEPS = 14

OVERLAY_INIT_SCRIPT = r"""
(() => {
  if (window.__tsDemoInstalled) return;
  window.__tsDemoInstalled = true;

  const ensureRoot = () => {
    if (!document.body) return null;
    let style = document.getElementById('ts-demo-style');
    if (!style) {
      style = document.createElement('style');
      style.id = 'ts-demo-style';
      style.textContent = `
        #ts-demo-caption {
          position: fixed;
          left: 50%;
          transform: translateX(-50%);
          z-index: 2147483645;
          pointer-events: none;
          display: flex;
          align-items: center;
          gap: 12px;
          max-width: min(92vw, 680px);
          padding: 10px 18px;
          border-radius: 9999px;
          background: rgba(15, 23, 42, 0.88);
          color: #f8fafc;
          box-shadow: 0 12px 32px rgba(0, 0, 0, 0.28), 0 0 0 1px rgba(255, 255, 255, 0.12);
          backdrop-filter: blur(10px);
          -webkit-backdrop-filter: blur(10px);
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          transition: opacity 280ms ease, transform 280ms ease;
          opacity: 0;
        }
        #ts-demo-caption.visible {
          opacity: 1;
        }
        #ts-demo-caption.pos-bottom {
          bottom: 22px;
        }
        #ts-demo-caption.pos-top {
          top: 12px;
          border-radius: 16px;
          padding: 8px 14px;
          gap: 9px;
          max-width: 94vw;
        }
        #ts-demo-caption .ts-badge {
          flex-shrink: 0;
          padding: 3px 9px;
          border-radius: 9999px;
          background: linear-gradient(135deg, #6366f1, #8b5cf6);
          color: #fff;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.04em;
        }
        #ts-demo-caption .ts-text {
          display: flex;
          flex-direction: column;
          min-width: 0;
        }
        #ts-demo-caption .ts-title {
          font-size: 13.5px;
          font-weight: 600;
          line-height: 1.25;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        #ts-demo-caption .ts-sub {
          font-size: 11.5px;
          color: rgba(248, 250, 252, 0.78);
          line-height: 1.25;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        #ts-demo-caption.pos-top .ts-title {
          font-size: 12px;
        }
        #ts-demo-caption.pos-top .ts-sub {
          font-size: 10.5px;
          white-space: normal;
        }

        #ts-demo-cursor {
          position: fixed;
          top: 0;
          left: 0;
          width: 24px;
          height: 24px;
          z-index: 2147483647;
          pointer-events: none;
          transform: translate(-100px, -100px);
          transition: transform 360ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease;
          opacity: 0;
          filter: drop-shadow(0 3px 6px rgba(0, 0, 0, 0.35));
        }
        #ts-demo-cursor.visible {
          opacity: 1;
        }
        .ts-demo-ripple {
          position: fixed;
          width: 36px;
          height: 36px;
          border-radius: 9999px;
          border: 2.5px solid #6366f1;
          background: rgba(99, 102, 241, 0.18);
          pointer-events: none;
          z-index: 2147483646;
          transform: translate(-50%, -50%) scale(0.3);
          animation: ts-ripple 520ms ease-out forwards;
        }
        @keyframes ts-ripple {
          0% { transform: translate(-50%, -50%) scale(0.3); opacity: 1; }
          100% { transform: translate(-50%, -50%) scale(1.65); opacity: 0; }
        }
        .ts-demo-spotlight {
          outline: 3px solid rgba(99, 102, 241, 0.85) !important;
          outline-offset: 3px !important;
          transition: outline-color 200ms ease !important;
        }
        #ts-demo-caption.modal-hidden {
          opacity: 0 !important;
        }
        #ts-demo-card {
          position: fixed;
          inset: 0;
          z-index: 2147483646;
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(15, 23, 42, 0.58);
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
          pointer-events: none;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          opacity: 0;
          visibility: hidden;
          transition: opacity 240ms ease, visibility 240ms ease;
        }
        #ts-demo-card.visible {
          opacity: 1;
          visibility: visible;
        }
        #ts-demo-card.compact {
          background: rgba(15, 23, 42, 0.30);
          backdrop-filter: blur(4px);
          -webkit-backdrop-filter: blur(4px);
        }
        #ts-demo-card .ts-card-box {
          text-align: center;
          padding: 28px 36px;
          max-width: min(88vw, 440px);
          border-radius: 24px;
          background: rgba(15, 23, 42, 0.92);
          color: #f8fafc;
          box-shadow: 0 24px 60px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(255, 255, 255, 0.14);
          transform: translateY(8px) scale(0.98);
          transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
        }
        #ts-demo-card.visible .ts-card-box {
          transform: translateY(0) scale(1);
        }
        #ts-demo-card.compact .ts-card-box {
          padding: 20px 24px;
          max-width: min(86vw, 340px);
          border-radius: 20px;
        }
        #ts-demo-card.compact .ts-card-title {
          font-size: 20px;
          margin-bottom: 6px;
        }
        #ts-demo-card.compact .ts-card-sub {
          font-size: 12.5px;
        }
        #ts-demo-card .ts-card-kicker {
          display: inline-block;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: #a5b4fc;
          margin-bottom: 10px;
        }
        #ts-demo-card .ts-card-title {
          font-size: 28px;
          font-weight: 800;
          line-height: 1.15;
          margin-bottom: 8px;
        }
        #ts-demo-card .ts-card-sub {
          font-size: 14px;
          color: rgba(248, 250, 252, 0.78);
          line-height: 1.45;
        }
        #ts-demo-card .ts-card-number {
          font-size: 56px;
          font-weight: 800;
          line-height: 1;
          margin: 12px 0;
          background: linear-gradient(135deg, #818cf8, #c084fc);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
        }
      `;
      document.head.appendChild(style);
    }

    let caption = document.getElementById('ts-demo-caption');
    if (!caption) {
      caption = document.createElement('div');
      caption.id = 'ts-demo-caption';
      caption.innerHTML = '<span class="ts-badge"></span><div class="ts-text"><span class="ts-title"></span><span class="ts-sub"></span></div>';
      document.body.appendChild(caption);
    }

    let cursor = document.getElementById('ts-demo-cursor');
    if (!cursor) {
      cursor = document.createElement('div');
      cursor.id = 'ts-demo-cursor';
      cursor.innerHTML = `
        <svg viewBox="0 0 24 24" width="24" height="24" fill="none">
          <path d="M4 3L11.2 21L13.8 13.8L21 11.2L4 3Z"
                fill="#111827" stroke="#ffffff" stroke-width="1.8" stroke-linejoin="round"/>
        </svg>`;
      document.body.appendChild(cursor);
    }

    let card = document.getElementById('ts-demo-card');
    if (!card) {
      card = document.createElement('div');
      card.id = 'ts-demo-card';
      card.innerHTML = '<div class="ts-card-box"></div>';
      document.body.appendChild(card);
    }

    if (!window.__tsDemoModalObserver) {
      const syncModalHidden = () => {
        const cap = document.getElementById('ts-demo-caption');
        if (!cap) return;
        const hasOpenModal = !!document.querySelector('dialog.modal-open, dialog[open]');
        cap.classList.toggle('modal-hidden', hasOpenModal && cap.classList.contains('pos-top'));
      };
      window.__tsDemoModalObserver = new MutationObserver(syncModalHidden);
      window.__tsDemoModalObserver.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class', 'open'],
      });
    }

    return { caption, cursor, card };
  };

  window.__tsDemo = {
    setCaption(badge, title, subtitle, position = 'bottom') {
      const els = ensureRoot();
      if (!els) return;
      const { caption } = els;
      caption.classList.remove('pos-top', 'pos-bottom');
      caption.classList.add(position === 'top' ? 'pos-top' : 'pos-bottom');
      caption.querySelector('.ts-badge').textContent = badge;
      caption.querySelector('.ts-title').textContent = title;
      const subEl = caption.querySelector('.ts-sub');
      subEl.textContent = subtitle || '';
      subEl.style.display = subtitle ? 'block' : 'none';
      caption.classList.add('visible');
    },
    hideCaption() {
      const caption = document.getElementById('ts-demo-caption');
      if (caption) caption.classList.remove('visible');
    },
    moveCursor(x, y) {
      const els = ensureRoot();
      if (!els) return;
      const { cursor } = els;
      cursor.style.transform = `translate(${x}px, ${y}px)`;
      cursor.classList.add('visible');
    },
    ripple(x, y) {
      if (!document.body) return;
      const r = document.createElement('div');
      r.className = 'ts-demo-ripple';
      r.style.left = `${x}px`;
      r.style.top = `${y}px`;
      document.body.appendChild(r);
      setTimeout(() => r.remove(), 560);
    },
    showCard(kicker, title, subtitle, number = '', compact = false) {
      const els = ensureRoot();
      if (!els) return;
      const { card } = els;
      card.classList.toggle('compact', !!compact);
      const box = card.querySelector('.ts-card-box');
      box.innerHTML = `
        <div class="ts-card-kicker"></div>
        <div class="ts-card-title"></div>
        ${number ? '<div class="ts-card-number"></div>' : ''}
        <div class="ts-card-sub"></div>`;
      box.querySelector('.ts-card-kicker').textContent = kicker;
      box.querySelector('.ts-card-title').textContent = title;
      if (number) box.querySelector('.ts-card-number').textContent = number;
      box.querySelector('.ts-card-sub').textContent = subtitle;
      card.classList.add('visible');
    },
    hideCard() {
      const card = document.getElementById('ts-demo-card');
      if (card) card.classList.remove('visible');
    },
  };
})();
"""


class DemoRunner:
    """Orchestrates paced browser interactions and visual overlays."""

    def __init__(self, page: Page, args: argparse.Namespace) -> None:
        self.page = page
        self.args = args
        self.is_mobile = args.mode == "mobile"
        self.pace = max(0.15, float(args.pace))
        self.caption_pos = "top" if self.is_mobile else "bottom"
        if args.no_captions or args.caption_style == "none":
            self.caption_style = "none"
        elif args.caption_style == "auto":
            self.caption_style = "intro" if self.is_mobile else "pill"
        else:
            self.caption_style = args.caption_style
        self._last_caption: Optional[tuple[str, str, str]] = None

    def sleep(self, seconds: float) -> None:
        time.sleep(seconds * self.pace)

    def raw_sleep(self, seconds: float) -> None:
        time.sleep(seconds)

    def log(self, msg: str) -> None:
        print(f"[demo] {msg}", flush=True)

    def set_step(self, step: int, title: str, subtitle: str) -> None:
        badge = f"{step:02d} / {TOTAL_STEPS:02d}"
        self.log(f"Step {badge} — {title}: {subtitle}")
        self._last_caption = (badge, title, subtitle)
        if self.caption_style == "none":
            return
        if self.caption_style == "intro":
            self.hide_caption()
            self.show_card(f"STEP {badge}", title, subtitle, compact=True)
            self.sleep(1.7)
            self.hide_card()
            self.sleep(0.28)
            return
        self._safe_eval(
            "([b, t, s, p]) => window.__tsDemo && window.__tsDemo.setCaption(b, t, s, p)",
            [badge, title, subtitle, self.caption_pos],
        )

    def hide_caption(self) -> None:
        self._safe_eval("() => window.__tsDemo && window.__tsDemo.hideCaption()")

    def show_card(
        self,
        kicker: str,
        title: str,
        subtitle: str,
        number: str = "",
        compact: bool = False,
    ) -> None:
        self._safe_eval(
            "([k, t, s, n, c]) => window.__tsDemo && window.__tsDemo.showCard(k, t, s, n, c)",
            [kicker, title, subtitle, number, compact],
        )

    def hide_card(self) -> None:
        self._safe_eval("() => window.__tsDemo && window.__tsDemo.hideCard()")

    def _safe_eval(self, script: str, arg: object = None) -> None:
        try:
            if arg is None:
                self.page.evaluate(script)
            else:
                self.page.evaluate(script, arg)
        except PlaywrightError:
            pass

    def _ensure_visible(self, locator: Locator, timeout: float = 10000) -> Locator:
        """Return the first currently visible match for a locator."""
        deadline = time.time() + (timeout / 1000.0)
        while time.time() < deadline:
            count = locator.count()
            for idx in range(count):
                candidate = locator.nth(idx)
                try:
                    if candidate.is_visible():
                        return candidate
                except PlaywrightError:
                    continue
            time.sleep(0.12)
        raise PlaywrightTimeoutError(f"No visible element found for locator: {locator}")

    def _move_cursor_to(self, el: Locator) -> Optional[tuple[float, float]]:
        if self.args.no_cursor:
            return None
        try:
            box = el.bounding_box()
            if not box:
                return None
            x = box["x"] + box["width"] / 2.0
            y = box["y"] + box["height"] / 2.0
            self._safe_eval("([x, y]) => window.__tsDemo && window.__tsDemo.moveCursor(x, y)", [x, y])
            self.sleep(0.38)
            return (x, y)
        except PlaywrightError:
            return None

    def spotlight(self, locator: Locator, duration: float = 1.0, timeout: float = 6000) -> None:
        el = self._ensure_visible(locator, timeout=timeout)
        try:
            el.evaluate(
                "el => el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' })"
            )
            self.sleep(0.35)
            self._move_cursor_to(el)
            el.evaluate("el => el.classList.add('ts-demo-spotlight')")
            self.sleep(duration)
            el.evaluate("el => el.classList.remove('ts-demo-spotlight')")
        except PlaywrightError:
            pass

    def click(
        self,
        locator: Locator,
        pause: float = 0.9,
        timeout: float = 12000,
        scroll: bool = True,
    ) -> Locator:
        el = self._ensure_visible(locator, timeout=timeout)
        if scroll:
            try:
                el.evaluate(
                    "el => el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' })"
                )
                self.sleep(0.25)
            except PlaywrightError:
                pass
        coords = self._move_cursor_to(el)
        if coords and not self.args.no_cursor:
            self._safe_eval(
                "([x, y]) => window.__tsDemo && window.__tsDemo.ripple(x, y)",
                [coords[0], coords[1]],
            )
        el.click(timeout=timeout)
        self.sleep(pause)
        return el

    def fill(
        self,
        locator: Locator,
        text: str,
        delay_ms: int = 55,
        pause: float = 0.6,
        timeout: float = 12000,
    ) -> Locator:
        el = self.click(locator, pause=0.2, timeout=timeout)
        el.fill("")
        scaled_delay = max(12, int(delay_ms * min(self.pace, 1.5)))
        el.type(text, delay=scaled_delay)
        self.sleep(pause)
        return el

    def smooth_scroll_to(self, y: int, pause: float = 0.8) -> None:
        self._safe_eval(f"() => window.scrollTo({{ top: {y}, behavior: 'smooth' }})")
        self.sleep(pause)

    def smooth_scroll_element(self, locator: Locator, delta_y: int, pause: float = 0.8) -> None:
        try:
            el = self._ensure_visible(locator, timeout=4000)
            el.evaluate(
                f"el => el.scrollBy({{ top: {delta_y}, behavior: 'smooth' }})"
            )
            self.sleep(pause)
        except PlaywrightError:
            pass

    def close_open_modal_x(self, pause: float = 0.7) -> None:
        close_btn = self.page.locator("dialog.modal-open button.btn-circle").first
        self.click(close_btn, pause=pause)

    def wait_for_text_gone(self, text: str, timeout: float = 20000) -> None:
        try:
            self.page.get_by_text(text).first.wait_for(state="hidden", timeout=timeout)
        except PlaywrightError:
            pass

    def run_optional(self, label: str, fn) -> None:
        try:
            fn()
        except Exception as exc:  # noqa: BLE001
            self.log(f"Skipping optional scene '{label}': {exc}")

    # ── SCENES ──────────────────────────────────────────────────────────────

    def scene_preroll(self) -> None:
        if self.args.wait_enter:
            self.show_card(
                "Trip Splitwise Demo",
                "Ready to Record",
                "Start your screen recorder, then press Enter in the terminal.",
            )
            try:
                input("\n>>> Start your screen recorder, then press Enter to begin the demo... ")
            except EOFError:
                pass
            self.hide_card()
            self.raw_sleep(0.4)
            return

        countdown = max(0, int(self.args.countdown))
        if countdown == 0:
            return

        for remaining in range(countdown, 0, -1):
            self.show_card(
                "Trip Splitwise Demo",
                "Hit Record Now",
                "Automated walkthrough starts automatically...",
                number=str(remaining),
            )
            self.raw_sleep(1.0)
        self.hide_card()
        self.raw_sleep(0.3)

    def scene_login(self) -> None:
        # Already signed in (e.g. via --profile-dir)
        if "/dashboard" in self.page.url:
            self.log("Already signed in on /dashboard — skipping login scene.")
            self.wait_for_text_gone("Fetching your adventures...", timeout=20000)
            self.page.get_by_role("heading", name="My Trips").wait_for(
                state="attached", timeout=15000
            )
            return

        if self.args.manual_login:
            self.show_card(
                "Sign In Required",
                "Log In with Google",
                "Complete sign-in in this window — the demo starts automatically once you land on My Trips.",
            )
            self.log("Waiting for manual sign-in to reach /dashboard...")
            self.page.wait_for_url("**/dashboard**", timeout=180000)
            self.hide_card()
            self.wait_for_text_gone("Fetching your adventures...", timeout=20000)
            self.sleep(1.0)
            return

        self.set_step(
            1,
            "Instant Guest Login",
            "No signup required — jump straight in and link Google anytime",
        )
        self.sleep(1.0)
        self.click(self.page.get_by_role("button", name="Continue as Guest"), pause=0.7)
        self.fill(self.page.locator("#guest-name-input"), self.args.guest_name, pause=0.6)
        self.click(self.page.get_by_role("button", name="Start as Guest"), pause=0.5)

        # Wait for either /dashboard redirect or a Firebase auth error alert
        deadline = time.time() + 25.0
        while time.time() < deadline:
            if "/dashboard" in self.page.url:
                break
            alert = self.page.locator('[role="alert"]')
            if alert.count() > 0 and alert.first.is_visible():
                msg = (alert.first.inner_text() or "").strip()
                if not self.args.headless and "guest login" in msg.lower():
                    self.log(f"Guest login unavailable: {msg}")
                    self.log(
                        "Falling back to manual Google sign-in — sign in now to continue."
                    )
                    self.show_card(
                        "Guest Login Disabled",
                        "Sign In with Google",
                        "Enable Anonymous Auth in Firebase Console for auto-guest login, or sign in now to start the demo.",
                    )
                    self.page.wait_for_url("**/dashboard**", timeout=180000)
                    self.hide_card()
                    break
                raise RuntimeError(
                    f"Guest login failed on {self.args.url}: {msg}\n"
                    "Fix: Enable Anonymous sign-in in Firebase Console, OR re-run with "
                    "--manual-login (and optionally --profile-dir demo/.chrome-profile)."
                )
            time.sleep(0.2)
        else:
            raise PlaywrightTimeoutError(
                f"Timed out waiting for /dashboard after Guest login (current URL: {self.page.url})"
            )

        self.wait_for_text_gone("Fetching your adventures...", timeout=20000)
        self.page.get_by_role("heading", name="My Trips").wait_for(state="attached", timeout=15000)
        self.sleep(1.2)

    def scene_theme_switcher(self) -> None:
        self.set_step(
            2,
            "30+ Live Themes",
            "Switch DaisyUI themes on the fly — your choice is saved",
        )
        theme_summary = self.page.locator('summary[title="Theme"]')
        self.click(theme_summary, pause=0.7, scroll=False)
        for theme in ("cupcake", "dracula", "light"):
            label = self.page.locator(f'label[data-theme="{theme}"]')
            self.click(label, pause=0.9)
        # Click outside dropdown to close the <details> element cleanly
        if self.is_mobile:
            self._safe_eval(
                "() => document.querySelectorAll('details.dropdown').forEach(el => el.removeAttribute('open'))"
            )
        else:
            self.click(self.page.get_by_role("heading", name="My Trips"), pause=0.6, scroll=False)
        self.sleep(0.4)

    def scene_add_upi(self) -> None:
        self.set_step(
            3,
            "Save Your UPI ID",
            "So friends can pay you directly via UPI apps or QR code",
        )
        add_btn = self.page.get_by_role("button", name="Add UPI")
        my_btn = self.page.get_by_role("button", name="My UPI")
        if add_btn.count() > 0:
            self.click(add_btn, pause=0.8)
            upi_scope = self.page.locator("dialog.modal-open app-upi-id-settings")
            self.click(upi_scope.get_by_role("button", name="Add", exact=True), pause=0.5)
            self.fill(
                upi_scope.locator('input[placeholder="yourname@okaxis"]'),
                "rohan.demo@okaxis",
                delay_ms=45,
                pause=0.6,
            )
            self.click(upi_scope.get_by_role("button", name="Save"), pause=1.0)
            # Dashboard auto-closes the UPI modal after saving; close only if still open
            if self.page.locator("dialog.modal-open").count() > 0:
                self.close_open_modal_x(pause=0.7)
            else:
                self.sleep(0.5)
        elif my_btn.count() > 0:
            self.click(my_btn, pause=1.2)
            self.close_open_modal_x(pause=0.8)

    def scene_profile_avatar(self) -> None:
        self.set_step(
            4,
            "Profile & Travel Avatars",
            "Customize your avatar and track cross-trip balances",
        )
        profile_btn = self.page.locator("button.btn-circle.ring-1")
        self.click(profile_btn, pause=1.0, scroll=False)
        self.page.wait_for_url("**/profile**", timeout=15000)
        self.wait_for_text_gone("Calculating your trips & balances...", timeout=15000)
        self.sleep(0.9)

        self.click(self.page.get_by_role("button", name="Change Avatar"), pause=0.7)
        avatar_modal = self.page.locator("dialog.modal-open")
        self.click(avatar_modal.get_by_role("button", name="Mountain"), pause=0.8)
        self.click(avatar_modal.get_by_role("button", name="Save Avatar"), pause=1.0)
        self.sleep(0.6)

        self.smooth_scroll_to(360, pause=1.0)
        self.smooth_scroll_to(0, pause=0.6)
        self.click(self.page.get_by_role("button", name="Back to Trips"), pause=0.9)
        self.page.wait_for_url("**/dashboard**", timeout=15000)
        self.wait_for_text_gone("Fetching your adventures...", timeout=15000)
        self.sleep(0.8)

    def scene_create_trip_and_invite(self) -> None:
        self.set_step(
            5,
            "Create a Trip & Invite Friends",
            "Generate a 6-character share code with customizable invite messages",
        )
        self.click(self.page.get_by_role("button", name="Add Trip"), pause=0.7)
        modal = self.page.locator("#create_trip_modal")
        self.fill(modal.locator('input[placeholder="Enter Trip Name"]'), "Manali Road Trip", pause=0.6)
        self.click(modal.get_by_role("button", name="Create", exact=True), pause=1.4)

        trip_card = self.page.locator(".card", has_text="Manali Road Trip").first
        trip_card.wait_for(state="visible", timeout=12000)
        self.spotlight(trip_card, duration=0.8)

        self.click(trip_card.get_by_role("button", name="Invite"), pause=0.9)
        invite_modal = self.page.locator("app-trip-invite-modal dialog.modal-open")
        for preset in ("Short", "Action", "Friendly"):
            self.click(invite_modal.get_by_role("button", name=preset, exact=True), pause=0.75)
        self.smooth_scroll_element(invite_modal.locator(".modal-box"), 180, pause=0.7)
        self.click(invite_modal.locator("button.btn-circle").first, pause=0.7)

    def scene_open_demo_trip(self) -> None:
        self.set_step(
            6,
            "One-Click Goa Weekend Demo",
            "Preloaded with 4 members, custom splits, budget, itinerary & notes",
        )
        sample_btn = self.page.get_by_role("button", name="Sample Trip")
        if sample_btn.count() > 0:
            self.click(sample_btn, pause=1.0)
        else:
            demo_card = self.page.locator(".card", has_text="Goa Weekend (Demo)").first
            self.click(demo_card.get_by_role("button", name="Open Trip"), pause=1.0)
        self.page.wait_for_url("**/trip**", timeout=25000)
        self.page.get_by_role("heading", name="Goa Weekend (Demo)").wait_for(
            state="visible", timeout=25000
        )
        # Wait for seeded demo expenses & budget meter to stream from Firestore
        self.page.locator("app-trip-budget-meter").get_by_text("Trip Budget").wait_for(
            state="visible", timeout=20000
        )
        self.page.get_by_text("Seafood Dinner at Curlies").first.wait_for(
            state="visible", timeout=20000
        )
        self.sleep(1.3)

    def scene_budget_and_categories(self) -> None:
        self.set_step(
            7,
            "Budget Meter & Category Spend",
            "Track shared & per-person limits, then tap a category chip to filter",
        )
        self.spotlight(self.page.locator("app-trip-budget-meter"), duration=1.4)

        food_chip = self.page.locator("button", has_text="Food").filter(has_text="₹")
        if food_chip.count() > 0:
            self.click(food_chip, pause=1.2)
            self.smooth_scroll_to(420, pause=1.0)
            # Click again to clear category filter
            self.click(food_chip, pause=0.7)
            self.smooth_scroll_to(0, pause=0.5)

    def scene_expenses_and_filters(self) -> None:
        self.set_step(
            8,
            "Expense Views, Splits & Filters",
            "Toggle Mine / All expenses, inspect split shares, and search instantly",
        )
        all_tab_name = "All" if self.is_mobile else "All Expenses"
        self.click(self.page.get_by_role("button", name=all_tab_name), pause=1.0)

        villa_card = self.page.locator(".card", has_text="Beachfront Villa (2 nights)").first
        villa_card.wait_for(state="visible", timeout=10000)
        avatars = villa_card.locator('div[title="View split breakdown"]')
        self.click(avatars, pause=1.6)
        split_modal = self.page.locator("#transaction_members_modal")
        self.click(split_modal.get_by_role("button", name="Close"), pause=0.7)

        self.click(self.page.get_by_role("button", name="Filters"), pause=0.9)
        search_input = self.page.locator('input[placeholder="Search expenses..."]')
        self.fill(search_input, "Dinner", delay_ms=55, pause=1.1)
        search_input.fill("")
        self.sleep(0.5)
        self.click(self.page.get_by_role("button", name="Filters"), pause=0.6)

    def scene_add_custom_expense(self) -> None:
        self.set_step(
            9,
            "Add Expense with 4 Split Modes",
            "Switch between Equal, Exact ₹, Percent %, and Shares with live checks",
        )
        add_btn = self.page.get_by_role("button", name="Add Expense")
        self.click(add_btn, pause=0.8)

        modal = self.page.locator("#create_expense_modal")
        self.fill(modal.locator('input[placeholder="Expense title"]'), "Beach Cafe Coffee", pause=0.4)
        self.fill(modal.locator('input[placeholder="Amount (₹)"]'), "1200", pause=0.4)
        self.click(modal.get_by_role("button", name="Food", exact=True), pause=0.45)

        # Preview the custom split tabs to show live validation & calculations
        for label in ("Shares", "Percent %", "Equal"):
            self.click(modal.get_by_role("button", name=label, exact=True), pause=0.75)

        select_all_btn = modal.get_by_role("button", name="Select All", exact=True)
        if select_all_btn.count() > 0:
            self.click(select_all_btn, pause=0.6)

        self.smooth_scroll_element(modal.locator(".modal-box"), 240, pause=0.5)
        self.click(modal.get_by_role("button", name="Save", exact=True), pause=1.3)
        self.smooth_scroll_to(0, pause=0.6)

    def scene_settlements_math(self) -> None:
        self.set_step(
            10,
            "Exact Mutual Deduction Math",
            "Minimum-cash-flow simplification with step-by-step bill breakdowns",
        )
        self.smooth_scroll_to(0, pause=0.4)
        you_owe_card = self.page.locator("app-trip-settlements .stat").first
        self.click(you_owe_card, pause=1.0)

        settlement_modal = self.page.locator("app-trip-settlements dialog.modal-open")
        math_btn = settlement_modal.get_by_role("button", name="See exact math").first
        if math_btn.count() > 0:
            self.click(math_btn, pause=1.3)
            self.smooth_scroll_element(settlement_modal.locator(".modal-box"), 220, pause=1.4)

        canceled_btn = settlement_modal.get_by_role("button", name="Canceled-out balances")
        if canceled_btn.count() > 0:
            self.click(canceled_btn, pause=1.1)

        self.click(settlement_modal.get_by_role("button", name="Close"), pause=0.8)

    def scene_upi_qr(self) -> None:
        self.set_step(
            11,
            "Privacy-Safe UPI QR Payments",
            "Scan directly from desktop or launch GPay / PhonePe / Paytm on mobile",
        )
        all_tab_name = "All" if self.is_mobile else "All Expenses"
        self.click(self.page.get_by_role("button", name=all_tab_name), pause=0.6)

        villa_card = self.page.locator(".card", has_text="Beachfront Villa (2 nights)").first
        pay_btn = villa_card.get_by_role("button", name="Pay now")
        self.click(pay_btn, pause=1.5)

        upi_modal = self.page.locator("app-upi-payment dialog.modal-open")
        if self.is_mobile:
            show_qr = upi_modal.get_by_role("button", name="Show QR")
            if show_qr.count() > 0:
                self.click(show_qr, pause=1.5)
        else:
            # Let the generated client-side QR code linger clearly on screen
            self.sleep(1.5)

        if self.args.mark_paid:
            mark_btn = upi_modal.get_by_role("button", name="I've Paid — Mark as Done")
            self.click(mark_btn, pause=1.4)
        else:
            self.click(upi_modal.get_by_role("button", name="Cancel"), pause=0.8)

    def scene_activity_log(self) -> None:
        self.set_step(
            12,
            "Activity Log & Who Paid What",
            "Audit every bill & repayment — tap any member to filter the timeline",
        )
        log_tab_name = "Log" if self.is_mobile else "Activity Log"
        self.click(self.page.get_by_role("button", name=log_tab_name), pause=1.1)

        log_root = self.page.locator("app-trip-activity-log")
        self.spotlight(log_root.locator("text=Who Paid What").first, duration=1.0)

        # Click Aarav row to filter timeline
        aarav_row = log_root.locator("tbody tr, button", has_text="Aarav Sharma")
        if aarav_row.count() > 0:
            self.click(aarav_row, pause=1.1)
            self.smooth_scroll_to(560, pause=1.0)
            self.click(aarav_row, pause=0.6)

        payments_btn = log_root.get_by_role("button", name="Payments", exact=True)
        self.click(payments_btn, pause=1.0)
        self.click(log_root.get_by_role("button", name="All", exact=True), pause=0.7)
        self.smooth_scroll_to(0, pause=0.5)

    def scene_planner(self) -> None:
        self.set_step(
            13,
            "Trip Planner: Itinerary, Packing & Notes",
            "Keep schedules, shared checklists, and pinned trip info in one place",
        )
        plan_tab_name = "Plan" if self.is_mobile else "Planner"
        self.click(self.page.get_by_role("button", name=plan_tab_name), pause=1.0)

        # Itinerary
        self.smooth_scroll_to(480, pause=1.1)
        self.smooth_scroll_to(0, pause=0.5)

        # Packing Checklist — check off an unpacked item to animate progress bar
        self.click(self.page.get_by_role("button", name="Packing", exact=True), pause=0.9)
        unchecked = self.page.locator('app-trip-packing-list input[type="checkbox"]:not(:checked)')
        if unchecked.count() > 0:
            self.click(unchecked.first, pause=1.1)
        self.smooth_scroll_to(420, pause=0.8)
        self.smooth_scroll_to(0, pause=0.5)

        # Group Notes
        self.click(self.page.get_by_role("button", name="Notes", exact=True), pause=1.2)
        self.smooth_scroll_to(360, pause=1.0)
        self.smooth_scroll_to(0, pause=0.6)

    def scene_share_summary(self) -> None:
        self.set_step(
            14,
            "One-Tap WhatsApp Summary",
            "Share category totals, UPI IDs, and settlement balances in one message",
        )
        if self.is_mobile:
            share_btn = self.page.locator('button[title="Share summary on WhatsApp"]')
        else:
            share_btn = self.page.get_by_role("button", name="Share Summary")
        self.click(share_btn, pause=1.1)

        share_modal = self.page.locator("dialog.modal-open")
        checkbox = share_modal.locator('input[type="checkbox"]').first
        if checkbox.count() > 0:
            self.click(checkbox, pause=0.7)
            self.click(checkbox, pause=0.8)
        self.smooth_scroll_element(share_modal.locator("pre"), 220, pause=1.1)
        self.close_open_modal_x(pause=0.8)

    def scene_outro(self) -> None:
        self.hide_caption()
        self.show_card(
            "Thanks for Watching",
            "Trip Splitwise",
            "Split smarter, plan together, settle faster — splitwise.karanvishwakarma.in",
        )
        self.raw_sleep(3.8 if not self.args.headless else 0.5)
        self.hide_card()

    def run(self) -> None:
        self.log(f"Opening {self.args.url} ({self.args.mode} mode, pace={self.pace})...")
        self.page.goto(self.args.url, wait_until="domcontentloaded", timeout=30000)
        # Wait until either the Login screen or Dashboard finishes mounting
        deadline = time.time() + 25.0
        while time.time() < deadline:
            if "/dashboard" in self.page.url and self.page.get_by_role("heading", name="My Trips").count() > 0:
                break
            if self.page.get_by_role("button", name="Continue as Guest").count() > 0:
                break
            time.sleep(0.2)
        self.raw_sleep(0.5)

        if self.args.manual_login and "/dashboard" not in self.page.url:
            self.scene_login()
            self.scene_preroll()
        else:
            self.scene_preroll()
            self.scene_login()
        self.run_optional("theme switcher", self.scene_theme_switcher)
        self.run_optional("add UPI ID", self.scene_add_upi)
        self.run_optional("profile & avatar", self.scene_profile_avatar)
        self.run_optional("create trip & invite", self.scene_create_trip_and_invite)
        self.scene_open_demo_trip()
        self.run_optional("budget & categories", self.scene_budget_and_categories)
        self.run_optional("expenses & filters", self.scene_expenses_and_filters)
        self.run_optional("add custom expense", self.scene_add_custom_expense)
        self.run_optional("settlements exact math", self.scene_settlements_math)
        self.run_optional("UPI QR code", self.scene_upi_qr)
        self.run_optional("activity log", self.scene_activity_log)
        self.run_optional("trip planner", self.scene_planner)
        self.run_optional("WhatsApp share summary", self.scene_share_summary)
        self.scene_outro()
        self.log("Demo walkthrough completed!")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Automated screen-recording walkthrough for Trip Splitwise."
    )
    parser.add_argument(
        "--url",
        default=DEFAULT_URL,
        help=f"Target app URL (default: {DEFAULT_URL})",
    )
    parser.add_argument(
        "--mode",
        choices=("desktop", "mobile"),
        default="desktop",
        help="Viewport preset: desktop (1280x720) or mobile (390x844)",
    )
    parser.add_argument(
        "--pace",
        type=float,
        default=1.0,
        help="Speed multiplier for pauses (e.g. 0.7 faster, 1.4 slower)",
    )
    parser.add_argument(
        "--countdown",
        type=int,
        default=5,
        help="Seconds to count down before starting actions (default: 5)",
    )
    parser.add_argument(
        "--wait-enter",
        action="store_true",
        help="Wait until you press Enter in the terminal before starting",
    )
    parser.add_argument(
        "--guest-name",
        default="Rohan Verma",
        help="Display name for the guest demo session",
    )
    parser.add_argument(
        "--manual-login",
        action="store_true",
        help="Pause at /login so you can sign in with Google before the recording starts",
    )
    parser.add_argument(
        "--profile-dir",
        type=Path,
        default=None,
        help="Persistent Chromium profile directory to stay signed in between runs (e.g. demo/.chrome-profile)",
    )
    parser.add_argument(
        "--caption-style",
        choices=("auto", "intro", "pill", "none"),
        default="auto",
        help="Caption overlay style (default: auto -> 'intro' on mobile, 'pill' on desktop)",
    )
    parser.add_argument(
        "--no-captions",
        action="store_true",
        help="Hide all step captions (alias for --caption-style none)",
    )
    parser.add_argument(
        "--no-cursor",
        action="store_true",
        help="Hide the animated cursor and click ripple",
    )
    parser.add_argument(
        "--mark-paid",
        action="store_true",
        help="Click 'I've Paid — Mark as Done' during the UPI QR scene",
    )
    parser.add_argument(
        "--headless",
        action="store_true",
        help="Run Chromium headless (useful for automated checks or --record)",
    )
    parser.add_argument(
        "--record",
        type=Path,
        default=None,
        help="Optional directory to save Playwright's built-in .webm video recording",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()

    if args.mode == "mobile":
        viewport = {"width": 390, "height": 844}
        is_mobile = True
        has_touch = True
        user_agent = (
            "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) "
            "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 "
            "Mobile/15E148 Safari/604.1"
        )
    else:
        viewport = {"width": 1280, "height": 720}
        is_mobile = False
        has_touch = False
        user_agent = None

    context_kwargs = {
        "viewport": viewport,
        "is_mobile": is_mobile,
        "has_touch": has_touch,
        "device_scale_factor": 2 if not args.record else 1,
    }
    if user_agent:
        context_kwargs["user_agent"] = user_agent

    if args.record:
        args.record.mkdir(parents=True, exist_ok=True)
        context_kwargs["record_video_dir"] = str(args.record)
        context_kwargs["record_video_size"] = viewport

    video_path: Optional[Path] = None
    with sync_playwright() as p:
        launch_args = ["--disable-infobars"]
        if args.profile_dir:
            args.profile_dir.mkdir(parents=True, exist_ok=True)
            context = p.chromium.launch_persistent_context(
                user_data_dir=str(args.profile_dir),
                headless=args.headless,
                args=launch_args,
                **context_kwargs,
            )
            page = context.pages[0] if context.pages else context.new_page()
            browser = None
        else:
            browser = p.chromium.launch(headless=args.headless, args=launch_args)
            context = browser.new_context(**context_kwargs)
            page = context.new_page()
        page.add_init_script(OVERLAY_INIT_SCRIPT)

        try:
            DemoRunner(page, args).run()
        except KeyboardInterrupt:
            print("\n[demo] Interrupted by user.", file=sys.stderr)
            return 130
        finally:
            if args.record and page.video:
                video_path = Path(page.video.path())
            context.close()
            if browser is not None:
                browser.close()

    if video_path:
        print(f"[demo] Saved recording to: {video_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
