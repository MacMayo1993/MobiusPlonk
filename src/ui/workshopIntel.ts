import {
  buildPegs,
  encounter,
  HAZARDS,
  itemRarity,
  clearRewards,
  PAIR_RULES,
  PARTS,
  pegPairs,
  placementMap,
  prizePegs,
  RARITY_LABEL,
  relicPurchaseBlock,
  RELICS,
  SAVANT_IDS,
  soldOn,
  socketsFor,
  type Cabinet,
  type Command,
  type RunState,
} from '../core/index.ts';
import { pegTrial, trialResults, type PegOffer, type TrialRow } from '../app/pegTrials.ts';
import type { RoundContributions } from '../app/roundContributions.ts';
import { button, compactScore, el, money, score } from './dom.ts';
import { itemArt } from './workshopArt.ts';
import type { ModalHost } from './modal.ts';

const signed = (value: number) => (value > 0 ? '+' : '') + compactScore(value);
function heading(text: string) {
  return el('h3', '', text);
}
function note(text: string) {
  return el('p', '', text);
}

export function showPrizes(
  modals: ModalHost,
  run: RunState,
  buy: (cmd: Command) => boolean,
  upgrade: () => void,
  compare: (offer: PegOffer, pick: (pegId: number) => void) => void,
  select: (pegId: number) => void,
) {
  const prizes = run.workshop?.prizes;
  if (!prizes) return;
  const body = el('div', 'modal-body intel');
  const { earned, progress, exchange } = clearRewards(run);
  const modal = modals.open({
    title: progress
      ? `Endless ${progress.depth} · Rewards`
      : 'Overkill · ' + compactScore(earned.multiple) + '×',
    body,
    className: 'leaf-dialog',
  });
  body.append(
    note(
      (progress
        ? `${progress.seals} Seals for the clear` +
          (earned.seals ? ` · ${earned.seals} from Overkill` : '') +
          (exchange ? ` · ${exchange} for the duplicate prize` : '') +
          '. '
        : '+' + earned.seals + ' bonus Seals included in the clear. ') +
        'Use these rewards before leaving the Workshop.',
    ),
  );
  if (prizes.upgrade)
    body.append(
      button('Choose a free upgrade', 'btn btn-primary', () => {
        modal.close();
        upgrade();
      }),
    );
  const pack = el('div', 'intel-choices');
  const savants = el('div', 'intel-choices');
  if (prizes.pack && prizes.savant) {
    const bar = el('div', 'intel-columns');
    const choose = (showPack: boolean) => {
      pack.hidden = !showPack;
      savants.hidden = showPack;
      a.setAttribute('aria-pressed', String(showPack));
      b.setAttribute('aria-pressed', String(!showPack));
    };
    const a = button('Rare Peg Pack', 'btn', () => choose(true));
    const b = button('Savant choice', 'btn', () => choose(false));
    bar.append(a, b);
    body.append(bar);
    choose(true);
  }
  if (prizes.pack) {
    body.append(pack);
    pack.append(heading('Rare Peg Pack · Keep one'));
    for (const id of prizePegs(run)) {
      const row = el('div', 'intel-pick');
      const selectPrize = () => {
        modal.close();
        return buy({ type: 'pickPrize', part: id });
      };
      const pick = button('', 'intel-item', () => selectPrize());
      const words = el('span');
      words.append(
        el('strong', '', PARTS[id].name + ' · ' + RARITY_LABEL[itemRarity('part', id)]),
        el('small', '', PARTS[id].summary),
      );
      pick.append(itemArt(id), words);
      row.append(
        pick,
        button('Compare', 'btn', () =>
          compare({ id, price: 0, prize: true }, (pegId) => {
            if (selectPrize()) select(pegId);
          }),
        ),
      );
      pack.append(row);
    }
  }
  if (prizes.savant) {
    body.append(savants);
    savants.append(heading('Savant · Choose one'));
    const ids = SAVANT_IDS.filter((id) => !run.relics.includes(id) && soldOn(run.cabinetId, id));
    if (!ids.length || ids.every((id) => relicPurchaseBlock(run.relics, id, run.cardStamps)))
      savants.append(note('Free a gallery frame in See board, then return to choose your Savant.'));
    for (const id of ids) {
      const pick = button('', 'intel-item', () => {
        if (buy({ type: 'claimSavant', relic: id })) modal.close();
      });
      const words = el('span');
      words.append(el('strong', '', RELICS[id].name), el('small', '', RELICS[id].summary));
      pick.append(itemArt(id), words);
      pick.disabled = !!relicPurchaseBlock(run.relics, id, run.cardStamps);
      savants.append(pick);
    }
  }
}

