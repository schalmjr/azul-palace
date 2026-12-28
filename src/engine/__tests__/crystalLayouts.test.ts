import { describe, expect, it } from 'vitest';
import { isCrystalVariant, PLAYABLE_VARIANTS } from '../boards';
import { TILE_COLORS } from '../constants';
import { CRYSTAL_LAYOUTS } from '../crystalLayouts';

describe('Crystal Mosaic board transcription', () => {
  it('hides any side whose printed spaces are not known', () => {
    const known = Object.entries(CRYSTAL_LAYOUTS).filter(([, l]) => l !== null).map(([side]) => side);
    expect(PLAYABLE_VARIANTS.filter(isCrystalVariant)).toEqual(known);
  });

  it('prints each color once on every side that is known', () => {
    for (const layout of Object.values(CRYSTAL_LAYOUTS)) {
      if (!layout) continue;
      expect(layout.map((row) => row.length)).toEqual([5, 5, 5, 5, 5]);
      expect(layout.flat().filter((c) => c !== null).sort()).toEqual([...TILE_COLORS].sort());
    }
  });
});
