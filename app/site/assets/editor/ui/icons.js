(function (global) {
  "use strict";

  const NS = global.UNKEditor = global.UNKEditor || {};

  const inner = {
  "project-c": "<path d=\"M4 8.5H20V20.5H4Z\"/><path d=\"M4 8.5L6 5.5H18L20 8.5\"/><path d=\"M9 3H14L15.5 4.5V8.5H9Z\"/><path d=\"M11 5.8H13.2\"/>",
  "folder": "<path d=\"M3 7A1 1 0 0 1 4 6H9L11 8H20A1 1 0 0 1 21 9V18A1 1 0 0 1 20 19H4A1 1 0 0 1 3 18Z\"/><path d=\"M3 10H21\"/>",
  "sheet": "<path d=\"M6 3H15L19 7V21H6Z\"/><path d=\"M15 3V7H19\"/><path d=\"M9 11H15M9 14H16M9 17H14\"/>",
  "plus": "<path d=\"M12 5V19M5 12H19\"/>",
  "protocol": "<path d=\"M6 3H15L19 7V21H6Z\"/><path d=\"M15 3V7H19\"/><text x=\"12.5\" y=\"17.2\" text-anchor=\"middle\" font-family=\"Inter, Segoe UI, Arial, sans-serif\" font-size=\"9\" font-weight=\"700\" fill=\"currentColor\" stroke=\"none\">P</text>",
  "document": "<path d=\"M6 3H15L19 7V21H6Z\"/><path d=\"M15 3V7H19\"/><text x=\"12.5\" y=\"17.2\" text-anchor=\"middle\" font-family=\"Inter, Segoe UI, Arial, sans-serif\" font-size=\"9\" font-weight=\"700\" fill=\"currentColor\" stroke=\"none\">D</text>",
  "pdf": "<path d=\"M6 3H15L19 7V21H6Z\"/><path d=\"M15 3V7H19\"/><text x=\"12.5\" y=\"17.2\" text-anchor=\"middle\" font-family=\"Inter, Segoe UI, Arial, sans-serif\" font-size=\"6.6\" font-weight=\"700\" fill=\"currentColor\" stroke=\"none\">PDF</text>",
  "author": "<path d=\"M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5z\"/><path d=\"M16 8L2 22\"/><path d=\"M17.5 15H9\"/>",
  "biography": "<circle cx=\"12\" cy=\"8\" r=\"3.2\"/><path d=\"M5 20C5 15.8 8.1 14 12 14C15.9 14 19 15.8 19 20\"/>",
  "storage": "<path d=\"M4 7.5H20V20H4Z\"/><path d=\"M3 4H21V7.5H3Z\"/>",
  "participants": "<path d=\"M4 7.5H20V20H4Z\"/><path d=\"M3 4H21V7.5H3Z\"/><circle cx=\"12\" cy=\"11.2\" r=\"1.7\"/><path d=\"M8.8 16.4C9.1 14.6 10.4 13.6 12 13.6C13.6 13.6 14.9 14.6 15.2 16.4\"/>",
  "card": "<rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2\"/><circle cx=\"8\" cy=\"10.8\" r=\"1.7\"/><path d=\"M5.4 16C5.6 14.4 6.6 13.6 8 13.6C9.4 13.6 10.4 14.4 10.6 16\"/><path d=\"M13 9H18M13 12H18M13 15H16.5\"/>",
  "scans": "<path d=\"M7 4H17V20H7Z\"/><path d=\"M4 8V5A1 1 0 0 1 5 4H8\"/><path d=\"M16 4H19A1 1 0 0 1 20 5V8\"/><path d=\"M4 16V19A1 1 0 0 0 5 20H8\"/><path d=\"M20 16V19A1 1 0 0 1 19 20H16\"/><path d=\"M10 10H14M10 13H15M10 16H13\"/>",
  "grid": "<rect x=\"3.5\" y=\"3.5\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"13.5\" y=\"3.5\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"3.5\" y=\"13.5\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"13.5\" y=\"13.5\" width=\"7\" height=\"7\" rx=\"1.5\"/>",
  "table": "<rect x=\"3\" y=\"4.5\" width=\"18\" height=\"15\" rx=\"2\"/><path d=\"M3 9.5H21M3 14.5H21M9 4.5V19.5\"/>",
  "search": "<circle cx=\"10.8\" cy=\"10.8\" r=\"6.2\"/><path d=\"M15.5 15.5L21 21\"/>",
  "general": "<rect x=\"3\" y=\"4.5\" width=\"18\" height=\"15\" rx=\"2\"/><circle cx=\"8\" cy=\"10\" r=\"1.8\"/><path d=\"M6 14H10\"/><path d=\"M12.5 9H18M12.5 12H18M12.5 15H16\"/>",
  "photos": "<rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2\"/><circle cx=\"8.5\" cy=\"10\" r=\"1.5\"/><path d=\"M4 17L9 12L13 16L16 13L20 17\"/>",
  "audio": "<path d=\"M4 10V14M8 7V17M12 4V20M16 8V16M20 11V13\"/>",
  "video": "<rect x=\"3\" y=\"5.5\" width=\"13\" height=\"13\" rx=\"2\"/><path d=\"M16 10L21 7.5V16.5L16 14Z\"/>",
  "documents": "<path d=\"M6 3H14L19 8V21H6Z\"/><path d=\"M14 3V8H19\"/><path d=\"M9 12H16M9 15H15M9 18H12\"/>",
  "tray": "<path d=\"M3 13L5 5H19L21 13\"/><path d=\"M3 13H8.5L10 15.5H14L15.5 13H21V19H3Z\"/>",
  "journal": "<circle cx=\"12\" cy=\"12\" r=\"8.5\"/><path d=\"M12 7.5V12L15.5 14\"/>",
  "check": "<path d=\"M5 12.5L10 17.5L19 6.5\"/>",
  "save": "<path d=\"M5 4H17L20 7V20H5Z\"/><path d=\"M8 4V9H16V4\"/><path d=\"M8 13H17V20H8Z\"/>",
  "translate": "<path d=\"M4 5H13M8.5 3V5M5 17L10 7L15 17M7.3 13H12.7\"/><path d=\"M14 11H21M17.5 11V13M14.5 21L18 14L21.5 21M15.8 18H20.2\"/>",
  "zoom-in": "<circle cx=\"10.5\" cy=\"10.5\" r=\"6\"/><path d=\"M10.5 7.5V13.5M7.5 10.5H13.5M15.2 15.2L21 21\"/>",
  "zoom-out": "<circle cx=\"10.5\" cy=\"10.5\" r=\"6\"/><path d=\"M7.5 10.5H13.5M15.2 15.2L21 21\"/>",
  "arrow-left": "<path d=\"M19 12H5M11 6L5 12L11 18\"/>",
  "arrow-up": "<path d=\"M12 19V5M6 11L12 5L18 11\"/>",
  "print": "<path d=\"M6 9V4H18V9\"/><path d=\"M6 18H4A2 2 0 0 1 2 16V11A2 2 0 0 1 4 9H20A2 2 0 0 1 22 11V16A2 2 0 0 1 20 18H18\"/><rect x=\"6\" y=\"14\" width=\"12\" height=\"7\" rx=\"1\"/><path d=\"M18 12H18.01\"/>",
  "chevron-left": "<path d=\"M15 5L8 12L15 19\"/>",
  "chevron-right": "<path d=\"M9 5L16 12L9 19\"/>",
  "origin": "<path d=\"M12 3.6L14.7 8.9L20.5 9.8L16.3 13.8L17.3 19.6L12 16.9L6.7 19.6L7.7 13.8L3.5 9.8L9.3 8.9Z\"/>",
  "trash": "<path d=\"M4 7H20\"/><path d=\"M9 7V4H15V7\"/><path d=\"M6 7L7 21H17L18 7\"/><path d=\"M10 11V17M14 11V17\"/>"
};

  NS.icons = {
    svg(name) {
      const body = inner[name] || inner.sheet;
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + body + '</svg>';
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
