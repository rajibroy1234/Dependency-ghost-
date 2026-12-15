export const ARTWORK_WIDTH = 2576;
export const ARTWORK_HEIGHT = 1449;

export const ARTWORK_LAYERS = [
  { key: 'bedsheet', label: 'Quilted indigo bedsheet' },
  { key: 'phone', label: 'Dark smartphone' },
  { key: 'box', label: 'Kraft cardboard box' },
  { key: 'cable', label: 'White charging cable' },
  { key: 'handle', label: 'Ceramic cup handle' },
  { key: 'cup', label: 'Ceramic tea cup' },
  { key: 'tea', label: 'Amber tea and tea bag' },
  { key: 'biscuit', label: 'Golden biscuits' },
] as const;

export type ArtworkLayerKey = (typeof ARTWORK_LAYERS)[number]['key'];
export type ArtworkLayerMetadata = (typeof ARTWORK_LAYERS)[number];

export type ArtworkOptions = {
  seed: number;
  activeLayers: Record<ArtworkLayerKey, boolean>;
  showTexture: boolean;
  visibleStep?: number;
  includeBackground?: boolean;
};

/** A compact, repeatable Mulberry32 generator. Equal seeds yield equal streams. */
export function createSeededRandom(seed: number): () => number {
  let state = Number.isFinite(seed) ? Math.trunc(seed) >>> 0 : 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** Return enabled layers in back-to-front order, limited to the requested reveal step. */
export function resolveVisibleLayers(
  activeLayers: Record<ArtworkLayerKey, boolean>,
  visibleStep: number = ARTWORK_LAYERS.length,
): ArtworkLayerKey[] {
  const count = Number.isFinite(visibleStep)
    ? Math.max(0, Math.min(ARTWORK_LAYERS.length, Math.trunc(visibleStep)))
    : ARTWORK_LAYERS.length;
  return ARTWORK_LAYERS.slice(0, count)
    .filter(({ key }) => activeLayers[key])
    .map(({ key }) => key);
}

type Paint = string | CanvasGradient | CanvasPattern;

function linearGradient(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  stops: Array<[number, string]>,
): CanvasGradient {
  const gradient = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [offset, color] of stops) gradient.addColorStop(offset, color);
  return gradient;
}

function roundedRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function ellipsePath(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
}

function fillEllipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: Paint) {
  ellipsePath(ctx, x, y, rx, ry);
  ctx.fillStyle = fill;
  ctx.fill();
}

