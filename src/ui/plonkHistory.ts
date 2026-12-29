import {
  buildPegs,
  formatMilli,
  MILLI,
  mirrorSocket,
  mulMilli,
  PARTS,
  RELICS,
  type Cabinet,
  type Placement,
  type RunState,
} from '../core/index.ts';
import type { Journey, LandingFocus, PathPoint, PrintRecord, Stop } from '../app/plonkHistory.ts';
import {
  highlightPace,
  replayImpacts,
  specialsPace,
  type ReplayImpacts,
  type ReplayImpact,
} from './replayImpacts.ts';
import { el, button, score, compactScore } from './dom.ts';
import { dropMoment, momentClip, replayScenes, type ReplayCue } from './replayHighlights.ts';
import { journeyTimeline, plonkTrail } from './plonkTrail.ts';
import { itemArt, itemArtMarkup, motifArt } from './workshopArt.ts';
import type { ModalHost } from './modal.ts';

const inks = ['#14659a', '#bd3c22', '#713c92', '#342f2d'];
const glassInks = ['#7ad8ff', '#ff9379', '#d3a1ff', '#302438'];
const names = ['Blue', 'Red', 'Violet', 'Dark'];
const circle = (x: number, y: number, r: number, attrs: string) =>
  `<circle cx="${x}" cy="${y}" r="${r}" ${attrs}/>`;
