import {
  cabinetById,
  EARLY_LEGACY_STARTER_CABINET,
  LEGACY_STARTER_CABINET,
  STARTER_CABINET,
  type Cabinet,
} from '../cabinet.ts';

// Shipped main-branch versions whose cabinet has the same geometry and catcher rewards.
// Keep the list explicit: an older geometry or a later save overwritten by the buggy build
// is not sufficient evidence that a bare 'starter' refers to the 58-peg board.
const LEGACY_RULES: ReadonlySet<unknown> = new Set([
  '0.27.0',
  '0.28.0',
  '0.28.1',
  '0.28.2',
  '0.29.0',
  '0.31.0',
  '0.34.0',
  '0.35.0',
  '0.36.0',
  '0.37.0',
  '0.38.0',
  '0.39.0',
  '0.40.0',
]);

const EARLY_LEGACY_RULES: ReadonlySet<unknown> = new Set([
  '0.12.0',
  '0.13.0',
  '0.18.0',
  '0.19.0',
  '0.20.0',
  '0.21.0',
  '0.22.0',
  '0.23.0',
  '0.24.0',
  '0.26.0',
]);

export function savedCabinet(id: unknown, rulesVersion: unknown): Cabinet | undefined {
  if (id === STARTER_CABINET.id && LEGACY_RULES.has(rulesVersion)) return LEGACY_STARTER_CABINET;
  if (id === STARTER_CABINET.id && EARLY_LEGACY_RULES.has(rulesVersion))
    return EARLY_LEGACY_STARTER_CABINET;
  return typeof id === 'string' ? cabinetById(id) : undefined;
}