function paintBackground(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = linearGradient(ctx, 0, 0, ARTWORK_WIDTH, ARTWORK_HEIGHT, [
    [0, '#0e1934'], [0.48, '#202e4d'], [1, '#111a32'],
  ]);
  ctx.fillRect(0, 0, ARTWORK_WIDTH, ARTWORK_HEIGHT);
  const glow = ctx.createRadialGradient(1130, 650, 120, 1130, 650, 1500);
  glow.addColorStop(0, 'rgba(100, 120, 158, 0.14)');
  glow.addColorStop(1, 'rgba(4, 10, 27, 0.28)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, ARTWORK_WIDTH, ARTWORK_HEIGHT);
}

function drawBedsheet(ctx: CanvasRenderingContext2D, random: () => number, texture: boolean) {
  ctx.save();
  ctx.fillStyle = linearGradient(ctx, 0, 0, 2000, 1400, [
    [0, '#263656'], [0.45, '#1b2947'], [1, '#111c36'],
  ]);
  ctx.fillRect(0, 0, ARTWORK_WIDTH, ARTWORK_HEIGHT);

  // Broad, softly shaded quilt channels keep the illustration tactile without clutter.
  ctx.lineCap = 'round';
  for (let x = -420; x < ARTWORK_WIDTH + 500; x += 430) {
    ctx.beginPath();
    ctx.moveTo(x, -80);
    ctx.bezierCurveTo(x + 120, 340, x - 110, 940, x + 80, ARTWORK_HEIGHT + 120);
    ctx.strokeStyle = 'rgba(5, 12, 29, 0.22)';
    ctx.lineWidth = 46;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 18, -80);
    ctx.bezierCurveTo(x + 102, 340, x - 128, 940, x + 62, ARTWORK_HEIGHT + 120);
    ctx.strokeStyle = 'rgba(116, 137, 173, 0.12)';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  for (let y = 260; y < ARTWORK_HEIGHT + 220; y += 390) {
    ctx.beginPath();
    ctx.moveTo(-80, y);
    ctx.bezierCurveTo(720, y - 90, 1640, y + 90, ARTWORK_WIDTH + 80, y - 10);
    ctx.strokeStyle = 'rgba(5, 12, 29, 0.12)';
    ctx.lineWidth = 34;
    ctx.stroke();
  }

  if (texture) {
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 13]);
    ctx.strokeStyle = 'rgba(161, 177, 205, 0.32)';
    for (let x = -420; x < ARTWORK_WIDTH + 500; x += 430) {
      ctx.beginPath();
      ctx.moveTo(x - 32, 0);
      ctx.bezierCurveTo(x + 88, 340, x - 142, 940, x + 48, ARTWORK_HEIGHT);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    for (let i = 0; i < 390; i += 1) {
      const x = random() * ARTWORK_WIDTH;
      const y = random() * ARTWORK_HEIGHT;
      ctx.fillStyle = random() > 0.5 ? 'rgba(185, 198, 218, 0.075)' : 'rgba(3, 8, 22, 0.10)';
      ctx.beginPath();
      ctx.arc(x, y, 1.2 + random() * 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawPhone(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.translate(574, 718);
  ctx.rotate(-0.19);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.48)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetX = 20;
  ctx.shadowOffsetY = 28;
  roundedRectPath(ctx, -192, -357, 384, 714, 49);
  ctx.fillStyle = linearGradient(ctx, -190, -350, 190, 350, [[0, '#080c16'], [0.5, '#202a3a'], [1, '#050811']]);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  roundedRectPath(ctx, -176, -338, 352, 676, 39);
  ctx.fillStyle = '#111a29';
  ctx.fill();

  // Glass screen reflection and quiet lock-screen glow.
  roundedRectPath(ctx, -164, -326, 328, 652, 32);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = linearGradient(ctx, -150, -320, 170, 320, [
    [0, '#19273b'], [0.45, '#263957'], [0.78, '#182541'], [1, '#101a2c'],
  ]);
  ctx.fillRect(-170, -330, 340, 660);
  ctx.fillStyle = 'rgba(141, 174, 207, 0.13)';
  ctx.beginPath();
  ctx.moveTo(-160, -320); ctx.lineTo(-55, -320); ctx.lineTo(165, 140); ctx.lineTo(165, 228); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(236, 199, 132, 0.10)';
  ctx.beginPath(); ctx.ellipse(-35, 118, 118, 174, -0.35, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  roundedRectPath(ctx, -52, -303, 104, 17, 9);
  ctx.fillStyle = '#080d17'; ctx.fill();
  fillEllipse(ctx, 72, -294, 7, 7, '#0a101c');
  ctx.strokeStyle = 'rgba(197, 212, 228, 0.28)'; ctx.lineWidth = 2;
  roundedRectPath(ctx, -192, -357, 384, 714, 49); ctx.stroke();
  ctx.restore();
}

function drawBox(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.translate(1925, 385);
  ctx.rotate(0.055);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
  ctx.shadowBlur = 38; ctx.shadowOffsetX = 24; ctx.shadowOffsetY = 31;
  // Side face, front face, and folded top form a compact perspective carton.
  ctx.beginPath(); ctx.moveTo(-250, -130); ctx.lineTo(230, -130); ctx.lineTo(278, 280); ctx.lineTo(-205, 295); ctx.closePath();
  ctx.fillStyle = linearGradient(ctx, -250, 0, 278, 0, [[0, '#a96f3c'], [1, '#85552f']]); ctx.fill();
  ctx.beginPath(); ctx.moveTo(230, -130); ctx.lineTo(340, -190); ctx.lineTo(382, 218); ctx.lineTo(278, 280); ctx.closePath();
  ctx.fillStyle = '#77502f'; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.beginPath(); ctx.moveTo(-250, -130); ctx.lineTo(-128, -218); ctx.lineTo(340, -190); ctx.lineTo(230, -130); ctx.closePath();
  ctx.fillStyle = linearGradient(ctx, -200, -220, 250, -120, [[0, '#d5a36b'], [1, '#b9824a']]); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-250, -130); ctx.lineTo(230, -130); ctx.lineTo(278, 280); ctx.lineTo(-205, 295); ctx.closePath();
  ctx.strokeStyle = 'rgba(76, 45, 23, 0.45)'; ctx.lineWidth = 4; ctx.stroke();
  ctx.strokeStyle = 'rgba(244, 202, 145, 0.45)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-130, -215); ctx.lineTo(-90, -132); ctx.lineTo(-45, 291); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(78, -208); ctx.lineTo(111, -131); ctx.lineTo(145, 285); ctx.stroke();
  // A small paper shipping label makes the object read as a parcel, not a block.
  ctx.save(); ctx.translate(26, 65); ctx.rotate(-0.02);
  roundedRectPath(ctx, -96, -61, 205, 121, 10); ctx.fillStyle = '#ead9b9'; ctx.fill();
  ctx.strokeStyle = 'rgba(103, 74, 46, 0.35)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#6d5338'; ctx.fillRect(-73, -35, 87, 7); ctx.fillRect(-73, -17, 139, 5); ctx.fillRect(-73, -2, 116, 5);
  for (let i = 0; i < 13; i += 1) ctx.fillRect(-72 + i * 8, 22, i % 3 === 0 ? 4 : 2, 23);
  ctx.restore();
  ctx.restore();
}

function drawCable(ctx: CanvasRenderingContext2D) {
  ctx.save();
  const cablePath = () => {
    ctx.beginPath();
    ctx.moveTo(1170, 1065);
    ctx.bezierCurveTo(1390, 1230, 1560, 1170, 1478, 1002);
    ctx.bezierCurveTo(1390, 824, 1248, 854, 1288, 1025);
    ctx.bezierCurveTo(1326, 1184, 1542, 1170, 1750, 1030);
    ctx.bezierCurveTo(1858, 958, 1814, 831, 1720, 796);
  };
  cablePath();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.38)'; ctx.lineWidth = 37; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(0,0,0,0.30)'; ctx.shadowBlur = 19; ctx.shadowOffsetY = 13; ctx.stroke();
  cablePath();
  ctx.shadowColor = 'transparent'; ctx.strokeStyle = '#e8e6df'; ctx.lineWidth = 28; ctx.stroke();
  cablePath();
  ctx.strokeStyle = linearGradient(ctx, 0, 830, 0, 1180, [[0, '#ffffff'], [0.52, '#f4f1e8'], [1, '#cecac1']]);
  ctx.lineWidth = 20; ctx.stroke();
  // USB-C plug at the upper end.
  ctx.translate(1720, 796); ctx.rotate(-0.4);
  roundedRectPath(ctx, -14, -47, 29, 67, 8); ctx.fillStyle = '#efeee8'; ctx.fill();
  roundedRectPath(ctx, -9, -67, 19, 27, 5); ctx.fillStyle = '#b9b9b2'; ctx.fill();
  ctx.restore();
}

function drawHandle(ctx: CanvasRenderingContext2D) {
  ctx.save();
  // The handle is deliberately a separate layer behind the cup body.
  ctx.shadowColor = 'rgba(0, 0, 0, 0.27)'; ctx.shadowBlur = 24; ctx.shadowOffsetX = 13; ctx.shadowOffsetY = 17;
  ctx.beginPath();
  ctx.moveTo(1950, 904);
  ctx.bezierCurveTo(2184, 850, 2220, 1098, 2038, 1165);
  ctx.bezierCurveTo(2002, 1178, 1984, 1145, 2021, 1127);
  ctx.bezierCurveTo(2136, 1066, 2118, 938, 1987, 984);
  ctx.closePath();
  ctx.fillStyle = linearGradient(ctx, 1985, 890, 2168, 1150, [[0, '#f9f4e8'], [0.52, '#e5dac8'], [1, '#c5b59d']]);
  ctx.fill();
  ctx.shadowColor = 'transparent'; ctx.strokeStyle = 'rgba(117, 97, 73, 0.45)'; ctx.lineWidth = 5; ctx.stroke();
  ctx.restore();
}

function drawCup(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.translate(1905, 1010);
  ctx.rotate(-0.045);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.40)'; ctx.shadowBlur = 42; ctx.shadowOffsetX = 22; ctx.shadowOffsetY = 28;
  // Tapered porcelain body.
  ctx.beginPath();
  ctx.moveTo(-205, -105);
  ctx.bezierCurveTo(-197, 16, -168, 182, -116, 225);
  ctx.quadraticCurveTo(0, 270, 116, 225);
  ctx.bezierCurveTo(168, 182, 197, 16, 205, -105);
  ctx.closePath();
  ctx.fillStyle = linearGradient(ctx, -185, 0, 185, 0, [[0, '#d4c9b7'], [0.18, '#f8f3e7'], [0.55, '#fffaf0'], [0.82, '#e9decb'], [1, '#b6a58c']]);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  // Rounded lip and quiet rim highlight.
  fillEllipse(ctx, 0, -105, 205, 52, '#e7ddcc');
  fillEllipse(ctx, 0, -114, 190, 39, '#fff9eb');
  ctx.beginPath(); ctx.ellipse(0, -112, 171, 27, 0, Math.PI * 0.08, Math.PI * 0.92);
  ctx.strokeStyle = 'rgba(151, 127, 96, 0.24)'; ctx.lineWidth = 4; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-133, -37); ctx.quadraticCurveTo(-112, 155, -54, 212);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.66)'; ctx.lineWidth = 13; ctx.lineCap = 'round'; ctx.stroke();
  // Fine foot ring gives the cup a grounded ceramic silhouette.
  ctx.beginPath(); ctx.ellipse(0, 221, 111, 22, 0, 0, Math.PI);
  ctx.strokeStyle = 'rgba(153, 132, 106, 0.42)'; ctx.lineWidth = 5; ctx.stroke();
  ctx.restore();
}

