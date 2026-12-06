import { decodeMint, encodeMint } from '../meta/mintSave.ts';
import {
  mintStep,
  startMint,
  type MintCommand,
  type MintState,
  type MintStepResult,
} from '../meta/mint.ts';
import { readText, writeText } from '../platform/storage.ts';

/**
 * Where Mint commands run, like `controller.ts` for Contracts: command → `mintStep` → save. A
 * drop is banked and saved when it is launched, so closing the tab mid-flight loses nothing.
 */
export interface MintController {
  /** The committed Mint (ahead of the screen while chips are in the air). */
  state(): MintState;
  dispatch(command: MintCommand): MintStepResult;
}

const SAVE_KEY = 'mint/v1';

export function createMintController(newSeed: () => number): MintController {
  let savedText = readText(SAVE_KEY);
  let current = (savedText ? decodeMint(savedText) : null) ?? startMint(newSeed());
  const persist = (): void => {
    const text = encodeMint(current);
    if (writeText(SAVE_KEY, text)) savedText = text;
  };
  persist();

  return {
    state: () => current,
    dispatch(command) {
      // Another open Mint may have spent brass or received a Contract payout.
      const latest = readText(SAVE_KEY);
      if (latest && latest !== savedText) {
        current = decodeMint(latest) ?? current;
        savedText = latest;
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