const svg = (w: number, h: number, art: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true" font-family="Georgia,serif">${art}</svg>`;

// Combine like-coloured strokes, keeping a separate move at every rail and portal.
function lines(path: readonly PathPoint[], glass = false, strokes = plonkTrail(path).strokes) {
  const palette = glass ? glassInks : inks;
  const traces = ['', '', '', ''];
  let marks = '';
  for (const { first, last, ink, d } of strokes) {
    traces[ink] += d;
    if (!glass) {
      const [x, y] = path[first]!;
      marks += circle(x, y, 10, `fill="${palette[ink]}" stroke="#f8edcf" stroke-width="2"`);
      const [ex, ey] = path[last]!;
      if (path[last + 1]?.[3])
        marks += circle(ex, ey, 9, `fill="${palette[ink]}" stroke="#f8edcf" stroke-width="2"`);
    }
  }
  const paths = traces.map((d, i) =>
    d ? `<path d="${d}" stroke="var(--lead-ink, ${palette[i]})"/>` : '',
  );
  return `<g fill="none" stroke-linecap="round" stroke-linejoin="round" ${glass ? '' : 'stroke-width="4"'}>${paths.join('')}${marks}</g>`;
}

/** A fine core and two faint washes of the same ink. No blur filter or per-frame redraw. */
export function clearPathArt(
  cab: Cabinet,
  top: number,
  height: number,
  drop: readonly PathPoint[][],
  focus?: LandingFocus,
) {
  const routes = drop
    .filter((route) => route !== focus?.journey.route)
    .map((route) => lines(route, true));
  const opacity = focus ? 0.26 : routes.length > 2 ? 0.54 : 0.8;
  let highlight = '';
  if (focus) {
    const { catcher, journey } = focus;
    if (catcher) {
      const row =
        catcher.row === 'top'
          ? cab.topBins
          : { top: cab.binTop, bottom: cab.binBottom, bins: cab.bins };
      if (row && row.bins[catcher.bin]) {
        const w = (cab.railRight - cab.railLeft) / row.bins.length;
        highlight = `<rect x="${cab.railLeft + w * catcher.bin + 3}" y="${row.top + 3}" width="${w - 6}" height="${row.bottom - row.top - 6}" rx="8" fill="#ffce64" fill-opacity=".17" stroke="#ffe090" stroke-width="3.5"/>`;
      }
    }
    // Keep chronological order for the traveller. Unlike the inks above, it visits a
    // repeated colour in sequence and lifts off the glass at every rail or portal.
    const { strokes } = plonkTrail(journey.route);
    const trace = strokes.map((s) => s.d).join('');
    highlight += `<defs><g id="lead-trail">${lines(journey.route, true, strokes)}</g></defs>
      <use href="#lead-trail" stroke-width="13" opacity=".18"/>
      <use href="#lead-trail" stroke-width="5" opacity=".97"/>
      <use href="#lead-trail" stroke-width="1.7" class="lead-core"/>`;
    if (trace && strokes.length <= 64) {
      highlight += `<g class="lead-runner" style="offset-path:path('${trace}')">
        <circle r="17" fill="#ffd163" opacity=".25"/>
        <circle r="9" fill="#ffe7aa" stroke="#72411c" stroke-width="2"/>
        <circle r="5" fill="#fffdf1"/></g>`;
    }
  }
  return `<svg viewBox="${cab.railLeft} ${top} ${cab.railRight - cab.railLeft} ${height}" preserveAspectRatio="none" aria-hidden="true">
    <defs><g id="clear-trails">${routes.join('')}</g></defs><g opacity="${opacity}">
    <use href="#clear-trails" stroke-width="11" opacity=".07"/>
    <use href="#clear-trails" stroke-width="5" opacity=".18"/>
    <use href="#clear-trails" stroke-width="1.85" opacity=".87"/>
    </g>${highlight}</svg>`;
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
const mult = (milli: number) => formatMilli(milli, 3).replace(/\.?0+$/, '');
const signed = (value: number) => (value < 0 ? '−' : '+') + score(Math.abs(value));

/** Use the applied tally, including floors, caps, fusion and rounding. */
export function hitChange(stop: Stop, prior: Stop) {
  const changes: string[] = [];
  const base = stop.chips - prior.chips;
  const factor = stop.multMilli - prior.multMilli;
  if (base) changes.push(signed(base) + ' base');
  if (
    factor &&
    stop.factorMilli !== undefined &&
    mulMilli(prior.multMilli, stop.factorMilli) === stop.multMilli
  )
    changes.push('×' + mult(stop.factorMilli) + ' mult');
  else if (factor) changes.push((factor > 0 ? '+' : '−') + mult(Math.abs(factor)) + ' mult');
  if (stop.cash) changes.push((stop.cash > 0 ? '+' : '−') + '$' + score(Math.abs(stop.cash)));
  if (stop.guard)
    changes.push(
      stop.guard.bonusMilli ? '+' + stop.guard.bonusMilli / 10 + '% at landing' : 'Blocked',
    );
  if (stop.reversed && !changes.length) changes.push('Reversed');
  if (stop.hazard === 'rift' && stop.quotientLinks) changes.push('Corruption blocked');
  return changes.join(' · ') || 'No score change';
}

const protectedMark =
  '<path d="M0 -20L20 0 0 20 -20 0Z" fill="#08755a" stroke="#044e3e" stroke-width="2"/><path d="M-10 0H10M0 -10V10" stroke="#fff4d4" stroke-width="5"/>';
function hitMark(stop: Pick<Stop, 'part' | 'hazard' | 'reversed' | 'stamp'>) {
  if (stop.stamp) {
    const collar = motifArt(stop.stamp, !stop.part, stop.stamp === 'minimalist');
    const centre = stop.part
      ? `<g transform="translate(11 11) scale(.542)">${itemArtMarkup(stop.part)}</g>`
      : '';
    return `<g transform="translate(-26 -26) scale(1.083)">${collar}${centre}</g>`;
  }
  if (stop.reversed) return protectedMark;
  if (stop.hazard)
    return '<path d="M0 -19L19 0 0 19 -19 0Z" fill="#a23421" stroke="#571e18" stroke-width="2"/><path d="M-10 0H10" stroke="#fff4d4" stroke-width="5"/>';
  if (stop.part)
    return (
      circle(0, 0, 19, 'fill="#fff4d9" stroke="#205c69" stroke-width="3"') +
      `<g transform="translate(-16 -16) scale(.667)">${itemArtMarkup(stop.part)}</g>`
    );
  return circle(0, 0, 10, 'fill="#edb347" stroke="#825327" stroke-width="2.5"');
}

const protections = (stop?: Stop) => (stop?.guard ? [stop.guard] : (stop?.quotientLinks ?? []));

export interface HistoryView {
  select(
    journey: Journey,
    impacts: ReplayImpacts,
  ): {
    endTick: number;
    introMs: number;
    revealMs: number;
    draw(
      tick: number,
      tally: Stop,
      index: number,
      follow: boolean,
      originIndex?: number,
      cue?: ReplayCue,
      timing?: {
        ms: number;
        times: readonly number[];
        relay?: { peg: number; count: number; progress: number };
      },
    ): number;
  };
  close(): void;
}

// Build the guide once per selection. A seek backwards also unlights later hits.
function animateJourney(
  figure: HTMLElement,
  cab: Cabinet,
  j: Journey,
  paper: string,
  endTick: number,
) {
  const { strokes, duration, at, stopTimes, tickAt } = journeyTimeline(j, endTick);
  const pegs = buildPegs(cab);
  const hits = new Set<number>();
  const stamped = new Set<number>();
  const links = new Map<number, number>();
  const marks: string[] = [];
  const firstHits: number[] = [];
  j.stops.forEach((stop, i) => {
    // A guard can intervene without a contact at the source.
    for (const { source, target } of protections(stop)) {
      if (links.has(target)) continue;
      const from = pegs[source]!,
        to = pegs[target]!;
      links.set(target, marks.length);
      firstHits.push(i);
      marks.push(`<g class="route-protection" visibility="hidden">
        <path d="M${from.x} ${from.y}L${to.x} ${to.y}" stroke="#08755a" stroke-width="6" stroke-dasharray="9 4"/>
        <g transform="translate(${from.x} ${from.y})">${hitMark({ part: stop.guard?.part ?? 'quotientPeg' })}</g>
        <g transform="translate(${to.x} ${to.y})">${protectedMark}</g>
      </g>`);
    }
    const id = stop.peg;
    if (id === undefined || !pegs[id] || links.has(id)) return;
    // A pulse can mark a socket before its first direct motif activation.
    if (hits.has(id) && (!stop.stamp || stamped.has(id))) return;
    if (stop.stamp) stamped.add(id);
    const { x, y } = pegs[id];
    hits.add(id);
    firstHits.push(i);
    marks.push(`<g transform="translate(${x} ${y})" visibility="hidden">${hitMark(stop)}</g>`);
  });
  const paths = strokes.map(
    ({ d, ink }) => `<path d="${d}" stroke="${inks[ink]}" visibility="hidden"/>`,
  );
  figure.innerHTML = svg(
    cab.width,
    cab.height,
    paper +
      `<g class="route-ink" fill="none" stroke-width="3" stroke-linecap="round" opacity=".68">${paths.join('')}</g>
     <path class="route-wake" fill="none" stroke-width="9" stroke-linecap="round" opacity=".17"/>
     <g class="route-hits">${marks.join('')}</g>
     <g class="route-mirror" visibility="hidden" stroke="#864509" stroke-width="6">
       <path fill="none"/>
       <rect x="-18" y="-18" width="36" height="36" fill="#ffce50"/>
     </g>
     <circle class="route-hit" r="24" fill="none" stroke-width="4"/>
     <g class="route-chip" fill="currentColor">
       <circle r="29" opacity=".13"/><circle r="18" stroke="#fff3d7" stroke-width="4"/>
       <circle cx="-5" cy="-6" r="5" fill="#fff" opacity=".65"/>
     </g>`,
  );
  const chip = figure.querySelector<SVGGElement>('.route-chip')!;
  const wake = figure.querySelector<SVGPathElement>('.route-wake')!;
  const ring = figure.querySelector<SVGCircleElement>('.route-hit')!;
  const reflection = figure.querySelector<SVGGElement>('.route-mirror')!;
  const pins = figure.querySelectorAll<SVGGElement>('.route-hits > g');
  const traces = figure.querySelectorAll<SVGPathElement>('.route-ink path');
  const sizes = [...traces].map((p) => p.getTotalLength());
  let lit = 0;
  let active = -1,
    previous = -1;
  function draw(ms: number, exactStop?: number) {
    const { stroke: index, stop: latest, fraction } = at(Math.max(0, ms));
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
      for (const link of protections(j.stops[previous]))
        pins[links.get(link.target)!]!.classList.remove('active');
      for (const link of protections(j.stops[stop]))
        pins[links.get(link.target)!]!.classList.add('active');
      while (lit < firstHits.length && firstHits[lit]! <= stop)
        pins[lit++]!.setAttribute('visibility', 'visible');
      while (lit > 0 && firstHits[lit - 1]! > stop)
        pins[--lit]!.setAttribute('visibility', 'hidden');
      // The reflected socket can lie outside the close-up.
      const source = j.stops[stop]!.mirrorSource;
      reflection.setAttribute('visibility', source === undefined ? 'hidden' : 'visible');
      if (source !== undefined) {
        const from = pegs[source]!;
        const to = mirrorSocket(cab, from);
        reflection.firstElementChild!.setAttribute('d', `M${from.x} ${from.y}H${to.x}`);
        reflection.lastElementChild!.setAttribute(
          'transform',
          `translate(${to.x} ${to.y}) rotate(45)`,
        );
      }
      // A card or the final subtotal may share the contact's exact position.
      let hit = stop;
      while (
        hit > 0 &&
        j.stops[hit]!.peg === undefined &&
        j.stops[hit - 1]!.point === j.stops[stop]!.point
      )
        hit--;
      const id = j.stops[hit]!.peg,
        peg = id === undefined ? null : pegs[id];
      ring.setAttribute('visibility', peg ? 'visible' : 'hidden');
      if (peg) {
        const loss = hit > 0 && j.stops[hit]!.points < j.stops[hit - 1]!.points;
        ring.setAttribute('stroke', loss ? '#ac281b' : links.has(peg.id) ? '#08755a' : '#12577b');
        ring.setAttribute('transform', `translate(${peg.x} ${peg.y})`);
      }
      previous = stop;
    }
    return { ink: stroke.ink, stop, tick: tickAt(ms) };
  }
  return { draw, duration, stopTimes };
}

/** One caption beside the action. The receipt still exposes every individual row. */
function impactCaption(figure: HTMLElement, live: HTMLElement, reduced: boolean) {
  const root = el('div', 'route-impact');
  root.setAttribute('aria-hidden', 'true');
  const source = el('div', 'route-impact-source');
  const value = el('strong', 'route-impact-value');
  const detail = el('div', 'route-impact-detail');
  root.append(source, value, detail);
  figure.append(root);
  let shown: ReplayImpact | undefined;

  return (
    impact: ReplayImpact | undefined,
    best: boolean,
    prior: Stop | undefined,
    age: number,
    base?: number,
  ) => {
    root.hidden = !impact || age > 1000;
    if (impact !== shown) {
      shown = impact;
      if (impact && prior) {
        const { stop, points, tone } = impact;
        const signedCompact = (n: number) => (n < 0 ? '−' : '+') + compactScore(Math.abs(n));
        const change = hitChange(stop, prior);
        const cash = stop.cash
          ? (stop.cash < 0 ? '−$' : '+$') + compactScore(Math.abs(stop.cash))
          : '';
        const name =
          (impact.pulses ||
            impact.mirrorPoints !== undefined ||
            (stop.link?.cards.length ?? 0) >= 2) &&
          stop.part
            ? PARTS[stop.part].name
            : stop.label.replace(/ · Scaled$/, '');
        source.textContent = impact.pulses
          ? name.replace(/ Peg$/, '') +
            ' + ' +
            impact.pulses +
            (impact.pulses === 1 ? ' peg' : ' pegs')
          : name;
        root.classList.toggle('is-plain', !best && !impact.special && stop.peg !== undefined);
        root.classList.toggle('is-special', impact.special);
        const amount = points ? signedCompact(points) + ' pts' : cash;
        value.textContent =
          amount ||
          (tone === 'save'
            ? 'Protected'
            : stop.bin
              ? 'Landed'
              : impact.special && tone === 'tap'
                ? 'Activated'
                : '0 pts');
        detail.textContent =
          impact.pulses && base !== undefined
            ? signedCompact(base) + ' → ' + signedCompact(points) + ' pts'
            : impact.mirrorPoints !== undefined
              ? signedCompact(points - impact.mirrorPoints) +
                ' · Chirico ' +
                signedCompact(impact.mirrorPoints)
              : change !== cash && change !== 'No score change'
                ? change
                : '';
        figure.dataset.reward = best ? 'best' : tone;
        root.classList.toggle('is-best', best);
      } else delete figure.dataset.reward;
    }
    if (root.hidden) {
      live.style.removeProperty('transform');
      return;
    }
    // Sample the punch from the film clock so a paused hit stays completely still.
    const kick = reduced ? 0 : Math.max(0, 1 - age / 230) ** 2;
    value.style.transform = 'scale(' + (1 + kick * (best ? 0.18 : 0.1)) + ')';
    live.style.transform = 'scale(' + (1 + kick * 0.09) + ')';
    root.style.opacity = String(Math.min(1, (1000 - age) / 220));
  };
}

export function openHistory(
  modals: ModalHost,
  cab: Cabinet,
  list: readonly Journey[],
  selected: Journey,
  mount: (host: HTMLElement) => HistoryView,
  actions?: (j: Journey, event: number) => { name: string; use: () => void }[],
  initial?: { index: number; last: number },
  /** Make a video of a journey. Left out where the browser cannot record. */
  share?: { can(j: Journey): boolean; open(j: Journey): void },
) {
  const body = el('div', 'modal-body journey');
  const choose = el('select', 'journey-picker');
  choose.setAttribute('aria-label', 'Landed PLONK');
  for (const [i, j] of list.entries())
    choose.append(
      new Option(
        'Drop ' +
          j.number +
          ' · PLONK ' +
          (j.score.discId + 1) +
          ' · ' +
          compactScore(j.score.points),
        String(i),
      ),
    );
  choose.selectedIndex = list.indexOf(selected);
  const reduced = document.documentElement.dataset.motion === 'reduced';
  let follow = !reduced;
  const figure = el('div', 'route-figure');
  const viewport = el('div', 'route-viewport');
  viewport.setAttribute('aria-hidden', 'true');
  const guide = el('div', 'route-guide');
  const origin = el('div', 'route-origin');
  origin.setAttribute('aria-hidden', 'true');
  const scope = button('', 'route-scope', () => {
    follow = !follow;
    setScope();
    paint(elapsed, pinned, clip?.(clipMs).row);
  });
  function setScope() {
    scope.textContent = follow ? 'Full board' : 'Follow';
    scope.title = follow ? 'Show the full board' : 'Zoom in on the selected PLONK';
    figure.classList.toggle('is-wide', !follow);
  }
  setScope();
  const live = el('span', 'route-live');
  live.setAttribute('aria-hidden', 'true');
  const moment = button('✦ Moment', 'route-moment', showMoment);
  moment.title = 'Moment of the Drop';
  moment.setAttribute('aria-label', 'Watch Moment of the Drop');
  const twist = el('div', 'route-twist');
  twist.hidden = true;
  const footer = el('div', 'route-footer');
  footer.append(scope, moment, live);
  figure.append(viewport, guide, footer, origin, twist);
  const captionImpact = impactCaption(figure, live, reduced);
  const shelf = el('div', 'route-relay');
  shelf.hidden = true;
  shelf.setAttribute('aria-hidden', 'true');
  figure.append(shelf);
  let shelfLink: Stop['link'];
  let shelfIndex = -1;
  function showLinks(link: Stop['link'], progress: number) {
    shelf.hidden = !link || link.cards.length < 2 || !follow || progress >= 1 || progress < 0;
    if (shelf.hidden || !link) return;
    const distance = progress * (link.cards.length + 1);
    const index = Math.min(link.cards.length - 1, Math.floor(distance) - 1);
    const start = Math.min(Math.max(0, index - 1), Math.max(0, link.cards.length - 3));
    if (shelfLink !== link || shelfIndex !== index) {
      shelfLink = link;
      shelfIndex = index;
      shelf.replaceChildren();
      const cards = link.cards.slice(start, start + 3);
      cards.forEach((card, i) => {
        const label = RELICS[card].name.replace('G. de Chirico', 'Chirico');
        const node = el('span', 'relay-card', label);
        node.prepend(itemArt(card));
        node.classList.toggle('lit', i + start === index);
        shelf.append(node);
      });
    }
    const count = Math.min(3, link.cards.length);
    if (!reduced) return { peg: link.peg, count, progress: (distance - start) / (count + 1) };
  }
  const track = el('input');
  track.type = 'range';
  track.step = 'any';
  track.setAttribute('aria-label', 'Journey progress');
  const controls = el('div', 'route-controls');
  const toggle = button('Pause', 'btn btn-primary', () => {
    if (frame) pause();
    else play();
  });
  const rates = [1, 0.5, 2];
  let rate = 0;
  const speed = button('1×', 'btn route-speed', () => {
    rate = (rate + 1) % rates.length;
    speed.textContent = rates[rate] + '×';
    speed.setAttribute('aria-label', 'Playback speed ' + speed.textContent);
  });
  speed.setAttribute('aria-label', 'Playback speed 1×');
  speed.title = 'Change playback speed';
  controls.append(toggle, track, speed);
  const summary = el('div', 'route-summary');
  const caption = el('span', 'route-caption'),
    equation = el('strong', 'route-sum');
  summary.setAttribute('role', 'status');
  summary.append(caption, equation);
  const history = el('div', 'route-history');
  history.setAttribute('role', 'group');
  history.setAttribute('aria-label', 'Scoring events. Select a hit to replay from there.');
  history.addEventListener('pointerdown', pause);
  history.addEventListener('wheel', pause, { passive: true });
  history.addEventListener('touchmove', pause, { passive: true });
  const pegs = buildPegs(cab);
  let rows: HTMLButtonElement[] = [];
  const panel = el('div', 'route-panel');
  const choices = el('div', 'route-choices');
  if (list.length > 1) choices.append(choose);
  else
    choices.append(
      el(
        'strong',
        'route-identity',
        'Drop ' + selected.number + ' · PLONK ' + (selected.score.discId + 1),
      ),
    );
  let focusSpecials = false;
  const specials = button('', 'route-specials', () => {
    endMoment();
    focusSpecials = !focusSpecials;
    updateSpecials();
    if (focusSpecials && elapsed === duration && !reduced) play();
  });
  specials.setAttribute(
    'aria-label',
    'Specials. Fast-forward between special pegs and slow down on contact',
  );
  choices.append(specials);
  const clipButton = button('Share clip', 'route-specials route-share', () => {
    const chosen = j;
    dialog.close();
    share!.open(chosen);
  });
  if (share) choices.append(clipButton);
  panel.append(choices);
  function updateSpecials() {
    const count = impacts.specials.length;
    if (!count) focusSpecials = false;
    specials.hidden = !count;
    specials.textContent = '✦ Specials ' + count;
    specials.setAttribute('aria-pressed', String(focusSpecials));
    specials.title = focusSpecials
      ? 'Return to normal playback'
      : 'Fast-forward between specials and slow down on contact';
  }
  let marked: HTMLButtonElement | undefined;
  function centerRow(k: number) {
    // Keep the initiating peg in view while its gate flips or its neighbours pulse.
    const reward = impacts.rewards[k];
    const grouped =
      reward &&
      reward.stop.tick === j.stops[k]!.tick &&
      k < rows.length - 1 &&
      pinned === undefined &&
      (reward.pulses || reward.mirrorPoints !== undefined || !impacts.strikes[k]);
    const selected = grouped ? reward.index : k;
    const row = rows[selected]!;
    marked?.removeAttribute('aria-current');
    marked = row;
    row.setAttribute('aria-current', 'step');
    history.scrollTop = row.offsetTop - (history.clientHeight - row.offsetHeight) / 2;
  }
  const picks = el('div', 'exhibit-options');
  picks.hidden = true;
  panel.append(summary, picks, history);
  const player = el('div', 'route-player');
  player.append(figure, controls);
  body.append(player, panel);

  const paper = field(cab, []);
  let j = selected;
  let impacts: ReplayImpacts;
  let pace: ReturnType<typeof highlightPace>;
  let focusedPace: ReturnType<typeof specialsPace>;
  let replay: ReturnType<typeof animateJourney>;
  let story: ReturnType<typeof replayScenes>;
  let highlight: ReturnType<typeof dropMoment>;
  const moments = new Map<number, ReturnType<typeof dropMoment>>();
  let clip: ReturnType<typeof momentClip> | undefined;
  let clipMs = 0;
  let film: ReturnType<HistoryView['select']>;
  let pinned: number | undefined;
  let current = -1,
    elapsed = 0,
    duration = 0,
    frame = 0;
  function endMoment() {
    if (!clip) return;
    clip = undefined;
    moment.hidden = !highlight;
    moment.textContent = '✦ Moment';
    moment.setAttribute('aria-label', 'Watch Moment of the Drop');
    moment.title = 'Moment of the Drop';
    figure.classList.remove('is-moment');
    if (!frame) pause();
  }
  function showMoment() {
    if (clip) {
      endMoment();
      if (!frame && !reduced) play();
      return;
    }
    if (highlight) playMoment(highlight);
  }
  function playMoment({ journey, index, last }: { journey: Journey; index: number; last: number }) {
    moment.hidden = false;
    if (journey !== j) {
      choose.selectedIndex = list.indexOf(journey);
      select(false);
    }
    pause();
    clipMs = 0;
    clip = momentClip(story, index, last, film.introMs);
    moment.textContent = 'Full run';
    moment.title = 'Return to the full replay';
    moment.setAttribute('aria-label', moment.title);
    figure.classList.add('is-moment');
    if (reduced) {
      clipMs = 4000;
      paint(story.display[last]!, undefined, last);
      pause();
    } else {
      paint(clip(0).time);
      play();
    }
  }
  function seek(i: number) {
    endMoment();
    paint(i === 0 ? -film.introMs : story.display[i]!, i);
    const hit = j.stops[i]?.event;
    const choices = hit === undefined ? [] : (actions?.(j, hit) ?? []);
    picks.replaceChildren(
      ...choices.map((c) =>
        button(c.name, 'btn', () => {
          dialog.close();
          c.use();
        }),
      ),
    );
    picks.hidden = !choices.length;
    pause();
  }
  function eventRow(stop: Stop, i: number) {
    const row = button('', 'route-event', () => seek(i));
    const previous = j.stops[i - 1];
    const final = i === j.stops.length - 1;
    const delta = stop.points - (previous?.points ?? 0);
    const peg =
      stop.mirrorSource !== undefined
        ? mirrorSocket(cab, pegs[stop.mirrorSource]!)
        : stop.peg === undefined
          ? undefined
          : pegs[stop.peg];
    const location = peg ? 'R' + (peg.row + 1) + ' C' + (peg.col + 1) + ' · ' : '';
    const detail = !previous ? score(stop.chips) + ' base' : hitChange(stop, previous);
    const source = el('span', 'route-source', stop.label);
    if (i === impacts.best?.index) {
      const star = el('span', 'route-best', '✦ ');
      star.setAttribute('aria-label', 'Best peg hit');
      source.prepend(star);
    }
    if (impacts.strikes[i]?.special) {
      row.classList.add('is-special');
      if (stop.part || stop.stamp) source.prepend(itemArt((stop.part ?? stop.stamp)!));
    }
    if (!final) source.append(el('small', '', location + detail));
    const value = final ? score(stop.points) : delta ? signed(delta) : '0';
    const change = el('strong', '', value + ' pts');
    if (previous && !final) change.append(el('small', '', score(stop.points) + ' total'));
    row.dataset.tone =
      delta < 0
        ? 'loss'
        : stop.quotientLinks || stop.guard || stop.reversed
          ? 'protected'
          : stop.hazard
            ? 'hazard'
            : stop.part || stop.stamp
              ? 'special'
              : 'plain';
    row.append(el('span', 'route-index', final ? 'Σ' : String(i + 1)), source, change);
    return row;
  }
  function paint(ms: number, exactStop?: number, clipRow?: number) {
    const opening = ms < 0;
    const wasOpening = elapsed < 0;
    const changed = opening !== wasOpening || pinned !== exactStop;
    pinned = exactStop;
    elapsed = ms;
    track.valueAsNumber = ms;
    const { time, row, cue } = story.sample(ms);
    const { ink, stop: k, tick } = replay.draw(time, opening ? 0 : (exactStop ?? clipRow ?? row));
    const event = cue && j.stops[cue.index]?.effect;
    const crossing = event?.kind === 'cross';
    twist.hidden = !crossing;
    if (crossing)
      twist.textContent = event.straight
        ? 'Cylinder  ·  Same face'
        : event.face === 1
          ? 'Möbius  ·  Blue → Red'
          : 'Möbius  ·  Red → Blue';
    const stop = j.stops[k]!;
    const group = impacts.rewards[k];
    const reward =
      exactStop !== undefined && (stop.pulseSource !== undefined || stop.mirrorSource !== undefined)
        ? impacts.strikes[k]
        : group;
    // A mirror adds a second light, but the camera and burst stay with the contact.
    const originIndex =
      group?.mirrorPoints !== undefined || reward?.pulses ? group?.index : undefined;
    const source = cue?.index ?? reward?.index ?? k;
    const age = ms - story.display[source]!;
    const progress = exactStop !== undefined || reduced ? 0.75 : (cue?.progress ?? age / 820);
    // Avoid flickering through dozens of unpaced hits on a full cabinet.
    const showChain = cue || exactStop !== undefined || clip || reduced;
    const relay = showLinks(
      opening || crossing || !showChain ? undefined : j.stops[source]?.link,
      progress,
    );
    const tier = film.draw(
      tick,
      stop,
      k,
      follow,
      originIndex,
      exactStop === undefined ? cue : undefined,
      { ms, times: story.display, ...(relay && { relay }) },
    );
    if (tier) figure.dataset.strike = String(tier);
    else delete figure.dataset.strike;
    origin.hidden = !opening;
    figure.classList.toggle('is-opening', opening);
    if (opening && j.origin) {
      const triggered = ms >= film.revealMs;
      origin.classList.toggle('is-active', triggered);
      equation.textContent = triggered
        ? j.origin.name + ' activates'
        : 'Following PLONK ' + (j.origin.parent + 1);
      const strength = Math.max(0, 1 - Math.abs(ms - film.revealMs) / 330);
      origin.style.setProperty('--ignite', String(strength));
      live.textContent = 'PLONK ' + ((triggered ? j.score.discId : j.origin.parent) + 1);
    }
    captionImpact(
      crossing ? undefined : reward,
      reward?.index === impacts.best?.index,
      reward && j.stops[reward.index - 1],
      reward ? time - replay.stopTimes[reward.index]! : 0,
      reward && impacts.strikes[reward.index]?.points,
    );
    const label = opening ? 'Origin' : names[ink] + ' · ' + (k + 1) + ' / ' + j.stops.length;
    if (caption.textContent !== label || k !== current) {
      caption.textContent = label;
      track.setAttribute(
        'aria-valuetext',
        opening ? stop.label : label + ' · ' + stop.label + ' · ' + score(stop.points) + ' points',
      );
    }
    if (k === current && !changed) return;
    picks.hidden = true;
    current = k;
    centerRow(k);
    if (opening) return;
    const rounded = ((stop.chips % MILLI) * (stop.multMilli % MILLI)) % MILLI !== 0;
    live.textContent = compactScore(stop.points) + ' pts';
    const component = (text: string, delta = 0) =>
      el('span', delta > 0 ? 'is-up' : delta < 0 ? 'is-down' : '', text);
    const changing = reward?.stop.tick === stop.tick && k !== j.stops.length - 1;
    equation.replaceChildren(
      component(score(stop.chips), changing ? reward.chips : 0),
      ' × ',
      component(mult(stop.multMilli), changing ? reward.mult : 0),
      rounded ? ' ≈ ' : ' = ',
      component(score(stop.points), changing ? reward.points : 0),
    );
  }
  function pause() {
    cancelAnimationFrame(frame);
    frame = 0;
    toggle.textContent = (clip ? clipMs === 4000 : elapsed === duration) ? 'Replay' : 'Play';
    summary.setAttribute('aria-live', 'polite');
  }
  function play() {
    summary.setAttribute('aria-live', 'off');
    toggle.textContent = 'Pause';
    if (clip) {
      if (clipMs === 4000) clipMs = 0;
    } else if (elapsed === duration) paint(-film.introMs, 0);
    let last = performance.now();
    function advance(now: number) {
      // Don't skip straight to the result when a background tab becomes visible again.
      const dt = Math.max(0, Math.min(now - last, 100));
      const speed = rates[rate]!;
      if (clip) {
        clipMs = Math.min(4000, clipMs + dt * speed);
        const sample = clip(clipMs);
        paint(sample.time, undefined, sample.row);
        last = now;
        if (clipMs === 4000) pause();
        else frame = requestAnimationFrame(advance);
        return;
      }
      const next = focusSpecials
        ? focusedPace(elapsed, speed * dt)
        : !reduced && speed === 1
          ? pace(elapsed, dt)
          : elapsed + speed * dt;
      paint(Math.min(duration, next));
      last = now;
      if (elapsed === duration) pause();
      else frame = requestAnimationFrame(advance);
    }
    frame = requestAnimationFrame(advance);
  }
  function select(autoplay = true) {
    endMoment();
    pause();
    j = list[choose.selectedIndex]!;
    impacts = replayImpacts(j.stops);
    film = viewer.select(j, impacts);
    replay = animateJourney(guide, cab, j, paper, film.endTick);
    story = replayScenes(impacts, replay.stopTimes, reduced);
    if (!moments.has(j.number)) moments.set(j.number, dropMoment(list, j));
    highlight = moments.get(j.number);
    moment.hidden = !highlight;
    pace = highlightPace(impacts, replay.stopTimes, story.scenes);
    focusedPace = specialsPace(impacts, replay.stopTimes, story.scenes);
    rows = j.stops.map(eventRow);
    history.replaceChildren(...rows);
    updateSpecials();
    clipButton.hidden = !share?.can(j);
    if (j.origin) {
      const number = j.score.discId + 1;
      origin.replaceChildren(
        itemArt(j.origin.item),
        el('strong', '', j.origin.name),
        el('span', '', 'PLONK ' + (j.origin.parent + 1) + ' → PLONK ' + number),
      );
    }
    track.min = String(-film.introMs);
    current = -1;
    duration = story.duration;
    track.max = String(duration);
    if (!autoplay) return;
    if (!duration || reduced) {
      paint(duration);
      pause();
    } else {
      paint(-film.introMs, 0);
      play();
    }
  }
  choose.addEventListener('change', () => select());
  track.addEventListener('input', () => {
    endMoment();
    paint(track.valueAsNumber);
    pause();
  });
  // Keyboard users can still inspect individual events, even two on the same tick.
  track.addEventListener('keydown', (event) => {
    const delta = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    if (!delta) return;
    event.preventDefault();
    const k = Math.max(0, Math.min(j.stops.length - 1, current + delta));
    seek(k);
  });
  const dialog = modals.open({
    title: 'PLONK replay',
    className: 'replay-dialog leaf-dialog',
    body,
    onClose() {
      pause();
      viewer.close();
    },
  });
  const viewer = mount(viewport);
  select(!initial);
  if (initial) playMoment({ journey: selected, ...initial });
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