function drawTea(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.translate(1905, 898);
  ctx.rotate(-0.045);
  ctx.shadowColor = 'rgba(67, 37, 13, 0.30)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 5;
  fillEllipse(ctx, 0, 0, 174, 31, '#8c4b1c');
  fillEllipse(ctx, -2, -5, 166, 25, linearGradient(ctx, 0, -27, 0, 28, [[0, '#d99135'], [0.55, '#bd6d22'], [1, '#884315']]));
  ctx.shadowColor = 'transparent';
  ctx.beginPath(); ctx.ellipse(-25, -15, 72, 8, -0.12, Math.PI * 1.06, Math.PI * 1.9);
  ctx.strokeStyle = 'rgba(255, 221, 154, 0.67)'; ctx.lineWidth = 4; ctx.stroke();
  // Floating tea-bag string and tag at the rim.
  ctx.beginPath(); ctx.moveTo(118, -5); ctx.quadraticCurveTo(145, -47, 167, -70);
  ctx.strokeStyle = '#6c5140'; ctx.lineWidth = 3; ctx.stroke();
  ctx.save(); ctx.translate(168, -70); ctx.rotate(0.22);
  roundedRectPath(ctx, -11, -19, 23, 36, 4); ctx.fillStyle = '#ead9b5'; ctx.fill();
  ctx.strokeStyle = 'rgba(98, 68, 43, 0.45)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  // A tiny submerged bag silhouette catches the warm light.
  ctx.beginPath(); ctx.moveTo(85, 0); ctx.lineTo(111, 18); ctx.lineTo(117, -2); ctx.closePath();
  ctx.fillStyle = 'rgba(98, 51, 21, 0.56)'; ctx.fill();
  ctx.restore();
}

