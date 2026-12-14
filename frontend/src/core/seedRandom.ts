export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function euclideanPattern(pulses: number, steps: number, rotation = 0): boolean[] {
  const safeSteps = Math.max(1, Math.floor(steps));
  const safePulses = Math.max(0, Math.min(safeSteps, Math.floor(pulses)));
  if (!safePulses) return Array(safeSteps).fill(false);
  if (safePulses === safeSteps) return Array(safeSteps).fill(true);
  return Array.from({ length: safeSteps }, (_, step) => {
    const current = ((step - rotation) % safeSteps + safeSteps) % safeSteps;
    return Math.floor(((current + 1) * safePulses) / safeSteps) !== Math.floor((current * safePulses) / safeSteps);
  });
}
