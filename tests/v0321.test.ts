import { describe, expect, it } from 'vitest';
import { HOLD_SLOP, HoldGuard, TAP_SLOP, decideSheetDrag, isTap, sheetShouldClose } from '../src/ui/touch';

describe('táctil v0.32.1', () => {
  it('toque vs arrastre', () => {
    expect(isTap(2, 3, 120)).toBe(true);
    expect(isTap(TAP_SLOP + 1, 0, 100)).toBe(false);
    expect(isTap(0, 0, 2000)).toBe(false);
  });
  it('la hoja no roba el scroll de la lista', () => {
    const base = { fromHandle: false, dx: 0, dy: 0 };
    expect(decideSheetDrag({ ...base, scrollTop: 0, dy: 3 })).toBe('wait');
    expect(decideSheetDrag({ ...base, scrollTop: 0, dy: 20 })).toBe('drag');
    expect(decideSheetDrag({ ...base, scrollTop: 120, dy: 40 })).toBe('scroll');
    expect(decideSheetDrag({ ...base, scrollTop: 0, dy: -30 })).toBe('scroll');
    expect(decideSheetDrag({ ...base, scrollTop: 0, dx: 40, dy: 10 })).toBe('scroll');
    expect(decideSheetDrag({ fromHandle: true, scrollTop: 500, dx: 0, dy: 0 })).toBe('drag');
  });
  it('cierre por distancia o por gesto rápido', () => {
    expect(sheetShouldClose(40, 0.1)).toBe(false);
    expect(sheetShouldClose(130, 0.1)).toBe(true);
    expect(sheetShouldClose(60, 1.2)).toBe(true);
    expect(sheetShouldClose(10, 2)).toBe(false);
  });
  it('la pulsación larga se cancela al mover o al hacer scroll', () => {
    const g = new HoldGuard();
    g.start(10, 10, 1000);
    expect(g.move(10 + HOLD_SLOP - 1, 10)).toBe(false);
    expect(g.canFire(-1)).toBe(true);
    expect(g.canFire(1200)).toBe(false); // hubo scroll tras empezar
    g.start(10, 10, 1000);
    expect(g.move(10, 10 + HOLD_SLOP + 2)).toBe(true);
    expect(g.canFire(-1)).toBe(false);
  });
});
