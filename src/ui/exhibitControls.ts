import {
  EXHIBITS,
  buildPegs,
  holdUnavailable,
  drainTargets,
  HAZARDS,
  PARTS,
  STAMPS,
  RELICS,
  DISCS,
  plainTargets,
  imprintFor,
  catcherBins,
  encounter,
  EXHIBIT_RULES,
  LANDING_BONUS,
  setupHazards,
  shopOfferPrice,
  stakeAmount,
  strength,
  traceOptions,
  validSetup,
  type Cabinet,
  type Command,
  type Exhibit,
  type RunState,
  type ShopOffer,
} from '../core/index.ts';
import { button, el } from './dom.ts';

export function offerName(o: ShopOffer) {
  switch (o.kind) {
    case 'disc':
      return DISCS[o.disc].name;
    case 'part':
      return (o.stamp ? STAMPS[o.stamp].name + ' ' : '') + PARTS[o.part].name;
    case 'stamp':
      return STAMPS[o.stamp].name;
    case 'relic':
      return RELICS[o.relic].name;
  }
}
export function exhibitControls(
  id: Exhibit,
  cab: Cabinet,
  run: RunState,
  apply: (cmd: Command) => void,
) {
  const mode = EXHIBITS[id].mode;
  if (mode === 'auto') return null;
  const rank = run.relicRanks?.[id] ?? 0;
  const power = strength(id, rank);
  const ex = run.exhibits;
  const w = run.workshop;
  const panel = el('section', 'portal-panel exhibit-setup');
  const label = el('p', 'card-insight');
  label.setAttribute('role', 'status');
  const options = el('div', 'exhibit-options');
  const pegs = buildPegs(cab);
  const point = (n: number) => 'R' + (pegs[n]!.row + 1) + ' · ' + (pegs[n]!.col + 1);
  const send = (...values: number[]) => apply({ type: 'configure', id, values });
  const selected = ex?.choices?.[id] ?? [];
  function note(t: string) {
    label.textContent = t;
    return panel;
  }
  function option(text: string, fn: () => void, pressed = false) {
    const node = button(text, 'btn', fn);
    node.setAttribute('aria-pressed', String(pressed));
    options.append(node);
    return node;
  }
  panel.append(label, options);
  if (mode === 'reserve') {
    if (!w) return note('Reserve an item while the Workshop is open.');
    if (ex?.hold) {
      const hold = ex.hold;
      if (hold.due === w.nextRound && holdUnavailable(run))
        return note(
          'No room for ' +
            offerName(hold.offer) +
            '. Make space to collect or get $1 back when you leave.',
        );
      if (hold.due === w.nextRound)
        option('Collect ' + offerName(hold.offer) + ' · $' + hold.price, () =>
          apply({ type: 'collectHold' }),
        );
      return note(
        hold.due === w.nextRound
          ? 'Collect before leaving this Workshop.'
          : 'Reserved for next Workshop · ' + offerName(hold.offer) + ' · $' + hold.price + ' due',
      );
    }
    w.shopOffers?.forEach((o, i) => {
      if (o)
        option(
          offerName(o) +
            ' · $' +
            Math.max(1, shopOfferPrice(o, w.purchases) - 1 - power) +
            ' later',
          () => send(i),
        ).disabled = run.cash < 1;
    });
    return note('Tap to pay $1 now. Your item stays reserved through rerolls.');
  }
  if (mode === 'pawn') {
    if (ex?.pawn !== undefined) return note('Pawned at ' + point(ex.pawn) + ' until Closing.');
    if (!w) return note('Pawn an installed peg in the Workshop.');
    for (const p of run.placements)
      if (!['stitchPair', 'wormholePair'].includes(p.part))
        option(PARTS[p.part].name + ' · ' + point(p.pegId) + ' · +$' + power, () => send(p.pegId));
    return note('Choose a peg to play as plain until the next Closing.');
  }
  if (mode === 'stake') {
    if (w) return note('Set your stake before the next launch.');
    if (ex?.used?.allIn) return note('Stake spent. Refreshes next stage.');
    const n = stakeAmount(run);
    if (n > 0)
      option(
        'Stake $' +
          n +
          ' · +' +
          ((n * power) / 1000).toFixed(2) +
          ' mult · +' +
          (n * LANDING_BONUS.allIn.dollar) / 10 +
          '% at landing',
        () => send(n),
        selected[0] === n,
      );
    if (selected.length) option('Cancel stake', () => send());
    return note(
      n ? 'Dark launches cancel the stake and keep your cash.' : 'Earn at least $1 to stake.',
    );
  }
  if (mode === 'slab' || mode === 'column') {
    const n = cab.bins.length;
    const plan = encounter(run, cab);
    const shift =
      run.relics.includes('carousel') && !plan.covered.includes(run.relics.indexOf('carousel'))
        ? ex?.choices?.carousel?.[0]
        : 0;
    const offset = shift === 1 ? 1 : shift === 2 ? -1 : 0;
    options.classList.add('exhibit-columns');
    for (const top of [true, false]) {
      if (top && (!cab.topBins || mode === 'column')) continue;
      const specs = catcherBins(cab, top, offset, plan.swapped);
      specs.forEach((s, i) => {
        const at = top ? i + n : i;
        const text =
          mode === 'column' ? String(i + 1) : (top ? '↑' : '↓') + s.label.replace('.0', '');
        option(
          text,
          () => send(at),
          (selected[0] ?? (mode === 'column' ? Math.floor(n / 2) : -1)) === at,
        ).setAttribute(
          'aria-label',
          (mode === 'column' ? 'Column' : top ? 'Top' : 'Bottom') + ' ' + (i + 1) + ' ' + text,
        );
      });
    }
    if (mode === 'slab')
      option('Auto · first +40', () => send(), !selected.length).style.gridColumn = '1 / -1';
    return note(
      mode === 'column'
        ? 'Either end pays ×1.75 on target or ×1.20 one column away. Each can pay once.'
        : 'Choose a prize to skip for a return flight, or leave it on Auto.',
    );
  }
  if (mode === 'shift' || mode === 'toggle' || mode === 'side') {
    const names =
      mode === 'shift'
        ? ['Reset', 'Top →', 'Top ←']
        : mode === 'side'
          ? ['Left rail', 'Right rail']
          : ['Off', 'Armed'];
    names.forEach((s, n) =>
      option(s, () => send(n), (selected[0] ?? (mode === 'toggle' ? 1 : 0)) === n),
    );
    return note(
      mode === 'shift'
        ? 'First landing · +' +
            EXHIBIT_RULES.alignedBase +
            ' base and ×1.20 aligned or +' +
            power +
            ' base and ×1.50 shifted. Bottom moves the other way.'
        : mode === 'toggle'
          ? 'A bump pays both chips. If they miss, landing with a partner still in flight pays half. Off disables both.'
          : 'Reflect the first clean exit on this side.',
    );
  }
  if (mode === 'row' || mode === 'cut') {
    const cut = mode === 'cut';
    for (let i = 0; i < cab.rows.length - Number(cut); i++)
      option(
        cut ? 'R' + (i + 1) + ' / ' + (i + 2) : 'Row ' + (i + 1),
        () => send(i),
        (selected[0] ?? Math.floor((cab.rows.length - Number(cut)) / 2)) === i,
      );
    return note(cut ? 'Cut between two rows.' : 'Choose a meeting row.');
  }
  if (mode === 'pin' && (w || run.dropIndex > 0))
    return note(
      w
        ? 'Auto blocks the first exposed drain. Move one at the start of Preview to double the base bonus.'
        : ex?.used?.safetyPin
          ? 'Used this stage.'
          : selected.length
            ? 'Pin locked until next Preview.'
            : 'Auto protects your first exposed hit.',
    );
  if (mode === 'bookmark' && ex?.used?.bookmark) return note('Used this stage.');
  let values = [...selected];
  const imprint = id === 'badPress' || id === 'stencil' ? id : undefined;
  const replay = mode === 'print' || mode === 'refund' || mode === 'bookmark';
  const hint = el('p', 'card-insight');
  const grid = el('div', 'portal-grid');
  const nodes: HTMLButtonElement[] = [];
  const plain = new Set(plainTargets(run, cab).map((p) => p.id));
  const drains = drainTargets(run, cab, mode === 'fruit').map((h) => h.pegId);
  const confirm = button('Apply', 'btn btn-primary', () => send(...values));
  const clear = button(mode === 'bookmark' ? 'Reset' : 'Use Auto', 'btn', () => send());
  const buttons = el('div', 'exhibit-options');
  buttons.append(confirm, clear);
  if (replay) {
    const hits = traceOptions(id, ex?.trace);
    if (!hits.length)
      return note(
        mode === 'refund'
          ? 'No unprotected loss on the previous drop.'
          : mode === 'print'
            ? 'No special peg paid base on the last drop.'
            : 'No prior contact available.',
      );
    const auto = imprint && imprintFor(imprint, ex?.trace, rank);
    if (auto && !values.length) values = [auto.event];
    const valueText = (v: { base: number; mult: number }) =>
      [
        v.base ? '+' + v.base + ' base' : '',
        v.mult ? '+' + (v.mult / 1000).toFixed(2) + ' mult' : '',
      ]
        .filter(Boolean)
        .join(' · ');
    note(
      auto
        ? 'Auto · ' +
            valueText(auto) +
            ' on first plain hit and +' +
            LANDING_BONUS[imprint].auto / 10 +
            '% at landing. Aim at a socket for +' +
            LANDING_BONUS[imprint].aimed / 10 +
            '% instead.'
        : 'Pick a hit to launch an extra chip on the opposite face.',
    );
    // Identical choices can come from repeated hits on one peg. Keep the
    // selected event when opening this panel from a particular replay hit.
    const picks = new Map<string, number>();
    for (const h of hits) {
      const value = imprint
        ? valueText(imprintFor(imprint, ex?.trace, rank, h.event)!)
        : h.face
          ? 'Blue ↓'
          : 'Red ↑';
      const title = 'P' + (h.chip + 1) + ' · ' + point(h.peg) + ' · ' + value;
      if (!picks.has(title) || h.event === values[0]) picks.set(title, h.event);
    }
    for (const [title, event] of picks) {
      const node = option(
        title,
        () => {
          values = [event];
          for (const o of options.children) o.setAttribute('aria-pressed', String(o === node));
          render();
        },
        event === values[0],
      );
    }
    options.classList.add('exhibit-picks');
  } else
    note(
      mode === 'band'
        ? 'Each bounce adds +25% at landing. Tap two nearby pegs to move the band.'
        : mode === 'hide'
          ? 'Auto gives a half pulse and +15% at landing. Phase up to two plain pegs for a full pulse and +25% each.'
          : mode === 'fruit'
            ? 'Auto reverses the first exposed hit for +50% at landing. Target Rust or Leech for +100% and no penalty.'
            : 'Auto blocks the first exposed hit for +50% at landing. Pick a drain, then a plain socket to move it for +100% instead.',
    );
  const hazards = setupHazards(run, cab);
  if (mode !== 'bookmark')
    for (const row of cab.rows) {
      const line = el('div', 'portal-row');
      for (let col = 0; col < row.count; col++) {
        const i = nodes.length;
        const part = run.placements.find((p) => p.pegId === i);
        const hazard = hazards.find((p) => p.pegId === i);
        const name = part
          ? PARTS[part.part].name
          : hazard
            ? HAZARDS[hazard.hazard].name
            : plain.has(i)
              ? 'Plain'
              : 'Stamped';
        const node = button(hazard ? '!' : part ? '◆' : '·', 'portal-socket', () => {
          if (mode === 'hide')
            values = values.includes(i)
              ? values.filter((n) => n !== i)
              : values.length === 2
                ? [i]
                : [...values, i];
          else if (mode === 'fruit') values = [i];
          else if (replay) values = [values[0]!, i];
          else values = values.length === 1 ? [values[0]!, i] : [i];
          render();
        });
        node.title = point(i) + ' · ' + name;
        node.setAttribute('aria-label', node.title);
        if (hazard) node.classList.add('drain-target');
        nodes.push(node);
        line.append(node);
      }
      grid.append(line);
    }
  function render() {
    const valid = !!values.length && validSetup(run, cab, id, values);
    confirm.disabled = !valid;
    clear.disabled = !selected.length && (imprint ? values.length < 2 : !values.length);
    nodes.forEach((node, i) => {
      node.setAttribute('aria-pressed', String((replay ? values.slice(1) : values).includes(i)));
      node.disabled =
        mode === 'band'
          ? values.length === 1 && i !== values[0] && !validSetup(run, cab, id, [values[0]!, i])
          : mode === 'fruit' || (mode === 'pin' && values.length !== 1)
            ? !drains.includes(i)
            : !plain.has(i) || (replay && !values.length);
    });
    const points = (replay ? values.slice(1) : values).filter((n) => pegs[n]).map(point);
    hint.textContent = valid
      ? (points.length ? points.join(' → ') + ' · ' : '') + 'Ready'
      : mode !== 'bookmark' && !values.length
        ? 'Auto'
        : imprint
          ? 'Choose a plain socket or leave Auto on.'
          : values.length
            ? 'Choose a legal target'
            : '';
  }
  render();
  panel.append(grid, hint, buttons);
  return panel;
}
