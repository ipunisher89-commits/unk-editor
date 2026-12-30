(function (global) {
  "use strict";

  const NS = global.UNKEditor = global.UNKEditor || {};

  /* Маленькие SVG-флаги 18×12. */
  const FLAG_BANDS = {
    ru: [["#ffffff", 1], ["#0039a6", 1], ["#d52b1e", 1]],
    de: [["#000000", 1], ["#dd0000", 1], ["#ffce00", 1]],
    es: [["#aa151b", 1], ["#f1bf00", 2], ["#aa151b", 1]]
  };

  const FLAG_VERTICAL = {
    fr: [["#002395", 1], ["#ffffff", 1], ["#ed2939", 1]],
    pt: [["#046a38", 2], ["#da291c", 3]]
  };

  const FLAG_W = 18;
  const FLAG_H = 12;

  function bandRects(bands, vertical) {
    const total = bands.reduce((sum, band) => sum + band[1], 0);
    let offset = 0;
    const rects = [];
    for (const [color, weight] of bands) {
      const size = (vertical ? FLAG_W : FLAG_H) * (weight / total);
      const rect = vertical
        ? '<rect x="' + offset.toFixed(2) + '" y="0" width="' + (size + 0.15).toFixed(2) + '" height="' + FLAG_H + '" fill="' + color + '"/>'
        : '<rect x="0" y="' + offset.toFixed(2) + '" width="' + FLAG_W + '" height="' + (size + 0.15).toFixed(2) + '" fill="' + color + '"/>';
      rects.push(rect);
      offset += size;
    }
    return rects.join("");
  }

  function starPolygon(cx, cy, radius, angle, fill) {
    const points = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? radius : radius * 0.382;
      const a = angle + (i * Math.PI) / 5;
      points.push((cx + r * Math.cos(a)).toFixed(2) + "," + (cy + r * Math.sin(a)).toFixed(2));
    }
    return '<polygon points="' + points.join(" ") + '" fill="' + fill + '"/>';
  }

  function flagSvg(code) {
    const W = FLAG_W;
    const H = FLAG_H;
    const parts = [];

    if (FLAG_BANDS[code]) {
      parts.push(bandRects(FLAG_BANDS[code], false));
    } else if (FLAG_VERTICAL[code]) {
      parts.push(bandRects(FLAG_VERTICAL[code], true));
      if (code === "pt") {
        parts.push('<circle cx="7.2" cy="6" r="2.15" fill="none" stroke="#ffe900" stroke-width="0.6"/>');
        parts.push('<rect x="6.5" y="4.9" width="1.4" height="2.2" rx="0.55" fill="#ffffff"/>');
      }
    } else if (code === "en") {
      parts.push('<rect width="' + W + '" height="' + H + '" fill="#012169"/>');
      parts.push('<path d="M0,0 L' + W + "," + H + " M" + W + ',0 L0,' + H + '" stroke="#ffffff" stroke-width="2.4"/>');
      parts.push('<path d="M0,0 L' + W + "," + H + " M" + W + ',0 L0,' + H + '" stroke="#c8102e" stroke-width="0.95"/>');
      parts.push('<path d="M' + W / 2 + ',0 V' + H + " M0," + H / 2 + " H" + W + '" stroke="#ffffff" stroke-width="4.2"/>');
      parts.push('<path d="M' + W / 2 + ',0 V' + H + " M0," + H / 2 + " H" + W + '" stroke="#c8102e" stroke-width="2.4"/>');
    } else if (code === "ja") {
      parts.push('<rect width="' + W + '" height="' + H + '" fill="#ffffff"/>');
      parts.push('<circle cx="' + W / 2 + '" cy="' + H / 2 + '" r="3.6" fill="#bc002d"/>');
    } else if (code === "zh") {
      parts.push('<rect width="' + W + '" height="' + H + '" fill="#de2910"/>');
      const bigX = 3;
      const bigY = 3;
      parts.push(starPolygon(bigX, bigY, 1.8, -Math.PI / 2, "#ffde00"));
      [
        [6.0, 1.2],
        [7.2, 2.4],
        [7.2, 4.2],
        [6.0, 5.4]
      ].forEach(([sx, sy]) => {
        const angle = Math.atan2(bigY - sy, bigX - sx);
        parts.push(starPolygon(sx, sy, 0.62, angle, "#ffde00"));
      });
    } else if (code === "tr") {
      parts.push('<rect width="' + W + '" height="' + H + '" fill="#e30a17"/>');
      parts.push('<circle cx="6.9" cy="6" r="3" fill="#ffffff"/>');
      parts.push('<circle cx="7.9" cy="6" r="2.6" fill="#e30a17"/>');
      parts.push(starPolygon(12.9, 6, 1.45, Math.PI, "#ffffff"));
    } else if (code === "ar") {
      parts.push('<rect width="' + W + '" height="' + H + '" fill="#007a3d"/>');
      parts.push('<circle cx="8" cy="6" r="2.6" fill="#ffffff"/>');
      parts.push('<circle cx="9.4" cy="6" r="2.1" fill="#007a3d"/>');
    } else {
      parts.push('<rect width="' + W + '" height="' + H + '" fill="#1e2230"/>');
    }

    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + " " + H + '">' + parts.join("") + "</svg>";
  }

  NS.flags = { svg: flagSvg };
})(typeof window !== "undefined" ? window : globalThis);
