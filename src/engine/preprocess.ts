export type EdgeResult = { width: number; height: number; gray: Float32Array; edges: Uint8Array; edgePixels: number };

export function grayscale(rgba: Uint8ClampedArray, width: number, height: number): Float32Array {
  const out = new Float32Array(width * height);
  for (let i = 0, p = 0; i < out.length; i++, p += 4) out[i] = 0.299 * rgba[p]! + 0.587 * rgba[p + 1]! + 0.114 * rgba[p + 2]!;
  return out;
}

export function gaussianBlur3x3(source: Float32Array, width: number, height: number): Float32Array {
  const out = new Float32Array(source.length), kernel = [1, 2, 1, 2, 4, 2, 1, 2, 1];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let total = 0, weight = 0;
    for (let ky = -1; ky <= 1; ky++) for (let kx = -1; kx <= 1; kx++) {
      const xx = Math.max(0, Math.min(width - 1, x + kx)), yy = Math.max(0, Math.min(height - 1, y + ky)), w = kernel[(ky + 1) * 3 + kx + 1]!;
      total += source[yy * width + xx]! * w; weight += w;
    }
    out[y * width + x] = total / weight;
  }
  return out;
}

export function sobelEdges(rgba: Uint8ClampedArray, width: number, height: number, threshold = 90): EdgeResult {
  const gray = gaussianBlur3x3(grayscale(rgba, width, height), width, height), edges = new Uint8Array(width * height);
  const gxK = [-1, 0, 1, -2, 0, 2, -1, 0, 1], gyK = [-1, -2, -1, 0, 0, 0, 1, 2, 1];
  const cutoff = Math.max(1, Math.min(255, threshold)) * 2.2;
  let edgePixels = 0;
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    let gx = 0, gy = 0;
    for (let ky = -1; ky <= 1; ky++) for (let kx = -1; kx <= 1; kx++) {
      const idx = (ky + 1) * 3 + kx + 1, v = gray[(y + ky) * width + x + kx]!;
      gx += v * gxK[idx]!; gy += v * gyK[idx]!;
    }
    if (Math.hypot(gx, gy) >= cutoff) { edges[y * width + x] = 1; edgePixels++; }
  }
  return { width, height, gray, edges, edgePixels };
}

export function edgeMapImageData(result: EdgeResult): ImageData {
  const rgba = new Uint8ClampedArray(result.edges.length * 4);
  for (let i = 0; i < result.edges.length; i++) { const v = result.edges[i] ? 18 : 250, p = i * 4; rgba[p] = v; rgba[p + 1] = v; rgba[p + 2] = v; rgba[p + 3] = 255; }
  return new ImageData(rgba, result.width, result.height);
}
