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
import { journeyTimeline, plonkTrail } from './plonkTrail.ts';
import { itemArtMarkup } from './workshopArt.ts';
import type { ModalHost } from './modal.ts';

const inks = ['#14659a', '#bd3c22', '#713c92', '#342f2d'];
const glassInks = ['#7ad8ff', '#ff9379', '#d3a1ff', '#302438'];
const names = ['Blue', 'Red', 'Violet', 'Dark'];
const circle = (x: number, y: number, r: number, attrs: string) =>
  `<circle cx="${x}" cy="${y}" r="${r}" ${attrs}/>`;
const svg = (w: number, h: number, art: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true" font-family="Georgia,serif">${art}</svg>`;

// Combine like-coloured strokes, keeping a separate move at every rail and portal.
function lines(path: readonly PathPoint[], glass = false) {
  const palette = glass ? glassInks : inks;
  const traces = ['', '', '', ''];
  let marks = '';
  for (const { first, last, ink, d } of plonkTrail(path).strokes) {
    traces[ink] += d;
    if (!glass) {
      const [x, y] = path[first]!;
      marks += circle(x, y, 10, `fill="${palette[ink]}" stroke="#f8edcf" stroke-width="2"`);
      const [ex, ey] = path[last]!;
      if (path[last + 1]?.[3])
        marks += circle(ex, ey, 9, `fill="${palette[ink]}" stroke="#f8edcf" stroke-width="2"`);
    }
  }
  const paths = traces.map((d, i) => (d ? `<path d="${d}" stroke="${palette[i]}"/>` : ''));
  return `<g fill="none" stroke-linecap="round" stroke-linejoin="round" ${glass ? '' : 'stroke-width="4"'}>${paths.join('')}${marks}</g>`;
}

/** A fine core and two faint washes of the same ink. No blur filter or per-frame redraw. */
export function clearPathArt(
  cab: Cabinet,
  top: number,
  height: number,
  drop: readonly PathPoint[][],
) {
  const routes = drop.map((route) => lines(route, true));
  const opacity = routes.length > 2 ? 0.54 : 0.8;
  return `<svg viewBox="${cab.railLeft} ${top} ${cab.railRight - cab.railLeft} ${height}" preserveAspectRatio="none" aria-hidden="true" opacity="${opacity}">
    <defs><g id="clear-trails">${routes.join('')}</g></defs>
    <use href="#clear-trails" stroke-width="11" opacity=".07"/>
    <use href="#clear-trails" stroke-width="5" opacity=".18"/>
    <use href="#clear-trails" stroke-width="1.85" opacity=".87"/>
  </svg>`;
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
// Build the board once per selection. During playback only the live stroke, the
// chip and newly passed pegs change. A seek backwards also unlights later hits.
function animateJourney(figure: HTMLElement, cab: Cabinet, j: Journey, paper: string) {
  const { strokes, duration, at, stopTimes } = journeyTimeline(j);
  const pegs = buildPegs(cab);
  const hits = new Map<number, number>();
  j.stops.forEach(({ peg }, i) => {
    if (peg !== undefined && pegs[peg] && !hits.has(peg)) hits.set(peg, i);
  });
  const marks = [...hits.keys()].map((id) =>
    circle(pegs[id]!.x, pegs[id]!.y, 11, 'fill="#edb347" stroke="#825327" stroke-width="2.5"'),
  );
  const paths = strokes.map(
    ({ d, ink }) => `<path d="${d}" stroke="${inks[ink]}" visibility="hidden"/>`,
  );
  figure.innerHTML = svg(
    cab.width,
    cab.height,
    paper +
      `<g class="route-hits">${marks.join('')}</g>
     <g class="route-ink" fill="none" stroke-width="3" stroke-linecap="round" opacity=".68">${paths.join('')}</g>
     <path class="route-wake" fill="none" stroke-width="9" stroke-linecap="round" opacity=".17"/>
     <circle class="route-hit" r="20" fill="none" stroke="#a24624" stroke-width="3"/>
     <g class="route-chip" fill="currentColor">
       <circle r="29" opacity=".13"/><circle r="18" stroke="#fff3d7" stroke-width="4"/>
       <circle cx="-5" cy="-6" r="5" fill="#fff" opacity=".65"/>
     </g>`,
  );
  const chip = figure.querySelector<SVGGElement>('.route-chip')!;
  const wake = figure.querySelector<SVGPathElement>('.route-wake')!;
  const ring = figure.querySelector<SVGCircleElement>('.route-hit')!;
  const pins = figure.querySelectorAll<SVGCircleElement>('.route-hits circle');
  const traces = figure.querySelectorAll<SVGPathElement>('.route-ink path');
  const sizes = [...traces].map((p) => p.getTotalLength());
  const firstHits = [...hits.values()];
  pins.forEach((pin) => pin.setAttribute('visibility', 'hidden'));
  let lit = 0;
  let active = -1,
    previous = -1;
  function draw(ms: number, exactStop?: number) {
    const { stroke: index, stop: latest, fraction } = at(ms);
    const stop = exactStop ?? latest;
    const stroke = strokes[index]!,
      trace = traces[index]!,
      size = sizes[index]!;
    if (index !== active) {
      for (let i = Math.max(0, Math.min(active, index)); i <= Math.max(index, active); i++) {
        traces[i]!.setAttribute('visibility', i > index ? 'hidden' : 'visible');
        traces[i]!.removeAttribute('stroke-dasharray');
      }
      active = index;
      wake.setAttribute('d', stroke.d);
      wake.setAttribute('stroke', inks[stroke.ink]!);
      chip.style.color = inks[stroke.ink]!;
    }
    const distance = size * fraction;
    trace.setAttribute('stroke-dasharray', distance + ' ' + (size + 1));
    const tail = Math.min(distance, 72);
    wake.setAttribute('stroke-dasharray', tail + ' ' + (size + 1));
    wake.setAttribute('stroke-dashoffset', String(tail - distance));
    const [x, y] = j.route[stroke.first]!;
    const head = size ? trace.getPointAtLength(distance) : { x, y };
    chip.setAttribute('transform', `translate(${head.x} ${head.y})`);
    if (previous !== stop) {
      while (lit < firstHits.length && firstHits[lit]! <= stop)
        pins[lit++]!.setAttribute('visibility', 'visible');
      while (lit > 0 && firstHits[lit - 1]! > stop)
        pins[--lit]!.setAttribute('visibility', 'hidden');
      const id = j.stops[stop]!.peg,
        peg = id === undefined ? null : pegs[id];
      ring.setAttribute('visibility', peg ? 'visible' : 'hidden');
      if (peg) ring.setAttribute('transform', `translate(${peg.x} ${peg.y})`);
      previous = stop;
    }
    return { ink: stroke.ink, stop };
  }
  return { draw, duration, stopTimes };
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
  track.step = 'any';
  track.setAttribute('aria-label', 'Journey progress');
  const controls = el('div', 'route-controls');
  const toggle = button('Pause', 'btn btn-primary', () => {
    if (frame) pause();
    else play();
  });
  controls.append(toggle, track);
  const caption = el('span', 'route-caption'),
    equation = el('strong', 'route-sum');
  equation.setAttribute('role', 'status');
  if (list.length > 1) body.append(choose);
  body.append(figure, controls, caption, equation);

  const paper = field(cab, []);
  let j = selected;
  let replay: ReturnType<typeof animateJourney>;
  let current = -1,
    elapsed = 0,
    duration = 0,
    frame = 0;
  function paint(ms: number, exactStop?: number) {
    elapsed = ms;
    track.valueAsNumber = ms;
    const { ink, stop: k } = replay.draw(ms, exactStop);
    const stop = j.stops[k]!;
    const label = names[ink] + ' · ' + stop.label;
    if (caption.textContent !== label) {
      caption.textContent = label;
      track.setAttribute('aria-valuetext', label);
    }
    if (k === current) return;
    current = k;
    const mult = formatMilli(stop.multMilli, 3).replace(/\.?0+$/, '');
    equation.textContent =
      score(stop.chips) +
      ' × ' +
      mult +
      ' = ' +
      score(k === j.stops.length - 1 ? j.score.points : settle(stop).raw);
  }
  function pause() {
    cancelAnimationFrame(frame);
    frame = 0;
    toggle.textContent = elapsed === duration ? 'Replay' : 'Play';
    equation.setAttribute('aria-live', 'polite');
  }
  function play() {
    equation.setAttribute('aria-live', 'off');
    toggle.textContent = 'Pause';
    if (elapsed === duration) paint(0, 0);
    let last = performance.now();
    function advance(now: number) {
      // Don't skip straight to the result when a background tab becomes visible again.
      paint(Math.min(duration, elapsed + Math.max(0, Math.min(now - last, 100))));
      last = now;
      if (elapsed === duration) pause();
      else frame = requestAnimationFrame(advance);
    }
    frame = requestAnimationFrame(advance);
  }
  function select() {
    pause();
    j = list[choose.selectedIndex]!;
    replay = animateJourney(figure, cab, j, paper);
    current = -1;
    duration = replay.duration;
    track.max = String(duration);
    if (!replay.stopTimes.at(-1) || document.documentElement.dataset.motion === 'reduced') {
      paint(duration);
      pause();
    } else {
      paint(0, 0);
      play();
    }
  }
  choose.addEventListener('change', select);
  track.addEventListener('input', () => {
    paint(track.valueAsNumber);
    pause();
  });
  // Keyboard users can still inspect individual events, even two on the same tick.
  track.addEventListener('keydown', (event) => {
    const delta = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    if (!delta) return;
    event.preventDefault();
    const k = Math.max(0, Math.min(j.stops.length - 1, current + delta));
    paint(replay.stopTimes[k]!, k);
    pause();
  });
  modals.open({
    title: 'PLONK replay',
    className: 'modal-small leaf-dialog',
    body,
    onClose: pause,
  });
  select();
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
