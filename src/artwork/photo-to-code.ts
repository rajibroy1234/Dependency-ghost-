export type CodeArtStyle = 'pixel' | 'stipple' | 'ascii';

/** Reduce RGB channels to a fixed number of levels, optionally diffusing quantization error. */
export function quantizePixels(
  source: Uint8ClampedArray,
  width: number,
  height: number,
  levels = 5,
  dither = true,
): Uint8ClampedArray {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new RangeError('Image dimensions must be positive integers.');
  }
  if (source.length !== width * height * 4) {
    throw new RangeError('Pixel data length does not match the image dimensions.');
  }

  const paletteLevels = Math.max(2, Math.min(16, Math.trunc(levels)));
  const step = 255 / (paletteLevels - 1);
  const working = Float32Array.from(source);
  const output = new Uint8ClampedArray(source.length);
  const clamp = (value: number) => Math.max(0, Math.min(255, value));

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        const original = clamp(working[index + channel]);
        const reduced = Math.round(original / step) * step;
        output[index + channel] = reduced;
        if (!dither) continue;
        const error = original - reduced;
        const spread = (targetIndex: number, amount: number) => {
          if (targetIndex >= 0 && targetIndex < working.length) {
            working[targetIndex + channel] = clamp(working[targetIndex + channel] + error * amount);
          }
        };
        if (x + 1 < width) spread(index + 4, 7 / 16);
        if (y + 1 < height) {
          if (x > 0) spread(index + width * 4 - 4, 3 / 16);
          spread(index + width * 4, 5 / 16);
          if (x + 1 < width) spread(index + width * 4 + 4, 1 / 16);
        }
      }
      output[index + 3] = source[index + 3];
    }
  }
  return output;
}
