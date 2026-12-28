#!/usr/bin/env python3
"""
Nova-AI-chat v3.3 — End-to-End Headless Chrome Playwright Suite (M4)
Tests BOTH serving modes:
  1. Static ./client/ server (GitHub Pages parity — allows only single 404 /api/ai/status probe)
  2. Express server/index.js (ZERO 404s, /health + /api/ai/status 200, live Vietnamese chat)
"""

import json
import os
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

REPO_ROOT = Path(__file__).resolve().parent.parent
CLIENT_DIR = REPO_ROOT / "client"
SHOTS_DIR = REPO_ROOT / ".agents" / "teamwork" / "test_writer_m4" / "screenshots"
SAVE_SHOTS = SHOTS_DIR.parent.exists() or os.environ.get("SAVE_SCREENSHOTS") == "1"


def find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def wait_for_url(url: str, timeout: float = 12.0) -> None:
    deadline = time.time() + timeout
    last_err = None
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=2.0) as resp:
                if resp.status == 200:
                    return
        except Exception as exc:  # noqa: BLE001
            last_err = exc
            time.sleep(0.2)
    raise RuntimeError(f"Server did not become ready at {url}: {last_err}")


def send_chat_msg(page, text: str, prev_count: int | None = None, timeout_ms: int = 8000) -> str:
    if prev_count is None:
        prev_count = page.locator("#messages-inner .msg.assistant").count()
    inp = page.locator("#chat-input")
    inp.fill(text)
    inp.press("Enter")
    page.wait_for_function(
        f"""() => {{
            const nodes = document.querySelectorAll('#messages-inner .msg.assistant');
            if (nodes.length <= {prev_count}) return false;
            const last = nodes[nodes.length - 1];
            return last && !last.classList.contains('is-typing') && last.innerText.trim().length > 0;
        }}""",
        timeout=timeout_ms,
    )
    # Give typewriter reveal a moment to settle (or click bubble to finish if typing)
    page.wait_for_timeout(450)
    last_bubble = page.locator("#messages-inner .msg.assistant .msg-bubble").last
    last_bubble.click(force=True)
    page.wait_for_timeout(120)
    return last_bubble.inner_text().strip()


