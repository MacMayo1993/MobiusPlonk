"""Inspect the shipped card index and one Workshop offer at two phone widths."""
import argparse
import json
import mimetypes
import subprocess
from pathlib import Path
from urllib.parse import unquote, urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
SECTIONS = ["All Cards", "Parts", "Relics", "PLONKS", "Motifs"]
SAVES = """
import {encodeRun, startContract, step} from './src/core/index.ts';
const run=startContract(42107);
const shop=step({...run,stage:3,roundScore:999999},{type:'launch',at:400}).state;
console.log(JSON.stringify([encodeRun({...run,dropIndex:1}),encodeRun(shop)]));
"""
MEASURE = """panel => {
  const cards=[...panel.querySelectorAll('.catalog-card,.help-item')];
  const rules=[...panel.querySelectorAll('.catalog-desc,.help-item p')];
  const names=[...panel.querySelectorAll('.catalog-name,.help-item h3')];
  const clipped=[...rules,...names].filter(e=>e.scrollWidth>e.clientWidth+1 ||
    (e.scrollHeight>e.clientHeight+1 && ['hidden','clip'].includes(getComputedStyle(e).overflowY)));
  return {count:cards.length, clipped:clipped.map(e=>e.textContent),
    bodyFont:getComputedStyle(rules[0]).fontSize, height:panel.clientHeight, scroll:panel.scrollHeight,
    actions:cards.reduce((n,c)=>n+c.querySelectorAll('a,button,[tabindex]').length,0),
    search:panel.closest('.modal').querySelectorAll('input[type=search],input[type=text]').length};
}"""


def open_game(browser, width, save):
    page = browser.new_page(viewport={"width": width, "height": 844 if width == 390 else 690},
                            is_mobile=True, has_touch=True, device_scale_factor=1,
                            reduced_motion="reduce" if width == 320 else "no-preference")
    dist = ROOT / "dist"

    def serve(route):
        url = urlsplit(route.request.url)
        path = (dist / (unquote(url.path).lstrip("/") or "index.html")).resolve()
        if url.hostname != "plonk.test" or not path.is_relative_to(dist):
            return route.abort()
        if path.is_file():
            return route.fulfill(path=str(path), content_type=mimetypes.guess_type(path)[0]
                                 or "application/octet-stream")
        return route.fulfill(status=404, body="")

    page.route("**/*", serve)
    page.add_init_script("""
      Object.defineProperty(document,'fullscreenEnabled',{value:false});
      Element.prototype.requestFullscreen=undefined;
      localStorage.setItem('plonk.tutorialSeen','1');
      sessionStorage.setItem('mobius-plonk/next-cabinet-entry','contract');
      localStorage.setItem('mobius-plonk/run/v1',%s);""" % json.dumps(save))
    page.goto("http://plonk.test/", wait_until="domcontentloaded")
    return page


def audit(browser, width, saves):
    page = open_game(browser, width, saves[0])
    page.locator(".hud-pause").tap()
    page.get_by_role("button", name="Card Index", exact=True).tap()
    sections = {}
    if page.get_by_role("tab").all_text_contents() != SECTIONS:
        raise AssertionError("Unexpected Card Index sections")
    for name in SECTIONS:
        page.get_by_role("tab", name=name, exact=True).tap()
        sections[name] = page.get_by_role("tabpanel").evaluate(MEASURE)
    page.get_by_role("tab", name="Parts", exact=True).focus()
    page.keyboard.press("ArrowRight")
    keyboard = page.get_by_role("tab", selected=True).inner_text()
    page.close()
    shop = open_game(browser, width, saves[1])
    tile = shop.locator("button.leaf-offer").first
    tile.wait_for()
    if shop.locator(".leaf-footer button").count() != 2:
        raise AssertionError("Expected See board and Enter level in the Workshop footer")
    fits_tiles = shop.locator("button.leaf-offer").evaluate_all("""tiles => tiles.every(tile => {
        const box = tile.getBoundingClientRect();
        const face = tile.querySelector('.card-front').getBoundingClientRect();
        return face.left >= box.left - 1 && face.right <= box.right + 1 &&
               face.top >= box.top - 1 && face.bottom <= box.bottom + 1;
    })""")
    if not fits_tiles:
        raise AssertionError("Workshop card artwork escapes its offer tile")
    tile.evaluate("e=>e.scrollIntoView({block:'nearest',inline:'nearest'})")
    label = tile.get_attribute("aria-label")
    tile.tap(force=True)
    detail = shop.locator(".leaf-detail")
    detail.wait_for()
    detail_text = detail.inner_text()
    fits = detail.evaluate("e=>e.getBoundingClientRect().left>=0 && e.getBoundingClientRect().right<=innerWidth")
    shop.close()
    return {"width": width, "sections": sections, "keyboardNext": keyboard,
            "offer": label, "detail": detail_text, "fits": fits}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--executable", help="Chromium path, defaults to Playwright's Chromium")
    parser.add_argument("--software", action="store_true", help="Use software WebGL")
    args = parser.parse_args()
    if not (ROOT / "dist/index.html").is_file():
        parser.error("Build the game with npm run build first")
    saves = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", SAVES], cwd=ROOT))
    with sync_playwright() as pl:
        flags = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] if args.software else []
        browser = pl.chromium.launch(executable_path=args.executable, args=flags)
        try:
            print(json.dumps([audit(browser, width, saves) for width in (390, 320)], indent=2))
        finally:
            browser.close()
