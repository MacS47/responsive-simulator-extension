import { describe, expect, it, vi } from 'vitest';
import { defaultDevice } from './devices';
import { applyPreview, previewCommands } from './protocol';

describe('CDP', () => {
  it('aplica as dimensões CSS, DPR e toque no alvo correto', async () => {
    const sendCommand = vi.fn().mockResolvedValue(undefined);
    await applyPreview({ sendCommand }, 42, defaultDevice, true);
    expect(sendCommand).toHaveBeenCalledWith({ tabId: 42 }, 'Emulation.setDeviceMetricsOverride', expect.objectContaining({ width: 844, height: 390, deviceScaleFactor: 3, mobile: true }));
    expect(sendCommand).toHaveBeenCalledWith({ tabId: 42 }, 'Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    expect(sendCommand).toHaveBeenCalledWith({ tabId: 42 }, 'Emulation.setUserAgentOverride', { userAgent: expect.stringContaining('Android') });
  });

  it('desativa emulação móvel e permite usar o user-agent original', () => {
    const commands = previewCommands({ ...defaultDevice, mobile: false, touch: false, userAgent: false }, false);
    expect(commands).toContainEqual({ method: 'Emulation.setTouchEmulationEnabled', params: { enabled: false, maxTouchPoints: 1 } });
    expect(commands).toContainEqual({ method: 'Emulation.setUserAgentOverride', params: { userAgent: '' } });
    expect(commands[0]?.params).toMatchObject({ mobile: false, width: 390, height: 844 });
  });

  it('propaga falhas em vez de fingir sucesso', async () => {
    const sendCommand = vi.fn().mockRejectedValue(new Error('CDP indisponível'));
    await expect(applyPreview({ sendCommand }, 1, defaultDevice, false)).rejects.toThrow('CDP indisponível');
  });
});
