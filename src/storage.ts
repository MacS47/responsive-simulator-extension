import { validateDevice } from './devices';
import type { Device } from './devices';

const KEY = 'responsive-simulator:devices';

export async function readDevices(): Promise<Device[]> {
  if (typeof chrome === 'undefined' || !chrome.storage) return [];
  const data = await chrome.storage.local.get(KEY);
  const value: unknown = data[KEY];
  if (value === undefined) return [];
  if (!Array.isArray(value) || !value.every(validateDevice)) {
    throw new Error('Os dispositivos salvos estão inválidos. Nenhum dado foi substituído.');
  }
  return value;
}

export async function saveDevices(devices: Device[]): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.storage) {
    throw new Error('O armazenamento está disponível somente na extensão.');
  }
  await chrome.storage.local.set({ [KEY]: devices });
}
