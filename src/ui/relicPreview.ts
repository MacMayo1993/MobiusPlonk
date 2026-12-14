import { exhibitControls } from './exhibitControls.ts';
import { opsText } from '../app/receipt.ts';
import { motionResult } from '../app/cardActivity.ts';
import { previewRelic, testLaunch } from '../app/relicPreview.ts';
import {
  AIM,
  EXHIBITS,
  isExhibit,
  rotatedBins,
  type Command,
  discRadiusMilli,
  PHYSICS,
  RELICS,
  type Cabinet,
  type DiscId,
  type Face,
  type RelicId,
  type RunState,
} from '../core/index.ts';
import { createTrimArt } from '../render/relicTrim.ts';
import { chipFaceTexture, fusionFaceTexture } from '../render/textures.ts';
import { trackFinish, type ChipFinish } from '../render/finishes.ts';
import { NEGADISC_FINISH, NEGA_FINISH, PURPLE_FINISH } from '../render/palette.ts';
import { pegIconCanvas } from '../render/fx/pegIcons.ts';
import { button, compactScore, el } from './dom.ts';
import type { ModalHost } from './modal.ts';

export function showTestDrop(modals: ModalHost, cab: Cabinet, run: RunState) {
  const sample = testLaunch(cab, run, 500);
  if (sample) showTrial(modals, cab, run, sample);
}

export function showRelicPreview(
  modals: ModalHost,
  cab: Cabinet,
  run: RunState,
  id: RelicId,
  price: number,
) {
  const sample = previewRelic(cab, run, id, price);
  if (sample) showTrial(modals, cab, run, sample, id, price);
}

