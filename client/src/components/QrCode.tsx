import { useRef } from "react";
import { QRCodeCanvas, QRCodeSVG } from "qrcode.react";
import { isLocalOnlyUrl, qrTargetUrl } from "../lib/url-utils";

interface Props {
  shortUrl: string;
  slug: string;
  /** Display size in CSS pixels. */
  size?: number;
}

// Pixel size of the downloadable PNG: large enough to print sharply.
const DOWNLOAD_SIZE = 1024;

/**
 * QR code for a short link, generated entirely in the browser.
 *
 * - The code encodes `<shortUrl>?src=qr`, so the server can count scans
 *   separately from ordinary clicks.
 * - The visible code is an SVG (crisp at any zoom). A hidden, high-resolution
 *   <canvas> is rendered alongside it purely to produce the PNG download.
 */
function QrCode({ shortUrl, slug, size = 152 }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const value = qrTargetUrl(shortUrl);

  const download = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = `qr-${slug}.png`;
    link.click();
  };

  return (
    <div className="flex flex-col items-center gap-2">
      {/* White background and margin ("quiet zone") are required for scanners to read the code. */}
      <div className="rounded-lg bg-white p-2">
        <QRCodeSVG value={value} size={size} level="M" marginSize={2} title={`QR code for ${shortUrl}`} />
      </div>
      <QRCodeCanvas
        ref={canvasRef}
        value={value}
        size={DOWNLOAD_SIZE}
        level="M"
        marginSize={4}
        className="hidden"
        aria-hidden="true"
      />
      <button
        type="button"
        onClick={download}
        className="rounded-md border border-slate-700 px-3 py-1 text-xs text-slate-300 hover:border-indigo-500 hover:text-white"
      >
        Download PNG
      </button>
      {isLocalOnlyUrl(shortUrl) && (
        <p className="max-w-[12rem] text-center text-[11px] leading-snug text-amber-300/80">
          Phones can't open localhost links. Set SHORT_URL_BASE to this computer's network address to scan it.
        </p>
      )}
    </div>
  );
}

export default QrCode;
