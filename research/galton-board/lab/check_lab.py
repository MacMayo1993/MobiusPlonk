"""Exercise the standalone lab in headless Chrome and check all 504 settings."""
import argparse
import json
import shutil
import subprocess
import tempfile
from fractions import Fraction
from itertools import product
from pathlib import Path


def expected_targets(width, row, walls, percent):
    right = Fraction(percent, 100)
    board = line = Fraction(0)
    for path in product((-1, 1), repeat=row):
        k = path.count(1)
        weight = right**k * (1 - right)**(row - k)
        x = 0
        touched = False
        for step in path:
            x += step
            touched |= abs(x) == width // 2
        if x == 0 and not (walls and touched):
            line += weight
        # A uniform start is unrolled to an integer position. Each odd wrap flips the face.
        for start in range(width):
            face = ((start + x) // width) % 2
            for last, probability in ((-1, 1 - right), (1, right)):
                after = ((start + x + last) // width) % 2
                board += weight * probability * (after - face)
    return [width, row, walls, percent, str(board), str(line)]


def check(html_path, browser):
    cases = [expected_targets(*args) for args in product((2, 4, 6, 8), (2, 4, 6), (True, False), range(0, 101, 5))]
    probe = """
    <script>
    try {
      const el = id => document.getElementById(id);
      const click = id => el(id).click();
      const assert = (value, detail) => { if (!value) throw Error(detail); };
      click('btn-verify');
      assert(document.querySelectorAll('#modal-results .pass').length === 13, 'built-in checks');
      click('btn-modal-close');
      for (const [start, partner] of [['lesson-right','RRRR'], ['lesson-left','LLLL']]) {
        click(start);
        // Advance beyond the hit with manual steps so the test is independent of frame timing.
        for (let i=0; i<5; i++) click('btn-step');
        assert(!el('reflect').hidden, 'reflection unavailable');
        click('reflect');
        assert(el('path-readout').textContent.includes(partner), 'wrong reflected path');
      }
      assert(el('pair-count').textContent.includes('Both pairs'), 'missing pair');
      let walls = true;
      for (const [w,h,on,p,b,l] of CASES) {
        document.querySelector('[data-w="'+w+'"]').click();
        document.querySelector('[data-h="'+h+'"]').click();
        if (walls !== on) { click('btn-walls'); walls = on; }
        el('bias').value = p;
        el('bias').dispatchEvent(new Event('input'));
        assert(el('stat-b-target').textContent.split(' ')[0] === b, [w,h,on,p,'board']);
        assert(el('stat-l-target').textContent.split(' ')[0] === l, [w,h,on,p,'line']);
      }
      document.body.dataset.check = 'passed';
    } catch (error) { document.body.dataset.failure = String(error); }
    </script>
    """.replace("CASES", json.dumps(cases))
    with tempfile.TemporaryDirectory() as temp:
        local = Path(temp)
        test_page = local / "test.html"
        test_page.write_text(html_path.read_text().replace("</body>", probe + "</body>"))
        result = subprocess.run(
            [browser, "--headless", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage",
             "--user-data-dir=" + str(local / "profile"), "--dump-dom", test_page.as_uri()],
            capture_output=True, text=True, timeout=90, check=True,
        )
    body = result.stdout.partition("<body")[2].partition(">")[0]
    if 'data-check="passed"' not in body:
        raise AssertionError(f"Lab browser checks failed. Body attributes: {body}")
    print(f"Both reflection pairs, 13 built-in checks and {len(cases)} exact target comparisons passed.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("html", type=Path, nargs="?", default=Path(__file__).with_name("index.html"))
    parser.add_argument("--browser", default=shutil.which("google-chrome") or shutil.which("chromium"))
    args = parser.parse_args()
    if not args.browser:
        parser.error("Install Chrome or Chromium, or supply --browser PATH.")
    check(args.html, args.browser)
