import type { Device } from '../devices';
import { dimensions } from '../devices';
import { frameUrl } from '../frameAccess';

interface Props {
  device: Device;
  landscape: boolean;
  zoom: number;
  frame: boolean;
  url: string;
  revision: number;
  extensionId?: string | undefined;
}

export function DeviceFrame({ device, landscape, zoom, frame, url, revision, extensionId }: Props) {
  const size = dimensions(device, landscape);
  const padding = frame ? (device.frame === 'phone' ? 11 : device.frame === 'tablet' ? 15 : 9) : 0;
  const border = frame ? 2 : 0;
  const outerWidth = size.width + (padding + border) * 2;
  const outerHeight = size.height + (padding + border) * 2;
  const scale = zoom / 100;

  return <div className="device-wrap" style={{ width: outerWidth * scale, height: outerHeight * scale }}>
    <div style={{ width: outerWidth, height: outerHeight, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
      {frame && <div className={`device-shell ${device.frame}`} data-landscape={landscape}>
        {device.frame === 'phone' && <><span className="device-notch" /><span className="device-home" /></>}
        {device.frame === 'tablet' && <span className="device-camera" />}
      </div>}
      <div className={`device-screen ${frame ? device.frame : ''}`} style={{
        left: padding + border, top: padding + border, width: size.width, height: size.height,
        borderRadius: frame ? undefined : 8,
      }}>
        <iframe key={`${url}:${revision}:${device.id}:${device.dpr}:${device.mobile}:${device.touch}:${device.userAgent}:${landscape}`} title="Preview do site" src={frameUrl(url, device, landscape, extensionId)} width={size.width} height={size.height} allow="fullscreen" sandbox="allow-same-origin allow-scripts allow-forms allow-popups allow-modals allow-downloads" />
      </div>
    </div>
  </div>;
}
