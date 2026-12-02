import * as THREE from 'three';
import {
  BEACH_START_X,
  CUSTOMS_LOCATIONS,
  HELIPAD_LOCATIONS,
  MISSIONS,
  ROAD_WIDTH,
  ROAD_X,
  ROAD_Z,
  SIDEWALK_WIDTH,
  WATER_START_X,
} from '../constants/gameData';
import { WeatherKind } from '../types/game';
import {
  createBuildingFacadeTexture,
  createGrassTexture,
  createRoadTexture,
  createSandTexture,
  createSignBannerTexture,
  createSidewalkTexture,
  createWaterNormalTexture,
} from './Textures';

export interface AABBCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
  minY?: number;
  tag?: string;
}

export interface StuntRamp {
  x: number;
  z: number;
  width: number;
  length: number;
  height: number;
  dirX: number;
  dirZ: number;
}

export interface WorldHandles {
  colliders: AABBCollider[];
  ramps: StuntRamp[];
  waterMesh: THREE.Mesh;
  waterNormalTex: THREE.Texture;
  skyMesh: THREE.Mesh;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  ambientLight: THREE.AmbientLight;
  streetLightBulbs: THREE.MeshStandardMaterial;
  rainPoints: THREE.Points;
  missionRings: Map<string, THREE.Mesh>;
  updateEnvironment: (dt: number, elapsed: number, weather: WeatherKind, timeOfDay: number) => void;
  getGroundHeight: (x: number, z: number) => number;
}

