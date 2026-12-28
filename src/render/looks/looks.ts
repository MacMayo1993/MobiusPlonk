import * as THREE from 'three';
import type { LedgerEvent } from '../../core/index.ts';
import { backdropFor } from '../backdrops.ts';
import type { CabinetView } from '../cabinetView.ts';
import type { DiscFactory, DiscsView, createDiscFactory } from '../discsView.ts';
import { FACE_GLOW } from '../palette.ts';
import type { Prefs } from '../prefs.ts';
import type { Stage } from '../stage.ts';
import { createBowlers } from './bowlers.ts';
import { PLAIN, type Look, type Technique } from './catalogue.ts';
import { createCompass } from './compass.ts';
import { createFinishes } from './finishes.ts';
import { createGeyser } from './geyser.ts';
import { createGradePass } from './gradePass.ts';
import { dropTension, type Rgb, type SceneTint } from './grades.ts';
import { createShafts } from './shafts.ts';
import { createWardrobe } from './wardrobe.ts';

export interface LooksOptions {
  readonly stage: Stage;
  readonly view: CabinetView;
  readonly discs: DiscsView;
  readonly makeDisc: DiscFactory & Pick<ReturnType<typeof createDiscFactory>, 'setDresser'>;
  readonly prefs: Prefs;
  /** The peg field, in world units, between the two launch lips. */
  readonly field: { readonly top: number; readonly bottom: number };
  readonly pegs: readonly THREE.Vector3[];
  readonly pegRadius: number;
  readonly binWidth: number;
}

const CASH_LIGHT = 0xffc44d;
const JACKPOT_LIGHT = 0xffd873;

/** The coins a landing throws up. Presentation only: the ledger has already paid. */
export function coinsFor(event: LedgerEvent & { kind: 'bin' }): number {
  if (event.jackpotCollected) return 130;
  return event.cash > 0 ? 44 : 16;
}

/**
 * Runs whichever designs are chosen. It owns every object it adds, lends dressed materials back as
 * they were, and only listens to the ledger.
 */
