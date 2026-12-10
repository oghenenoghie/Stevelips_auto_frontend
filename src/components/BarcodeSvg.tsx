"use client";

import React from "react";

// Standard ISO/IEC 15417 Code 128 bar/space patterns (indices 0..106).
const CODE128_PATTERNS: readonly string[] = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312",
  "132212", "221213", "221312", "231212", "112232", "122132", "122231", "113222",
  "123122", "123221", "223211", "221132", "221231", "213212", "223112", "312131",
  "311222", "321122", "321221", "312212", "322112", "322211", "212123", "212321",
  "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121",
  "313121", "211331", "231131", "213113", "213311", "213131", "311123", "311321",
  "331121", "312113", "312311", "332111", "314111", "221411", "431111", "111224",
  "111422", "121124", "121421", "141122", "141221", "112214", "112412", "122114",
  "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112",
  "421211", "212141", "214121", "412121", "111143", "111341", "131141", "114113",
  "114311", "411113", "411311", "113141", "114131", "311141", "411131", "211412",
  "211214", "211232", "2331112",
];

const START_CODE_B = 104;
const STOP_CODE = 106;

export function encodeCode128B(value: string): number[] {
  const cleaned = value.trim();
  if (!cleaned) return [];

  const codes: number[] = [START_CODE_B];
  let checksum = START_CODE_B;

  for (let i = 0; i < cleaned.length; i += 1) {
    const cp = cleaned.charCodeAt(i);
    if (cp < 32 || cp > 126) return [];
    const symbol = cp - 32;
    codes.push(symbol);
    checksum += symbol * (i + 1);
  }

  codes.push(checksum % 103);
  codes.push(STOP_CODE);

  const widths: number[] = [];
  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code];
    for (let j = 0; j < pattern.length; j += 1) {
      widths.push(Number(pattern[j]));
    }
  }
  return widths;
}

export function BarcodeSvg({
  value,
  height = 56,
  moduleWidth = 1.8,
  showText = true,
}: {
  value: string;
  height?: number;
  moduleWidth?: number;
  showText?: boolean;
}) {
  const widths = encodeCode128B(value);
  if (widths.length === 0) {
    return <span className="mono">{value}</span>;
  }

  const quietModules = 10;
  const totalModules = widths.reduce((sum, w) => sum + w, 0) + quietModules * 2;
  const svgWidth = Math.round(totalModules * moduleWidth);
  const paddingTop = 8;
  const textArea = showText ? 22 : 8;
  const svgHeight = paddingTop + height + textArea;

  const bars: { x: number; w: number }[] = [];
  let cursor = quietModules * moduleWidth;
  widths.forEach((w, idx) => {
    const rectW = w * moduleWidth;
    if (idx % 2 === 0) {
      bars.push({ x: cursor, w: rectW });
    }
    cursor += rectW;
  });

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={svgWidth}
      height={svgHeight}
      viewBox={`0 0 ${svgWidth} ${svgHeight}`}
      role="img"
      aria-label={`Code 128 barcode ${value}`}
      style={{ maxWidth: "100%", height: "auto", display: "block" }}
    >
      <rect width="100%" height="100%" fill="#FFFFFF" rx={4} />
      {bars.map((bar, index) => (
        <rect
          key={index}
          x={bar.x}
          y={paddingTop}
          width={bar.w}
          height={height}
          fill="#111827"
        />
      ))}
      {showText && (
        <text
          x={svgWidth / 2}
          y={paddingTop + height + 16}
          textAnchor="middle"
          fontFamily="monospace"
          fontSize="12"
          fontWeight="700"
          letterSpacing="1.6"
          fill="#111827"
        >
          {value}
        </text>
      )}
    </svg>
  );
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/**
 * Opens a clean print dialog with a dealership vehicle key-tag / windshield barcode label.
 */
export function printVehicleBarcodeLabel(params: {
  barcode: string;
  title: string;
  stockNumber: string;
  vin: string;
  priceDisplay: string;
  branchName?: string;
}) {
  const widths = encodeCode128B(params.barcode);
  if (widths.length === 0) return;

  const quietModules = 10;
  const moduleWidth = 1.9;
  const barHeight = 60;
  const totalModules = widths.reduce((s, w) => s + w, 0) + quietModules * 2;
  const svgW = Math.round(totalModules * moduleWidth);
  let cursor = quietModules * moduleWidth;
  const rects: string[] = [];
  widths.forEach((w, idx) => {
    const rw = w * moduleWidth;
    if (idx % 2 === 0) {
      rects.push(
        `<rect x="${cursor.toFixed(2)}" y="8" width="${rw.toFixed(2)}" height="${barHeight}" fill="#111827"/>`
      );
    }
    cursor += rw;
  });

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Vehicle Barcode Tag — ${escapeHtml(params.stockNumber)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; margin: 24px; background: #fff; color: #111827; }
    .tag { width: 380px; border: 1.5px solid #cbd5e1; border-radius: 10px; overflow: hidden; }
    .tag-head { background: #11241e; color: #f5f4ef; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; font-size: 11px; letter-spacing: 0.08em; font-weight: 700; }
    .tag-branch { color: #d7b167; font-weight: 600; }
    .tag-body { padding: 14px; }
    .tag-title { font-size: 16px; font-weight: 700; margin-bottom: 4px; }
    .tag-meta { font-family: monospace; font-size: 11px; color: #475569; margin-bottom: 6px; }
    .tag-price { font-family: monospace; font-size: 14px; font-weight: 700; color: #11241e; margin-bottom: 10px; }
    .barcode-box { display: flex; justify-content: center; border-top: 1px dashed #cbd5e1; padding-top: 10px; }
    @media print { body { margin: 0; } }
  </style>
</head>
<body>
  <div class="tag">
    <div class="tag-head">
      <span>STEVELIPS AUTO</span>
      <span class="tag-branch">${escapeHtml(params.branchName || "")}</span>
    </div>
    <div class="tag-body">
      <div class="tag-title">${escapeHtml(params.title)}</div>
      <div class="tag-meta">STK: ${escapeHtml(params.stockNumber)} &nbsp;|&nbsp; VIN: ${escapeHtml(params.vin)}</div>
      <div class="tag-price">ASKING: ${escapeHtml(params.priceDisplay)}</div>
      <div class="barcode-box">
        <svg xmlns="http://www.w3.org/2000/svg" width="${svgW}" height="${barHeight + 30}" viewBox="0 0 ${svgW} ${barHeight + 30}">
          <rect width="100%" height="100%" fill="#ffffff"/>
          ${rects.join("")}
          <text x="${(svgW / 2).toFixed(1)}" y="${barHeight + 24}" text-anchor="middle" font-family="monospace" font-size="13" font-weight="700" letter-spacing="1.8" fill="#111827">${escapeHtml(params.barcode)}</text>
        </svg>
      </div>
    </div>
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;

  const win = window.open("", "_blank", "width=460,height=340");
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}
