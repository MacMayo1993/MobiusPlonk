import { isPairedPart, cabinetById, decodeRun, socketsFor, type PartId } from '../core/index.ts';
import { decodeMint } from '../meta/mintSave.ts';
import { newSaveId, readText, writeText } from '../platform/storage.ts';

export const MINT_SAVE_KEY = 'mint/v1';
export const RUN_SAVE_KEY = 'run/v1';

type SaveKind = 'mint' | 'run';
export type RecoveryLayout = 'starter-58' | 'starter';
export type SaveSnapshot = Readonly<Record<SaveKind, string | null>>;
/** Where a board reload lands; the Mint entries can open a page on arrival. */
export type CabinetEntry =
  'mint' | 'mint-run' | 'mint-shoppe' | 'contract' | 'contract-new' | 'daily';
const entries: readonly string[] = [
  'mint',
  'mint-run',
  'mint-shoppe',
  'contract',
  'contract-new',
  'daily',
];
const layouts = ['starter-58', 'starter'] as const;
const layoutBootKey = 'mobius-plonk/next-cabinet-entry';

export function snapshotSaves(): SaveSnapshot {
  return { mint: readText(MINT_SAVE_KEY), run: readText(RUN_SAVE_KEY) };
}

export function readCabinetEntry(): CabinetEntry | null {
  try {
    const entry = sessionStorage.getItem(layoutBootKey);
    sessionStorage.removeItem(layoutBootKey);
    return entry !== null && entries.includes(entry) ? (entry as CabinetEntry) : null;
  } catch {
    return null;
  }
}

/** Rebuild the entire scene only when moving between different cabinets. */
export function reloadCabinet(entry: CabinetEntry): boolean {
  try {
    sessionStorage.setItem(layoutBootKey, entry);
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

function hasCompletePairs(
  layoutsToCheck: readonly (readonly { readonly pegId: number; readonly part: PartId }[])[],
  layout: RecoveryLayout,
): boolean {
  const cabinet = cabinetById(layout)!;
  return layoutsToCheck.every((placements) => {
    const parts = new Map(placements.map(({ pegId, part }) => [pegId, part]));
    return placements.every(({ pegId, part }) => {
      if (!isPairedPart(part)) return true;
      return socketsFor(cabinet, part, pegId)?.every((id) => parts.get(id) === part) ?? false;
    });
  });
}

export interface RecoveryOption {
  readonly layout: RecoveryLayout;
  readonly pegs: number;
  readonly fits: boolean;
  readonly current: boolean;
  readonly placements: number;
}

/** Rewrite only the cabinet id, and only if the resulting save validates on that board. */
function candidate(kind: SaveKind, text: string, layout: RecoveryLayout) {
  try {
    const file = JSON.parse(text);
    const state = file?.[kind];
    if (!state || typeof state !== 'object' || !layouts.some((value) => value === state.cabinetId))
      return null;
    // A recorded peg number belongs to the layout that produced it. It must
    // never cancel recovery or select a different socket on the other layout.
    if (kind === 'run' && layout !== state.cabinetId) {
      for (const snapshot of [state, ...(state.workshop?.undo ?? [])]) {
        if (snapshot.exhibits) {
          delete snapshot.exhibits.trace;
          delete snapshot.exhibits.choices;
        }
      }
    }
    const changed = JSON.stringify({ ...file, [kind]: { ...state, cabinetId: layout } });
    const mint = kind === 'mint' ? decodeMint(changed) : null;
    const run = kind === 'run' ? decodeRun(changed) : null;
    const loaded = mint ?? run;
    if (!loaded || loaded.cabinetId !== layout) return null;
    if (
      !hasCompletePairs(
        [loaded.placements, ...(run?.workshop?.undo.map(({ placements }) => placements) ?? [])],
        layout,
      )
    )
      return null;
    return { text: changed, placements: loaded.placements.length };
  } catch {
    return null;
  }
}

export function recoveryOptions(kind: SaveKind, text: string): RecoveryOption[] {
  const current = (kind === 'mint' ? decodeMint(text) : decodeRun(text))?.cabinetId;
  return layouts.map((layout) => {
    const preview = candidate(kind, text, layout);
    return {
      layout,
      pegs: layout === 'starter-58' ? 58 : 72,
      fits: preview !== null,
      current: layout === current || (layout === 'starter-58' && current === 'starter-58-classic'),
      placements: preview?.placements ?? 0,
    };
  });
}

/** Preview is read-only. Before one confirmed write, preserve both original blobs, exactly. */
export function recoverCabinet(
  source: SaveSnapshot,
  kind: SaveKind,
  layout: RecoveryLayout,
): string | null {
  const key = kind === 'mint' ? MINT_SAVE_KEY : RUN_SAVE_KEY;
  const unchanged = () => {
    const latest = snapshotSaves();
    return latest.mint === source.mint && latest.run === source.run;
  };
  const text = source[kind];
  const changed = text === null ? null : candidate(kind, text, layout);
  if (!changed) return 'These saved placements do not fit that board. Nothing was changed.';
  if (!unchanged()) return 'Your saves changed in another tab. Reopen recovery to try again.';
  const backup = JSON.stringify(source);
  // Store an independent copy for each original pair of saves. Never replace an earlier backup.
  const backupKey = `cabinet-recovery/v1/${newSaveId()}`;
  if (!writeText(backupKey, backup) || readText(backupKey) !== backup)
    return 'Could not back up the original saves. Nothing was changed.';
  if (!unchanged()) return 'Your saves changed in another tab. Reopen recovery to try again.';
  return writeText(key, changed.text)
    ? null
    : 'Could not save the selection. The backup is intact.';
}
