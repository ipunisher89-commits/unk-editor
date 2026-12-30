(function (global) {
  "use strict";

  const NS = global.UNKEditor = global.UNKEditor || {};
  const L = NS.i18n ? NS.i18n.t : function (text) { return text; };
  const encoder = new global.TextEncoder();

  let crcTable = null;

  function crc32(bytes) {
    if (!crcTable) {
      crcTable = new Uint32Array(256);
      for (let i = 0; i < 256; i++) {
        let c = i;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        crcTable[i] = c >>> 0;
      }
    }
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = (crc >>> 8) ^ crcTable[(crc ^ bytes[i]) & 0xff];
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function concat(parts) {
    let total = 0;
    for (const part of parts) total += part.length;
    const out = new Uint8Array(total);
    let offset = 0;
    for (const part of parts) {
      out.set(part, offset);
      offset += part.length;
    }
    return out;
  }

  function makeZip(files) {
    const entries = (files || []).map((file) => {
      const name = String(file.name || "").replace(/\\/g, "/");
      if (!name) throw new Error(L("Пустое имя файла в архиве"));
      const raw = file.data;
      const data = raw instanceof Uint8Array
        ? raw
        : raw instanceof ArrayBuffer
          ? new Uint8Array(raw)
          : new Uint8Array(raw || []);
      return { name: encoder.encode(name), data };
    });

    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const entry of entries) {
      const data = entry.data;
      const crc = crc32(data);

      const local = new Uint8Array(30);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, entry.name.length, true);
      lv.setUint16(28, 0, true);
      localParts.push(local, entry.name, data);

      const central = new Uint8Array(46);
      const cv = new DataView(central.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, entry.name.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      centralParts.push(central, entry.name);

      offset += 30 + entry.name.length + data.length;
    }

    const central = concat(centralParts);
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, central.length, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return concat([...localParts, central, end]);
  }

  async function inflateRaw(bytes) {
    if (typeof global.DecompressionStream !== "function" || typeof global.Blob !== "function") {
      throw new Error(L("Архив сжат, но браузер не умеет его распаковать"));
    }
    const stream = new global.Blob([bytes]).stream().pipeThrough(new global.DecompressionStream("deflate-raw"));
    const buffer = await new global.Response(stream).arrayBuffer();
    return new Uint8Array(buffer);
  }

  async function readZip(input) {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    if (bytes.length < 22) throw new Error(L("Архив повреждён"));
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let eocd = -1;
    const min = Math.max(0, bytes.length - 65557);
    for (let i = bytes.length - 22; i >= min; i--) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) throw new Error(L("Не найден конец zip-архива"));

    const count = view.getUint16(eocd + 10, true);
    const centralOffset = view.getUint32(eocd + 16, true);
    const decoder = new global.TextDecoder("utf-8");
    const files = new Map();
    let p = centralOffset;

    for (let i = 0; i < count; i++) {
      if (p + 46 > bytes.length || view.getUint32(p, true) !== 0x02014b50) break;
      const method = view.getUint16(p + 10, true);
      const compSize = view.getUint32(p + 20, true);
      const nameLen = view.getUint16(p + 28, true);
      const extraLen = view.getUint16(p + 30, true);
      const commentLen = view.getUint16(p + 32, true);
      const localOffset = view.getUint32(p + 42, true);
      const name = decoder.decode(bytes.subarray(p + 46, p + 46 + nameLen)).replace(/\\/g, "/");
      p += 46 + nameLen + extraLen + commentLen;
      if (!name || name.endsWith("/")) continue;
      if (localOffset + 30 > bytes.length) continue;
      const lNameLen = view.getUint16(localOffset + 26, true);
      const lExtraLen = view.getUint16(localOffset + 28, true);
      const dataStart = localOffset + 30 + lNameLen + lExtraLen;
      if (dataStart + compSize > bytes.length) continue;
      const raw = bytes.subarray(dataStart, dataStart + compSize);
      let data;
      if (method === 0) {
        data = raw;
      } else if (method === 8) {
        data = await inflateRaw(raw);
      } else {
        continue;
      }
      files.set(name, data);
    }

    return files;
  }

  NS.zip = { makeZip, readZip, crc32 };
})(typeof window !== "undefined" ? window : globalThis);