export function showPegStats(
  modals: ModalHost,
  cab: Cabinet,
  run: RunState,
  stats: RoundContributions | null,
) {
  const body = el('div', 'modal-body intel');
  const pegs = buildPegs(cab);
  const data = stats?.activity;
  const taken = encounter(run, cab).taken;
  const pairs = pegPairs(
    cab,
    placementMap(
      run.placements.filter((p) => p.pegId !== run.exhibits?.pawn && !taken.includes(p.pegId)),
    ),
  );
  body.append(
    note(
      data
        ? 'Level ' +
            run.round +
            ' · ' +
            compactScore(data.total) +
            ' points across all rounds. Each share measures the direct score change at that peg. Later multipliers, stamps and bins earn their own points.'
        : 'No complete score history yet. Play a level to record the contributions.',
    ),
  );
  const rows = run.placements.flatMap(({ part, pegId }) => {
    const sockets = socketsFor(cab, part, pegId) ?? [pegId];
    if (sockets[0] !== pegId) return [];
    const peg = pegs[pegId]!;
    const records = sockets.map((id) => data?.sockets[id]).filter((s) => s?.part === part);
    const hits = records.reduce((n, r) => n + r!.hits, 0);
    const value = records.reduce((n, r) => n + r!.points, 0);
    const cash = records.reduce((n, r) => n + r!.cash, 0);
    const pair = pairs.find((p) => sockets.includes(p.a) || sockets.includes(p.b));
    const row = el('div', 'intel-item');
    const words = el('span');
    const inactive = !!records.length && !hits && !value && !cash;
    words.append(
      el('strong', '', PARTS[part].name + ' · R' + (peg.row + 1) + ' · ' + (peg.col + 1)),
      el(
        'small',
        '',
        !records.length
          ? 'No data here'
          : inactive
            ? 'No hits or direct gains'
            : hits +
              (hits === 1 ? ' hit · ' : ' hits · ') +
              signed(value) +
              (cash ? ' · ' + money(cash) : ''),
      ),
    );
    if (pair) words.append(el('small', 'intel-link', PAIR_RULES[pair.effect].name));
    const rate = records.length && data?.total ? (100 * value) / data.total : null;
    const percent =
      rate === null
        ? '—'
        : rate !== 0 && Math.abs(rate) < 0.1
          ? (rate < 0 ? '−' : '') + '<0.1%'
          : rate.toFixed(1) + '%';
    row.append(itemArt(part), words, el('b', '', percent));
    return [{ row, inactive, value }];
  });
  if (!rows.length) body.append(note('No installed pegs.'));
  for (const idle of [true, false]) {
    const group = rows.filter((x) => x.inactive === idle).sort((a, b) => b.value - a.value);
    if (!group.length) continue;
    body.append(
      heading(idle ? 'Quiet last level · ' + group.length : 'Installed pegs'),
      ...group.map((x) => x.row),
    );
    if (idle)
      body.append(note('Magnets and support pegs can still change a route without a direct hit.'));
  }
  modals.open({ title: 'Peg stats', body, className: 'leaf-dialog' });
}