function drawBiscuit(ctx: CanvasRenderingContext2D, random: () => number, texture: boolean) {
  const items = [
    { x: 1140, y: 330, r: -0.28, rx: 117, ry: 77, kind: 'round' },
    { x: 1368, y: 420, r: 0.22, rx: 123, ry: 79, kind: 'round' },
    { x: 1515, y: 271, r: -0.13, rx: 110, ry: 72, kind: 'round' },
    { x: 1005, y: 447, r: 0.15, rx: 116, ry: 72, kind: 'round' },
  ];
  for (const item of items) {
    ctx.save(); ctx.translate(item.x, item.y); ctx.rotate(item.r);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.34)'; ctx.shadowBlur = 25; ctx.shadowOffsetX = 12; ctx.shadowOffsetY = 18;
    ellipsePath(ctx, 0, 0, item.rx, item.ry);
    ctx.fillStyle = linearGradient(ctx, -item.rx, -item.ry, item.rx, item.ry, [[0, '#b96f29'], [0.34, '#efb95e'], [0.72, '#d99339'], [1, '#9e5d25']]);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ellipsePath(ctx, 0, 0, item.rx - 10, item.ry - 9);
    ctx.strokeStyle = 'rgba(255, 218, 145, 0.70)'; ctx.lineWidth = 4; ctx.stroke();
    // Small baked dimples remain visible even with optional grain disabled.
    for (const [dx, dy, radius] of [[-35, -12, 7], [22, 18, 6], [57, -21, 5], [-66, 24, 5], [4, -34, 4]] as const) {
      fillEllipse(ctx, dx, dy, radius, radius * 0.72, 'rgba(129, 70, 27, 0.48)');
      fillEllipse(ctx, dx - 2, dy - 2, radius * 0.4, radius * 0.28, 'rgba(255, 226, 164, 0.35)');
    }
    if (texture) {
      for (let i = 0; i < 18; i += 1) {
        const angle = random() * Math.PI * 2;
        const radius = Math.sqrt(random()) * 0.77;
        const x = Math.cos(angle) * item.rx * radius;
        const y = Math.sin(angle) * item.ry * radius;
        fillEllipse(ctx, x, y, 1.8 + random() * 2.8, 1.4 + random() * 2.1, 'rgba(125, 71, 30, 0.28)');
      }
    }
    ctx.restore();
  }
  if (texture) {
    for (let i = 0; i < 28; i += 1) {
      const x = 1060 + random() * 500;
      const y = 520 + random() * 105;
      fillEllipse(ctx, x, y, 2 + random() * 3, 1.6 + random() * 2.1, 'rgba(227, 174, 99, 0.72)');
    }
  }
}

