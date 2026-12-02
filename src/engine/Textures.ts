import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

// Smooth value noise for organic asphalt puddles, sand ripples, stucco & clouds
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number): number {
  return (
    0.5 * smoothNoise(x, y) +
    0.25 * smoothNoise(x * 2.03, y * 2.03) +
    0.15 * smoothNoise(x * 4.07, y * 4.07) +
    0.1 * smoothNoise(x * 8.11, y * 8.11)
  );
}

export function createLeonidaEnvMap(
  renderer: THREE.WebGLRenderer,
  mode: 'sunset' | 'sunny' | 'night' | 'rain'
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();

  const topCol =
    mode === 'sunny'
      ? '#0c4a6e'
      : mode === 'night'
        ? '#030614'
        : mode === 'rain'
          ? '#111827'
          : '#17153b';
  const midCol =
    mode === 'sunny'
      ? '#38bdf8'
      : mode === 'night'
        ? '#0f172a'
        : mode === 'rain'
          ? '#1e293b'
          : '#9d4edd';
  const horCol =
    mode === 'sunny'
      ? '#e0f2fe'
      : mode === 'night'
        ? '#3b1c4a'
        : mode === 'rain'
          ? '#475569'
          : '#fb923c';

  const skyGeo = new THREE.SphereGeometry(60, 32, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uTop: { value: new THREE.Color(topCol) },
      uMid: { value: new THREE.Color(midCol) },
      uHor: { value: new THREE.Color(horCol) },
      uGround: { value: new THREE.Color('#090d14') },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uHor;
      uniform vec3 uGround;
      varying vec3 vDir;
      void main() {
        float y = vDir.y;
        vec3 col;
        if (y < 0.0) {
          col = mix(uHor * 0.35, uGround, smoothstep(0.0, -0.45, y));
        } else {
          col = mix(uHor, uMid, smoothstep(0.0, 0.28, y));
          col = mix(col, uTop, smoothstep(0.25, 0.85, y));
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));

  // Bright HDR solar / lunar specular highlight sphere for crisp clearcoat car glints
  const sunSphere = new THREE.Mesh(
    new THREE.SphereGeometry(4.2, 16, 16),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(mode === 'night' ? '#818cf8' : '#fff7ed').multiplyScalar(
        mode === 'night' ? 3 : mode === 'rain' ? 1.5 : 8
      ),
    })
  );
  sunSphere.position.set(36, mode === 'sunny' ? 38 : 14, -18);
  envScene.add(sunSphere);

  // Subtle city horizon light cards for realistic night/sunset reflections on car doors
  const cardColors = ['#f97316', '#ec4899', '#38bdf8', '#fde68a'];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const card = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 4),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(cardColors[i % cardColors.length]).multiplyScalar(
          mode === 'sunny' ? 0.5 : 1.8
        ),
        side: THREE.DoubleSide,
      })
    );
    card.position.set(Math.cos(a) * 42, 2.5, Math.sin(a) * 42);
    card.lookAt(0, 2, 0);
    envScene.add(card);
  }

  const rt = pmrem.fromScene(envScene, 0.025);
  pmrem.dispose();
  return rt.texture;
}

export interface PBRRoadTextures {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export function createPBRRoadTextures(isIntersection = false): PBRRoadTextures {
  const size = 512;
  const [canvas, ctx] = makeCanvas(size, size);
  const [nCanvas, nCtx] = makeCanvas(size, size);
  const [rCanvas, rCtx] = makeCanvas(size, size);

  // Deep realistic weathered asphalt
  ctx.fillStyle = '#161920';
  ctx.fillRect(0, 0, size, size);

  // Roughness base: medium-coarse asphalt with smooth damp patches & glossy tire tracks
  const rImg = rCtx.createImageData(size, size);
  const nImg = nCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const puddle = fbm(x / 72, y / 72);
      const grain = (hash2(x, y) - 0.5) * 26;