export function comparePegs(
  modals: ModalHost,
  cab: Cabinet,
  run: RunState,
  stats: RoundContributions | null,
  offer: PegOffer,
  pick: (pegId: number) => void,
) {
  const trial = pegTrial(cab, run, offer, stats);
  if (!trial) return;
  const { sorted, options, aims, measure } = trial;
  const body = el('div', 'modal-body intel');
  let closed = false;
  const modal = modals.open({
    title: PARTS[offer.id].name + ' · Compare',
    body,
    className: 'leaf-dialog',
    onClose: () => {
      closed = true;
    },
  });
  if (!sorted.length) {
    body.append(note('No open placement for this part.'));
    return;
  }
  const selected = sorted.slice(0, 2);
  const baseline = el('strong', 'intel-base', 'Testing the current board…');
  baseline.setAttribute('role', 'status');
  body.append(
    note(
      'Median of ' +
        aims.length +
        ' matched practice drops per layout. Each starts fresh with the next level’s hazards. No purchases or PLONKs are spent.',
    ),
    baseline,
  );
  const cache = new Map<number | null, TrialRow[]>();
  const absent = new Set<number>();
  const columns = el('div', 'intel-columns');
  body.append(
    columns,
    note(
      'Change a socket to try another position. Wins count drops that beat the same release on your current board.',
    ),
  );
  if (offer.price > run.cash)
    body.append(
      note(
        'Preview assumes you can cover the price. You need ' +
          money(offer.price - run.cash) +
          ' more.',
      ),
    );
  const slots = selected.map(() => el('section', 'intel-slot'));
  columns.append(...slots);
  const socketPicker = (index: number) => {
    const panel = el('div', 'modal-body intel');
    const dialog = modals.open({
      title: 'Choose socket ' + (index ? 'B' : 'A'),
      body: panel,
      className: 'leaf-dialog',
    });
    panel.append(
      note(
        'Teal links a pair or guards a hazard. Amber replaces a part. Count from the left rail.',
      ),
    );
    const grid = el('div', 'intel-grid');
    for (const [row, def] of cab.rows.entries()) {
      const line = el('div');
      line.append(el('b', '', 'R' + (row + 1)));
      for (let col = 0; col < def.count; col++) {
        const target = options.find((o) => o.row === row && o.col === col);
        const cell = button(String(col + 1), '', () => {
          if (!target) return;
          selected[index] = target;
          dialog.close();
          draw();
        });
        cell.disabled = !target || target === selected[1 - index];
        if (target) {
          cell.setAttribute(
            'aria-label',
            [
              target.label,
              ...target.occupied.map((id) => 'Replaces ' + PARTS[id].name),
              ...target.protects.map((h) => 'Guards ' + HAZARDS[h].name),
              ...target.partners.map((p) => PAIR_RULES[p.effect].name),
            ].join(' · '),
          );
          cell.className =
            target.partners.length || target.protects.length
              ? 'makes-pair'
              : target.occupied.length
                ? 'replaces'
                : '';
          cell.setAttribute('aria-pressed', String(target === selected[index]));
        }
        line.append(cell);
      }
      grid.append(line);
    }
    panel.append(grid);
  };
  let generation = 0;
  function draw() {
    const current = ++generation;
    const outputs = selected.map((o, i) => {
      const output = el('div', 'intel-result', 'Testing…');
      output.setAttribute('aria-live', 'polite');
      const change = button((i ? 'B' : 'A') + ' · ' + o.label + ' ▾', 'btn', () => socketPicker(i));
      change.setAttribute('aria-label', 'Change socket ' + (i ? 'B' : 'A') + ', ' + o.label);
      const use = button('Select ' + (i ? 'B' : 'A'), 'btn btn-primary', () => {
        modal.close();
        pick(o.pegId);
      });
      use.disabled = run.cash < offer.price;
      const info = el(
        'div',
        'intel-context',
        o.occupied.length
          ? 'Replaces ' + [...new Set(o.occupied)].map((id) => PARTS[id].name).join(' + ')
          : 'Empty socket',
      );
      for (const hazard of o.protects)
        info.append(el('strong', 'intel-link', 'Guards ' + HAZARDS[hazard].name));
      const pair = o.partners[0];
      if (pair) info.append(el('strong', 'intel-link', PAIR_RULES[pair.effect].name));
      slots[i]!.replaceChildren(change, output, info, use);
      return output;
    });
    const pair = selected.flatMap((s) => s.partners)[0];
    body.querySelector('.intel-detail')?.remove();
    if (pair)
      columns.after(
        el(
          'p',
          'intel-detail',
          PAIR_RULES[pair.effect].name + ' · ' + PAIR_RULES[pair.effect].detail,
        ),
      );
    // Yield between samples. Closing the modal or changing a slot cancels the old preview.
    const ids = [null, ...selected.map((o) => o.pegId)];
    const missing = ids.filter((id) => !cache.has(id));
    const jobs = missing.map((id) => ({ id, trial: measure(id), rows: [] as TrialRow[] }));
    const tick = () => {
      if (closed || current !== generation) return;
      const job = jobs[0];
      if (job) {
        job.rows.push(job.trial.sample(job.rows.length));
        if (job.rows.length === aims.length) {
          cache.set(job.id, job.rows);
          if (job.id !== null && job.trial.absent) absent.add(job.id);
          jobs.shift();
        }
        requestAnimationFrame(tick);
        if (jobs[0] === job) return;
      }
      const base = cache.get(null);
      if (!base) return;
      baseline.textContent = 'Current board · ' + compactScore(trialResults(base, base).payout);
      selected.forEach((o, i) => {
        const rows = cache.get(o.pegId);
        if (!rows) return;
        const result = trialResults(rows, base);
        const value = el('b', '', compactScore(result.payout));
        value.title = score(result.payout);
        outputs[i]!.replaceChildren(
          value,
          el(
            'strong',
            result.delta < 0 ? 'intel-loss' : 'intel-link',
            signed(result.delta) + ' vs current',
          ),
          el(
            'small',
            '',
            result.wins + '/' + aims.length + ' wins · ' + result.hits + '/' + aims.length + ' hit',
          ),
        );
        if (absent.has(o.pegId)) {
          outputs[i]!.append(el('small', 'intel-loss', 'Collector takes this peg'));
          slots[i]!.querySelector('.intel-context .intel-link')?.remove();
        }
      });
    };
    requestAnimationFrame(tick);
  }
  draw();
}