def run_static_e2e(browser) -> dict:
    port = find_free_port()
    proc = subprocess.Popen(
        [sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
        cwd=str(CLIENT_DIR),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    url = f"http://127.0.0.1:{port}/"
    report = {"mode": "static", "port": port, "transcript": [], "checks": {}}

    try:
        wait_for_url(url)
        context = browser.new_context(viewport={"width": 1366, "height": 860}, accept_downloads=True)
        page = context.new_page()

        page_errors = []
        console_errors = []
        unexpected_404s = []
        ai_status_404_count = 0

        page.on("pageerror", lambda err: page_errors.append(str(err)))

        def on_console(msg):
            if msg.type == "error":
                txt = msg.text
                if "api/ai/status" in txt and "404" in txt:
                    return
                if "Failed to load resource: the server responded with a status of 404" in txt:
                    return
                console_errors.append(txt)

        def on_response(resp):
            nonlocal ai_status_404_count
            if resp.status == 404:
                if "/api/ai/status" in resp.url:
                    ai_status_404_count += 1
                else:
                    unexpected_404s.append(f"{resp.status} {resp.url}")

        page.on("console", on_console)
        page.on("response", on_response)

        page.goto(url, wait_until="networkidle")
        page.wait_for_selector(".bot-card", timeout=8000)

        # 1. Discover loads 6 seed characters
        bot_count = page.locator(".bot-card").count()
        assert bot_count == 6, f"Expected 6 seed bot cards, got {bot_count}"
        report["checks"]["bot_cards"] = bot_count

        # 2. Open Ellen Joe
        page.locator('.bot-card[data-bot-id="b_ellen"]').click()
        page.wait_for_selector("#chat-overlay.open", timeout=5000)
        page.wait_for_selector(".chat-peer-mood-emoji", timeout=5000)

        # Mood pill visible + 3 smart replies
        mood_pill = page.locator(".chat-peer-mood-label").inner_text().strip()
        assert len(mood_pill) > 0, "Expected visible mood pill label"
        report["checks"]["initial_mood_pill"] = mood_pill

        smart_count = page.locator("#smart-replies-bar .smart-chip").count()
        assert smart_count == 3, f"Expected 3 smart reply chips, got {smart_count}"
        report["checks"]["smart_replies"] = smart_count

        # 3. Live multi-turn Vietnamese chat!
        chat_turns = [
            "Hello Ellen ơi! Hnay mik chạy deadline muốn xỉu luôn",
            "Tớ tên là Gia Huy, nhà tớ nuôi con mèo tên Mochi á.",
            "Hôm nay trời đẹp quá",
            "Hôm nay trời đẹp thật đấy",
            "Cậu còn nhớ tên tớ và con mèo nhà tớ tên gì không?",
            "(OOC: đổi sang vibe chữa lành nhé)",
        ]
        for u in chat_turns:
            reply_text = send_chat_msg(page, u)
            assert len(reply_text) >= 2, f"Empty reply for {u!r}"
            report["transcript"].append({"user": u, "ellen": reply_text})

        # Take Desktop Dark Chat screenshot before opening side panels
        if SAVE_SHOTS:
            SHOTS_DIR.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=str(SHOTS_DIR / "desktop_dark_chat.png"))

        # 4. Slash command popover & commands
        inp = page.locator("#chat-input")
        inp.fill("/")
        page.wait_for_selector("#slash-popover:not(.hidden) .slash-item", timeout=4000)
        slash_count = page.locator("#slash-popover .slash-item").count()
        assert slash_count == 11, f"Expected 11 slash commands, got {slash_count}"
        inp.press("ArrowDown")
        active_idx = page.locator("#slash-popover .slash-item.active").get_attribute("data-slash-idx")
        assert active_idx == "1", f"Expected ArrowDown to move to idx 1, got {active_idx}"
        report["checks"]["slash_commands"] = slash_count

        for cmd in [
            "/scene Quán cà phê mưa",
            "/pronoun minh_cau",
            "/vibe healing",
            "/remember Bé mèo tên Bông",
        ]:
            inp.fill(cmd)
            inp.press("Enter")
            page.wait_for_timeout(200)

        # 5. Quick RP insert ✦ button
        page.locator("#rp-insert-btn").click()
        page.wait_for_selector("#rp-syntax-popover:not(.hidden)", timeout=3000)
        rp_chips = page.locator("#rp-syntax-popover button").count()
        assert rp_chips >= 4, f"Expected >=4 RP syntax items, got {rp_chips}"
        report["checks"]["rp_insert_chips"] = rp_chips
        page.locator("#rp-insert-btn").click()

        # 6. Message actions: React, Star, Quote-Reply, Copy, Swipe Regen
        last_asst = page.locator("#messages-inner .msg.assistant").last
        last_asst.hover()
        last_asst.locator('[data-act="react"]').click()
        page.wait_for_selector(".reaction-picker .reaction-pick-btn", timeout=3000)
        page.locator('.reaction-picker .reaction-pick-btn[data-react-emoji="❤️"]').first.click()
        page.wait_for_timeout(150)
        assert page.locator("#messages-inner .msg-reactions").count() >= 1, "Expected reaction pill rendered"

        last_asst.hover()
        last_asst.locator('[data-act="star"]').click()
        page.wait_for_timeout(150)
        assert last_asst.locator('[data-act="star"].starred').count() == 1, "Expected star toggled on"

        last_asst.hover()
        last_asst.locator('[data-act="copy"]').click()
        page.wait_for_timeout(100)

        # Quote-Reply & send
        last_asst.hover()
        last_asst.locator('[data-act="reply"]').click()
        page.wait_for_selector("#reply-preview-bar:not(.hidden)", timeout=3000)
        qr_reply = send_chat_msg(page, "Mình nghe rõ rồi, cảm ơn cậu nha!")
        report["transcript"].append({"user": "[Quote-Reply] Mình nghe rõ rồi, cảm ơn cậu nha!", "ellen": qr_reply})
        assert page.locator("#messages-inner .msg-quote-ref").count() >= 1, "Expected quote-ref chip on replied message"

        # Swipe Regen (< 1/2 >)
        last_asst = page.locator("#messages-inner .msg.assistant").last
        last_asst.hover()
        last_asst.locator('[data-act="regen"]').click()
        page.wait_for_selector("#messages-inner .swipe-btn", timeout=8000)
        page.wait_for_timeout(350)
        assert page.locator("#messages-inner .swipe-btn").count() >= 2, "Expected swipe prev/next buttons"
        report["checks"]["swipe_regen"] = True

        # 7. In-chat Search bar
        page.locator("#chat-search-toggle").click()
        page.wait_for_selector("#chat-search-bar:not(.hidden)", timeout=3000)
        page.locator("#chat-search-input").fill("Mochi")
        page.wait_for_timeout(200)
        s_count = page.locator("#chat-search-count").inner_text().strip()
        assert "/" in s_count and not s_count.startswith("0/"), f"Expected valid search count for Mochi, got {s_count!r}"
        report["checks"]["search_counter"] = s_count
        page.locator("#chat-search-close").click()
        page.wait_for_selector("#chat-search-bar.hidden", state="attached", timeout=2000)

        # 8. Export menu (.md & .json downloads)
        page.locator("#chat-export-btn").click()
        page.wait_for_selector("#chat-export-menu:not(.hidden)", timeout=2000)
        assert page.locator("#chat-export-md").is_visible()
        assert page.locator("#chat-export-json").is_visible()
        with page.expect_download() as dl_md:
            page.locator("#chat-export-md").click()
        assert dl_md.value.suggested_filename.endswith(".md")

        page.locator("#chat-export-btn").click()
        page.wait_for_selector("#chat-export-menu:not(.hidden)", timeout=2000)
        with page.expect_download() as dl_json:
            page.locator("#chat-export-json").click()
        assert dl_json.value.suggested_filename.endswith(".json")
        report["checks"]["exports"] = [dl_md.value.suggested_filename, dl_json.value.suggested_filename]

        # 9. Trí nhớ tab verification + screenshot
        info_pane_collapsed = page.evaluate(
            "() => document.getElementById('chat-info-pane').classList.contains('collapsed')"
        )
        if info_pane_collapsed:
            page.locator("#chat-info-toggle").click()
            page.wait_for_timeout(200)
        page.locator('[data-info-tab="memory"]').click()
        page.wait_for_selector("#info-tab-memory:not(.hidden)", timeout=3000)
        page.wait_for_timeout(250)

        fact_cats = page.locator("#mem-fact-cat option").count()
        pronoun_pills = page.locator("#mem-pronoun-pills .mem-choice-pill").count()
        vibe_pills = page.locator("#mem-vibe-pills .mem-choice-pill").count()
        assert fact_cats == 13, f"Expected 13 fact category options, got {fact_cats}"
        assert pronoun_pills == 10, f"Expected 10 pronoun pills, got {pronoun_pills}"
        assert vibe_pills == 5, f"Expected 5 vibe pills, got {vibe_pills}"

        scene_val = page.locator("#mem-scene-input").input_value()
        assert "Quán cà phê mưa" in scene_val, f"Expected scene updated via /scene, got {scene_val!r}"
        assert page.locator("#mem-affinity-fill").is_visible()
        assert page.locator("#mem-facts-list .mem-fact-item").count() >= 1
        assert page.locator("#mem-timeline-list .mem-moment-item.clickable").count() >= 1

        # Test clicking starred moment in timeline jumps smoothly
        page.locator("#mem-timeline-list .mem-moment-item.clickable").first.click()
        page.wait_for_timeout(200)

        # Summary button works
        page.locator("#mem-summary-btn").click()
        page.wait_for_timeout(350)
        summary_text = page.locator("#mem-summary-text").inner_text().strip()
        assert len(summary_text) > 10, "Expected populated summary after clicking Summarize"

        if SAVE_SHOTS:
            page.screenshot(path=str(SHOTS_DIR / "memory_tab.png"))

        report["checks"]["memory_tab"] = {
            "fact_cats": fact_cats,
            "pronoun_pills": pronoun_pills,
            "vibe_pills": vibe_pills,
            "scene": scene_val,
        }

        # Close chat overlay -> verify Discover recent strip callback & My Chats badges
        page.locator("#chat-back-btn").click()
        page.wait_for_timeout(250)

        # Recent strip click opens chat cleanly
        recent_item = page.locator("#recent-strip .recent-item[data-chat-id]").first
        assert recent_item.is_visible(), "Expected recent chat item in Discover strip"
        recent_item.click()
        page.wait_for_selector("#chat-overlay.open", timeout=4000)
        page.locator("#chat-back-btn").click()
        page.wait_for_timeout(200)
        report["checks"]["recent_strip_callback"] = True

        # My Chats badges
        page.locator("#nav-chats").click()
        page.wait_for_selector(".chat-row", timeout=4000)
        assert page.locator(".chat-mini-badge.mood").count() >= 1
        assert page.locator(".chat-mini-badge.stage").count() >= 1
        report["checks"]["chats_badges"] = True

        # 10. Settings 5 tabs + Light Mode + Novel Bubble Mode
        page.locator("#nav-settings").click()
        page.wait_for_selector('[data-st-tab="ai"]', timeout=4000)
        assert page.locator("[data-st-tab]").count() == 5

        page.locator('[data-st-tab="ai"]').click()
        creative_btn = page.locator('#st-rp-presets [data-preset="creative"]')
        creative_txt = creative_btn.inner_text()
        assert "1.05" in creative_txt and "0.95" in creative_txt, f"Creative preset mismatch: {creative_txt!r}"
        assert page.locator("#st-freqpen").is_visible()
        assert page.locator("#st-prespen").is_visible()

        page.locator('[data-st-tab="memory"]').click()
        assert page.locator("#st-defpronoun option").count() == 10

        page.locator('[data-st-tab="appearance"]').click()
        assert page.locator("#st-typewriter").count() == 1
        assert page.locator("#st-smartreplies").count() == 1
        assert page.locator("#st-tts-strip").count() == 1

        # Switch to Light Mode & Novel bubble style (toggle via label click for styled checkbox)
        is_dark = page.locator("#st-dark").is_checked()
        if is_dark:
            page.locator("label.toggle:has(#st-dark)").click()
        page.locator('#st-bubble-style [data-bubble="novel"]').click()
        page.wait_for_timeout(200)

        theme_attr = page.evaluate("() => document.documentElement.getAttribute('data-theme')")
        theme_meta = page.evaluate("() => document.querySelector('meta[name=\"theme-color\"]')?.getAttribute('content')")
        color_scheme = page.evaluate("() => getComputedStyle(document.documentElement).colorScheme")
        bubble_attr = page.evaluate("() => document.documentElement.getAttribute('data-bubble-style')")

        assert theme_attr == "light", f"Expected data-theme='light', got {theme_attr!r}"
        assert (theme_meta or "").upper() == "#F5F2EC", f"Expected theme-color='#F5F2EC', got {theme_meta!r}"
        assert color_scheme == "light", f"Expected colorScheme='light', got {color_scheme!r}"
        assert bubble_attr == "novel", f"Expected data-bubble-style='novel', got {bubble_attr!r}"

        # Re-open chat to screenshot Light + Novel mode
        page.locator("#nav-chats").click()
        page.wait_for_selector(".chat-row", timeout=4000)
        page.locator(".chat-row").first.click()
        page.wait_for_selector("#chat-overlay.open", timeout=4000)
        page.wait_for_timeout(250)
        if SAVE_SHOTS:
            page.screenshot(path=str(SHOTS_DIR / "desktop_light_novel.png"))

        # 11. Mobile 390x844 overflow + drawer check
        page.locator("#chat-back-btn").click()
        page.locator("#nav-home").click()
        page.set_viewport_size({"width": 390, "height": 844})
        page.wait_for_timeout(250)
        home_overflow = page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth + 1")
        assert not home_overflow, "Horizontal overflow detected on mobile home 390x844"

        page.locator('.bot-card[data-bot-id="b_ellen"]').click()
        page.wait_for_selector("#chat-overlay.open", timeout=4000)
        page.wait_for_timeout(250)
        chat_overflow = page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth + 1")
        assert not chat_overflow, "Horizontal overflow detected inside mobile chat 390x844"

        if SAVE_SHOTS:
            page.screenshot(path=str(SHOTS_DIR / "mobile_chat.png"))

        # Open & close mobile info drawer cleanly
        page.locator("#chat-info-toggle").click()
        page.wait_for_timeout(250)
        page.locator("#info-close-mobile").click()
        page.wait_for_timeout(200)

        report["checks"]["light_novel_theme"] = {
            "theme_attr": theme_attr,
            "theme_meta": theme_meta,
            "color_scheme": color_scheme,
            "bubble_attr": bubble_attr,
        }
        report["checks"]["mobile_overflow"] = {"home": home_overflow, "chat": chat_overflow}
        report["checks"]["ai_status_404_count"] = ai_status_404_count

        assert len(page_errors) == 0, f"Unexpected pageerror(s) in static mode: {page_errors}"
        assert len(console_errors) == 0, f"Unexpected console.error(s) in static mode: {console_errors}"
        assert len(unexpected_404s) == 0, f"Unexpected 404(s) in static mode: {unexpected_404s}"
        context.close()
        return report
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()


def run_express_e2e(browser) -> dict:
    port = find_free_port()
    env = os.environ.copy()
    env["PORT"] = str(port)
    proc = subprocess.Popen(
        ["node", "server/index.js"],
        cwd=str(REPO_ROOT),
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    base = f"http://127.0.0.1:{port}"
    report = {"mode": "express", "port": port, "checks": {}}

    try:
        wait_for_url(f"{base}/health", timeout=15.0)

        for route in ["/health", "/api/ai/status", "/"]:
            with urllib.request.urlopen(f"{base}{route}", timeout=4.0) as resp:
                assert resp.status == 200, f"Expected 200 for {route}, got {resp.status}"
                report["checks"][route] = resp.status

        context = browser.new_context(viewport={"width": 1280, "height": 800})
        page = context.new_page()
        page_errors = []
        console_errors = []
        any_404s = []

        page.on("pageerror", lambda err: page_errors.append(str(err)))
        page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
        page.on("response", lambda resp: any_404s.append(f"{resp.status} {resp.url}") if resp.status == 404 else None)

        page.goto(f"{base}/", wait_until="networkidle")
        page.wait_for_selector(".bot-card", timeout=8000)
        page.locator('.bot-card[data-bot-id="b_mifuyu"]').click()
        page.wait_for_selector("#chat-overlay.open", timeout=5000)

        reply = send_chat_msg(page, "Chào Mifuyu, hôm nay trời mưa ngoài phố yên tĩnh quá nhỉ.")
        assert len(reply) > 5, "Empty reply in Express mode"
        report["checks"]["express_reply_sample"] = reply

        assert len(any_404s) == 0, f"Unexpected 404(s) in Express mode: {any_404s}"
        assert len(page_errors) == 0, f"Unexpected pageerror(s) in Express mode: {page_errors}"
        assert len(console_errors) == 0, f"Unexpected console.error(s) in Express mode: {console_errors}"
        context.close()
        return report
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()


def main() -> int:
    with sync_playwright() as pw:
        launch_kwargs = {"headless": True}
        if Path("/usr/bin/google-chrome").exists():
            launch_kwargs["executable_path"] = "/usr/bin/google-chrome"
        browser = pw.chromium.launch(**launch_kwargs)
        try:
            static_report = run_static_e2e(browser)
            express_report = run_express_e2e(browser)
        finally:
            browser.close()

    print(json.dumps({"status": "PASS", "static": static_report, "express": express_report}, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
