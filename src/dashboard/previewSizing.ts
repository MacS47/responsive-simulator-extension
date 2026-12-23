import { dimensions } from '../devices';
import type { Device } from '../devices';

export function frameSize(device: Device, landscape: boolean, frame: boolean) {
  const size = dimensions(device, landscape);
  const padding = frame ? (device.frame === 'phone' ? 11 : device.frame === 'tablet' ? 15 : 9) : 0;
  const border = frame ? 2 : 0;
  return { ...size, padding, border, outerWidth: size.width + (padding + border) * 2, outerHeight: size.height + (padding + border) * 2 };
}

export function fitScale(width: number, height: number, deviceWidth: number, deviceHeight: number): number {
  if (width <= 0 || height <= 0 || deviceWidth <= 0 || deviceHeight <= 0) return 1;
  return Math.min(1, width / deviceWidth, height / deviceHeight);
}

export function zoomPercent(scale: number): number {
  return Math.max(1, Math.min(100, Math.floor(scale * 100)));
}