const layerDrawers: Record<ArtworkLayerKey, (ctx: CanvasRenderingContext2D, random: () => number, texture: boolean) => void> = {
  bedsheet: drawBedsheet,
  phone: (ctx) => drawPhone(ctx),
  box: (ctx) => drawBox(ctx),
  cable: (ctx) => drawCable(ctx),
  handle: (ctx) => drawHandle(ctx),
  cup: (ctx) => drawCup(ctx),
  tea: (ctx) => drawTea(ctx),
  biscuit: drawBiscuit,
};

/** Draw the complete overhead still life into any canvas size. */
export function renderArtwork(ctx: CanvasRenderingContext2D, options: ArtworkOptions): void {
  const { seed, activeLayers, showTexture } = options;
  const visibleLayers = resolveVisibleLayers(activeLayers, options.visibleStep ?? ARTWORK_LAYERS.length);
  const includeBackground = options.includeBackground ?? true;
  const random = createSeededRandom(seed);

  ctx.save();
  const scaleX = ctx.canvas.width / ARTWORK_WIDTH;
  const scaleY = ctx.canvas.height / ARTWORK_HEIGHT;
  ctx.scale(scaleX, scaleY);
  if (includeBackground) paintBackground(ctx);
  for (const key of visibleLayers) {
    // The bedsheet is a fully drawn layer; with it hidden, the optional plain ground remains.
    layerDrawers[key](ctx, random, showTexture);
  }
  ctx.restore();
}
