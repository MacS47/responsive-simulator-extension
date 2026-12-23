import { describe, expect, it } from 'vitest';
import { defaultDevice, devices } from '../devices';
import { fitScale, frameSize, zoomPercent } from './previewSizing';

describe('área de preview', () => {
  it('ajusta o mockup inteiro à altura e à largura disponíveis', () => {
    const phone = frameSize(defaultDevice, false, true);
    expect(phone.outerHeight).toBe(870);
    expect(fitScale(800, 500, phone.outerWidth, phone.outerHeight)).toBeCloseTo(500 / 870);
    expect(fitScale(200, 800, phone.outerWidth, phone.outerHeight)).toBeCloseTo(200 / 416);
    expect(fitScale(1000, 1000, phone.outerWidth, phone.outerHeight)).toBe(1);
  });

  it('recalcula após rotação e usa dimensões sem moldura quando ela é desligada', () => {
    const phone = frameSize(defaultDevice, true, true);
    expect(phone).toMatchObject({ width: 844, height: 390, outerWidth: 870, outerHeight: 416 });
    expect(frameSize(defaultDevice, false, false)).toMatchObject({ width: 390, height: 844, outerWidth: 390, outerHeight: 844 });
    const desktop = frameSize(devices.find((device) => device.kind === 'desktop')!, false, true);
    expect(fitScale(800, 500, desktop.outerWidth, desktop.outerHeight)).toBeCloseTo(800 / 1462);
  });

  it('não usa zero como escala e apresenta percentual inteiro sem aumentar além de 100%', () => {
    expect(fitScale(0, 0, 416, 870)).toBe(1);
    expect(zoomPercent(0.715)).toBe(71);
    expect(zoomPercent(1.2)).toBe(100);
    expect(zoomPercent(0)).toBe(1);
  });
});
