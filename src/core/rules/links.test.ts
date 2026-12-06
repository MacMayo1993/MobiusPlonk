import { describe, expect, it } from 'vitest';
import { buildPegs, STARTER_CABINET as cabinet } from '../cabinet.ts';
import type { PartId } from '../content/parts.ts';
import { neighbourSockets, placementPreview, relayReceivers } from './links.ts';

const pegs = buildPegs(cabinet);
const rowOf = (r: number) => pegs.filter((p) => p.row === r);
const none = new Map<number, PartId>();

describe('placement preview', () => {
  it('a Tracing Peg reads the socket on its right, wrapping at the row end', () => {
    const row = rowOf(2);
    const first = row[0]!;
    const last = row[row.length - 1]!;
    const board = new Map<number, PartId>([[first.id, 'chainBell']]);
    const wrapped = placementPreview(cabinet, board, [last.id], 'tracingPeg');
    expect(wrapped.sourceId).toBe(first.id);
    expect(wrapped.copies).toBe('chainBell');
    // Nothing on its right: the fallback.
    expect(placementPreview(cabinet, none, [first.id], 'tracingPeg').copies).toBeNull();
  });

  it('a copier never copies another copier', () => {
    const row = rowOf(1);
    const board = new Map<number, PartId>([[row[1]!.id, 'mirrorPeg']]);
    expect(placementPreview(cabinet, board, [row[0]!.id], 'tracingPeg').copies).toBeNull();
  });

  it('is judged after the placement replaces what is on the socket', () => {
    const peg = rowOf(3)[2]!;
    const beside = neighbourSockets(cabinet, peg.id);
    const board = new Map<number, PartId>([
      [peg.id, 'chainBell'],
      [beside[0]!.id, 'brassBumper'],
    ]);
    const preview = placementPreview(cabinet, board, [peg.id], 'keystone');
    expect(preview.neighbourParts).toBe(1);
    expect(preview.links).toHaveLength(beside.length);
  });

  it('a Relay passes to the nearer peg in the next row', () => {
    const peg = rowOf(2)[1]!;
    const receivers = relayReceivers(cabinet, peg, 1);
    expect(receivers.length).toBeGreaterThan(0);
    for (const r of receivers) expect(r.row).toBe(peg.row + 1);
    const preview = placementPreview(cabinet, none, [peg.id], 'relay');
    expect(preview.links.map((l) => l.pegId)).toEqual(
      expect.arrayContaining(receivers.map((r) => r.id)),
    );
  });

  it('field parts carry their reach and a Seam Magnet its kick', () => {
    const peg = rowOf(4)[0]!;
    const seam = placementPreview(cabinet, none, [peg.id], 'seamMagnet');
    expect(seam.field?.arrow.x).toBe(1);
    expect(seam.kick?.x).toBe(-1);
    expect(placementPreview(cabinet, none, [peg.id], 'vaneMagnet').field).toBeDefined();
  });
});
