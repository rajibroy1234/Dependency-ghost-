export type Point = { x: number; y: number };

export function traceContours(binary: Uint8Array, width: number, height: number, minLength = 9): Point[][] {
  const visited = new Uint8Array(binary.length), paths: Point[][] = [];
  const neighbors = [[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]] as const;
  for (let start = 0; start < binary.length; start++) {
    if (!binary[start] || visited[start]) continue;
    const component: number[] = [], queue = [start]; visited[start] = 1;
    for (let qi = 0; qi < queue.length; qi++) {
      const idx = queue[qi]!; component.push(idx); const x = idx % width, y = Math.floor(idx / width);
      for (const [dx, dy] of neighbors) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue; const n = ny * width + nx; if (binary[n] && !visited[n]) { visited[n] = 1; queue.push(n); } }
    }
    if (component.length < minLength) continue;
    const members = new Set(component), used = new Set<number>();
    const degree = (idx: number) => { const x = idx % width, y = Math.floor(idx / width); let count = 0; for (const [dx,dy] of neighbors) { const nx=x+dx,ny=y+dy; if(nx>=0&&ny>=0&&nx<width&&ny<height&&members.has(ny*width+nx)) count++; } return count; };
    let current = component.find(i => degree(i) <= 1) ?? component[0]!; const points: Point[] = [];
    while (used.size < component.length) {
      if (used.has(current)) { const next = component.find(i => !used.has(i)); if (next === undefined) break; current = next; points.push({ x: current % width, y: Math.floor(current / width) }); }
      used.add(current); points.push({ x: current % width, y: Math.floor(current / width) });
      const x = current % width, y = Math.floor(current / width); let best = -1, bestScore = Infinity;
      for (const [dx,dy] of neighbors) { const nx=x+dx,ny=y+dy; if(nx<0||ny<0||nx>=width||ny>=height) continue; const ni=ny*width+nx; if(!members.has(ni)||used.has(ni)) continue; const score = (dx*dx+dy*dy) + (degree(ni)>2 ? 0.1 : 0); if(score<bestScore){best=ni;bestScore=score;} }
      if (best < 0) { const next = component.find(i => !used.has(i)); if (next === undefined) break; current = next; } else current = best;
    }
    if (points.length >= minLength) paths.push(points);
  }
  return paths;
}
