/**
 * Minimal, pure binary .TGA (Targa) decoder for OpenSoldat textures,
 * scenery-gfx, gostek-gfx, weapons-gfx, and interface-gfx.
 * Supports uncompressed & RLE image types (true-color 16/24/32-bit and 8-bit grayscale).
 */
export type TgaColorKey = boolean | 'none' | 'lime' | 'black';

export function decodeTgaToCanvas(buffer: ArrayBuffer, colorKey: TgaColorKey = false): HTMLCanvasElement | null {
  const keyMode: 'none' | 'lime' | 'black' =
    colorKey === true ? 'lime' : colorKey === false ? 'none' : colorKey;
  if (buffer.byteLength < 18) return null;
  const bytes = new Uint8Array(buffer);
  const idLength = bytes[0];
  const colorMapType = bytes[1];
  const imageType = bytes[2];

  const colorMapLength = bytes[5] | (bytes[6] << 8);
  const colorMapDepth = bytes[7];

  const width = bytes[12] | (bytes[13] << 8);
  const height = bytes[14] | (bytes[15] << 8);
  const bpp = bytes[16];
  const descriptor = bytes[17];

  if (width <= 0 || height <= 0 || width > 4096 || height > 4096) return null;
  const topOrigin = (descriptor & 0x20) !== 0;
  const bytesPerPixel = bpp >> 3;
  if (bytesPerPixel < 1 || bytesPerPixel > 4) return null;

  const colorMapEntryBytes = Math.ceil(colorMapDepth / 8);
  const colorMapOffset = 18 + idLength;
  let offset = colorMapOffset;
  if (colorMapType === 1) {
    offset += colorMapLength * colorMapEntryBytes;
  }
  if (offset >= bytes.length) return null;

  const isIndexed = imageType === 1 || imageType === 9;
  if (isIndexed && (colorMapType !== 1 || colorMapLength <= 0 || colorMapEntryBytes < 2 || colorMapEntryBytes > 4)) {
    return null;
  }

  const totalPixels = width * height;
  const rgba = new Uint8ClampedArray(totalPixels * 4);

  const decodeColorAt = (srcOff: number, entryBytes: number): [number, number, number, number] => {
    if (entryBytes === 4) {
      return [bytes[srcOff + 2], bytes[srcOff + 1], bytes[srcOff], bytes[srcOff + 3]];
    }
    if (entryBytes === 3) {
      return [bytes[srcOff + 2], bytes[srcOff + 1], bytes[srcOff], 255];
    }
    if (entryBytes === 2) {
      const v = bytes[srcOff] | (bytes[srcOff + 1] << 8);
      return [((v >> 10) & 0x1f) << 3, ((v >> 5) & 0x1f) << 3, (v & 0x1f) << 3, 255];
    }
    const lum = bytes[srcOff];
    return [lum, lum, lum, 255];
  };

  const writePixel = (pixIdx: number, srcOff: number): void => {
    const x = pixIdx % width;
    const rawY = Math.floor(pixIdx / width);
    const y = topOrigin ? rawY : height - 1 - rawY;
    const dst = (y * width + x) * 4;

    let r = 0;
    let g = 0;
    let b = 0;
    let a = 255;

    if (isIndexed) {
      const paletteIdx = bytesPerPixel === 2
        ? (bytes[srcOff] | (bytes[srcOff + 1] << 8))
        : bytes[srcOff];
      if (paletteIdx < colorMapLength) {
        const palOff = colorMapOffset + paletteIdx * colorMapEntryBytes;
        if (palOff + colorMapEntryBytes <= bytes.length) {
          [r, g, b, a] = decodeColorAt(palOff, colorMapEntryBytes);
        }
      }
    } else {
      [r, g, b, a] = decodeColorAt(srcOff, bytesPerPixel);
    }

    rgba[dst] = r;
    rgba[dst + 1] = g;
    rgba[dst + 2] = b;
    rgba[dst + 3] = a;
  };

  if (imageType === 1 || imageType === 2 || imageType === 3) {
    // Uncompressed color-mapped (1), true-color (2), or grayscale (3)
    for (let i = 0; i < totalPixels; i++) {
      if (offset + bytesPerPixel > bytes.length) break;
      writePixel(i, offset);
      offset += bytesPerPixel;
    }
  } else if (imageType === 9 || imageType === 10 || imageType === 11) {
    // RLE color-mapped (9), true-color (10), or grayscale (11)
    let pixIdx = 0;
    while (pixIdx < totalPixels && offset < bytes.length) {
      const header = bytes[offset++];
      const count = (header & 0x7f) + 1;
      if ((header & 0x80) !== 0) {
        if (offset + bytesPerPixel > bytes.length) break;
        for (let i = 0; i < count && pixIdx < totalPixels; i++) {
          writePixel(pixIdx++, offset);
        }
        offset += bytesPerPixel;
      } else {
        for (let i = 0; i < count && pixIdx < totalPixels; i++) {
          if (offset + bytesPerPixel > bytes.length) break;
          writePixel(pixIdx++, offset);
          offset += bytesPerPixel;
        }
      }
    }
  } else {
    return null;
  }

  // Apply color key after decoding so 32-bit TGAs (and indexed TGAs with 32-bit RGBA palettes) keep real alpha intact
  const hasColorAlpha = isIndexed ? colorMapEntryBytes === 4 : bytesPerPixel === 4;
  if (keyMode === 'lime') {
    if (hasColorAlpha) {
      for (let i = 0; i < rgba.length; i += 4) {
        if (rgba[i + 3] === 255 && rgba[i] < 4 && rgba[i + 1] > 251 && rgba[i + 2] < 4) {
          rgba[i + 3] = 0;
        }
      }
    } else {
      for (let i = 0; i < rgba.length; i += 4) {
        if (rgba[i] < 14 && rgba[i + 1] > 240 && rgba[i + 2] < 14) {
          rgba[i + 3] = 0;
        }
      }
    }
  } else if (keyMode === 'black') {
    let hasAlpha = false;
    if (hasColorAlpha) {
      for (let i = 3; i < rgba.length; i += 4) {
        if (rgba[i] < 255) {
          hasAlpha = true;
          break;
        }
      }
    }
    if (!hasAlpha) {
      for (let i = 0; i < rgba.length; i += 4) {
        if (rgba[i] < 10 && rgba[i + 1] < 10 && rgba[i + 2] < 10) {
          rgba[i + 3] = 0;
        }
      }
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const imgData = new ImageData(rgba, width, height);
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}
