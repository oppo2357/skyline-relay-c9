"""Run python qa/keyboard.py dist after building. Requires Playwright Python and all three browser engines."""

import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

root = Path(sys.argv[1]).resolve()
assert (root / "index.html").is_file(), "Run npm run build first"
out = {}
with sync_playwright() as pw:
    for engine in ("chromium", "firefox", "webkit"):
        browser = getattr(pw, engine).launch()
        page = browser.new_page()

        def route(r):
            f = (root / r.request.url.split("booth.test/")[-1]).resolve()
            if f.is_relative_to(root) and f.is_file():
                r.fulfill(path=f)
            else:
                r.abort()

        page.route("**/*", route)
        page.goto("https://booth.test/index.html")
        page.keyboard.press("Tab")
        btn = page.evaluate("document.activeElement.id")
        assert btn == "btn-operator", btn
        page.keyboard.press("Space")
        page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>r()))")
        out[engine] = dict(
            focus=btn,
            opened=page.locator("#overlay-operator").is_visible(),
            match_started=not page.locator("#btn-start").is_visible(),
        )
        assert out[engine]["opened"] and not out[engine]["match_started"]
        assert page.evaluate("document.activeElement.id") == "overlay-operator"
        page.keyboard.press("Shift+Tab")
        assert page.evaluate("document.activeElement.id") == "btn-close-operator"
        page.keyboard.press("Tab")
        assert page.evaluate("document.activeElement.closest('#preset-buttons') !== null")
        page.keyboard.press("Space")
        assert page.evaluate("document.activeElement.matches('.preset-btn[aria-pressed=true]')")
        page.keyboard.press("Shift+Tab")
        page.keyboard.press("Enter")
        assert page.locator("#btn-start").is_visible()
        assert page.evaluate("document.activeElement.id") == "btn-operator"
        page.keyboard.press("Space")
        assert page.locator("#overlay-operator").is_visible()
        page.keyboard.press("Escape")
        assert page.evaluate("document.activeElement.id") == "btn-operator"
        page.keyboard.press("Tab")
        assert page.evaluate("document.activeElement.id") == "btn-mute"
        page.keyboard.press("Space")
        assert page.locator("#btn-start").is_visible()
        assert "OFF" in page.locator("#btn-mute").inner_text()
        page.locator("#btn-mute").blur()
        page.keyboard.press("Space")
        assert not page.locator("#btn-start").is_visible()
        out[engine]["focusRestoreMuteAndStart"] = "pass"
        browser.close()
print(out)
