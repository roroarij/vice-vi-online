import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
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
import { assetRegistry } from './AssetManager';
import {
  createBuildingFacadeTexture,
  createLeonidaEnvMap,
  createPalmFrondTexture,
  createPBRRoadTextures,
  createSandTexture,
  createSignBannerTexture,
  createSidewalkTexture,
  createUrbanGroundTexture,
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
  skyMesh: THREE.Mesh;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  ambientLight: THREE.AmbientLight;
  streetLightBulbs: THREE.MeshStandardMaterial;
  rainPoints: THREE.Points;
  missionRings: Map<string, THREE.Mesh>;
  setWeatherEnv: (weather: WeatherKind) => void;
  updateEnvironment: (dt: number, elapsed: number, weather: WeatherKind, timeOfDay: number) => void;
  getGroundHeight: (x: number, z: number) => number;
}

export function buildLeonidaWorld(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer
): WorldHandles {
  const colliders: AABBCollider[] = [];
  const ramps: StuntRamp[] = [];
  const missionRings = new Map<string, THREE.Mesh>();
  const palmCrowns: THREE.Group[] = [];
  const flamingoAgents: Array<{
    group: THREE.Object3D;
    mixer: THREE.AnimationMixer;
    phase: number;
    baseZ: number;
  }> = [];

  // Cache HDR PMREM Environment Maps per weather so reflections on cars, glass & wet asphalt look photoreal!
  const envCache = new Map<WeatherKind, THREE.Texture>();
  const setWeatherEnv = (w: WeatherKind) => {
    let env = envCache.get(w);
    if (!env) {
      env = createLeonidaEnvMap(renderer, w);
      envCache.set(w, env);
    }
    scene.environment = env;
    scene.environmentIntensity = w === 'night' ? 0.95 : w === 'rain' ? 1.1 : 1.35;
  };
  setWeatherEnv('sunset');

  // Atmospheric Sky Dome with Volumetric Cloud Layer & Rayleigh/Mie Sun Scattering
  const skyGeo = new THREE.SphereGeometry(1150, 40, 28);
  const skyUniforms = {
    topColor: { value: new THREE.Color('#131836') },
    midColor: { value: new THREE.Color('#83386c') },
    bottomColor: { value: new THREE.Color('#eb8242') },
    sunDir: { value: new THREE.Vector3(0.75, 0.16, -0.32).normalize() },
    sunColor: { value: new THREE.Color('#fff3d1') },
    uTime: { value: 0 },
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
      uniform float uTime;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        return 0.5 * noise(p) + 0.25 * noise(p * 2.1) + 0.15 * noise(p * 4.3);
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, -0.08, 1.0);
        vec3 col = mix(bottomColor, midColor, smoothstep(-0.04, 0.20, h));
        col = mix(col, topColor, smoothstep(0.18, 0.80, h));

        // Scattered subtropical cumulus cloud bands
        if (dir.y > 0.03) {
          vec2 uv = dir.xz / (dir.y + 0.14) * 1.4 + vec2(uTime * 0.008, uTime * 0.003);
          float cl = fbm(uv);
          float cloudMask = smoothstep(0.48, 0.78, cl) * smoothstep(0.03, 0.22, dir.y);
          vec3 cloudLit = mix(midColor * 0.85, sunColor, 0.55);
          col = mix(col, cloudLit, cloudMask * 0.45);
        }

        float sunAmt = max(dot(dir, normalize(sunDir)), 0.0);
        col += sunColor * pow(sunAmt, 96.0) * 1.1;
        col += sunColor * pow(sunAmt, 8.0) * 0.18;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyMesh);

  // Physically-Balanced Directional & Sky Bounce Lighting
  const hemiLight = new THREE.HemisphereLight('#ffd8be', '#1c2430', 0.65);
  scene.add(hemiLight);

  const ambientLight = new THREE.AmbientLight('#27303f', 0.35);
  scene.add(ambientLight);

  const sunLight = new THREE.DirectionalLight('#ffe4c4', 2.4);
  sunLight.position.set(220, 130, -90);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 15;
  sunLight.shadow.camera.far = 720;
  const d = 230;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0004;
  scene.add(sunLight);

  // Terrain & PBR Road Textures
  const groundTex = createUrbanGroundTexture();
  const sandTex = createSandTexture();
  const sidewalkMaps = createSidewalkTexture();
  const roadPbrV = createPBRRoadTextures(false);
  const roadPbrH = createPBRRoadTextures(false);
  for (const t of [roadPbrH.map, roadPbrH.normalMap, roadPbrH.roughnessMap]) {
    t.center.set(0.5, 0.5);
    t.rotation = Math.PI / 2;
  }
  const interPbr = createPBRRoadTextures(true);

  // Urban land plane (-380 .. +142)
  const landWidth = BEACH_START_X - -380;
  const landMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(landWidth, 760),
    new THREE.MeshStandardMaterial({
      map: groundTex,
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  landMesh.rotation.x = -Math.PI / 2;
  landMesh.position.set(-380 + landWidth / 2, 0, 0);
  landMesh.receiveShadow = true;
  scene.add(landMesh);

  // Ocean Drive Stone Promenade & Low Sea Wall
  const promMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(15, 680),
    new THREE.MeshStandardMaterial({
      map: sidewalkMaps.map,
      roughnessMap: sidewalkMaps.roughnessMap,
      color: '#cbd5e1',
      roughness: 0.72,
    })
  );
  promMesh.rotation.x = -Math.PI / 2;
  promMesh.position.set(136, 0.05, 0);
  promMesh.receiveShadow = true;
  scene.add(promMesh);

  // Low limestone seawall separating promenade & beach sand (with openings every 40m)
  const seawallMat = new THREE.MeshStandardMaterial({ color: '#c2b8a3', roughness: 0.85 });
  for (let sz = -280; sz <= 280; sz += 48) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.75, 34), seawallMat);
    wall.position.set(142.2, 0.38, sz);
    wall.castShadow = true;
    wall.receiveShadow = true;
    scene.add(wall);
  }

  // Vice Beach Sand (142 .. 205)
  const sandMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(66, 760),
    new THREE.MeshStandardMaterial({
      map: sandTex,
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  sandMesh.rotation.x = -Math.PI / 2;
  sandMesh.position.set(174, 0.02, 0);
  sandMesh.receiveShadow = true;
  scene.add(sandMesh);

  // Seabed
  const seabedMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(800, 1200),
    new THREE.MeshStandardMaterial({ color: '#093442', roughness: 1 })
  );
  seabedMesh.rotation.x = -Math.PI / 2;
  seabedMesh.position.set(585, -2.8, 0);
  scene.add(seabedMesh);

  // Realistic Multi-Wave Atlantic Ocean Shader (Depth Absorption + Fresnel Sky + Sun Glitter)
  const waterUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.75, 0.2, -0.32).normalize() },
    uSunColor: { value: new THREE.Color('#ffe4b5') },
    uDeepColor: { value: new THREE.Color('#06374a') },
    uShallowColor: { value: new THREE.Color('#0d8a8f') },
    uSkyColor: { value: new THREE.Color('#c06c84') },
    uShoreX: { value: WATER_START_X },
  };

  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: waterUniforms,
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float w1 = sin(wp.x * 0.14 + uTime * 1.6) * 0.18;
        float w2 = cos(wp.z * 0.11 - uTime * 1.25) * 0.14;
        float w3 = sin((wp.x + wp.z) * 0.28 + uTime * 2.3) * 0.06;
        wp.y += w1 + w2 + w3;

        float dx = 0.14 * cos(wp.x * 0.14 + uTime * 1.6) * 0.18 + 0.28 * cos((wp.x + wp.z) * 0.28 + uTime * 2.3) * 0.06;
        float dz = -0.11 * sin(wp.z * 0.11 - uTime * 1.25) * 0.14 + 0.28 * cos((wp.x + wp.z) * 0.28 + uTime * 2.3) * 0.06;
        vNormal = normalize(vec3(-dx, 1.0, -dz));
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSkyColor;
      uniform float uShoreX;
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec3 vNormal;

      void main() {
        vec3 V = normalize(cameraPosition - vWorldPos);
        // Micro-ripples on normal
        float rip1 = sin(vWorldPos.x * 1.9 + uTime * 2.8) * cos(vWorldPos.z * 2.1 - uTime * 2.1);
        vec3 N = normalize(vNormal + vec3(rip1 * 0.07, 0.0, rip1 * 0.07));

        float distShore = clamp((vWorldPos.x - uShoreX) / 55.0, 0.0, 1.0);
        vec3 baseWater = mix(uShallowColor, uDeepColor, distShore);

        // Fresnel sky reflection
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.0);
        vec3 col = mix(baseWater, uSkyColor, clamp(fresnel * 0.72, 0.05, 0.78));

        // Crisp sun glitter specular
        vec3 H = normalize(normalize(uSunDir) + V);
        float spec = pow(max(dot(N, H), 0.0), 180.0);
        col += uSunColor * spec * 1.85;

        // Rolling white surf foam near beach edge
        float surfWave = sin(vWorldPos.x * 0.7 - uTime * 2.6 + sin(vWorldPos.z * 0.08) * 2.0);
        float foam = (1.0 - smoothstep(0.0, 8.5, vWorldPos.x - uShoreX)) * smoothstep(0.25, 0.85, surfWave);
        col = mix(col, vec3(0.94, 0.97, 1.0), foam * 0.82);

        gl_FragColor = vec4(col, 0.92);
      }
    `,
  });
  const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(800, 1200, 96, 96), waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(WATER_START_X + 400, -0.35, 0);
  scene.add(waterMesh);

  // PBR Roads & Concrete Sidewalks with Curbs
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: sidewalkMaps.map,
    roughnessMap: sidewalkMaps.roughnessMap,
    roughness: 0.86,
  });

  const zMinRoad = -320;
  const zMaxRoad = 320;
  const nsLen = zMaxRoad - zMinRoad;

  for (const rx of ROAD_X) {
    const sw = new THREE.Mesh(
      new THREE.BoxGeometry(ROAD_WIDTH + SIDEWALK_WIDTH * 2, 0.18, nsLen),
      sidewalkMat
    );
    sw.position.set(rx, 0.04, 0);
    sw.receiveShadow = true;
    scene.add(sw);

    const mapClone = roadPbrV.map.clone();
    const normClone = roadPbrV.normalMap.clone();
    const roughClone = roadPbrV.roughnessMap.clone();
    for (const t of [mapClone, normClone, roughClone]) {
      t.needsUpdate = true;
      t.repeat.set(1, nsLen / 22);
    }

    const rMat = new THREE.MeshStandardMaterial({
      map: mapClone,
      normalMap: normClone,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: roughClone,
      roughness: 1.0,
      metalness: 0.08,
    });
    const rMesh = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, nsLen), rMat);
    rMesh.rotation.x = -Math.PI / 2;
    rMesh.position.set(rx, 0.135, 0);
    rMesh.receiveShadow = true;
    scene.add(rMesh);
  }

  const xMinRoad = -330;
  const xMaxRoad = 134;
  const ewLen = xMaxRoad - xMinRoad;
  const ewCenter = (xMinRoad + xMaxRoad) / 2;

  for (const rz of ROAD_Z) {
    const sw = new THREE.Mesh(
      new THREE.BoxGeometry(ewLen, 0.18, ROAD_WIDTH + SIDEWALK_WIDTH * 2),
      sidewalkMat
    );
    sw.position.set(ewCenter, 0.04, rz);
    sw.receiveShadow = true;
    scene.add(sw);

    const mapClone = roadPbrH.map.clone();
    const normClone = roadPbrH.normalMap.clone();
    const roughClone = roadPbrH.roughnessMap.clone();
    for (const t of [mapClone, normClone, roughClone]) {
      t.needsUpdate = true;
      t.repeat.set(ewLen / 22, 1);
    }

    const rMat = new THREE.MeshStandardMaterial({
      map: mapClone,
      normalMap: normClone,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: roughClone,
      roughness: 1.0,
      metalness: 0.08,
    });
    const rMesh = new THREE.Mesh(new THREE.PlaneGeometry(ewLen, ROAD_WIDTH), rMat);
    rMesh.rotation.x = -Math.PI / 2;
    rMesh.position.set(ewCenter, 0.138, rz);
    rMesh.receiveShadow = true;
    scene.add(rMesh);
  }

  // PBR Intersections + Cantilevered Traffic Signal Gantries!
  const interMat = new THREE.MeshStandardMaterial({
    map: interPbr.map,
    normalMap: interPbr.normalMap,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughnessMap: interPbr.roughnessMap,
    roughness: 1.0,
    metalness: 0.08,
  });
  const interGeo = new THREE.PlaneGeometry(ROAD_WIDTH + 0.4, ROAD_WIDTH + 0.4);

  const gantrySteelMat = new THREE.MeshStandardMaterial({
    color: '#27303d',
    metalness: 0.78,
    roughness: 0.32,
  });
  const signalBoxMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.6 });
  const redSignalMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
  const greenSignalMat = new THREE.MeshBasicMaterial({ color: '#10b981' });

  for (const rx of ROAD_X) {
    for (const rz of ROAD_Z) {
      const inter = new THREE.Mesh(interGeo, interMat);
      inter.rotation.x = -Math.PI / 2;
      inter.position.set(rx, 0.145, rz);
      inter.receiveShadow = true;
      scene.add(inter);

      // Realistic Miami Mast-Arm Traffic Signals on diagonal corners
      for (const corner of [-1, 1]) {
        const gx = rx + corner * (ROAD_WIDTH / 2 + 1.6);
        const gz = rz + corner * (ROAD_WIDTH / 2 + 1.6);
        const mast = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.19, 6.6, 8),
          gantrySteelMat
        );
        mast.position.set(gx, 3.3, gz);
        mast.castShadow = true;

        const armLen = 7.5;
        const arm = new THREE.Mesh(
          new THREE.CylinderGeometry(0.09, 0.12, armLen, 8),
          gantrySteelMat
        );
        arm.rotation.z = Math.PI / 2;
        arm.position.set(gx - corner * (armLen / 2), 6.2, gz);

        // Two signal heads along mast arm
        for (const offset of [2.6, 5.8]) {
          const housing = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.05, 0.32), signalBoxMat);
          housing.position.set(gx - corner * offset, 5.85, gz);
          const lens = new THREE.Mesh(
            new THREE.SphereGeometry(0.11, 8, 8),
            corner === 1 ? greenSignalMat : redSignalMat
          );
          lens.position.set(
            gx - corner * offset,
            corner === 1 ? 5.58 : 6.12,
            gz + corner * 0.16
          );
          scene.add(housing, lens);
        }
        scene.add(mast, arm);
      }
    }
  }

  // =========================================================================
  // ARCHITECTURAL BUILDING BUILDER (Setbacks, Balconies, Lobbies, Rooftop HVAC)
  // =========================================================================
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: '#1e2631',
    metalness: 0.72,
    roughness: 0.35,
  });
  const glassBalconyMat = new THREE.MeshPhysicalMaterial({
    color: '#93c5fd',
    metalness: 0.2,
    roughness: 0.08,
    transparent: true,
    opacity: 0.45,
  });
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.85 });
  const hvacMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.7, metalness: 0.3 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });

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
    hasBalconies?: boolean;
    hasSetback?: boolean;
  }) => {
    const { map, emissiveMap, roughnessMap } = createBuildingFacadeTexture({
      baseColor: opts.baseColor,
      trimColor: opts.trimColor,
      neonColor: opts.neonColor,
      style: opts.style,
    });
    map.repeat.set(Math.max(1, Math.round(opts.w / 20)), Math.max(1, Math.round(opts.h / 24)));
    emissiveMap.repeat.copy(map.repeat);
    roughnessMap.repeat.copy(map.repeat);

    const wallMat = new THREE.MeshStandardMaterial({
      map,
      emissiveMap,
      roughnessMap,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: opts.style === 'skyscraper' ? 0.65 : 0.55,
      roughness: 1.0,
      metalness: opts.style === 'skyscraper' ? 0.78 : 0.12,
    });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#1a202c', roughness: 0.9 });
    const materials = [wallMat, wallMat, roofMat, roofMat, wallMat, wallMat];

    // Ground-floor architectural podium / colonnade base
    const podiumH = Math.min(5.2, opts.h * 0.22);
    const podium = new THREE.Mesh(
      new THREE.BoxGeometry(opts.w + 1.0, podiumH, opts.d + 1.0),
      new THREE.MeshStandardMaterial({
        color: opts.style === 'skyscraper' ? '#111827' : opts.trimColor,
        roughness: 0.65,
        metalness: opts.style === 'skyscraper' ? 0.5 : 0.1,
      })
    );
    podium.position.set(opts.x, podiumH / 2, opts.z);
    podium.castShadow = true;
    podium.receiveShadow = true;
    scene.add(podium);

    // Main Tower Shaft
    const mainH = opts.hasSetback ? opts.h * 0.76 : opts.h;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(opts.w, mainH, opts.d), materials);
    mesh.position.set(opts.x, mainH / 2, opts.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    // Upper Architectural Setback Tier + Spire for realism
    let topRoofY = mainH;
    if (opts.hasSetback) {
      const upperH = opts.h - mainH;
      const upperW = opts.w * 0.74;
      const upperD = opts.d * 0.74;
      const upper = new THREE.Mesh(new THREE.BoxGeometry(upperW, upperH, upperD), materials);
      upper.position.set(opts.x, mainH + upperH / 2, opts.z);
      upper.castShadow = true;
      scene.add(upper);
      topRoofY = opts.h;

      if (opts.h > 65) {
        const spire = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.45, 14, 8),
          darkMetalMat
        );
        spire.position.set(opts.x, opts.h + 7, opts.z);
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 8), beaconMat);
        beacon.position.set(opts.x, opts.h + 14.1, opts.z);
        scene.add(spire, beacon);
      }
    }

    // 3D Wrap-Around Glass Balconies (Miami Condo / Ocean Drive Hotel realism!)
    if (opts.hasBalconies) {
      for (let by = 7.5; by < mainH - 3; by += 4.2) {
        const slab = new THREE.Mesh(
          new THREE.BoxGeometry(opts.w + 1.8, 0.22, opts.d * 0.78),
          concreteMat
        );
        slab.position.set(opts.x, by, opts.z);
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(opts.w + 1.85, 0.95, opts.d * 0.78 + 0.05),
          glassBalconyMat
        );
        rail.position.set(opts.x, by + 0.55, opts.z);
        scene.add(slab, rail);
      }
    }

    // Rooftop Parapet Wall & Mechanical HVAC Penthouse Units
    const parapet = new THREE.Mesh(
      new THREE.BoxGeometry(
        (opts.hasSetback ? opts.w * 0.74 : opts.w) + 0.5,
        0.8,
        (opts.hasSetback ? opts.d * 0.74 : opts.d) + 0.5
      ),
      darkMetalMat
    );
    parapet.position.set(opts.x, topRoofY + 0.2, opts.z);
    scene.add(parapet);

    const hvac1 = new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.4, 3.6), hvacMat);
    hvac1.position.set(opts.x - 3, topRoofY + 1.2, opts.z - 2);
    const hvac2 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.8, 3.2), hvacMat);
    hvac2.position.set(opts.x + 3.5, topRoofY + 0.9, opts.z + 2.5);
    scene.add(hvac1, hvac2);

    // Subtle Architectural Neon Cornice Strip (thin realistic glass tube, not chunky block)
    if (opts.neonColor) {
      const tube = new THREE.Mesh(
        new THREE.BoxGeometry(opts.w + 0.25, 0.16, opts.d + 0.25),
        new THREE.MeshBasicMaterial({ color: opts.neonColor })
      );
      tube.position.set(opts.x, mainH - 0.35, opts.z);
      scene.add(tube);
    }

    if (opts.signText) {
      const signTex = createSignBannerTexture(
        opts.signText,
        '#0b0f17',
        opts.neonColor || '#f43f5e'
      );
      const signMat = new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: '#ffffff',
        emissiveIntensity: 0.95,
        roughness: 0.35,
      });
      const signW = Math.min(opts.w * 0.78, 19);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(signW, 3.8), signMat);
      const face = opts.signFace || 'east';
      const ySign = Math.min(mainH - 3.2, 11.5);
      if (face === 'east') {
        sign.position.set(opts.x + opts.w / 2 + 0.58, ySign, opts.z);
        sign.rotation.y = Math.PI / 2;
      } else if (face === 'west') {
        sign.position.set(opts.x - opts.w / 2 - 0.58, ySign, opts.z);
        sign.rotation.y = -Math.PI / 2;
      } else if (face === 'south') {
        sign.position.set(opts.x, ySign, opts.z + opts.d / 2 + 0.58);
      } else {
        sign.position.set(opts.x, ySign, opts.z - opts.d / 2 - 0.58);
        sign.rotation.y = Math.PI;
      }
      scene.add(sign);
    }

    colliders.push({
      minX: opts.x - opts.w / 2 - 0.4,
      maxX: opts.x + opts.w / 2 + 0.4,
      minZ: opts.z - opts.d / 2 - 0.4,
      maxZ: opts.z + opts.d / 2 + 0.4,
      maxY: opts.h,
      tag: 'building',
    });
  };

  // 1. Ocean Drive Authentic Miami Art Deco Boutique Hotels (Realistic Limestone/Coral/Cream Stucco)
  const artDecoHotels = [
    { z: -200, h: 24, base: '#e5ddd3', trim: '#c4b5a5', neon: '#f43f5e', sign: 'THE COLONY HOTEL' },
    { z: -158, h: 20, base: '#d9e4e2', trim: '#9fb8b5', neon: '#22d3ee', sign: 'BREAKWATER SUITES' },
    { z: -82, h: 26, base: '#e6d5c3', trim: '#c7a98c', neon: '#fb923c', sign: 'OCEAN VIEW CLUB' },
    { z: -38, h: 22, base: '#dfd8e0', trim: '#b3a6b8', neon: '#c084fc', sign: 'CARLYLE DECO' },
    { z: 38, h: 25, base: '#d7e2dc', trim: '#9eb5a8', neon: '#34d399', sign: 'CAVALIER PALMS' },
    { z: 82, h: 29, base: '#e8d7d5', trim: '#c9a9a6', neon: '#f43f5e', sign: 'BEACHFRONT PLAZA' },
    { z: 162, h: 22, base: '#d8e1e8', trim: '#9fb2c2', neon: '#38bdf8', sign: 'AVALON OCEAN DR' },
    { z: 204, h: 24, base: '#e5dcd2', trim: '#bba894', neon: '#e879f9', sign: 'CLEVELANDER SOUTH' },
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
      hasBalconies: true,
      hasSetback: true,
    });
  }

  // Midtown West Condominiums & Clubs
  const midtownWest = [
    { z: -195, h: 42, base: '#1e293b', trim: '#475569', neon: '#38bdf8', sign: 'SOUTH BAY CONDOS' },
    { z: -78, h: 48, base: '#17202b', trim: '#334155' },
    { z: 45, h: 36, base: '#2b2523', trim: '#786862', neon: '#f59e0b', sign: 'CLUB E11EVEN VI' },
    { z: 165, h: 38, base: '#1f2430', trim: '#475569' },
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
      style: 'skyscraper',
      signText: b.sign,
      signFace: 'west',
      hasBalconies: true,
    });
  }

  // 2. Central Commercial & Ammu-Nation Tactical Range
  addBuilding({
    x: -58,
    z: -62,
    w: 34,
    d: 30,
    h: 14,
    baseColor: '#2d333b',
    trimColor: '#4b5563',
    neonColor: '#ef4444',
    style: 'commercial',
    signText: 'AMMU-NATION RANGE',
    signFace: 'east',
  });

  const centralBlocks = [
    { x: -60, z: -185, w: 46, d: 44, h: 64, base: '#0f172a', trim: '#334155', sign: 'BRICKELL ARCH' },
    { x: -62, z: 58, w: 44, d: 42, h: 58, base: '#0c1320', trim: '#334155', sign: 'LEONIDA MEDIA' },
    { x: -58, z: 182, w: 46, d: 44, h: 52, base: '#131b29', trim: '#334155' },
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
      style: 'skyscraper',
      signText: b.sign,
      signFace: 'east',
      hasBalconies: true,
      hasSetback: true,
    });
  }

  // 3. Downtown Brickell Financial Skyscrapers & Leonida Reserve Bank
  addBuilding({
    x: -194,
    z: -72,
    w: 42,
    d: 42,
    h: 66,
    baseColor: '#0c121c',
    trimColor: '#64593b',
    neonColor: '#eab308',
    style: 'skyscraper',
    signText: 'LEONIDA FEDERAL RESERVE',
    signFace: 'east',
    hasSetback: true,
  });

  const skyscrapers = [
    { x: -182, z: -182, w: 48, d: 48, h: 108, base: '#080d16', trim: '#2d3b4e', sign: 'ONE LEONIDA PLAZA' },
    { x: -292, z: -180, w: 44, d: 46, h: 88, base: '#0b121e', trim: '#334155' },
    { x: -292, z: -60, w: 46, d: 46, h: 118, base: '#070c14', trim: '#2c3a4f', sign: 'PANORAMA TOWER VI' },
    { x: -292, z: 60, w: 44, d: 44, h: 84, base: '#0d1522', trim: '#334155' },
    { x: -292, z: 180, w: 42, d: 42, h: 72, base: '#111a28', trim: '#3b495c' },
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
      style: 'skyscraper',
      signText: s.sign,
      signFace: 'east',
      hasSetback: true,
    });
  }

  // 4. Vice Customs Garages
  for (const loc of CUSTOMS_LOCATIONS) {
    const bayGroup = new THREE.Group();
    bayGroup.position.set(loc.x, 0, loc.z);

    const wallMat = new THREE.MeshStandardMaterial({ color: '#1f2630', roughness: 0.72 });
    const trimMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });

    const leftW = new THREE.Mesh(new THREE.BoxGeometry(1.4, 7, 18), wallMat);
    leftW.position.set(-7.5, 3.5, 0);
    leftW.castShadow = true;
    const rightW = new THREE.Mesh(new THREE.BoxGeometry(1.4, 7, 18), wallMat);
    rightW.position.set(7.5, 3.5, 0);
    rightW.castShadow = true;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(16.8, 1.2, 18.4), wallMat);
    roof.position.set(0, 7.4, 0);

    const archFront = new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.18, 0.25), trimMat);
    archFront.position.set(0, 6.8, 9.1);
    const archBack = archFront.clone();
    archBack.position.set(0, 6.8, -9.1);

    const signTex = createSignBannerTexture('LOS SANTOS / VICE CUSTOMS', '#0b0f17', '#38bdf8');
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissiveMap: signTex,
      emissive: '#ffffff',
      emissiveIntensity: 0.85,
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(14, 3.0), signMat);
    sign.position.set(0, 9.6, 9.2);
    const signBack = sign.clone();
    signBack.position.set(0, 9.6, -9.2);
    signBack.rotation.y = Math.PI;

    bayGroup.add(leftW, rightW, roof, archFront, archBack, sign, signBack);
    scene.add(bayGroup);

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

  // 5. Helipads, Wooden Marina Piers & Sculpted Offshore Superyacht
  for (const hp of HELIPAD_LOCATIONS) {
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(11, 11.8, 0.4, 32),
      new THREE.MeshStandardMaterial({ color: '#272f3b', roughness: 0.78 })
    );
    pad.position.set(hp.x, 0.2, hp.z);
    pad.receiveShadow = true;
    scene.add(pad);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(7.8, 8.35, 36),
      new THREE.MeshBasicMaterial({ color: '#eab308', side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(hp.x, 0.42, hp.z);
    scene.add(ring);

    const hMat = new THREE.MeshBasicMaterial({ color: '#eab308' });
    const hL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 6.6), hMat);
    hL.position.set(hp.x - 2.3, 0.42, hp.z);
    const hR = hL.clone();
    hR.position.set(hp.x + 2.3, 0.42, hp.z);
    const hM = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.04, 0.9), hMat);
    hM.position.set(hp.x, 0.42, hp.z);
    scene.add(hL, hR, hM);
  }

  const woodMat = new THREE.MeshStandardMaterial({ color: '#644630', roughness: 0.88 });
  for (const pierZ of [-58, 78]) {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(36, 0.45, 9), woodMat);
    deck.position.set(198, 0.55, pierZ);
    deck.castShadow = true;
    deck.receiveShadow = true;
    scene.add(deck);

    for (let px = 184; px <= 214; px += 7.5) {
      for (const pz of [pierZ - 3.8, pierZ + 3.8]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 4.2, 8), woodMat);
        post.position.set(px, -0.8, pz);
        scene.add(post);
      }
    }
  }

  // Contoured Offshore Luxury Mega-Yacht at (345, -80)
  const yachtGroup = new THREE.Group();
  yachtGroup.position.set(345, 0, -80);

  const hullMat = new THREE.MeshPhysicalMaterial({
    color: '#f1f5f9',
    roughness: 0.15,
    metalness: 0.2,
    clearcoat: 1.0,
  });
  const teakMat = new THREE.MeshStandardMaterial({ color: '#9c6635', roughness: 0.72 });
  const yachtGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#091524',
    roughness: 0.06,
    metalness: 0.9,
  });

  // Sculpted bow-tapered yacht hull via ExtrudeGeometry
  const yachtShape = new THREE.Shape();
  yachtShape.moveTo(-10.5, -28);
  yachtShape.lineTo(10.5, -28);
  yachtShape.lineTo(11, 14);
  yachtShape.quadraticCurveTo(9.5, 27, 0, 32);
  yachtShape.quadraticCurveTo(-9.5, 27, -11, 14);
  yachtShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(yachtShape, {
    depth: 3.3,
    bevelEnabled: true,
    bevelThickness: 0.35,
    bevelSize: 0.35,
    bevelSegments: 3,
  });
  hullGeo.rotateX(Math.PI / 2);
  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.position.set(0, 1.55, 0);
  hull.castShadow = true;
  hull.receiveShadow = true;

  const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(20, 0.2, 54), teakMat);
  mainDeck.position.set(0, 1.66, -1);

  const swimDeck = new THREE.Mesh(new THREE.BoxGeometry(8, 0.45, 14), teakMat);
  swimDeck.position.set(-14, 0.45, 15);
  const rampDeck = new THREE.Mesh(new THREE.BoxGeometry(6, 0.3, 10), teakMat);
  rampDeck.position.set(-10.5, 1.05, 15);
  rampDeck.rotation.z = 0.22;

  const cabin1 = new THREE.Mesh(new THREE.BoxGeometry(14.5, 3.6, 25), hullMat);
  cabin1.position.set(0, 3.5, -9);
  const cabinGlass = new THREE.Mesh(new THREE.BoxGeometry(14.8, 1.5, 23), yachtGlassMat);
  cabinGlass.position.set(0, 3.9, -9);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(10.8, 2.8, 14), hullMat);
  bridge.position.set(0, 6.6, -11);
  const radarMast = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.55, 5.2, 10), hullMat);
  radarMast.position.set(0, 10.2, -11);

  yachtGroup.add(hull, mainDeck, swimDeck, rampDeck, cabin1, cabinGlass, bridge, radarMast);
  scene.add(yachtGroup);

  colliders.push({
    minX: 345 - 7.5,
    maxX: 345 + 7.5,
    minZ: -80 - 22,
    maxZ: -80 + 4,
    maxY: 9,
    tag: 'yacht_cabin',
  });

  // 6. Stunt Ramps
  const rampDefs: StuntRamp[] = [
    { x: 124.2, z: 26, width: 6.2, length: 13, height: 3.0, dirX: 0, dirZ: -1 },
    { x: -115.8, z: -28, width: 6.2, length: 13, height: 3.0, dirX: 0, dirZ: 1 },
    { x: 175, z: 78, width: 7.2, length: 14, height: 3.1, dirX: 1, dirZ: 0 },
  ];
  const rampMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    roughness: 0.75,
    metalness: 0.35,
  });

  for (const r of rampDefs) {
    ramps.push(r);
    const wedgeGeo = new THREE.BufferGeometry();
    const hw = r.width / 2;
    const hl = r.length / 2;
    const vertices = new Float32Array([
      -hw, 0, -hl, hw, 0, -hl, hw, r.height, hl,
      -hw, 0, -hl, hw, r.height, hl, -hw, r.height, hl,
      -hw, 0, hl, -hw, r.height, hl, hw, r.height, hl,
      -hw, 0, hl, hw, r.height, hl, hw, 0, hl,
      -hw, 0, -hl, -hw, r.height, hl, -hw, 0, hl,
      hw, 0, -hl, hw, 0, hl, hw, r.height, hl,
    ]);
    wedgeGeo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    wedgeGeo.computeVertexNormals();
    const wedge = new THREE.Mesh(wedgeGeo, rampMat);
    wedge.position.set(r.x, 0.13, r.z);
    wedge.rotation.y = Math.atan2(r.dirX, r.dirZ);
    wedge.castShadow = true;
    scene.add(wedge);
  }

  // =========================================================================
  // 7. BOTANICAL CURVED PINNATE PALM TREES (Alpha-Feathered Fronds, Not Cones!)
  // =========================================================================
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#6e5a49', roughness: 0.94 });
  const frondTex = createPalmFrondTexture();
  const frondMat = new THREE.MeshStandardMaterial({
    map: frondTex,
    alphaTest: 0.28,
    side: THREE.DoubleSide,
    roughness: 0.68,
  });

  // Pre-build a curved arched palm frond geometry once and share across all trees!
  const frondGeo = new THREE.PlaneGeometry(1.65, 4.4, 2, 7);
  frondGeo.translate(0, 2.2, 0); // Pivot at stem base
  const fPos = frondGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < fPos.count; i++) {
    const y = fPos.getY(i);
    const x = fPos.getX(i);
    const t = y / 4.4;
    // Graceful parabolic droop outward (+Y extends outward when rotated, -Z droops down)
    const droop = t * t * 1.65;
    const vFold = Math.abs(x) * 0.16;
    fPos.setZ(i, -droop + vFold);
  }
  frondGeo.computeVertexNormals();

  const addPalmTree = (x: number, z: number, scale = 1) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(scale);

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.22, 3.2, 0.08),
      new THREE.Vector3(0.55, 6.5, 0.15),
      new THREE.Vector3(0.75, 9.6, 0.18),
    ]);
    const trunkGeo = new THREE.TubeGeometry(curve, 9, 0.24, 7, false);
    // Taper top of trunk
    const tAttr = trunkGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < tAttr.count; i++) {
      const py = tAttr.getY(i);
      const factor = 1 - (py / 10) * 0.45;
      const center = curve.getPoint(Math.min(1, Math.max(0, py / 9.6)));
      tAttr.setX(i, center.x + (tAttr.getX(i) - center.x) * factor);
      tAttr.setZ(i, center.z + (tAttr.getZ(i) - center.z) * factor);
    }
    trunkGeo.computeVertexNormals();
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.castShadow = true;
    g.add(trunk);

    const crown = new THREE.Group();
    crown.position.set(0.75, 9.55, 0.18);
    for (let f = 0; f < 11; f++) {
      const yaw = (f / 11) * Math.PI * 2 + (f % 2) * 0.18;
      const pitch = f < 4 ? 0.85 : 1.25 + (f % 3) * 0.16;
      const holder = new THREE.Group();
      holder.rotation.y = yaw;
      const leaf = new THREE.Mesh(frondGeo, frondMat);
      leaf.rotation.x = pitch;
      leaf.castShadow = true;
      holder.add(leaf);
      crown.add(holder);
    }
    g.add(crown);
    palmCrowns.push(crown);
    scene.add(g);
  };

  for (let z = -290; z <= 290; z += 26) {
    if (ROAD_Z.some((rz) => Math.abs(z - rz) < 16)) continue;
    addPalmTree(133.5, z, 1.02 + (Math.abs(z) % 3) * 0.08);
    addPalmTree(106.5, z + 6, 0.96);
    addPalmTree(13.5, z, 0.92);
    addPalmTree(-106.5, z, 0.9);
  }

  // Resort Canvas Beach Umbrellas & Wooden Lifeguard Towers
  const umbrellaColors = ['#cbd5e1', '#1e3a8a', '#be123c', '#0f766e'];
  for (let i = 0; i < 20; i++) {
    const uz = -230 + i * 24;
    if (Math.abs(uz - -58) < 14 || Math.abs(uz - 78) < 14) continue;
    const ux = 158 + (i % 3) * 7;
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 2.7, 6),
      new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.6 })
    );
    pole.position.set(ux, 1.35, uz);
    const top = new THREE.Mesh(
      new THREE.ConeGeometry(2.1, 0.65, 10),
      new THREE.MeshStandardMaterial({
        color: umbrellaColors[i % umbrellaColors.length],
        roughness: 0.85,
      })
    );
    top.position.set(ux, 2.65, uz);
    top.castShadow = true;
    scene.add(pole, top);
  }

  for (const lz of [-145, 12, 185]) {
    const hutMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.78 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.7 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(4.0, 2.3, 4.0), woodMat);
    base.position.set(172, 1.15, lz);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.4, 3.6), hutMat);
    cabin.position.set(172, 3.5, lz);
    cabin.castShadow = true;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.2, 1.0, 4), trimMat);
    roof.position.set(172, 5.2, lz);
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

  // Modern Cobra-Head Avenue Streetlights
  const streetLightBulbs = new THREE.MeshStandardMaterial({
    color: '#fffbeb',
    emissive: '#fde68a',
    emissiveIntensity: 1.2,
  });

  for (const rx of ROAD_X) {
    for (let z = -280; z <= 280; z += 48) {
      if (ROAD_Z.some((rz) => Math.abs(z - rz) < 16)) continue;
      for (const side of [-1, 1]) {
        const lx = rx + side * (ROAD_WIDTH / 2 + 1.4);
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.09, 0.14, 7.6, 8),
          gantrySteelMat
        );
        pole.position.set(lx, 3.8, z);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.1, 0.12), gantrySteelMat);
        arm.position.set(lx - side * 1.05, 7.5, z);
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.28), streetLightBulbs);
        bulb.position.set(lx - side * 1.95, 7.42, z);
        scene.add(pole, arm, bulb);
      }
    }
  }

  // Animated Pink Flamingos (`Flamingo.glb`) soaring over Leonida Ocean!
  assetRegistry.onReady((assets) => {
    const clip = assets.flamingoGltf.animations[0];
    for (let i = 0; i < 6; i++) {
      const bird = SkeletonUtils.clone(assets.flamingoGltf.scene);
      bird.scale.setScalar(0.038);
      bird.position.set(220 + (i % 3) * 9, 28 + (i % 2) * 3, -180 + i * 11);
      scene.add(bird);
      const mixer = new THREE.AnimationMixer(bird);
      if (clip) {
        const act = mixer.clipAction(clip);
        act.timeScale = 1.1;
        act.play();
        mixer.update(i * 0.22);
      }
      flamingoAgents.push({ group: bird, mixer, phase: i * 0.7, baseZ: -180 + i * 11 });
    }
  });

  // Subtle Ground Mission Rings (clean Rockstar style)
  for (const m of MISSIONS) {
    const ringGeo = new THREE.CylinderGeometry(2.6, 2.6, 1.4, 28, 1, true);
    const ringMat = new THREE.MeshBasicMaterial({
      color: m.color,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(m.startPos.x, 0.75, m.startPos.z);
    scene.add(ring);
    missionRings.set(m.id, ring);
  }

  // Tropical Rain Streaks
  const rainCount = 2200;
  const rainPositions = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPositions[i * 3] = (Math.random() - 0.5) * 160;
    rainPositions[i * 3 + 1] = Math.random() * 60;
    rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 160;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainPoints = new THREE.Points(
    rainGeo,
    new THREE.PointsMaterial({
      color: '#cbd5e1',
      size: 0.25,
      transparent: true,
      opacity: 0.5,
    })
  );
  rainPoints.visible = false;
  scene.add(rainPoints);

  scene.fog = new THREE.FogExp2('#8c4f6e', 0.0011);

  const getGroundHeight = (x: number, z: number): number => {
    for (const r of ramps) {
      const dx = x - r.x;
      const dz = z - r.z;
      const along = dx * r.dirX + dz * r.dirZ;
      const perp = Math.abs(-dx * r.dirZ + dz * r.dirX);
      if (perp <= r.width / 2 && along >= -r.length / 2 && along <= r.length / 2) {
        const t = (along + r.length / 2) / r.length;
        return 0.13 + t * r.height;
      }
    }
    for (const pierZ of [-58, 78]) {
      if (x >= 180 && x <= 216 && Math.abs(z - pierZ) <= 4.5) return 0.78;
    }
    if (x >= 327 && x <= 337 && z >= -72 && z <= -58) {
      const t = Math.max(0, Math.min(1, (x - 331) / 5));
      return 0.7 + t * 1.05;
    }
    if (x >= 334 && x <= 356 && z >= -109 && z <= -51) return 1.75;
    for (const hp of HELIPAD_LOCATIONS) {
      if (Math.hypot(x - hp.x, z - hp.z) <= 11.2) return 0.42;
    }
    if (x > WATER_START_X) return -1.4;
    if (x > BEACH_START_X) {
      const t = (x - BEACH_START_X) / (WATER_START_X - BEACH_START_X);
      return (1 - t) * 0.05 - t * 0.35;
    }
    return 0.14;
  };

  const updateEnvironment = (
    dt: number,
    elapsed: number,
    weather: WeatherKind,
    timeOfDay: number
  ) => {
    skyUniforms.uTime.value = elapsed;
    waterUniforms.uTime.value = elapsed;

    // Gentle ocean breeze sway on palm crowns
    const breeze = Math.sin(elapsed * 1.3) * 0.035;
    for (let i = 0; i < palmCrowns.length; i++) {
      palmCrowns[i].rotation.z = breeze + Math.sin(elapsed * 1.7 + i) * 0.015;
    }

    // Update flying flamingos
    for (const f of flamingoAgents) {
      f.mixer.update(dt);
      f.group.position.z += dt * 14;
      f.group.position.y = 28 + Math.sin(elapsed * 0.9 + f.phase) * 2.5;
      if (f.group.position.z > 280) f.group.position.z = -280;
    }

    for (const ring of missionRings.values()) {
      ring.rotation.y += dt * 1.0;
    }

    if (weather === 'sunny') {
      skyUniforms.topColor.value.set('#0e4d80');
      skyUniforms.midColor.value.set('#4695c8');
      skyUniforms.bottomColor.value.set('#cbe4f5');
      skyUniforms.sunColor.value.set('#fffbeb');
      skyUniforms.sunDir.value.set(0.45, 0.72, -0.25).normalize();
      waterUniforms.uSkyColor.value.set('#6fb1dc');
      waterUniforms.uSunColor.value.set('#ffffff');
      sunLight.intensity = 2.7;
      sunLight.color.set('#fffaf0');
      sunLight.position.set(160, 250, -80);
      hemiLight.intensity = 0.85;
      streetLightBulbs.emissiveIntensity = 0.15;
      (scene.fog as THREE.FogExp2).color.set('#b8d9ee');
      (scene.fog as THREE.FogExp2).density = 0.00075;
      rainPoints.visible = false;
    } else if (weather === 'night') {
      skyUniforms.topColor.value.set('#040711');
      skyUniforms.midColor.value.set('#0d1629');
      skyUniforms.bottomColor.value.set('#1f1833');
      skyUniforms.sunColor.value.set('#94a3b8');
      skyUniforms.sunDir.value.set(-0.5, 0.35, 0.4).normalize();
      waterUniforms.uSkyColor.value.set('#111b2e');
      waterUniforms.uSunColor.value.set('#94a3b8');
      sunLight.intensity = 0.45;
      sunLight.color.set('#93c5fd');
      sunLight.position.set(-160, 150, 110);
      hemiLight.intensity = 0.32;
      streetLightBulbs.emissiveIntensity = 2.6;
      (scene.fog as THREE.FogExp2).color.set('#0b101d');
      (scene.fog as THREE.FogExp2).density = 0.0013;
      rainPoints.visible = false;
    } else if (weather === 'rain') {
      skyUniforms.topColor.value.set('#111824');
      skyUniforms.midColor.value.set('#222e3c');
      skyUniforms.bottomColor.value.set('#384657');
      skyUniforms.sunColor.value.set('#64748b');
      waterUniforms.uSkyColor.value.set('#2b3847');
      sunLight.intensity = 0.7;
      sunLight.color.set('#cbd5e1');
      hemiLight.intensity = 0.48;
      streetLightBulbs.emissiveIntensity = 2.0;
      (scene.fog as THREE.FogExp2).color.set('#24303f');
      (scene.fog as THREE.FogExp2).density = 0.0022;
      rainPoints.visible = true;

      const pos = rainPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - dt * 52;
        if (y < 0) y = 60;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
    } else {
      // Photorealistic Golden-Hour Miami / Leonida Sunset (warm amber-violet horizon, NOT cartoon magenta)
      const pulse = Math.sin(timeOfDay * 0.25) * 0.03;
      skyUniforms.topColor.value.set('#161c3d');
      skyUniforms.midColor.value.set('#7a3e65');
      skyUniforms.bottomColor.value.set('#ea8a47');
      skyUniforms.sunColor.value.set('#ffe8b8');
      skyUniforms.sunDir.value.set(0.75, 0.16 + pulse, -0.32).normalize();
      waterUniforms.uSkyColor.value.set('#b86b77');
      waterUniforms.uSunColor.value.set('#ffd89b');
      sunLight.intensity = 2.35;
      sunLight.color.set('#ffd9b3');
      sunLight.position.set(240, 110, -95);
      hemiLight.intensity = 0.72;
      streetLightBulbs.emissiveIntensity = 1.4;
      (scene.fog as THREE.FogExp2).color.set('#7c4d64');
      (scene.fog as THREE.FogExp2).density = 0.0009;
      rainPoints.visible = false;
    }
  };

  return {
    colliders,
    ramps,
    waterMesh,
    skyMesh,
    sunLight,
    hemiLight,
    ambientLight,
    streetLightBulbs,
    rainPoints,
    missionRings,
    setWeatherEnv,
    updateEnvironment,
    getGroundHeight,
  };
}
