import qrcode from 'qrcode-generator';
import { useMemo } from 'react';

/** The Pix BR Code as an SVG QR (dark modules on white, so every bank app reads it). */
export function PixQr({ payload, size = 184 }: { payload: string; size?: number }) {
  const { path, n } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(payload);
    qr.make();
    const count = qr.getModuleCount();
    let d = '';
    for (let r = 0; r < count; r++) for (let c = 0; c < count; c++) if (qr.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`;
    return { path: d, n: count + 8 }; // 4-module quiet zone
  }, [payload]);
  return (
    <svg className="pix-qr" width={size} height={size} viewBox={`0 0 ${n} ${n}`} role="img" aria-label="QR code do Pix" shapeRendering="crispEdges">
      <rect width={n} height={n} fill="#fff" />
      <path d={path} fill="#1f160d" />
    </svg>
  );
}
