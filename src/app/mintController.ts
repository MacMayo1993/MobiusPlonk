import { decodeMint, encodeMint } from '../meta/mintSave.ts';
import {
  mintStep,
  startMint,
  type MintCommand,
  type MintState,
  type MintStepResult,
} from '../meta/mint.ts';
import { readText, writeText } from '../platform/storage.ts';
import { MINT_SAVE_KEY as SAVE_KEY } from './saveRecovery.ts';

/**
 * Where Mint commands run, like `controller.ts` for Contracts: command → `mintStep` → save. A
 * drop is banked and saved when it is launched, so closing the tab mid-flight loses nothing.
 */
export interface MintController {
  /** The committed Mint (ahead of the screen while chips are in the air). */
  state(): MintState;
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

  return {
    state: () => current,
    dispatch(command) {
      // Another open Mint may have spent brass or received a Contract payout.
      const latest = readText(SAVE_KEY);
      if (latest) {
        if (latest === savedText && !loadedAtOpen && latest === openedText)
          return {
            state: current,
            rejected: 'The saved Mint could not be read. Nothing was changed.',
          };
        const loaded = latest === savedText ? null : decodeMint(latest);
        if ((latest !== savedText && !loaded) || (loaded && loaded.cabinetId !== current.cabinetId))
          return { state: current, rejected: 'The saved Mint changed. Reload before playing.' };
        if (loaded) {
          current = loaded;
          savedText = latest;
        }
      } else if (savedText !== null) {
        return { state: current, rejected: 'The saved Mint changed. Reload before playing.' };
      }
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