/** The preview and the practice plate share one renderer and no saved state. */
function showTrial(
  modals: ModalHost,
  cab: Cabinet,
  run: RunState,
  sample: NonNullable<ReturnType<typeof previewRelic>>,
  id?: RelicId,
  price = 0,
) {
  const { pegs } = sample;
  let { current, fitted, aim } = sample;
  const body = el('div', 'modal-body relic-trial');
  const choices = el('div', 'trial-choice');
  const before = button('Current', 'btn', () => {
    closeSetup();
    show(current);
  });
  const after = button('With relic', 'btn', () => {
    closeSetup();
    show(fitted);
  });
  choices.append(before, after);
  const plate = el('div', 'trial-plate');
  const board = el('canvas');
  board.width = cab.width;
  board.height = cab.height;
  board.setAttribute('aria-hidden', 'true');
  const ctx = board.getContext('2d')!;
  const base = el('canvas');
  base.width = cab.width;
  base.height = cab.height;
  const ink = base.getContext('2d')!;
  const info = el('div', 'trial-info');
  const status = el('span', 'trial-count');
  info.setAttribute('role', 'status');
  const detail = el('span', 'trial-effect');
  const coin = el('canvas');
  coin.width = coin.height = 432;
  coin.setAttribute('aria-hidden', 'true');
  const die = coin.getContext('2d')!;
  const trim = createTrimArt();
  const faces = new Map<string, HTMLCanvasElement>();
  function faceArt(face: Face, finish?: ChipFinish) {
    const key = face + '-' + finish;
    const cached = faces.get(key);
    if (cached) return cached;
    const [kind, value] = typeof finish === 'string' ? finish.split('/') : [];
    const texture =
      finish === PURPLE_FINISH
        ? fusionFaceTexture()
        : finish === NEGA_FINISH
          ? chipFaceTexture(face, NEGADISC_FINISH.ring, NEGADISC_FINISH.solid)
          : chipFaceTexture(
              face,
              undefined,
              undefined,
              kind as DiscId | undefined,
              Number(value ?? 0),
            );
    const art = texture.image as HTMLCanvasElement;
    texture.dispose();
    faces.set(key, art);
    return art;
  }
  const payout = el('strong', 'trial-payout');
  const total = el('span', 'trial-total');
  total.append(el('span', '', id ? 'Sample' : 'Test score'), payout);
  const change = el('small', 'trial-delta');
  if (id) total.append(change);
  info.append(coin, total, status, detail);
  plate.append(board, info);
  const scrub = el('input');
  scrub.type = 'range';
  scrub.min = '0';
  scrub.setAttribute('aria-label', 'Preview position');
  const controls = el('div', 'trial-controls');
  const replay = button('Replay', 'btn', play);
  controls.append(scrub, replay);
  let trial: Command | undefined;
  if (id) body.append(choices);
  const form = el('div', 'trial-setup');
  form.hidden = true;
  body.append(form);
  function closeSetup() {
    form.hidden = true;
    form.replaceChildren();
    plate.style.display = '';
    controls.style.display = '';
    rack.style.display = '';
  }
  if (id && isExhibit(id) && EXHIBITS[id].mode !== 'auto') {
    choices.style.gridTemplateColumns = 'repeat(3,minmax(0,1fr))';
    choices.append(
      button('Set up', 'btn', () => {
        if (!form.hidden) {
          closeSetup();
          return;
        }
        const panel = exhibitControls(id, cab, fitted.setup, (cmd) => {
          if (cmd.type !== 'configure') return;
          const test = previewRelic(cab, run, id, price, slider.valueAsNumber, cmd);
          if (!test) {
            form.append(
              el('p', 'card-insight', 'Unavailable for this trial. Choose another target.'),
            );
            return;
          }
          trial = cmd;
          ({ current, fitted, aim } = test);
          closeSetup();
          show(fitted);
        });
        if (!panel) return;
        form.hidden = false;
        plate.style.display = 'none';
        controls.style.display = 'none';
        rack.style.display = 'none';
        form.replaceChildren(
          el('small', 'test-note', 'Preview only · No choices or cash will be saved'),
          panel,
          button('Back', 'btn', closeSetup),
        );
      }),
    );
  }
  const rack = el('div', 'test-rack');
  const slider = el('input');
  slider.type = 'range';
  slider.min = '0';
  slider.max = String(AIM.span);
  slider.value = String(aim);
  slider.setAttribute('aria-label', 'Test release position');
  function paintMeter(zones: typeof current.meter.zones) {
    const stops = zones.map((z) => {
      const color = z.kind === 'crit' ? '#e9b336' : '#9c3c2d';
      return [z.from, z.to].map((v) => color + ' ' + (100 * v) / AIM.span + '%').join(', ');
    });
    const marks = zones.flatMap((z, i) => [
      '#306482 ' + (100 * z.from) / AIM.span + '%',
      stops[i],
      '#306482 ' + (100 * z.to) / AIM.span + '%',
    ]);
    slider.style.setProperty(
      '--zones',
      'linear-gradient(to right,#306482,' + marks.join(',') + ',#306482)',
    );
  }
  const launch = button(id ? 'Compare' : 'Drop', 'btn btn-primary', () => {
    const test = id
      ? previewRelic(cab, run, id, price, slider.valueAsNumber, trial)
      : testLaunch(cab, run, slider.valueAsNumber);
    if (!test) return;
    ({ current, fitted, aim } = test);
    show(fitted);
  });
  rack.append(slider, launch);
  body.append(rack);
  body.append(plate, controls);
  if (!id) body.append(el('small', 'test-note', 'Free practice · No drops spent or rewards kept'));
  let frame = 0;
  let view = fitted;
  let lastFace: HTMLCanvasElement | undefined;
  const still = () => document.documentElement.dataset.motion === 'reduced';
  function show(next: typeof fitted) {
    view = next;
    paintMeter(next.meter.zones);
    const on = next === fitted;
    before.setAttribute('aria-pressed', String(!on));
    after.setAttribute('aria-pressed', String(on));
    before.classList.toggle('btn-primary', !on);
    after.classList.toggle('btn-primary', on);
    trim.setRelics(next.active);
    lastFace = undefined;
    scrub.max = String(next.drop.ticks);
    payout.textContent = compactScore(next.requested) + ' pts';
    if (id) {
      const delta = fitted.requested - current.requested;
      const cash = fitted.drop.cashEarned - current.drop.cashEarned + fitted.dealCash;
      change.hidden = !on;
      change.dataset.sign = delta < 0 ? 'loss' : delta > 0 ? 'gain' : 'same';
      change.textContent =
        (delta ? (delta > 0 ? '+' : '') + compactScore(delta) + ' pts' : 'Same score') +
        (cash ? ' · ' + (cash > 0 ? '+' : '−') + '$' + Math.abs(cash) : '');
    }
    const count = next.drop.stats.discs;
    status.textContent =
      count + ' PLONK' + (count === 1 ? '' : 's') + '\n' + next.drop.stats.contacts + ' hits';
    const zone = next.meter.zones.find((z) => z.kind === 'crit');
    const crossings = next.drop.stats.physicalCrossings;
    const motion = id && on && next.active.includes(id) ? motionResult(id, next.drop) : undefined;
    const first = next.drop.ledger.find(
      (e) => e.kind === 'relic' && e.relic === id && !e.cardStamp,
    );
    const example =
      on && id && isExhibit(id) && next.active.includes(id)
        ? id === 'glassCannon'
          ? 'P1 · ' +
            next.drop.ledger.filter(
              (e) => e.kind === 'relic' && e.relic === id && e.discId === 0 && e.structural,
            ).length +
            ' hits cost 0.25 each'
          : first?.kind === 'relic' && id === 'forbiddenFruit'
            ? 'P' +
              (first.discId + 1) +
              ' · ' +
              opsText(first.ops, first.cash) +
              ' · plain hits halved'
            : first?.kind === 'relic'
              ? 'P' +
                (first.discId + 1) +
                ' · ' +
                (first.note || opsText(first.ops, first.cash) || 'Activated')
              : id === 'pawnShop'
                ? next.dealCash
                  ? 'Pawned until Closing'
                  : 'Set up a $3 advance'
                : id === 'layaway'
                  ? next.dealCash
                    ? 'Reserved for $1'
                    : 'Set up a reservation'
                  : EXHIBITS[id].mode !== 'auto' && !trial
                    ? 'Try Set up'
                    : 'No trigger on this path'
        : undefined;
    detail.textContent =
      example ??
      motion ??
      (!id
        ? next.zone === 'crit'
          ? 'Critical'
          : next.zone
            ? 'Nega-PLONK'
            : crossings + ' rail ' + (crossings === 1 ? 'flip' : 'flips')
        : on && !next.active.includes(id)
          ? 'Covered by the Curator'
          : id === 'extraToken'
            ? next.drops + ' drops'
            : id === 'twinHopper' && on
              ? 'Final drop only'
              : id === 'steadyHand'
                ? next.meter.sweepMs + ' ms sweep'
                : id === 'gildedNotch' && zone
                  ? ((zone.to - zone.from) * 100) / AIM.span + '% gold'
                  : next.highlights.size
                    ? next.highlights.size + ' marked pegs'
                    : crossings + ' rail ' + (crossings === 1 ? 'flip' : 'flips'));
    ink.clearRect(0, 0, cab.width, cab.height);
    ink.fillStyle = '#caa867';
    for (const x of [cab.railLeft, cab.railRight]) ink.fillRect(x - 3, 36, 6, cab.height - 60);
    const span = cab.railRight - cab.railLeft;
    ink.fillStyle = '#567188';
    ink.fillRect(cab.railLeft, 12, span, 14);
    for (const z of next.meter.zones) {
      ink.fillStyle = z.kind === 'crit' ? '#ffbe38' : '#070f1c';
      ink.fillRect(
        cab.railLeft + (span * z.from) / AIM.span,
        12,
        (span * (z.to - z.from)) / AIM.span,
        14,
      );
    }
    ink.fillStyle = '#fff8da';
    ink.fillRect(cab.railLeft + (span * aim) / AIM.span - 3, 6, 6, 26);
    const drawCatchers = (bins: Cabinet['bins'], y: number) => {
      const w = span / bins.length;
      bins.forEach((bin, i) => {
        ink.fillStyle = '#0a1629';
        ink.fillRect(cab.railLeft + w * i + 4, y, w - 8, 31);
        ink.fillStyle =
          bin.effect.kind === 'cash'
            ? '#fac856'
            : bin.effect.kind === 'chips'
              ? '#75c8f6'
              : '#cfaff5';
        ink.fillRect(cab.railLeft + w * i + 7, y + 4, w - 14, 5);
      });
    };
    drawCatchers(rotatedBins(cab.bins, -next.shift), cab.binTop + 14);
    if (cab.topBins)
      drawCatchers(rotatedBins(cab.topBins.bins, next.shift), cab.topBins.bottom - 34);
    const band = next.active.includes('rubberBand') && next.choices.rubberBand;
    if (band) {
      const a = pegs[band[0]!]!,
        b = pegs[band[1]!]!;
      ink.strokeStyle = '#ffd26d';
      ink.lineWidth = 5;
      ink.beginPath();
      ink.moveTo(a.x, a.y);
      ink.lineTo(b.x, b.y);
      ink.stroke();
    }
    for (const peg of pegs) {
      if (next.active.includes('vanishingPoint') && next.choices.vanishingPoint?.includes(peg.id))
        continue;
      const { x, y, id: pid } = peg;
      const part = next.installed.get(pid) ?? next.hazards.get(pid);
      if (next.highlights.has(pid)) {
        ink.beginPath();
        ink.arc(x, y, part ? 25 : 17, 0, 2 * Math.PI);
        ink.strokeStyle = '#ffd26d';
        ink.lineWidth = 5;
        ink.stroke();
      }
      const icon = part && pegIconCanvas(part);
      if (icon) ink.drawImage(icon, x - 26, y - 26, 52, 52);
      else {
        ink.beginPath();
        ink.arc(x, y, 8, 0, 2 * Math.PI);
        ink.strokeStyle = '#e3d6bb';
        ink.lineWidth = 4;
        ink.stroke();
      }
    }
    play();
  }
  function draw(tick: number) {
    scrub.value = String(tick);
    ctx.clearRect(0, 0, cab.width, cab.height);
    ctx.drawImage(base, 0, 0);
    const size = discRadiusMilli(view.active, run.relicRanks) / 1000;
    let lead: HTMLCanvasElement | undefined;
    for (const t of view.drop.tracks) {
      const i = tick - t.startTick;
      if (i < 0 || i >= t.xs.length) continue;
      const face = t.faces[i] === 1 ? 1 : 0;
      const finish = trackFinish(
        t,
        tick,
        view.zone === 'red' || view.zone === 'void' ? NEGA_FINISH : undefined,
      );
      const art = faceArt(face, finish);
      lead ??= art;
      const x = t.xs[i]!,
        y = t.ys[i]!;
      ctx.beginPath();
      for (let k = Math.max(i - 35, 0); k <= i; k++) {
        const px = t.xs[k]!,
          py = t.ys[k]!;
        if (k && Math.hypot(px - t.xs[k - 1]!, py - t.ys[k - 1]!) > 65) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = finish === PURPLE_FINISH ? '#cba7ff' : face ? '#ff745a' : '#61d4ff';
      ctx.lineWidth = 6;
      ctx.stroke();
      const r = cab.discRadius * size * 1.25;
      ctx.drawImage(art, x - r, y - r, 2 * r, 2 * r);
      if (!trim.canvas.hidden)
        ctx.drawImage(trim.canvas, x - r * 1.76, y - r * 1.76, 3.52 * r, 3.52 * r);
    }
    if (!lead) return;
    if (lastFace === lead) return;
    lastFace = lead;
    die.clearRect(0, 0, 432, 432);
    die.drawImage(lead, 216 - 100 * size, 216 - 100 * size, 200 * size, 200 * size);
    if (!trim.canvas.hidden)
      die.drawImage(trim.canvas, 216 - 176 * size, 216 - 176 * size, 352 * size, 352 * size);
  }
  function stop() {
    cancelAnimationFrame(frame);
  }
  function play() {
    stop();
    const ticks = view.drop.ticks;
    replay.hidden = still();
    if (still()) {
      const first = view.drop.ledger.find((e) => e.kind === 'contact');
      draw(first?.tick ?? 0);
      return;
    }
    const start = performance.now();
    function advance(now: number) {
      const tick = Math.min(ticks, Math.floor(((now - start) * PHYSICS.tickHz) / 1000));
      draw(tick);
      if (tick < ticks && !still()) frame = requestAnimationFrame(advance);
    }
    advance(start);
  }
  scrub.addEventListener('input', () => {
    stop();
    draw(scrub.valueAsNumber);
  });
  modals.open({
    title: id ? RELICS[id].name : 'Test drop',
    body,
    className: 'modal-small leaf-dialog relic-preview-dialog',
    onClose: () => {
      stop();
      faces.clear();
    },
  });
  show(fitted);
}
