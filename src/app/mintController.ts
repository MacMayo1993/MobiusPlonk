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
  const text = readText(SAVE_KEY);
  let current = (text ? decodeMint(text) : null) ?? startMint(newSeed());
  writeText(SAVE_KEY, encodeMint(current));

  return {
    state: () => current,
    dispatch(command) {
      const result = mintStep(current, command);
      if (result.rejected) return result;
      current = result.state;
      writeText(SAVE_KEY, encodeMint(current));
      return result;
    },
  };
}
