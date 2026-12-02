import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createRoadTexture(isIntersection = false): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);

  // Rich weathered asphalt base
  ctx.fillStyle = '#1f232b';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle aggregate noise
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 24 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle tire wear strips in lanes
  if (!isIntersection) {
    ctx.fillStyle = 'rgba(10, 12, 16, 0.25)';
    ctx.fillRect(105, 0, 65, 512);
    ctx.fillRect(342, 0, 65, 512);

    // Shoulder white lines
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(18, 0, 8, 512);
    ctx.fillRect(486, 0, 8, 512);

    // Double yellow center divider
    ctx.fillStyle = '#eab308';
    ctx.fillRect(247, 0, 6, 512);
    ctx.fillRect(259, 0, 6, 512);

    // Subtle dashed lane divider accents
    ctx.fillStyle = 'rgba(241, 245, 249, 0.55)';
    for (let y = 16; y < 512; y += 64) {
      ctx.fillRect(132, y, 5, 28);
      ctx.fillRect(375, y, 5, 28);
    }
  } else {
    // Zebra crosswalk bars on all 4 edges
    ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
    for (let i = 56; i < 456; i += 36) {
      // Top & bottom
      ctx.fillRect(i, 12, 20, 42);
      ctx.fillRect(i, 458, 20, 42);
      // Left & right
      ctx.fillRect(12, i, 42, 20);
      ctx.fillRect(458, i, 42, 20);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createSidewalkTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#949ca8';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1800; i++) {
    const v = 135 + Math.floor(Math.random() * 30);
    ctx.fillStyle = `rgb(${v},${v},${v + 4})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  ctx.strokeStyle = '#6b7280';
  ctx.lineWidth = 3;
  for (let x = 0; x <= 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 0; y <= 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(32, 32);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSandTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#ead2a8';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 3500; i++) {
    const delta = Math.floor((Math.random() - 0.5) * 26);
    ctx.fillStyle = `rgb(${232 + delta},${208 + delta},${165 + delta})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(24, 60);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGrassTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#2d5a36';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3000; i++) {
    const g = 75 + Math.floor(Math.random() * 40);
    ctx.fillStyle = `rgb(${35 + Math.floor(Math.random() * 20)},${g},${42})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 3);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(45, 45);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBuildingFacadeTexture(options: {
  baseColor: string;
  trimColor: string;
  neonColor?: string;
  style: 'skyscraper' | 'artdeco' | 'commercial';
}): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const [canvas, ctx] = makeCanvas(512, 512);
  const [emCanvas, emCtx] = makeCanvas(512, 512);

  ctx.fillStyle = options.baseColor;
  ctx.fillRect(0, 0, 512, 512);

  emCtx.fillStyle = '#000000';
  emCtx.fillRect(0, 0, 512, 512);

  if (options.style === 'skyscraper') {
    // Sleek curtain-wall glass grid
    const cols = 8;
    const rows = 16;
    const padX = 6;
    const padY = 5;
    const cellW = 512 / cols;
    const cellH = 512 / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cellW + padX;
        const y = r * cellH + padY;
        const w = cellW - padX * 2;
        const h = cellH - padY * 2;

        const lit = Math.random() > 0.42;
        const warm = Math.random() > 0.35;
        ctx.fillStyle = lit
          ? warm
            ? '#fef3c7'
            : '#bae6fd'
          : '#0f172a';
        ctx.fillRect(x, y, w, h);

        // Glass mullion highlight
        ctx.strokeStyle = options.trimColor;
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, w, h);

        if (lit) {
          emCtx.fillStyle = warm ? '#fde68a' : '#7dd3fc';
          emCtx.fillRect(x + 2, y + 2, w - 4, h - 4);
        }
      }
    }
  } else if (options.style === 'artdeco') {
    // Pastel Vice Beach Art Deco hotel with vertical neon flutes & horizontal bands
    ctx.fillStyle = options.trimColor;
    ctx.fillRect(0, 0, 512, 26);
    ctx.fillRect(0, 240, 512, 16);
    ctx.fillRect(0, 482, 512, 30);

    // Vertical Art Deco pilasters
    ctx.fillRect(24, 0, 18, 512);
    ctx.fillRect(470, 0, 18, 512);
    ctx.fillRect(244, 0, 24, 512);

    if (options.neonColor) {
      emCtx.fillStyle = options.neonColor;
      emCtx.fillRect(29, 10, 6, 492);
      emCtx.fillRect(476, 10, 6, 492);
      emCtx.fillRect(0, 18, 512, 6);
      emCtx.fillRect(0, 245, 512, 5);
    }

    const rows = 6;
    const cols = 4;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = 62 + c * 98 + (c >= 2 ? 20 : 0);
        const y = 42 + r * 72;
        const lit = Math.random() > 0.3;
        ctx.fillStyle = lit ? '#fde68a' : '#1e293b';
        ctx.fillRect(x, y, 62, 42);

        // Eyebrow sunshade ledge
        ctx.fillStyle = options.trimColor;
        ctx.fillRect(x - 6, y - 6, 74, 6);

        if (lit) {
          emCtx.fillStyle = Math.random() > 0.5 ? '#fef08a' : (options.neonColor || '#f472b6');
          emCtx.fillRect(x + 3, y + 3, 56, 36);
        }
      }
    }
  } else {
    // Commercial mid-rise
    const rows = 8;
    const cols = 6;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = 20 + c * 80;
        const y = 24 + r * 58;
        const lit = Math.random() > 0.48;
        ctx.fillStyle = lit ? '#fed7aa' : '#1e293b';
        ctx.fillRect(x, y, 54, 36);
        if (lit) {
          emCtx.fillStyle = '#fdba74';
          emCtx.fillRect(x + 3, y + 3, 48, 30);
        }
      }
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.colorSpace = THREE.SRGBColorSpace;

  return { map, emissiveMap };
}

export function createWaterNormalTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#8080ff';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x += 2) {
      const wave1 = Math.sin((x / 256) * Math.PI * 8 + (y / 256) * Math.PI * 4);
      const wave2 = Math.cos((y / 256) * Math.PI * 10 - (x / 256) * Math.PI * 6);
      const r = Math.floor(128 + wave1 * 28);
      const g = Math.floor(128 + wave2 * 28);
      ctx.fillStyle = `rgb(${r},${g},255)`;
      ctx.fillRect(x, y, 2, 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 36);
  return tex;
}

export function createSignBannerTexture(
  text: string,
  bgColor: string,
  neonColor: string
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = neonColor;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.font = 'bold 54px "Bebas Neue", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = neonColor;
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, 256, 68);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