export function createLooks(options: LooksOptions) {
  const { stage, view, discs, makeDisc, prefs } = options;
  const { width, height } = view.surfaces.size;
  const wardrobe = createWardrobe(() => stage.scene.environment);
  const dayLight = stage.scene.environmentIntensity;
  const finishes = createFinishes(wardrobe, view.surfaces);
  const grade = createGradePass(stage.output);
  const compass = createCompass(
    { width, ...options.field, pegs: options.pegs, clear: options.pegRadius * 1.7 },
    prefs,
  );
  const geyser = createGeyser(prefs);
  const bowlers = createBowlers(width, height, prefs);
  const shafts = createShafts({ width, height, binWidth: options.binWidth }, prefs);
  stage.scene.add(compass.root, geyser.root, bowlers.root, shafts.root);

  let look: Look = PLAIN;
  let tint: SceneTint = { light: [1, 1, 1], shade: [1, 1, 1] };
  let tension = 0;
  let triumph = 0;
  let skyOver = false;
  /** A preview stands in for the game's own state while it runs. */
  let preview: { left: number; run(left: number): void; end?(): void } | null = null;
  const lent = new THREE.Vector3();

  stage.seam.listen((at, face, leaving) => {
    shafts.cross(at, face, leaving);
    if (leaving) return;
    skyOver = face === 1;
    bowlers.turn(skyOver);
  });

  const display = (hex: number): Rgb => [
    (hex >> 16) / 255,
    ((hex >> 8) & 255) / 255,
    (hex & 255) / 255,
  ];

  function apply(next: Look): void {
    look = next;
    finishes.apply(look);
    makeDisc.setDresser(
      look.coat
        ? (material, surface, source) => {
            if (source) wardrobe.copied(source, material);
            finishes.chip(material, surface);
          }
        : null,
    );
    compass.root.visible = look.instancing === 'compass';
    bowlers.root.visible = look.instancing === 'bowlers';
    geyser.enable(look.instancing === 'geyser');
    shafts.set(look.shafts);
    grade.set(look.grade, tint);
    stage.invalidate();
  }

  function land(at: THREE.Vector3, rising: boolean, coins: number, light: number): void {
    const weight = Math.min(1, coins / 130);
    geyser.burst(at, coins, rising ? -1 : 1);
    shafts.land(at, light, rising, weight);
  }

  /** Show what a design does without waiting for the game to call on it. */
  function demo(technique: Technique): void {
    preview?.end?.();
    preview = null;
    const middle = (options.field.top + options.field.bottom) / 2;
    if (technique === 'instancing' && look.instancing === 'bowlers') {
      bowlers.turn(!skyOver);
      preview = { left: 3, run() {}, end: () => bowlers.turn(skyOver) };
    } else if (technique === 'instancing' && look.instancing === 'compass') {
      const span = options.field.top - options.field.bottom;
      preview = {
        left: 3.2,
        run(left) {
          const t = 1 - left / 3.2;
          compass.magnet(Math.sin(t * Math.PI * 3) * width * 0.34, options.field.top - t * span);
        },
      };
    } else if (
      (technique === 'instancing' && look.instancing === 'geyser') ||
      (technique === 'shafts' && look.shafts === 'catcher')
    ) {
      const rising = Math.random() < 0.35;
      const bin = Math.floor(Math.random() * 6);
      land(view.binPosition(rising ? 'top' : 'bottom', bin), rising, 90, CASH_LIGHT);
    } else if (technique === 'shafts' && look.shafts === 'window') {
      shafts.flood();
    } else if (technique === 'shafts') {
      const face = Math.random() < 0.5 ? 0 : 1;
      const side = face ? 1 : -1;
      shafts.cross(lent.set((side * width) / 2, middle, 0.2), face ? 0 : 1, true);
      shafts.cross(lent.set((-side * width) / 2, middle, 0.2), face, false);
    } else if (technique === 'grade') {
      preview = {
        left: 4.2,
        run(left) {
          grade.setTension(left > 2.4 ? 1 : 0);
          grade.setTriumph(left < 2 && left > 0.8 ? 1 : 0);
        },
        end() {
          grade.setTension(tension);
          grade.setTriumph(0);
        },
      };
    } else {
      // Surfaces show themselves when the light moves over them.
      let swung = 0;
      preview = {
        left: 2.6,
        run(left) {
          stage.rig.lean(Math.sin((left / 2.6) * Math.PI * 2) * 0.34, 0.05, 0.86);
          if (!swung++) stage.invalidate();
        },
        end: () => stage.rig.lean(0, 0, 1),
      };
    }
  }

  stage.onFrame((dt) => {
    if (preview) {
      preview.left -= dt;
      if (preview.left <= 0) {
        preview.end?.();
        preview = null;
      }
    }
    if (compass.root.visible) {
      compass.begin();
      preview?.run(preview.left);
      discs.eachFlying((at) => compass.magnet(at.x, at.y));
      compass.update(dt);
    } else preview?.run(preview.left);
    wardrobe.light(stage.scene.environmentIntensity / dayLight);
    geyser.update(dt);
    bowlers.update(dt);
    shafts.update(dt);
    if (triumph > 0 && !preview) {
      triumph = Math.max(0, triumph - dt);
      grade.setTriumph(triumph > 0 ? 1 : 0);
    }
    grade.update(dt);
  });

  return {
    apply,
    look: (): Look => look,
    demo,
    /** Each painting lends the grade its own light and sky. */
    setScene(mode: 'menu' | 'mint' | 'game', level: number): void {
      const spec = backdropFor(mode, level);
      tint = { light: display(spec.keyHex), shade: display(spec.hemiSky) };
      grade.set(look.grade, tint);
    },
    /** Where the round stands, for the grade. */
    setRound(left: number, total: number, score: number, goal: number): void {
      tension = dropTension(left, total, score, goal);
      if (!preview) grade.setTension(tension);
    },
    /** The goal is met: a flood of window light, and a warm picture for `seconds`. */
    triumph(seconds: number): void {
      triumph = seconds;
      tension = 0;
      if (!preview) grade.setTension(0);
      shafts.flood();
    },
    event(event: LedgerEvent): void {
      if (event.kind !== 'bin') return;
      const light = event.jackpotCollected
        ? JACKPOT_LIGHT
        : event.cash > 0
          ? CASH_LIGHT
          : FACE_GLOW[event.face];
      land(view.binPosition(event.row, event.bin), event.row === 'top', coinsFor(event), light);
    },
    /** A new drop starts on the sky's own side. */
    reset(): void {
      skyOver = false;
      bowlers.turn(false);
    },
  };
}
export type Looks = ReturnType<typeof createLooks>;
