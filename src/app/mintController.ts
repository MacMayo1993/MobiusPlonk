import { decodeMint, encodeMint } from '../meta/mintSave.ts';
import {
  mintStep,
  startMint,
  type MintCommand,
  type MintState,
  type MintStepResult,
} from '../meta/mint.ts';
import { readText, writeText, writeMintAndRun } from '../platform/storage.ts';
import { MINT_SAVE_KEY as SAVE_KEY } from './saveRecovery.ts';

/**
 * Where Mint commands run, like `controller.ts` for Contracts: command → `mintStep` → save. A
 * drop is banked and saved when it is launched, so closing the tab mid-flight loses nothing.
 */
export interface MintController {
  /** The committed Mint (ahead of the screen while chips are in the air). */
  state(): MintState;
  refresh(): string | undefined;
  issueInvention(run: string, expectedRun: string | null, pegId: number, opening: boolean): boolean;
  dispatch(command: MintCommand): MintStepResult;
}

export function createMintController(newSeed: () => number, persistOnOpen = true): MintController {
  let savedText = readText(SAVE_KEY);
  const openedText = savedText;
  const loadedAtOpen = savedText ? decodeMint(savedText) : null;
  let current = loadedAtOpen ?? startMint(newSeed());
  const persist = (): void => {
    const text = encodeMint(current);
    if (writeText(SAVE_KEY, text)) savedText = text;
  };
  if (persistOnOpen && !savedText) persist();

  function refresh(): string | undefined {
    // Another open Mint may have spent brass or received a Contract payout.
    const latest = readText(SAVE_KEY);
    if (latest) {
      if (latest === savedText && !loadedAtOpen && latest === openedText)
        return 'The saved Mint could not be read. Nothing was changed.';
      const loaded = latest === savedText ? null : decodeMint(latest);
      if ((latest !== savedText && !loaded) || (loaded && loaded.cabinetId !== current.cabinetId))
        return 'The saved Mint changed. Reload before playing.';
      if (loaded) {
        current = loaded;
        savedText = latest;
      }
    } else if (savedText !== null) {
      return 'The saved Mint changed. Reload before playing.';
    }
    return undefined;
  }

  return {
    state: () => current,
    refresh,
    issueInvention(run, expectedRun, pegId, opening) {
      const result = mintStep(current, { type: 'issueInvention', pegId, opening });
      if (result.rejected) return false;
      const next = result.state;
      const text = encodeMint(next);
      if (!writeMintAndRun(text, run, savedText, expectedRun)) return false;
      savedText = text;
      current = next;
      return true;
    },
    dispatch(command) {
      const rejected = refresh();
      if (rejected) return { state: current, rejected };
      const result = mintStep(current, command);
      if (result.rejected) return result;
      if (
        command.type === 'upgradeCard' ||
        command.type === 'editPeg' ||
        command.type === 'buyStamp' ||
        command.type === 'buyDouble' ||
        command.type === 'buyQuadBrass' ||
        command.type === 'selectSkin'
      ) {
        const text = encodeMint(result.state);
        if (!writeText(SAVE_KEY, text))
          return {
            state: current,
            rejected: 'Could not save this purchase. Your balance is unchanged.',
          };
        savedText = text;
        current = result.state;
      } else {
        current = result.state;
        persist();
      }
      return result;
    },
  };
}
