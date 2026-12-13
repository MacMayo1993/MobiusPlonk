import {
  buildPegs,
  formatMilli,
  RELICS,
  settle,
  type Cabinet,
  type Placement,
  type RunState,
} from '../core/index.ts';
import type { Journey, PathPoint, PrintRecord } from '../app/plonkHistory.ts';
import { el, button, score } from './dom.ts';
import { itemArtMarkup } from './workshopArt.ts';
import type { ModalHost } from './modal.ts';

const inks = ['#14659a', '#bd3c22', '#713c92', '#342f2d'];
const glassInks = ['#7ad8ff', '#ff9379', '#d3a1ff', '#302438'];
const names = ['Blue', 'Red', 'Violet', 'Dark'];
const circle = (x: number, y: number, r: number, attrs: string) =>
  `<circle cx="${x}" cy="${y}" r="${r}" ${attrs}/>`;
const svg = (w: number, h: number, art: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true" font-family="Georgia,serif">${art}</svg>`;

// Merge like-coloured stretches into one stroke, including a separate pen lift
// at every teleport. This also keeps a long drop's exported print compact.
function lines(path: PathPoint[], through = path.length - 1, glass = false) {
  const palette = glass ? glassInks : inks;
  const strokes = ['', '', '', ''];
  let marks = '';
  for (let i = 0; i <= through; i++) {
    const [x, y, ink, cut] = path[i]!;
    const prev = path[i - 1];
    if (!prev || cut || ink !== prev[2]) {
      // The cabinet already marks the rails and catchers. Keep the dots on paper only.
      if (!glass) {
        if (prev)
          marks += circle(
            prev[0],
            prev[1],
            9,
            `fill="${palette[prev[2]]}" stroke="#f8edcf" stroke-width="2"`,
          );
        marks += circle(x, y, 10, `fill="${palette[ink]}" stroke="#f8edcf" stroke-width="2"`);
      }
      strokes[ink] += 'M' + x + ' ' + y;
    } else strokes[ink] += 'L' + x + ' ' + y;
  }
  const paths = strokes.map((d, i) => {
    if (!d) return '';
    return `<path d="${d}" stroke="${palette[i]}" stroke-width="${glass ? 2.6 : 5}"/>`;
  });
  return `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${paths.join('')}${marks}</g>`;
}

/** Draw once per clear. Only the glass projection changes as the camera moves. */
export function clearPathArt(
  cab: Cabinet,
  top: number,
  height: number,
  drop: readonly PathPoint[][],
) {
  const routes = drop.map((route) => lines(route, route.length - 1, true));
  const opacity = routes.length > 2 ? 0.5 : 0.72;
  return `<svg viewBox="${cab.railLeft} ${top} ${cab.railRight - cab.railLeft} ${height}" preserveAspectRatio="none" aria-hidden="true" opacity="${opacity}">${routes.join('')}</svg>`;
}

function field(cab: Cabinet, installed: readonly Placement[]) {
  const left = cab.railLeft,
    w = cab.railRight - left,
    top = cab.topBins?.top ?? 0;
  let art = `<rect x="${left}" y="${top}" width="${w}" height="${cab.binBottom - top}" fill="none" stroke="#54452e" stroke-width="3"/>`;
  for (const y of [cab.binTop, cab.topBins?.top]) {
    if (y === undefined) continue;
    const s = w / cab.bins.length;
    for (let i = 0; i < cab.bins.length; i++)
      art += `<rect x="${left + s * i + 3}" y="${y + 3}" width="${s - 6}" height="${cab.binBottom - cab.binTop - 6}" fill="#c89a4e" fill-opacity=".25" stroke="#90724b" stroke-width="2"/>`;
  }
  const byId = new Map(installed.map((p) => [p.pegId, p]));
  for (const p of buildPegs(cab)) {
    const part = byId.get(p.id);
    if (!part) {
      art += circle(p.x, p.y, 6, 'fill="#f4e6ca" stroke="#433729" stroke-width="2"');
      continue;
    }
    art += circle(p.x, p.y, 21, 'fill="#fff1d2" stroke="#785337" stroke-width="2"');
    if (part.rank) art += circle(p.x, p.y, 24, 'fill="none" stroke="#b67721" stroke-width="2"');
    art += `<g transform="translate(${p.x - 18} ${p.y - 18}) scale(.75)">${itemArtMarkup(part.part)}</g>`;
  }
  return art;
}
export function openHistory(
  modals: ModalHost,
  cab: Cabinet,
  list: readonly Journey[],
  selected: Journey,
) {
  const body = el('div', 'modal-body journey');
  const choose = el('select', 'journey-picker');
  choose.setAttribute('aria-label', 'Landed PLONK');
  for (const [i, j] of list.entries())
    choose.append(
      new Option(
        'Drop ' + j.number + ' · PLONK ' + (j.score.discId + 1) + ' · ' + score(j.score.points),
        String(i),
      ),
    );
  choose.selectedIndex = list.indexOf(selected);
  const figure = el('div', 'route-figure');
  const track = el('input');
  track.type = 'range';
  track.min = '0';
  track.setAttribute('aria-label', 'Scoring event');
  const controls = el('div', 'route-controls');
  const back = button('‹', 'btn', () => {
    track.stepDown();
    paint();
  });
  const next = button('›', 'btn', () => {
    track.stepUp();
    paint();
  });
  back.setAttribute('aria-label', 'Previous event');
  next.setAttribute('aria-label', 'Next event');
  controls.append(back, track, next);
  const caption = el('span', 'route-caption'),
    equation = el('strong', 'route-sum');
  equation.setAttribute('role', 'status');
  if (list.length > 1) body.append(choose);
  body.append(figure, controls, caption, equation);
  const pegs = buildPegs(cab),
    paper = field(cab, []);
  function paint() {
    const j = list[choose.selectedIndex]!,
      k = track.valueAsNumber,
      stop = j.stops[k]!;
    back.disabled = k === 0;
    next.disabled = k === j.stops.length - 1;
    const [x, y, ink] = j.route[stop.point]!;
    const hits = new Set(j.stops.slice(0, k + 1).map((s) => s.peg));
    let art = paper;
    for (const p of pegs)
      if (hits.has(p.id))
        art += circle(p.x, p.y, 12, 'fill="#efb638" stroke="#825327" stroke-width="2.5"');
    art += lines(j.route, stop.point);
    const at = stop.peg === undefined ? null : pegs[stop.peg];
    if (at) art += circle(at.x, at.y, 21, 'fill="none" stroke="#a24624" stroke-width="4"');
    art += circle(x, y, 16, `fill="${inks[ink]}" stroke="#fff3d7" stroke-width="4"`);
    figure.innerHTML = svg(cab.width, cab.height, art);
    caption.textContent = k + 1 + ' / ' + j.stops.length + ' · ' + names[ink] + ' · ' + stop.label;
    track.setAttribute('aria-valuetext', caption.textContent);
    const mult = formatMilli(stop.multMilli, 3).replace(/\.?0+$/, '');
    equation.textContent =
      score(stop.chips) +
      ' × ' +
      mult +
      ' = ' +
      score(next.disabled ? j.score.points : settle(stop).raw);
  }
  function select() {
    const j = list[choose.selectedIndex]!;
    track.max = String(j.stops.length - 1);
    track.value = track.max;
    paint();
  }
  choose.addEventListener('change', select);
  track.addEventListener('input', paint);
  select();
  modals.open({ title: 'PLONK history', className: 'modal-small leaf-dialog', body });
}

/** A self-contained print with the actual peg field, etched route, and gallery miniatures. */
export function runPrint(modals: ModalHost, cab: Cabinet, run: RunState, best: PrintRecord | null) {
  const relics = best?.relics ?? run.relics;
  const label = best
    ? 'Level ' + best.round + ' · Drop ' + best.number + ' · ' + score(best.points) + ' points'
    : 'Level ' + run.round;
  const symbols = relics
    .map(
      (id, i) => `<g transform="translate(${430 + (i - (relics.length - 1) / 2) * 85} 1010)">
 <rect x="-36" y="-37" width="72" height="74" rx="6" fill="#f6eacf" stroke="#6a4d2c" stroke-width="2"/>
 <g transform="translate(-32 -32) scale(1.333)">${itemArtMarkup(id)}</g></g>`,
    )
    .join('');
  const size = Math.min(680 / cab.width, 728 / cab.height);
  const art = svg(
    860,
    1110,
    `<rect width="860" height="1110" fill="#f4e5c7"/>
 <g fill="none" stroke="#513820"><rect x="23" y="23" width="814" height="1064" stroke-width="3"/><rect x="32" y="32" width="796" height="1046"/>
 <path d="M80 137H780 M80 895H780" stroke-width="2"/>
 <g stroke="#ae874e" opacity=".6"><circle cx="430" cy="514" r="354"/><circle cx="430" cy="514" r="348"/><path d="M58 514H802M430 140V890M89 173L771 855M89 855L771 173" stroke-dasharray="4 7"/></g></g>
 <g text-anchor="middle" fill="#382a20"><text x="430" y="98" font-size="46" letter-spacing="8">PLÖNK · ${run.seed.toString(16).toUpperCase().padStart(8, '0')}</text>
 <text x="430" y="947" font-size="34" font-style="italic">${label}</text></g>
 <g transform="translate(${430 - (size * cab.width) / 2} ${514 - (size * cab.height) / 2}) scale(${size})">${field(cab, best?.pegs ?? run.placements)}${best ? lines(best.route) : ''}</g>
 ${symbols || '<path d="M352 1010H508M430 983L457 1010L430 1037L403 1010Z" fill="#ba8629" stroke="#534127" stroke-width="2"/>'}`,
  );
  const print = button('', 'run-print', () => {
    const body = el('div', 'modal-body print-sheet');
    const plate = el('div', 'print-art');
    plate.innerHTML = art;
    const download = button('Save illustration', 'btn btn-primary', () => {
      const url = URL.createObjectURL(new Blob([art], { type: 'image/svg+xml' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'plonk-' + run.seed + '.svg';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    });
    body.append(plate, download);
    if (relics.length)
      body.append(el('p', 'print-legend', relics.map((r) => RELICS[r].name).join(' · ')));
    modals.open({
      title: best ? 'Strongest PLONK' : 'Final board',
      body,
      className: 'modal-small leaf-dialog',
    });
  });
  print.setAttribute('aria-label', 'Open run illustration · ' + label);
  print.innerHTML = art;
  return print;
}
