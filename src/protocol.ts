import { dimensions } from './devices';
import type { Device } from './devices';

const MOBILE_UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

export interface DebugTarget {
  tabId: number;
}

export interface Protocol {
  sendCommand(target: DebugTarget, method: string, params?: object): Promise<unknown>;
}

export function previewCommands(device: Device, landscape: boolean): Array<{ method: string; params: object }> {
  const size = dimensions(device, landscape);
  return [
    { method: 'Emulation.setDeviceMetricsOverride', params: {
      width: size.width,
      height: size.height,
      deviceScaleFactor: device.dpr,
      mobile: device.mobile,
      screenWidth: size.width,
      screenHeight: size.height,
      dontSetVisibleSize: true,
    } },
    { method: 'Emulation.setTouchEmulationEnabled', params: { enabled: device.touch, maxTouchPoints: device.touch ? 5 : 1 } },
    { method: 'Emulation.setUserAgentOverride', params: { userAgent: device.userAgent && device.mobile ? MOBILE_UA : '' } },
    { method: 'Emulation.setFocusEmulationEnabled', params: { enabled: true } },
  ];
}

export async function applyPreview(protocol: Protocol, tabId: number, device: Device, landscape: boolean): Promise<void> {
  for (const { method, params } of previewCommands(device, landscape)) {
    await protocol.sendCommand({ tabId }, method, params);
  }
}
