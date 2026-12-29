import * as THREE from 'three';
import type { LedgerEvent } from '../../core/index.ts';
import type { Quality } from '../adaptiveQuality.ts';
import { backdropFor } from '../backdrops.ts';
import type { CabinetView } from '../cabinetView.ts';
import type { DiscsView, createDiscFactory } from '../discsView.ts';
import { FACE_GLOW } from '../palette.ts';
import type { Prefs } from '../prefs.ts';
import type { Stage } from '../stage.ts';
import { createBeam } from './beam.ts';
import { createCompass } from './compass.ts';
import { createFinishes } from './finishes.ts';
import { createGradePass } from './gradePass.ts';
import { dropTension, type Rgb } from './grades.ts';

export interface LooksOptions {
  readonly stage: Stage;
  readonly view: CabinetView;
  readonly discs: DiscsView;
  readonly makeDisc: Pick<ReturnType<typeof createDiscFactory>, 'setDresser'>;
  readonly prefs: Prefs;
  /** The peg field, in world units, between the two launch lips. */
  readonly field: { readonly top: number; readonly bottom: number };
  readonly pegs: readonly THREE.Vector3[];
  readonly pegRadius: number;
  readonly binWidth: number;
  readonly straightRails: boolean;
}

const CASH_LIGHT = 0xffc44d;
const JACKPOT_LIGHT = 0xffd873;

const display = (hex: number): Rgb => [
  (hex >> 16) / 255,
  ((hex >> 8) & 255) / 255,
  (hex & 255) / 255,
];

/**
 * The board's look: its glass and coats, the compass field, the beam on a landing and the grade
 * over the finished picture. It only listens to the ledger.
 */
export function createLooks(options: LooksOptions) {
  const { stage, view, discs, prefs } = options;
  const { width, height } = view.surfaces.size;
  const dayLight = stage.scene.environmentIntensity;
  const finishes = createFinishes(view.surfaces, options.makeDisc, stage.scene.environment);
  const grade = createGradePass(stage.output);
  const compass = createCompass(
    {
      width,
      ...options.field,
      pegs: options.pegs,
      clear: options.pegRadius * 1.7,
      straight: options.straightRails,
    },
    prefs,
  );
  const beam = createBeam({ height, binWidth: options.binWidth }, prefs);
  stage.scene.add(compass.root, beam.root, finishes.warm);

  let triumph = 0;
  const pull = (at: THREE.Vector3): void => compass.magnet(at.x, at.y);
  stage.onFrame((dt) => {
    if (compass.root.visible) {
      compass.begin();
      discs.eachFlying(pull);
      compass.update(dt);
    }
    finishes.light(stage.scene.environmentIntensity / dayLight);
    beam.update(dt);
    if (triumph > 0) {
      triumph = Math.max(0, triumph - dt);
      grade.setTriumph(triumph > 0 ? 1 : 0);
    }
    grade.update(dt);
  });

  /** Each painting lends the grade its own light and sky. */
  function setScene(mode: 'menu' | 'mint' | 'game', level: number): void {
    const spec = backdropFor(mode, level);
    grade.setScene({ light: display(spec.keyHex), shade: display(spec.hemiSky) });
  }
  // The table starts blank, which would draw a black picture.
  setScene('menu', 1);

  return {
    setScene,
    /** The slowest phones go without the needles and the cover's film. */
    setQuality(quality: Quality): void {
      compass.root.visible = quality !== 'light';
      finishes.setQuality(quality);
    },
    /** Where the round stands: the picture tightens on its last drops. All zero away from one. */
    setRound(left: number, total: number, score: number, goal: number): void {
      grade.setTension(dropTension(left, total, score, goal));
    },
    /** A replay borrows the stage: the live round's tension is not part of its story. */
    lend: (on: boolean): void => grade.setResting(on),
    /** A warm picture for `seconds`: the goal is met, or a round is won. */
    triumph(seconds: number): void {
      triumph = seconds;
      grade.setTension(0);
    },
    /** Light the catcher a PLÖNK landed in. */
    land(event: LedgerEvent & { kind: 'bin' }): void {
      const light = event.jackpotCollected
        ? JACKPOT_LIGHT
        : event.cash > 0
          ? CASH_LIGHT
          : FACE_GLOW[event.face];
      const weight = event.jackpotCollected ? 1 : event.cash > 0 ? 0.34 : 0.12;
      beam.land(view.binPosition(event.row, event.bin), light, event.row === 'top', weight);
    },
  };
}