export function buildLeonidaWorld(scene: THREE.Scene): WorldHandles {
  const colliders: AABBCollider[] = [];
  const ramps: StuntRamp[] = [];
  const missionRings = new Map<string, THREE.Mesh>();

  // Sky Dome Shader (Leonida Sunset / Day / Neon Night / Storm)
  const skyGeo = new THREE.SphereGeometry(1100, 32, 24);
  const skyUniforms = {
    topColor: { value: new THREE.Color('#1d1b4b') },
    midColor: { value: new THREE.Color('#db2777') },
    bottomColor: { value: new THREE.Color('#fb923c') },
    sunDir: { value: new THREE.Vector3(0.7, 0.22, -0.35).normalize() },
    sunColor: { value: new THREE.Color('#fde047') },
  };

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 bottomColor;
      uniform vec3 sunDir;
      uniform vec3 sunColor;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, -0.1, 1.0);
        vec3 col = mix(bottomColor, midColor, smoothstep(-0.05, 0.22, h));
        col = mix(col, topColor, smoothstep(0.18, 0.78, h));
        float sunAmt = max(dot(dir, normalize(sunDir)), 0.0);
        col += sunColor * pow(sunAmt, 48.0) * 0.85;
        col += sunColor * pow(sunAmt, 6.0) * 0.16;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyMesh);

  // Lighting
  const hemiLight = new THREE.HemisphereLight('#fbcfe8', '#1e293b', 0.85);
  scene.add(hemiLight);

  const ambientLight = new THREE.AmbientLight('#334155', 0.45);
  scene.add(ambientLight);

  const sunLight = new THREE.DirectionalLight('#ffedd5', 2.2);
  sunLight.position.set(220, 140, -90);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 20;
  sunLight.shadow.camera.far = 750;
  const d = 260;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);

  // Base Terrain: Urban turf west of beach, golden sand beach, seabed under ocean
  const grassTex = createGrassTexture();
  const sandTex = createSandTexture();
  const sidewalkTex = createSidewalkTexture();
  const roadTexV = createRoadTexture(false);
  const roadTexH = createRoadTexture(false);
  roadTexH.center.set(0.5, 0.5);
  roadTexH.rotation = Math.PI / 2;
  const intersectionTex = createRoadTexture(true);

  // Urban land plane (-380 .. +142)
  const landWidth = BEACH_START_X - -380;
  const landGeo = new THREE.PlaneGeometry(landWidth, 760);
  const landMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    roughness: 0.92,
    metalness: 0.02,
  });
  const landMesh = new THREE.Mesh(landGeo, landMat);
  landMesh.rotation.x = -Math.PI / 2;
  landMesh.position.set(-380 + landWidth / 2, 0, 0);
  landMesh.receiveShadow = true;
  scene.add(landMesh);

  // Ocean Drive Beachfront Promenade (129 .. 143)
  const promGeo = new THREE.PlaneGeometry(15, 680);
  const promMat = new THREE.MeshStandardMaterial({
    map: sidewalkTex,
    color: '#e2e8f0',
    roughness: 0.78,
  });
  const promMesh = new THREE.Mesh(promGeo, promMat);
  promMesh.rotation.x = -Math.PI / 2;
  promMesh.position.set(136, 0.04, 0);
  promMesh.receiveShadow = true;
  scene.add(promMesh);

  // Vice Beach Golden Sand (142 .. 205)
  const sandGeo = new THREE.PlaneGeometry(66, 760);
  const sandMat = new THREE.MeshStandardMaterial({
    map: sandTex,
    roughness: 0.9,
    metalness: 0.02,
  });
  const sandMesh = new THREE.Mesh(sandGeo, sandMat);
  sandMesh.rotation.x = -Math.PI / 2;
  sandMesh.position.set(174, 0.02, 0);
  sandMesh.receiveShadow = true;
  scene.add(sandMesh);

  // Shallow sandy seabed
  const seabedGeo = new THREE.PlaneGeometry(800, 1200);
  const seabedMat = new THREE.MeshStandardMaterial({
    color: '#0d4a5e',
    roughness: 1,
  });
  const seabedMesh = new THREE.Mesh(seabedGeo, seabedMat);
  seabedMesh.rotation.x = -Math.PI / 2;
  seabedMesh.position.set(585, -2.6, 0);
  scene.add(seabedMesh);

  // Atlantic / Leonida Turquoise Water Surface
  const waterNormalTex = createWaterNormalTexture();
  const waterGeo = new THREE.PlaneGeometry(800, 1200, 48, 48);
  const waterMat = new THREE.MeshStandardMaterial({
    color: '#0891b2',
    emissive: '#083344',
    emissiveIntensity: 0.35,
    normalMap: waterNormalTex,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.14,
    metalness: 0.65,
    transparent: true,
    opacity: 0.88,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(WATER_START_X + 400, -0.35, 0);
  scene.add(waterMesh);

  // Shoreline seafoam strip
  const foamGeo = new THREE.PlaneGeometry(4.5, 760);
  const foamMat = new THREE.MeshBasicMaterial({
    color: '#e0f2fe',
    transparent: true,
    opacity: 0.55,
  });
  const foamMesh = new THREE.Mesh(foamGeo, foamMat);
  foamMesh.rotation.x = -Math.PI / 2;
  foamMesh.position.set(WATER_START_X + 1.2, -0.28, 0);
  scene.add(foamMesh);

  // Road Network & Sidewalks
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: sidewalkTex,
    roughness: 0.85,
  });

  // North-South Avenues
  const zMinRoad = -320;
  const zMaxRoad = 320;
  const nsLen = zMaxRoad - zMinRoad;

  for (const rx of ROAD_X) {
    // Raised sidewalk base under road corridor
    const swGeo = new THREE.BoxGeometry(ROAD_WIDTH + SIDEWALK_WIDTH * 2, 0.14, nsLen);
    const sw = new THREE.Mesh(swGeo, sidewalkMat);
    sw.position.set(rx, 0.04, 0);
    sw.receiveShadow = true;
    scene.add(sw);

    const rTex = roadTexV.clone();
    rTex.needsUpdate = true;
    rTex.repeat.set(1, nsLen / 22);
    const rMat = new THREE.MeshStandardMaterial({
      map: rTex,
      roughness: 0.68,
      metalness: 0.08,
    });
    const rGeo = new THREE.PlaneGeometry(ROAD_WIDTH, nsLen);
    const rMesh = new THREE.Mesh(rGeo, rMat);
    rMesh.rotation.x = -Math.PI / 2;
    rMesh.position.set(rx, 0.12, 0);
    rMesh.receiveShadow = true;
    scene.add(rMesh);
  }

  // East-West Streets (-330 .. +135)
  const xMinRoad = -330;
  const xMaxRoad = 134;
  const ewLen = xMaxRoad - xMinRoad;
  const ewCenter = (xMinRoad + xMaxRoad) / 2;

  for (const rz of ROAD_Z) {
    const swGeo = new THREE.BoxGeometry(ewLen, 0.14, ROAD_WIDTH + SIDEWALK_WIDTH * 2);
    const sw = new THREE.Mesh(swGeo, sidewalkMat);
    sw.position.set(ewCenter, 0.04, rz);
    sw.receiveShadow = true;
    scene.add(sw);

    const rTex = roadTexH.clone();
    rTex.needsUpdate = true;
    rTex.repeat.set(ewLen / 22, 1);
    const rMat = new THREE.MeshStandardMaterial({
      map: rTex,
      roughness: 0.68,
      metalness: 0.08,
    });
    const rGeo = new THREE.PlaneGeometry(ewLen, ROAD_WIDTH);
    const rMesh = new THREE.Mesh(rGeo, rMat);
    rMesh.rotation.x = -Math.PI / 2;
    rMesh.position.set(ewCenter, 0.125, rz);
    rMesh.receiveShadow = true;
    scene.add(rMesh);
  }

  // Crisp Crosswalk Intersections
  const interMat = new THREE.MeshStandardMaterial({
    map: intersectionTex,
    roughness: 0.65,
    metalness: 0.08,
  });
  const interGeo = new THREE.PlaneGeometry(ROAD_WIDTH + 0.4, ROAD_WIDTH + 0.4);
  for (const rx of ROAD_X) {
    for (const rz of ROAD_Z) {
      const inter = new THREE.Mesh(interGeo, interMat);
      inter.rotation.x = -Math.PI / 2;
      inter.position.set(rx, 0.135, rz);
      inter.receiveShadow = true;
      scene.add(inter);
    }
  }

  // Helper to add a solid building with collider + optional rooftop neon sign
  const addBuilding = (opts: {
    x: number;
    z: number;
    w: number;
    d: number;
    h: number;
    baseColor: string;
    trimColor: string;
    neonColor?: string;
    style: 'skyscraper' | 'artdeco' | 'commercial';
    signText?: string;
    signFace?: 'east' | 'west' | 'south' | 'north';
  }) => {
    const { map, emissiveMap } = createBuildingFacadeTexture({
      baseColor: opts.baseColor,
      trimColor: opts.trimColor,
      neonColor: opts.neonColor,
      style: opts.style,
    });
    map.repeat.set(Math.max(1, Math.round(opts.w / 22)), Math.max(1, Math.round(opts.h / 24)));
    emissiveMap.repeat.copy(map.repeat);

    const wallMat = new THREE.MeshStandardMaterial({
      map,
      emissiveMap,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.9,
      roughness: opts.style === 'skyscraper' ? 0.25 : 0.65,
      metalness: opts.style === 'skyscraper' ? 0.55 : 0.1,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.85,
    });

    const materials = [wallMat, wallMat, roofMat, roofMat, wallMat, wallMat];
    const geo = new THREE.BoxGeometry(opts.w, opts.h, opts.d);
    const mesh = new THREE.Mesh(geo, materials);
    mesh.position.set(opts.x, opts.h / 2, opts.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    // Art deco / skyscraper crown trim
    if (opts.neonColor) {
      const crownGeo = new THREE.BoxGeometry(opts.w + 0.6, 0.7, opts.d + 0.6);
      const crownMat = new THREE.MeshStandardMaterial({
        color: opts.neonColor,
        emissive: opts.neonColor,
        emissiveIntensity: 1.8,
        roughness: 0.2,
      });
      const crown = new THREE.Mesh(crownGeo, crownMat);
      crown.position.set(opts.x, opts.h - 0.5, opts.z);
      scene.add(crown);
    }

    if (opts.signText) {
      const signTex = createSignBannerTexture(
        opts.signText,
        '#0f172a',
        opts.neonColor || '#f43f5e'
      );
      const signMat = new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: '#ffffff',
        emissiveIntensity: 1.35,
        roughness: 0.3,
      });
      const signW = Math.min(opts.w * 0.85, 22);
      const signGeo = new THREE.PlaneGeometry(signW, 4.6);
      const sign = new THREE.Mesh(signGeo, signMat);
      const face = opts.signFace || 'east';
      const ySign = Math.min(opts.h - 3.5, 13);
      if (face === 'east') {
        sign.position.set(opts.x + opts.w / 2 + 0.25, ySign, opts.z);
        sign.rotation.y = Math.PI / 2;
      } else if (face === 'west') {
        sign.position.set(opts.x - opts.w / 2 - 0.25, ySign, opts.z);
        sign.rotation.y = -Math.PI / 2;
      } else if (face === 'south') {
        sign.position.set(opts.x, ySign, opts.z + opts.d / 2 + 0.25);
      } else {
        sign.position.set(opts.x, ySign, opts.z - opts.d / 2 - 0.25);
        sign.rotation.y = Math.PI;
      }
      scene.add(sign);
    }

    colliders.push({
      minX: opts.x - opts.w / 2,
      maxX: opts.x + opts.w / 2,
      minZ: opts.z - opts.d / 2,
      maxZ: opts.z + opts.d / 2,
      maxY: opts.h,
      tag: 'building',
    });
  };

  // =========================================================================
  // 1. OCEAN DRIVE PASTEL ART DECO STRIP (Facing Vice Beach along x = 84)
  // =========================================================================
  const artDecoHotels = [
    { z: -200, h: 24, base: '#fce7f3', trim: '#f472b6', neon: '#ff2a85', sign: 'COLONY VI HOTEL' },
    { z: -158, h: 20, base: '#cffafe', trim: '#22d3ee', neon: '#00e5ff', sign: 'STARLIGHT SUITES' },
    { z: -82, h: 26, base: '#fef3c7', trim: '#fb923c', neon: '#f97316', sign: 'OCEAN VIEW CLUB' },
    { z: -38, h: 22, base: '#ede9fe', trim: '#c084fc', neon: '#a855f7', sign: 'MALIBU PALACE' },
    { z: 38, h: 25, base: '#dcfce7', trim: '#34d399', neon: '#10b981', sign: 'TROPICANA DECO' },
    { z: 82, h: 28, base: '#ffe4e6', trim: '#fb7185', neon: '#ff2a85', sign: 'VICE BEACH PLAZA' },
    { z: 162, h: 22, base: '#e0f2fe', trim: '#38bdf8', neon: '#06b6d4', sign: 'NEON FLAMINGO' },
    { z: 204, h: 24, base: '#fae8ff', trim: '#e879f9', neon: '#d946ef', sign: 'CLEVELANDER VI' },
  ];

  for (const h of artDecoHotels) {
    addBuilding({
      x: 84,
      z: h.z,
      w: 30,
      d: 32,
      h: h.h,
      baseColor: h.base,
      trimColor: h.trim,
      neonColor: h.neon,
      style: 'artdeco',
      signText: h.sign,
      signFace: 'east',
    });
  }

  // West half of Midtown blocks (x = 34)
  const midtownWest = [
    { z: -195, h: 34, base: '#e2e8f0', trim: '#64748b', neon: '#38bdf8', sign: 'PALM TOWERS' },
    { z: -78, h: 38, base: '#f1f5f9', trim: '#94a3b8', neon: '#f43f5e' },
    { z: 45, h: 32, base: '#ffedd5', trim: '#fb923c', neon: '#f59e0b', sign: 'CLUB BABYLON' },
    { z: 165, h: 30, base: '#e0e7ff', trim: '#818cf8', neon: '#8b5cf6' },
  ];
  for (const b of midtownWest) {
    addBuilding({
      x: 34,
      z: b.z,
      w: 32,
      d: 38,
      h: b.h,
      baseColor: b.base,
      trimColor: b.trim,
      neonColor: b.neon,
      style: 'commercial',
      signText: b.sign,
      signFace: 'west',
    });
  }

  // =========================================================================
  // 2. CENTRAL LEONIDA COMMERCIAL & AMMU-NATION (-120 .. 0)
  // =========================================================================
  // Ammu-Nation Tactical Store at (-55, -55)
  addBuilding({
    x: -58,
    z: -62,
    w: 34,
    d: 30,
    h: 14,
    baseColor: '#334155',
    trimColor: '#ef4444',
    neonColor: '#ef4444',
    style: 'commercial',
    signText: 'AMMU-NATION VI',
    signFace: 'east',
  });

  const centralBlocks = [
    { x: -60, z: -185, w: 46, d: 44, h: 52, base: '#1e293b', trim: '#38bdf8', neon: '#0ea5e9', sign: 'VICE MEDIA TOWER' },
    { x: -62, z: 58, w: 44, d: 42, h: 48, base: '#0f172a', trim: '#f472b6', neon: '#ec4899', sign: 'LEONIDA RECORDS' },
    { x: -58, z: 182, w: 46, d: 44, h: 42, base: '#1e293b', trim: '#a78bfa', neon: '#8b5cf6' },
  ];
  for (const b of centralBlocks) {
    addBuilding({
      x: b.x,
      z: b.z,
      w: b.w,
      d: b.d,
      h: b.h,
      baseColor: b.base,
      trimColor: b.trim,
      neonColor: b.neon,
      style: 'skyscraper',
      signText: b.sign,
      signFace: 'east',
    });
  }

  // =========================================================================
  // 3. DOWNTOWN FINANCIAL DISTRICT & LEONIDA RESERVE BANK (-240 .. -120 & -310)
  // =========================================================================
  // The Leonida Reserve Bank at (-192, -68) leaving front plaza at (-165, -45) open for Heist!
  addBuilding({
    x: -194,
    z: -72,
    w: 42,
    d: 42,
    h: 58,
    baseColor: '#0f172a',
    trimColor: '#eab308',
    neonColor: '#facc15',
    style: 'skyscraper',
    signText: 'LEONIDA RESERVE BANK',
    signFace: 'east',
  });

  const skyscrapers = [
    { x: -182, z: -182, w: 48, d: 48, h: 96, base: '#090d16', trim: '#38bdf8', neon: '#00e5ff', sign: 'SCHLONGFELD TOWER' },
    { x: -292, z: -180, w: 44, d: 46, h: 82, base: '#0f172a', trim: '#f43f5e', neon: '#ff2a85' },
    { x: -292, z: -60, w: 46, d: 46, h: 104, base: '#090d16', trim: '#c084fc', neon: '#a855f7', sign: 'LEONIDA SPIRE' },
    { x: -292, z: 60, w: 44, d: 44, h: 76, base: '#111827', trim: '#2dd4bf', neon: '#14b8a6' },
    { x: -292, z: 180, w: 42, d: 42, h: 64, base: '#1e293b', trim: '#fb923c', neon: '#f97316' },
  ];
  for (const s of skyscrapers) {
    addBuilding({
      x: s.x,
      z: s.z,
      w: s.w,
      d: s.d,
      h: s.h,
      baseColor: s.base,
      trimColor: s.trim,
      neonColor: s.neon,
      style: 'skyscraper',
      signText: s.sign,
      signFace: 'east',
    });
  }

  // =========================================================================
  // 4. VICE CUSTOMS PAY 'N' SPRAY GARAGES (Drive-thru repair & clear wanted)
  // =========================================================================
  for (const loc of CUSTOMS_LOCATIONS) {
    const bayGroup = new THREE.Group();
    bayGroup.position.set(loc.x, 0, loc.z);

    const wallMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6 });
    const neonMat = new THREE.MeshStandardMaterial({
      color: '#00e5ff',
      emissive: '#00e5ff',
      emissiveIntensity: 2,
    });

    // Left & right walls + roof (open front & back so cars drive right through!)
    const leftW = new THREE.Mesh(new THREE.BoxGeometry(1.4, 7, 18), wallMat);
    leftW.position.set(-7.5, 3.5, 0);
    const rightW = new THREE.Mesh(new THREE.BoxGeometry(1.4, 7, 18), wallMat);
    rightW.position.set(7.5, 3.5, 0);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(16.8, 1.2, 18.4), wallMat);
    roof.position.set(0, 7.4, 0);

    const archFront = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.5, 0.6), neonMat);
    archFront.position.set(0, 6.8, 9.1);
    const archBack = archFront.clone();
    archBack.position.set(0, 6.8, -9.1);

    const signTex = createSignBannerTexture('VICE CUSTOMS • REPAIR', '#090d16', '#00e5ff');
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissiveMap: signTex,
      emissive: '#ffffff',
      emissiveIntensity: 1.5,
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(14, 3.2), signMat);
    sign.position.set(0, 9.8, 9.2);
    const signBack = sign.clone();
    signBack.position.set(0, 9.8, -9.2);
    signBack.rotation.y = Math.PI;

    bayGroup.add(leftW, rightW, roof, archFront, archBack, sign, signBack);
    scene.add(bayGroup);

    // Colliders only on the side pillars so player can drive smoothly through center
    colliders.push({
      minX: loc.x - 8.3,
      maxX: loc.x - 6.7,
      minZ: loc.z - 9,
      maxZ: loc.z + 9,
      maxY: 8,
    });
    colliders.push({
      minX: loc.x + 6.7,
      maxX: loc.x + 8.3,
      minZ: loc.z - 9,
      maxZ: loc.z + 9,
      maxY: 8,
    });
  }

  // =========================================================================
  // 5. HELIPADS, MARINA PIERS & OFFSHORE CARTEL MEGA-YACHT
  // =========================================================================
  for (const hp of HELIPAD_LOCATIONS) {
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(11, 11.8, 0.4, 28),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.7 })
    );
    pad.position.set(hp.x, 0.2, hp.z);
    pad.receiveShadow = true;
    scene.add(pad);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(7.8, 8.6, 32),
      new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(hp.x, 0.42, hp.z);
    scene.add(ring);

    // 'H' marking
    const hMat = new THREE.MeshBasicMaterial({ color: '#facc15' });
    const hL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 7), hMat);
    hL.position.set(hp.x - 2.4, 0.42, hp.z);
    const hR = hL.clone();
    hR.position.set(hp.x + 2.4, 0.42, hp.z);
    const hM = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.05, 1.1), hMat);
    hM.position.set(hp.x, 0.42, hp.z);
    scene.add(hL, hR, hM);
  }

  // Wooden Vice Marina Piers at z = -58 and z = 78
  const woodMat = new THREE.MeshStandardMaterial({ color: '#784b2a', roughness: 0.88 });
  for (const pierZ of [-58, 78]) {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(36, 0.45, 9), woodMat);
    deck.position.set(198, 0.55, pierZ);
    deck.castShadow = true;
    deck.receiveShadow = true;
    scene.add(deck);

    for (let px = 184; px <= 214; px += 7.5) {
      for (const pz of [pierZ - 3.8, pierZ + 3.8]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 4.2, 8), woodMat);
        post.position.set(px, -0.8, pz);
        scene.add(post);
      }
    }
  }

  // Offshore Cartel Mega-Yacht anchored at (345, -80)
  const yachtGroup = new THREE.Group();
  yachtGroup.position.set(345, 0, -80);

  const hullMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.22,
    metalness: 0.3,
  });
  const deckWoodMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.65 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#0ea5e9',
    emissive: '#0284c7',
    emissiveIntensity: 0.6,
    roughness: 0.1,
    metalness: 0.85,
  });

  // Main yacht hull (walkable deck at y = 1.6)
  const hull = new THREE.Mesh(new THREE.BoxGeometry(22, 3.4, 58), hullMat);
  hull.position.set(0, -0.1, 0);
  hull.castShadow = true;
  hull.receiveShadow = true;
  const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(20.5, 0.2, 55), deckWoodMat);
  mainDeck.position.set(0, 1.65, 0);

  // Boarding swim platform on west side facing Vice Beach so boats dock cleanly!
  const swimDeck = new THREE.Mesh(new THREE.BoxGeometry(8, 0.5, 14), deckWoodMat);
  swimDeck.position.set(-14, 0.45, 15);
  const rampDeck = new THREE.Mesh(new THREE.BoxGeometry(6, 0.35, 10), deckWoodMat);
  rampDeck.position.set(-10.5, 1.05, 15);
  rampDeck.rotation.z = 0.22;

  // Cabin superstructure (northern half of yacht deck so southern deck is open combat arena)
  const cabin1 = new THREE.Mesh(new THREE.BoxGeometry(15, 3.8, 26), hullMat);
  cabin1.position.set(0, 3.6, -9);
  const cabinGlass = new THREE.Mesh(new THREE.BoxGeometry(15.3, 1.6, 24), glassMat);
  cabinGlass.position.set(0, 4.0, -9);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(11, 3.0, 14), hullMat);
  bridge.position.set(0, 6.8, -11);
  const radarMast = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, 5.5, 8), hullMat);
  radarMast.position.set(0, 10.5, -11);

  yachtGroup.add(hull, mainDeck, swimDeck, rampDeck, cabin1, cabinGlass, bridge, radarMast);
  scene.add(yachtGroup);

  // Collider for yacht superstructure cabin
  colliders.push({
    minX: 345 - 7.5,
    maxX: 345 + 7.5,
    minZ: -80 - 22,
    maxZ: -80 + 4,
    maxY: 9,
    tag: 'yacht_cabin',
  });

  // =========================================================================
  // 6. STUNT RAMPS
  // =========================================================================
  const rampDefs: StuntRamp[] = [
    { x: 124.2, z: 26, width: 6.5, length: 13, height: 3.1, dirX: 0, dirZ: -1 },
    { x: -115.8, z: -28, width: 6.5, length: 13, height: 3.1, dirX: 0, dirZ: 1 },
    { x: 175, z: 78, width: 7.5, length: 14, height: 3.2, dirX: 1, dirZ: 0 },
  ];
  const rampMat = new THREE.MeshStandardMaterial({
    color: '#f97316',
    emissive: '#ea580c',
    emissiveIntensity: 0.35,
    roughness: 0.5,
  });

  for (const r of rampDefs) {
    ramps.push(r);
    // Wedge geometry
    const wedgeGeo = new THREE.BufferGeometry();
    const hw = r.width / 2;
    const hl = r.length / 2;
    // Local +Z is launch direction, rotated afterward
    const vertices = new Float32Array([
      // Sloped top
      -hw, 0, -hl,
       hw, 0, -hl,
       hw, r.height, hl,
      -hw, 0, -hl,
       hw, r.height, hl,
      -hw, r.height, hl,
      // Back vertical face
      -hw, 0, hl,
      -hw, r.height, hl,
       hw, r.height, hl,
      -hw, 0, hl,
       hw, r.height, hl,
       hw, 0, hl,
      // Left side
      -hw, 0, -hl,
      -hw, r.height, hl,
      -hw, 0, hl,
      // Right side
       hw, 0, -hl,
       hw, 0, hl,
       hw, r.height, hl,
    ]);
    wedgeGeo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    wedgeGeo.computeVertexNormals();
    const wedge = new THREE.Mesh(wedgeGeo, rampMat);
    wedge.position.set(r.x, 0.12, r.z);
    wedge.rotation.y = Math.atan2(r.dirX, r.dirZ);
    wedge.castShadow = true;
    scene.add(wedge);
  }

  // =========================================================================
  // 7. TROPICAL PALM TREES, BEACH UMBRELLAS, LIFEGUARD TOWERS & STREETLIGHTS
  // =========================================================================
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#6b4c35', roughness: 0.92 });
  const frondMat = new THREE.MeshStandardMaterial({
    color: '#15803d',
    roughness: 0.72,
    side: THREE.DoubleSide,
  });

  const addPalmTree = (x: number, z: number, scale = 1) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(scale);

    // Slightly curved segmented trunk
    const segments = 5;
    const lean = (Math.random() - 0.35) * 0.22;
    let cx = 0;
    let cy = 0;
    for (let s = 0; s < segments; s++) {
      const segH = 1.85;
      const rBot = 0.34 - s * 0.04;
      const rTop = 0.3 - s * 0.04;
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH, 7), trunkMat);
      seg.position.set(cx, cy + segH / 2, 0);
      seg.rotation.z = -lean * (s + 0.5) * 0.35;
      seg.castShadow = true;
      g.add(seg);
      cx += Math.sin(lean * (s + 0.5) * 0.35) * segH;
      cy += segH * 0.96;
    }

    // Crown of 7 drooping fronds
    for (let f = 0; f < 7; f++) {
      const angle = (f / 7) * Math.PI * 2 + Math.random() * 0.25;
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.65, 3.9, 4), frondMat);
      frond.scale.set(1, 1, 0.18);
      frond.position.set(
        cx + Math.cos(angle) * 1.65,
        cy - 0.15,
        Math.sin(angle) * 1.65
      );
      frond.rotation.z = -Math.PI / 2.5;
      frond.rotation.y = -angle;
      frond.castShadow = true;
      g.add(frond);
    }
    scene.add(g);
  };

  // Line Ocean Drive & Promenade & Avenues with Palm Trees
  for (let z = -290; z <= 290; z += 26) {
    // Skip intersections
    if (ROAD_Z.some((rz) => Math.abs(z - rz) < 16)) continue;
    addPalmTree(133.5, z, 1.05 + (Math.abs(z) % 3) * 0.08);
    addPalmTree(106.5, z + 6, 0.98);
    addPalmTree(13.5, z, 0.92);
    addPalmTree(-106.5, z, 0.9);
  }

  // Beach Umbrellas & Lifeguard Stands
  const umbrellaColors = ['#f43f5e', '#06b6d4', '#facc15', '#a855f7', '#fb923c'];
  for (let i = 0; i < 24; i++) {
    const uz = -240 + i * 21;
    if (Math.abs(uz - -58) < 12 || Math.abs(uz - 78) < 12) continue;
    const ux = 156 + (i % 3) * 8;
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.07, 2.8, 6),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0' })
    );
    pole.position.set(ux, 1.4, uz);
    const top = new THREE.Mesh(
      new THREE.ConeGeometry(2.2, 0.9, 8),
      new THREE.MeshStandardMaterial({
        color: umbrellaColors[i % umbrellaColors.length],
        roughness: 0.6,
      })
    );
    top.position.set(ux, 2.75, uz);
    top.castShadow = true;
    scene.add(pole, top);
  }

  // Lifeguard Towers on Vice Beach
  for (const lz of [-145, 12, 185]) {
    const hutMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.7 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#f43f5e', roughness: 0.6 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.4, 4.2), woodMat);
    base.position.set(172, 1.2, lz);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.6, 3.8), hutMat);
    cabin.position.set(172, 3.7, lz);
    cabin.castShadow = true;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.4, 1.2, 4), trimMat);
    roof.position.set(172, 5.6, lz);
    roof.rotation.y = Math.PI / 4;
    scene.add(base, cabin, roof);

    colliders.push({
      minX: 169.8,
      maxX: 174.2,
      minZ: lz - 2.2,
      maxZ: lz + 2.2,
      maxY: 6,
    });
  }

  // Streetlamps along avenues (shared emissive bulb material for night glow)
  const poleMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    metalness: 0.7,
    roughness: 0.35,
  });
  const streetLightBulbs = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#fde047',
    emissiveIntensity: 1.5,
  });

  for (const rx of ROAD_X) {
    for (let z = -280; z <= 280; z += 48) {
      if (ROAD_Z.some((rz) => Math.abs(z - rz) < 16)) continue;
      for (const side of [-1, 1]) {
        const lx = rx + side * (ROAD_WIDTH / 2 + 1.4);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 7.2, 6), poleMat);
        pole.position.set(lx, 3.6, z);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.14), poleMat);
        arm.position.set(lx - side * 0.95, 7.1, z);
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.18, 0.35), streetLightBulbs);
        bulb.position.set(lx - side * 1.75, 6.98, z);
        scene.add(pole, arm, bulb);
      }
    }
  }

  // =========================================================================
  // 8. GLOWING MISSION CORONA MARKERS IN THE WORLD
  // =========================================================================
  for (const m of MISSIONS) {
    const ringGeo = new THREE.CylinderGeometry(3.2, 3.2, 3.6, 24, 1, true);
    const ringMat = new THREE.MeshBasicMaterial({
      color: m.color,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(m.startPos.x, 1.8, m.startPos.z);
    scene.add(ring);
    missionRings.set(m.id, ring);
  }

  // =========================================================================
  // 9. TROPICAL RAIN PARTICLE SYSTEM
  // =========================================================================
  const rainCount = 2600;
  const rainPositions = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPositions[i * 3] = (Math.random() - 0.5) * 180;
    rainPositions[i * 3 + 1] = Math.random() * 65;
    rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 180;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.PointsMaterial({
    color: '#bae6fd',
    size: 0.35,
    transparent: true,
    opacity: 0.65,
  });
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  rainPoints.visible = false;
  scene.add(rainPoints);

  // Fog
  scene.fog = new THREE.FogExp2('#f472b6', 0.0014);

  // Dynamic Ground Height query (supports piers, yacht deck, stunt ramps, ocean)
  const getGroundHeight = (x: number, z: number): number => {
    // Check stunt ramps
    for (const r of ramps) {
      const dx = x - r.x;
      const dz = z - r.z;
      // Project onto ramp direction
      const along = dx * r.dirX + dz * r.dirZ;
      const perp = Math.abs(-dx * r.dirZ + dz * r.dirX);
      if (perp <= r.width / 2 && along >= -r.length / 2 && along <= r.length / 2) {
        const t = (along + r.length / 2) / r.length;
        return 0.12 + t * r.height;
      }
    }

    // Check Marina Piers
    for (const pierZ of [-58, 78]) {
      if (x >= 180 && x <= 216 && Math.abs(z - pierZ) <= 4.5) {
        return 0.78;
      }
    }

    // Check Offshore Cartel Mega-Yacht
    if (x >= 327 && x <= 337 && z >= -72 && z <= -58) {
      // Boarding swim deck + ramp up to main deck
      const t = Math.max(0, Math.min(1, (x - 331) / 5));
      return 0.7 + t * 1.05;
    }
    if (x >= 334 && x <= 356 && z >= -109 && z <= -51) {
      return 1.75;
    }

    // Helipad slight elevation
    for (const hp of HELIPAD_LOCATIONS) {
      if (Math.hypot(x - hp.x, z - hp.z) <= 11.2) {
        return 0.42;
      }
    }

    // Beach slopes gently into the Atlantic water
    if (x > WATER_START_X) {
      return -1.4;
    }
    if (x > BEACH_START_X) {
      const t = (x - BEACH_START_X) / (WATER_START_X - BEACH_START_X);
      return (1 - t) * 0.05 - t * 0.35;
    }
    return 0.12;
  };

  // Dynamic Environment / Day-Night / Weather updater
  const updateEnvironment = (
    dt: number,
    elapsed: number,
    weather: WeatherKind,
    timeOfDay: number
  ) => {
    waterNormalTex.offset.x = (elapsed * 0.03) % 1;
    waterNormalTex.offset.y = (elapsed * 0.018) % 1;
    foamMesh.position.x = WATER_START_X + 1.0 + Math.sin(elapsed * 1.8) * 0.75;

    for (const ring of missionRings.values()) {
      ring.rotation.y += dt * 1.2;
      ring.scale.setScalar(1 + Math.sin(elapsed * 3) * 0.05);
    }

    if (weather === 'sunny') {
      skyUniforms.topColor.value.set('#0284c7');
      skyUniforms.midColor.value.set('#38bdf8');
      skyUniforms.bottomColor.value.set('#bae6fd');
      skyUniforms.sunColor.value.set('#fef9c3');
      skyUniforms.sunDir.value.set(0.45, 0.75, -0.25).normalize();
      sunLight.intensity = 2.6;
      sunLight.color.set('#fffbeb');
      sunLight.position.set(160, 260, -80);
      hemiLight.intensity = 1.0;
      streetLightBulbs.emissiveIntensity = 0.25;
      (scene.fog as THREE.FogExp2).color.set('#bae6fd');
      (scene.fog as THREE.FogExp2).density = 0.00095;
      rainPoints.visible = false;
    } else if (weather === 'night') {
      skyUniforms.topColor.value.set('#030712');
      skyUniforms.midColor.value.set('#0f172a');
      skyUniforms.bottomColor.value.set('#311042');
      skyUniforms.sunColor.value.set('#c084fc');
      skyUniforms.sunDir.value.set(-0.5, 0.35, 0.4).normalize();
      sunLight.intensity = 0.55;
      sunLight.color.set('#818cf8');
      sunLight.position.set(-160, 150, 110);
      hemiLight.intensity = 0.42;
      streetLightBulbs.emissiveIntensity = 2.8;
      (scene.fog as THREE.FogExp2).color.set('#130f26');
      (scene.fog as THREE.FogExp2).density = 0.0016;
      rainPoints.visible = false;
    } else if (weather === 'rain') {
      skyUniforms.topColor.value.set('#0f172a');
      skyUniforms.midColor.value.set('#1e293b');
      skyUniforms.bottomColor.value.set('#334155');
      skyUniforms.sunColor.value.set('#64748b');
      sunLight.intensity = 0.8;
      sunLight.color.set('#94a3b8');
      hemiLight.intensity = 0.55;
      streetLightBulbs.emissiveIntensity = 2.2;
      (scene.fog as THREE.FogExp2).color.set('#1e293b');
      (scene.fog as THREE.FogExp2).density = 0.0028;
      rainPoints.visible = true;

      const pos = rainPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - dt * 52;
        if (y < 0) y = 65;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
    } else {
      // Iconic GTA VI Golden-Pink Leonida Sunset ( modulated subtly by timeOfDay )
      const pulse = Math.sin(timeOfDay * 0.25) * 0.05;
      skyUniforms.topColor.value.set('#1e1b4b');
      skyUniforms.midColor.value.set('#db2777');
      skyUniforms.bottomColor.value.set('#fb923c');
      skyUniforms.sunColor.value.set('#fde047');
      skyUniforms.sunDir.value.set(0.75, 0.18 + pulse, -0.32).normalize();
      sunLight.intensity = 2.25;
      sunLight.color.set('#fed7aa');
      sunLight.position.set(240, 115, -95);
      hemiLight.intensity = 0.9;
      streetLightBulbs.emissiveIntensity = 1.65;
      (scene.fog as THREE.FogExp2).color.set('#be185d');
      (scene.fog as THREE.FogExp2).density = 0.00125;
      rainPoints.visible = false;
    }
  };

  return {
    colliders,
    ramps,
    waterMesh,
    waterNormalTex,
    skyMesh,
    sunLight,
    hemiLight,
    ambientLight,
    streetLightBulbs,
    rainPoints,
    missionRings,
    updateEnvironment,
    getGroundHeight,
  };
}
