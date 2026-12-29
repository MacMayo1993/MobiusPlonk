import {
  BOSSES,
  HAZARDS,
  buildPegs,
  meterFor,
  roundInfo,
  type BossId,
  type Cabinet,
  type LedgerEvent,
  type RunState,
} from '../core/index.ts';
import { activeCatcherRule } from '../app/models.ts';
import { el } from './dom.ts';

/** Engraved on the bridge, outside the playfield. Numbers advance only on
 * events already reached in playback, never on the simulated end state. */
export function mountBossPlate(cab: Cabinet) {
  const plate = el('div', 'boss-engraving');
  const name = el('strong'),
    mark = el('span'),
    reading = el('span');
  mark.setAttribute('aria-hidden', 'true');
  plate.append(name, mark, reading);
  plate.hidden = true;
  let boss: BossId | null = null;
  let alt = false,
    count = 0;
  const pegs = buildPegs(cab);
  const sides = new Map<number, string>();
  const charges = new Map<number, number>();
  const N = HAZARDS.toll.params.notches;
  function write(label: string, clear = false) {
    if (reading.textContent !== label) reading.textContent = label;
    plate.classList.toggle('satisfied', clear);
    mark.textContent = clear ? '✓' : '◆';
  }
  function toll() {
    write(
      [...sides]
        .map(([id, side]) => {
          const n = charges.get(id) ?? 0;
          return side + ' ' + (n >= N ? 'Toll' : n + '/' + N);
        })
        .join(' · '),
    );
  }
  function show(run: RunState | null) {
    boss = run?.phase === 'aiming' ? roundInfo(run.round, run.seed).boss : null;
    plate.hidden = !boss;
    count = 0;
    if (!boss || !run) return;
    const def = BOSSES[boss];
    const catcher = activeCatcherRule(run);
    alt = !!catcher;
    name.textContent = def.name;
    plate.title = catcher?.summary ?? def.summary;
    if (catcher) {
      write(catcher.label);
      return;
    }
    switch (boss) {
      case 'pendulum':
        write(run.dropIndex % 2 ? 'Leans right →' : '← Leans left');
        break;
      case 'tyrant':
        write((meterFor(run).sweepMs / 1000).toFixed(2) + ' s sweep');
        break;
      case 'customsHouse':
        charges.clear();
        sides.clear();
        for (const h of run.hazards)
          if (h.hazard === 'toll') {
            sides.set(h.pegId, pegs[h.pegId]!.x < cab.width / 2 ? 'Left' : 'Right');
            charges.set(h.pegId, Math.max(0, (run.boardMemory?.hazardStacks?.[h.pegId] ?? 0) - 1));
          }
        toll();
        break;
      default:
        write(def.label);
    }
  }
  function event(e: LedgerEvent) {
    if (!boss) return;
    if (alt) {
      if (e.kind === 'bin') {
        const bins = e.row === 'top' ? cab.topBins?.bins : cab.bins;
        if (boss === 'customsHouse' && e.bin !== 0 && e.bin !== cab.bins.length - 1) return;
        if (boss === 'blank' && bins?.[e.bin]?.effect.kind !== 'mult') return;
        write((boss === 'leechKing' ? '−20% Mult' : 'Half bonus') + ' · ' + ++count);
      }
      return;
    }
    if (boss === 'customsHouse' && e.kind === 'house' && e.hazard === 'toll') {
      charges.set(e.pegId, e.value);
      toll();
    }
    if (e.kind === 'cross') {
      if (boss === 'auditor') write('Full pay', true);
      if (boss === 'seamstress') write('Unpaid crossings · ' + ++count);
    }
    if (e.kind === 'contact' && !e.passed) {
      if (boss === 'blank' && !e.part && !e.hazard) write('Half pay · ' + ++count);
      if (boss === 'leechKing' && (e.hazard === 'rustPeg' || e.hazard === 'leechPeg'))
        write(
          (e.lostBase || e.lostMult ? 'Double drain' : e.ops.length ? 'Reversed' : 'Blocked') +
            ' · ' +
            ++count,
        );
    }
    if (boss === 'tyrant' && e.kind === 'launch' && e.tick === 0)
      write(e.dive ? 'Red zone' : e.critPair ? 'Critical' : 'Clear', !e.dive);
  }
  return { plate, show, event };
}