      // Damp coastal sheen where puddle > 0.62
      let rough = puddle > 0.62 ? 32 : Math.min(235, Math.max(95, 178 + grain));

      // Tire wear tracks in lanes are polished slightly smoother
      if (!isIntersection) {
        const dLane1 = Math.min(Math.abs(x - 102), Math.abs(x - 164));
        const dLane2 = Math.min(Math.abs(x - 348), Math.abs(x - 410));
        if (dLane1 < 18 || dLane2 < 18) {
          rough = Math.max(48, rough - 42);
        }
      }

      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;

      // Tangent-space micro-aggregate normal map (flat where damp puddle sits)
      const bumpScale = puddle > 0.63 ? 2 : 18;
      const nx = 128 + (hash2(x + 1, y) - hash2(x - 1, y)) * bumpScale;
      const ny = 128 + (hash2(x, y + 1) - hash2(x, y - 1)) * bumpScale;
      nImg.data[idx] = nx;
      nImg.data[idx + 1] = ny;
      nImg.data[idx + 2] = 255;
      nImg.data[idx + 3] = 255;
    }
  }
  rCtx.putImageData(rImg, 0, 0);
  nCtx.putImageData(nImg, 0, 0);

  // Fine asphalt aggregate speckles & darkened damp patches on diffuse
  for (let i = 0; i < 12000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 18 + Math.floor(Math.random() * 18);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 1.8, 1.8);
  }

  // Subtle tar crack repairs
  ctx.strokeStyle = 'rgba(8, 10, 14, 0.55)';
  ctx.lineWidth = 1.5;
  for (let c = 0; c < 5; c++) {
    ctx.beginPath();
    let cx = 60 + Math.random() * 390;
    ctx.moveTo(cx, 0);
    for (let cy = 0; cy <= size; cy += 32) {
      cx += (Math.random() - 0.5) * 14;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  if (!isIntersection) {
    // Subtle dark oil/tire streaks in center of lanes
    ctx.fillStyle = 'rgba(6, 8, 12, 0.28)';
    ctx.fillRect(118, 0, 34, size);
    ctx.fillRect(360, 0, 34, size);

    // Realistic weathered white edge lines
    ctx.fillStyle = 'rgba(216, 222, 233, 0.72)';
    ctx.fillRect(18, 0, 6, size);
    ctx.fillRect(size - 24, 0, 6, size);

    // Muted amber double center line
    ctx.fillStyle = 'rgba(217, 155, 28, 0.82)';
    ctx.fillRect(249, 0, 4.5, size);
    ctx.fillRect(258.5, 0, 4.5, size);

    // Dashed multi-lane markings
    ctx.fillStyle = 'rgba(216, 222, 233, 0.58)';
    for (let y = 20; y < size; y += 72) {
      ctx.fillRect(133, y, 4, 28);
      ctx.fillRect(375, y, 4, 28);
    }
  } else {
    // Realistic Continental Crosswalk + Stop Bars + Manhole Cover
    ctx.fillStyle = 'rgba(214, 220, 230, 0.68)';
    for (let i = 64; i < 448; i += 38) {
      ctx.fillRect(i, 14, 18, 44);
      ctx.fillRect(i, size - 58, 18, 44);
      ctx.fillRect(14, i, 44, 18);
      ctx.fillRect(size - 58, i, 44, 18);
    }
    // Cast-iron manhole cover in intersection center
    ctx.fillStyle = '#272b33';
    ctx.beginPath();
    ctx.arc(256, 256, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3f4552';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const normalMap = new THREE.CanvasTexture(nCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;

  return { map, normalMap, roughnessMap };
}

export function createSidewalkTexture(): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const [canvas, ctx] = makeCanvas(256, 256);
  const [rCanvas, rCtx] = makeCanvas(256, 256);

  ctx.fillStyle = '#7e858f';
  ctx.fillRect(0, 0, 256, 256);

  rCtx.fillStyle = '#c8c8c8';
  rCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 3200; i++) {
    const v = 112 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  // Brushed concrete slab expansion joints
  ctx.strokeStyle = 'rgba(52, 58, 66, 0.65)';
  ctx.lineWidth = 2;
  for (let p = 0; p <= 256; p += 64) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(256, p);
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(36, 36);
  map.colorSpace = THREE.SRGBColorSpace;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(36, 36);

  return { map, roughnessMap };
}

export function createSandTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#d4be98';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 2) {
    const ripple = Math.sin((y / 256) * Math.PI * 18) * 6;
    for (let x = 0; x < 256; x += 2) {
      const n = (hash2(x, y) - 0.5) * 18 + ripple;
      ctx.fillStyle = `rgb(${210 + n},${188 + n},${152 + n})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(28, 72);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createUrbanGroundTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  // Muted subtropical St. Augustine coastal grass & plaza stone mix
  ctx.fillStyle = '#283c28';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4500; i++) {
    const r = 34 + Math.floor(Math.random() * 20);
    const g = 52 + Math.floor(Math.random() * 28);
    const b = 32 + Math.floor(Math.random() * 16);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2.5);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(55, 55);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBuildingFacadeTexture(options: {
  baseColor: string;
  trimColor: string;
  neonColor?: string;
  style: 'skyscraper' | 'artdeco' | 'commercial';
}): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const [canvas, ctx] = makeCanvas(512, 512);
  const [emCanvas, emCtx] = makeCanvas(512, 512);
  const [rCanvas, rCtx] = makeCanvas(512, 512);

  ctx.fillStyle = options.baseColor;
  ctx.fillRect(0, 0, 512, 512);

  emCtx.fillStyle = '#000000';
  emCtx.fillRect(0, 0, 512, 512);

  // Default wall roughness (matte stone/stucco = 215, structural metal = 115, glass = 18!)
  rCtx.fillStyle = options.style === 'skyscraper' ? '#686868' : '#dcdcdc';
  rCtx.fillRect(0, 0, 512, 512);

  if (options.style === 'skyscraper') {
    // Realistic Brickell / Downtown Miami Curtain-Wall Glass Tower
    const cols = 8;
    const rows = 14;
    const cellW = 512 / cols;
    const cellH = 512 / rows;

    for (let r = 0; r < rows; r++) {
      // Concrete floor slab spandrel band
      ctx.fillStyle = '#141c26';
      ctx.fillRect(0, r * cellH, 512, 7);

      for (let c = 0; c < cols; c++) {
        const x = c * cellW + 4;
        const y = r * cellH + 8;
        const w = cellW - 8;
        const h = cellH - 10;

        const lit = hash2(c * 7 + 3, r * 13 + 5) > 0.58;
        const warm = hash2(c + 19, r + 2) > 0.38;

        // Interior room gradient with blinds/ceiling depth
        const grad = ctx.createLinearGradient(x, y, x, y + h);
        if (lit) {
          grad.addColorStop(0, warm ? '#fde68a' : '#bae6fd');
          grad.addColorStop(0.55, warm ? '#d97706' : '#0284c7');
          grad.addColorStop(1, '#1e293b');
        } else {
          grad.addColorStop(0, '#0d1826');
          grad.addColorStop(1, '#060b12');
        }
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, w, h);

        // Mirror-smooth glass pane in roughnessMap -> crisp sky reflections!
        rCtx.fillStyle = '#121212';
        rCtx.fillRect(x, y, w, h);

        // Dark architectural mullion frame
        ctx.strokeStyle = options.trimColor;
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, w, h);

        if (lit) {
          const emGrad = emCtx.createLinearGradient(x, y, x, y + h);
          emGrad.addColorStop(0, warm ? '#fef08a' : '#7dd3fc');
          emGrad.addColorStop(1, '#111827');
          emCtx.fillStyle = emGrad;
          emCtx.fillRect(x + 2, y + 2, w - 4, h - 6);
        }
      }
    }
  } else if (options.style === 'artdeco') {
    // Realistic weathered stucco noise
    for (let i = 0; i < 4500; i++) {
      ctx.fillStyle = 'rgba(0,0,0,0.035)';
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
    }

    // Architectural travertine cornice & horizontal frieze bands
    ctx.fillStyle = options.trimColor;
    ctx.fillRect(0, 0, 512, 22);
    ctx.fillRect(0, 248, 512, 12);
    ctx.fillRect(0, 486, 512, 26);

    // Subtle fluted Art Deco pilasters
    ctx.fillRect(22, 0, 14, 512);
    ctx.fillRect(476, 0, 14, 512);
    ctx.fillRect(248, 0, 16, 512);

    // Thin realistic glass-tube architectural accent neon
    if (options.neonColor) {
      emCtx.fillStyle = options.neonColor;
      emCtx.fillRect(27, 14, 3, 484);
      emCtx.fillRect(481, 14, 3, 484);
      emCtx.fillRect(0, 16, 512, 3);
    }

    const rows = 5;
    const cols = 4;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = 58 + c * 98 + (c >= 2 ? 18 : 0);
        const y = 46 + r * 86;
        const lit = hash2(c + 11, r + 29) > 0.38;

        // Recessed window shadow frame
        ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
        ctx.fillRect(x - 3, y - 3, 66, 52);

        const grad = ctx.createLinearGradient(x, y, x, y + 46);
        grad.addColorStop(0, lit ? '#fef3c7' : '#0f172a');
        grad.addColorStop(1, lit ? '#92400e' : '#090d16');
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, 60, 46);

        // Smooth glass pane roughness
        rCtx.fillStyle = '#181818';
        rCtx.fillRect(x, y, 60, 46);

        // Concrete Art Deco eyebrow sunshade
        ctx.fillStyle = options.trimColor;
        ctx.fillRect(x - 6, y - 7, 72, 6);

        if (lit) {
          emCtx.fillStyle = '#fde68a';
          emCtx.fillRect(x + 3, y + 4, 54, 34);
        }
      }
    }
  } else {
    // Realistic Urban Mid-Rise Brick / Precast Concrete
    for (let i = 0; i < 4000; i++) {
      ctx.fillStyle = 'rgba(15,23,42,0.06)';
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 2);
    }
    const rows = 7;
    const cols = 6;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = 22 + c * 80;
        const y = 26 + r * 66;
        const lit = hash2(c * 3, r * 7) > 0.52;
        ctx.fillStyle = lit ? '#fed7aa' : '#0f172a';
        ctx.fillRect(x, y, 52, 40);
        ctx.strokeStyle = options.trimColor;
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, 52, 40);
        rCtx.fillStyle = '#181818';
        rCtx.fillRect(x, y, 52, 40);
        if (lit) {
          emCtx.fillStyle = '#fdba74';
          emCtx.fillRect(x + 3, y + 3, 46, 32);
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

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;

  return { map, emissiveMap, roughnessMap };
}

export function createPalmFrondTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 512);
  ctx.clearRect(0, 0, 256, 512);

  // Central rachis stem
  ctx.strokeStyle = '#3f6212';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(128, 510);
  ctx.lineTo(128, 12);
  ctx.stroke();

  // 34 pairs of feathered pinnate palm leaflets with alpha transparency!
  for (let i = 0; i < 34; i++) {
    const t = i / 34;
    const y = 500 - t * 475;
    const span = Math.sin(Math.pow(t, 0.7) * Math.PI) * 116;
    if (span < 6) continue;

    const shade = 68 + Math.floor(t * 42);
    ctx.strokeStyle = `rgb(${28 + Math.floor(t * 18)}, ${shade}, 26)`;
    ctx.lineWidth = 5.2 * (1 - t * 0.45);

    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(128, y);
      ctx.quadraticCurveTo(
        128 + side * span * 0.55,
        y - 16,
        128 + side * span,
        y - 4 + t * 18
      );
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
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
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 492, 108);

  ctx.font = 'bold 48px "Bebas Neue", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = neonColor;
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(text, 256, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
