"""Reproduce the portrait WebGL workload and inspect real HUD visibility on a local build."""
import argparse
import json
import subprocess
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
PROBE = """
// Observe three.js through its standard DevTools hook. Keep production assets untouched.
window.__THREE_DEVTOOLS__ = new EventTarget();
const scenes = [];
__THREE_DEVTOOLS__.addEventListener('observe', e => {
  if (e.detail.isScene) scenes.push(e.detail);
});
window.hideEmptyGroups = () => {
  const hidden = [];
  for (const scene of scenes) scene.traverseVisible(mesh => {
    if (!mesh.isInstancedMesh || !mesh.count) return;
    const a = mesh.instanceMatrix.array;
    for (let i = 0; i < mesh.count; i++) {
      if ([0,1,2,4,5,6,8,9,10].some(j => a[16*i+j] !== 0)) return;
    }
    hidden.push([mesh.geometry.type, mesh.count]);
    mesh.visible = false;
  });
  return hidden;
};
let draws = 0, triangles = 0, last = 0, active = false, frames = [];
for (const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']) {
  const proto = WebGL2RenderingContext.prototype;
  const draw = proto[name];
  proto[name] = function(...args) {
    if (active) {
      draws++;
      const vertices = name.includes('Elements') ? args[1] : args[2];
      const instances = name.endsWith('Instanced') ? args.at(-1) : 1;
      if (args[0] === this.TRIANGLES) triangles += vertices * instances / 3;
    }
    return draw.apply(this, args);
  };
}
function tick(t) {
  if (active) {
    if (last && draws) frames.push({ms:t-last, draws, triangles});
    draws = triangles = 0;
    last = t;
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
window.sampleFrames = n => new Promise(resolve => {
  active = true;
  frames = [];
  last = draws = triangles = 0;
  function check() {
    if (frames.length >= n) { active = false; resolve(frames); }
    else requestAnimationFrame(check);
  }
  requestAnimationFrame(check);
});
window.inspectHud = () => {
  const source = document.querySelector('.tally-source');
  const canvas = document.querySelector('canvas');
  const gl = canvas.getContext('webgl2');
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  return {
    screen:document.querySelector('#app').dataset.screen, phase:document.querySelector('#app').dataset.phase,
    renderer:debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
    surface:[canvas.width,canvas.height], motion:document.documentElement.dataset.motion,
    score:document.querySelector('.hud-score-total')?.textContent,
    source:source?.textContent, display:source && getComputedStyle(source).display,
    sourceHeight:source?.getBoundingClientRect().height,
    meter:document.querySelector('.meter')?.getAttribute('aria-label')
  };
};
"""
LAUNCH = """() => new Promise(resolve => {
  function attempt() {
    const m = document.querySelector('button.meter');
    if (m && !m.disabled && !['red','void','crit'].includes(m.dataset.zone)) {
      const start = performance.now();
      m.click();
      if (m.getAttribute('aria-label') === 'Skip') { resolve(performance.now() - start); return; }
    }
    requestAnimationFrame(attempt);
  }
  attempt();
})"""


def measure(browser, url, saves, mode):
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=1,
                            is_mobile=True, has_touch=True)
    try:
        page.set_default_timeout(120000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        save = saves.get({"geometry": "fresh", "reduced": "full", "workshop": "shop"}.get(mode, mode))
        entry = "mint" if mode == "mint" else "contract" if save else None
        settings = {"motion": "reduced" if mode == "reduced" else "full",
                    "flashes": mode != "reduced", "speed": 4 if mode == "reduced" else 1,
                    "popups": True, "sound": False, "volume": 0, "haptics": False}
        init = [
            PROBE, "Object.defineProperty(document,'fullscreenEnabled',{value:false});",
            "Element.prototype.requestFullscreen=undefined;",
            "localStorage.setItem('plonk.tutorialSeen','1');",
            f"localStorage.setItem('mobius-plonk/settings/v1',{json.dumps(json.dumps(settings))});",
        ]
        if entry:
            init.append(f"sessionStorage.setItem('mobius-plonk/next-cabinet-entry',{json.dumps(entry)});")
        if save:
            init.append(f"localStorage.setItem('mobius-plonk/run/v1',{json.dumps(save)});")
        page.add_init_script("\n".join(init))
        page.goto(url, wait_until="domcontentloaded")
        selector = {"workshop": ".leaf-construct:visible", "menu": "#app[data-screen=menu]",
                    "mint": "#app[data-screen=mint]"}.get(mode, "button.meter:visible")
        page.wait_for_selector(selector)
        if mode == "geometry":
            result = {"before": page.evaluate("sampleFrames(4)"), "hidden": page.evaluate("hideEmptyGroups()"),
                      "after": page.evaluate("sampleFrames(4)")}
        elif mode in ("fresh", "full"):
            result = {"aim": page.evaluate("sampleFrames(20)"), "handlerMs": page.evaluate(LAUNCH)}
            result["liveFirst"] = page.evaluate("sampleFrames(14)")
            result["hudFirst"] = page.evaluate("inspectHud()")
            result["liveNext"] = page.evaluate("sampleFrames(12)")
        else:
            if mode == "reduced":
                page.evaluate(LAUNCH)
            result = {"frames": page.evaluate("sampleFrames(6)")}
        return {"mode": mode, **result, "hud": page.evaluate("inspectHud()"), "errors": errors}
    finally:
        page.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--executable", help="Chromium executable, defaults to Playwright's Chromium")
    parser.add_argument("--software", action="store_true", help="Use the SwiftShader diagnostic backend")
    parser.add_argument("modes", nargs="*", default=["fresh", "full", "geometry"])
    options = parser.parse_args()
    supported = {"fresh", "full", "geometry", "menu", "mint", "workshop", "reduced"}
    if set(options.modes) - supported:
        parser.error("Choose modes from " + ", ".join(sorted(supported)))
    if not (ROOT / "dist/index.html").is_file():
        parser.error("Build the game with npm run build first")
    saves = json.loads(subprocess.check_output(["node", "tools/scoring/gameplayAudit.mjs", "saves"], cwd=ROOT))
    handler = partial(SimpleHTTPRequestHandler, directory=str(ROOT / "dist"))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        url = f"http://127.0.0.1:{server.server_port}/"
        with sync_playwright() as playwright:
            args = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] if options.software else []
            browser = playwright.chromium.launch(executable_path=options.executable, args=args)
            try:
                for mode in options.modes:
                    print(json.dumps(measure(browser, url, saves, mode)), flush=True)
            finally:
                browser.close()
        server.shutdown()


if __name__ == "__main__":
    main()
