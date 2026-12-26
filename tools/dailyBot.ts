// How often a player who steers would beat the daily board's goal.
//
//   node tools/dailyBot.ts [--days 24] [--first 400] [--games 8]
//
// Every hand launches at the same meter stops on the same boards, on streams no real drop uses.
import {
  STARTER_CABINET,
  AIM,
  createRng,
  dailyRun,
  deriveSeed,
  meterFor,
  step,
  zoneAt,
} from '../src/core/index.ts';
import { HANDS, steeredLaunch, type HandName } from './steeringHand.ts';

const arg = (name: string, fallback: number): number => {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 ? Number(process.argv[i + 1]) : fallback;
};
const days = arg('days', 24);
const first = arg('first', 400);
const games = arg('games', 8);

const hands: readonly (HandName | 'none')[] = ['none', 'casual', 'practiced', 'rails', 'perfect'];
const wins = new Map(hands.map((h) => [h, 0]));
for (let day = first; day < first + days; day++) {
  const board = dailyRun(day);
  for (let game = 0; game < games; game++)
    for (const name of hands) {
      const aim = createRng(deriveSeed(board.seed, 'daily-bot-aim', game));
      const hand = createRng(deriveSeed(board.seed, 'daily-bot-hand', game));
      // A different root seed gives this game its own drops on the same board.
      let state = { ...board, seed: deriveSeed(board.seed, 'daily-bot', game) };
      while (state.phase === 'aiming') {
        let at: number;
        let zone;
        do {
          at = aim.int(AIM.span + 1);
          zone = zoneAt(meterFor(state), at);
        } while (zone === 'red' || zone === 'void');
        const result =
          name === 'none'
            ? step(state, { type: 'launch', at })
            : steeredLaunch(state, STARTER_CABINET, at, HANDS[name], () => hand.next());
        if (result.rejected) throw new Error(result.rejected);
        state = result.state;
      }
      if (state.roundScore >= board.daily!.goal) wins.set(name, wins.get(name)! + 1);
    }
}
for (const [name, n] of wins)
  console.log(`${name.padEnd(10)} ${((100 * n) / (days * games)).toFixed(0)}% of ${days * games}`);
