/** Upgrade ranks in a parsed rules 0.25.0 save before validating it. Leave invalid values
 * intact for the decoder to reject. Only the former sixth purchase grants PLONK. */
export function migrateLegacyCardRanks(state: Record<string, unknown>): void {
  const ranks = [0, 1, 1, 2, 2, 2, 3];
  function convert(record: Record<string, unknown>, key: string): void {
    const old = record[key];
    if (typeof old === 'number' && Number.isInteger(old) && old >= 0 && old < ranks.length)
      record[key] = ranks[old];
  }
  for (const slots of [state.placements, state.stamps]) {
    if (!Array.isArray(slots)) continue;
    for (const slot of slots) {
      if (slot && typeof slot === 'object') convert(slot, 'rank');
    }
  }
  convert(state, 'discRank');
  const relics = state.relicRanks;
  if (relics && typeof relics === 'object' && !Array.isArray(relics)) {
    for (const key of Object.keys(relics)) convert(relics as Record<string, unknown>, key);
  }
}
