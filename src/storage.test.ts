import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultDevice } from './devices';
import { readDevices, saveDevices } from './storage';

afterEach(() => vi.unstubAllGlobals());

describe('armazenamento local', () => {
  it('salva e recupera presets sem depender de backend', async () => {
    const get = vi.fn().mockResolvedValue({ 'responsive-simulator:devices': [defaultDevice] });
    const set = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('chrome', { storage: { local: { get, set } } });
    expect(await readDevices()).toEqual([defaultDevice]);
    await saveDevices([defaultDevice]);
    expect(set).toHaveBeenCalledWith({ 'responsive-simulator:devices': [defaultDevice] });
  });

  it('não substitui dados inválidos silenciosamente', async () => {
    vi.stubGlobal('chrome', { storage: { local: { get: vi.fn().mockResolvedValue({ 'responsive-simulator:devices': [{ broken: true }] }) } } });
    await expect(readDevices()).rejects.toThrow('Nenhum dado foi substituído');
  });
});
