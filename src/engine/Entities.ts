import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { VehicleKind, WeaponId } from '../types/game';
import { assetRegistry, LoadedGameAssets } from './AssetManager';

export interface CharacterRig {
  root: THREE.Group;
  gunMesh: THREE.Group;
  muzzleFlash: THREE.Mesh;
  nameSprite?: THREE.Sprite;
  animate: (opts: {
    dt: number;
    time: number;
    speed: number;
    isAiming: boolean;
    isSwimming: boolean;
    recoil: number;
    punchPhase: number;
    dead: boolean;
  }) => void;
  setWeaponVisual: (weapon: WeaponId) => void;
}

export type CharacterArchetype =
  | 'lucia'
  | 'jason'
  | 'civilian_beach'
  | 'civilian_city'
  | 'police'
  | 'swat'
  | 'cartel';

export function createNameplateSprite(text: string, badgeColor = '#38bdf8'): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 56;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(10, 14, 20, 0.72)';
  ctx.beginPath();
  ctx.roundRect(22, 12, 212, 32, 6);
  ctx.fill();

  ctx.fillStyle = badgeColor;
  ctx.fillRect(22, 12, 4, 32);

  ctx.font = '600 19px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f1f5f9';
  ctx.fillText(text.slice(0, 18), 130, 29);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.85, 0.4, 1);
  sprite.position.set(0, 2.15, 0);
  return sprite;
}

function buildDetailedWeaponGroup(): {
  gunGroup: THREE.Group;
  muzzleFlash: THREE.Mesh;
  applyWeaponSpec: (w: WeaponId) => void;
} {
  const gunGroup = new THREE.Group();

  const receiverMat = new THREE.MeshStandardMaterial({
    color: '#181b20',
    metalness: 0.85,
    roughness: 0.28,
  });
  const polymerMat = new THREE.MeshStandardMaterial({
    color: '#262930',
    roughness: 0.65,
    metalness: 0.2,
  });
  const woodOliveMat = new THREE.MeshStandardMaterial({
    color: '#4a5535',
    roughness: 0.7,
  });

  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.095, 0.36), receiverMat);
  receiver.position.set(0, 0.03, 0.14);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.34, 8), receiverMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.05, 0.36);

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.13, 0.065), polymerMat);
  grip.position.set(0, -0.05, 0.02);
  grip.rotation.x = -0.25;

  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.065), polymerMat);
  mag.position.set(0, -0.07, 0.18);
  mag.rotation.x = 0.18;

  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.1, 0.22), polymerMat);
  stock.position.set(0, 0.02, -0.1);

  const rpgTube = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.92, 10), woodOliveMat);
  rpgTube.rotation.x = Math.PI / 2;
  rpgTube.position.set(0, 0.06, 0.18);
  const rpgWarhead = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.28, 10), woodOliveMat);
  rpgWarhead.rotation.x = Math.PI / 2;
  rpgWarhead.position.set(0, 0.06, 0.72);
  rpgTube.visible = false;
  rpgWarhead.visible = false;

  const muzzleFlash = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.34, 8),
    new THREE.MeshBasicMaterial({ color: '#fef08a', transparent: true, opacity: 0.9 })
  );
  muzzleFlash.rotation.x = Math.PI / 2;
  muzzleFlash.position.set(0, 0.05, 0.58);
  muzzleFlash.visible = false;

  gunGroup.add(receiver, barrel, grip, mag, stock, rpgTube, rpgWarhead, muzzleFlash);
  gunGroup.visible = false;

  const applyWeaponSpec = (w: WeaponId) => {
    if (w === 'unarmed') {
      gunGroup.visible = false;
      return;
    }
    gunGroup.visible = true;
    rpgTube.visible = w === 'rpg';
    rpgWarhead.visible = w === 'rpg';
    receiver.visible = w !== 'rpg';
    barrel.visible = w !== 'rpg';

    if (w === 'pistol') {
      receiver.scale.set(0.85, 0.78, 0.52);
      barrel.scale.set(0.8, 0.45, 0.8);
      mag.visible = false;
      stock.visible = false;
      muzzleFlash.position.z = 0.34;
    } else if (w === 'smg') {
      receiver.scale.set(0.95, 0.95, 0.75);
      barrel.scale.set(0.9, 0.65, 0.9);
      mag.visible = true;
      stock.visible = false;
      muzzleFlash.position.z = 0.46;
    } else if (w === 'shotgun') {
      receiver.scale.set(1.05, 0.9, 1.15);
      barrel.scale.set(1.25, 1.25, 1.25);
      mag.visible = false;
      stock.visible = true;
      muzzleFlash.position.z = 0.62;
    } else if (w === 'rifle') {
      receiver.scale.set(1.0, 1.0, 1.15);
      barrel.scale.set(1.0, 1.2, 1.0);
      mag.visible = true;
      stock.visible = true;
      muzzleFlash.position.z = 0.64;
    } else if (w === 'rpg') {
      mag.visible = false;
      stock.visible = false;
      muzzleFlash.position.z = 0.88;
    }
  };

  return { gunGroup, muzzleFlash, applyWeaponSpec };
}

export function createCharacterRig(
  archetype: CharacterArchetype,
  nameTag?: { label: string; color: string }
): CharacterRig {
  const root = new THREE.Group();
  const { gunGroup, muzzleFlash, applyWeaponSpec } = buildDetailedWeaponGroup();

  // Weapon mount held at realistic chest/shoulder firing height facing +Z
  const weaponMount = new THREE.Group();
  weaponMount.position.set(0.19, 1.34, 0.26);
  weaponMount.add(gunGroup);
  root.add(weaponMount);

  let nameSprite: THREE.Sprite | undefined;
  if (nameTag) {
    nameSprite = createNameplateSprite(nameTag.label, nameTag.color);
    root.add(nameSprite);
  }

  // Decide whether this human uses Michelle (female) or Soldier (male) rigged GLB
  const useFemale =
    archetype === 'lucia' ||
    ((archetype === 'civilian_beach' || archetype === 'civilian_city') && Math.random() < 0.5);

  let mixer: THREE.AnimationMixer | null = null;
  let idleAction: THREE.AnimationAction | null = null;
  let walkAction: THREE.AnimationAction | null = null;
  let runAction: THREE.AnimationAction | null = null;
  let danceAction: THREE.AnimationAction | null = null;
  const isDancer = useFemale && archetype === 'civilian_beach' && Math.random() < 0.22;

  // Bone references for Michelle procedural Mixamo gait & Soldier aiming override
  const bones: Record<string, THREE.Object3D> = {};
  const restQuats: Record<string, THREE.Quaternion> = {};
  let modelHolder: THREE.Group | null = null;

  const hydrateFromGLTF = (assets: LoadedGameAssets) => {
    modelHolder = new THREE.Group();
    const srcGltf = useFemale ? assets.michelleGltf : assets.soldierGltf;
    const cloned = SkeletonUtils.clone(srcGltf.scene);

    // Subtle realistic tinting per archetype so characters have rich visual variety
    const tintPalette = [
      '#ffffff',
      '#e2e8f0',
      '#fed7aa',
      '#bae6fd',
      '#fecdd3',
      '#d9f99d',
    ];
    let tintHex = '#ffffff';
    if (archetype === 'lucia') tintHex = '#ffe4e6';
    else if (archetype === 'jason') tintHex = '#d6d3d1';
    else if (archetype === 'police') tintHex = '#3b5998';
    else if (archetype === 'swat') tintHex = '#1e293b';
    else if (archetype === 'cartel') tintHex = '#fca5a5';
    else tintHex = tintPalette[Math.floor(Math.random() * tintPalette.length)];

    cloned.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        m.castShadow = true;
        m.receiveShadow = true;
        if (m.material) {
          const clonedMat = (m.material as THREE.MeshStandardMaterial).clone();
          clonedMat.color.multiply(new THREE.Color(tintHex));
          if (archetype === 'swat') {
            clonedMat.roughness = 0.55;
            clonedMat.metalness = 0.25;
          }
          m.material = clonedMat;
        }
      }
      if (child.name && child.name.startsWith('mixamorig:')) {
        bones[child.name] = child;
        restQuats[child.name] = child.quaternion.clone();
      }
    });

    if (useFemale) {
      // Michelle faces +Z natively; scale 1.07 -> 1.70m realistic female stature
      cloned.scale.multiplyScalar(1.07);
      if (isDancer && srcGltf.animations[0]) {
        mixer = new THREE.AnimationMixer(cloned);
        danceAction = mixer.clipAction(srcGltf.animations[0]);
        danceAction.play();
      }
    } else {
      // Soldier faces -Z natively; rotate Math.PI around Y so +Z is forward!
      cloned.rotation.y = Math.PI;
      mixer = new THREE.AnimationMixer(cloned);
      const clips = srcGltf.animations;
      const idleClip = THREE.AnimationClip.findByName(clips, 'Idle');
      const walkClip = THREE.AnimationClip.findByName(clips, 'Walk');
      const runClip = THREE.AnimationClip.findByName(clips, 'Run');

      if (idleClip) {
        idleAction = mixer.clipAction(idleClip);
        idleAction.play();
      }
      if (walkClip) {
        walkAction = mixer.clipAction(walkClip);
        walkAction.play();
        walkAction.setEffectiveWeight(0);
      }
      if (runClip) {
        runAction = mixer.clipAction(runClip);
        runAction.play();
        runAction.setEffectiveWeight(0);
      }
    }

    modelHolder.add(cloned);
    root.add(modelHolder);
  };

  assetRegistry.onReady(hydrateFromGLTF);

  const qTemp = new THREE.Quaternion();
  const eTemp = new THREE.Euler();

  const setBoneDelta = (boneName: string, rx: number, ry: number, rz: number) => {
    const b = bones[boneName];
    const rest = restQuats[boneName];
    if (!b || !rest) return;
    eTemp.set(rx, ry, rz, 'XYZ');
    qTemp.setFromEuler(eTemp);
    b.quaternion.copy(rest).multiply(qTemp);
  };

  const animate: CharacterRig['animate'] = ({
    dt,
    time,
    speed,
    isAiming,
    isSwimming,
    recoil,
    punchPhase,
    dead,
  }) => {
    if (dead) {
      root.rotation.x = -Math.PI / 2;
      if (modelHolder) modelHolder.position.y = 0.18;
      weaponMount.visible = false;
      return;
    }

    root.rotation.x = isSwimming ? 0.65 : 0;
    if (modelHolder) modelHolder.position.y = 0;

    const holdingGun = gunGroup.visible;
    weaponMount.visible = holdingGun;
    weaponMount.position.set(
      0.18,
      isAiming ? 1.42 : 1.24,
      0.28 - recoil * 0.08
    );
    weaponMount.rotation.x = isAiming ? -recoil * 0.22 : 0.28;

    if (!useFemale && mixer) {
      // Blend native mocap Idle / Walk / Run smoothly
      const wIdle = speed < 0.35 ? 1 : Math.max(0, 1 - (speed - 0.35) / 2.2);
      const wWalk =
        speed < 0.35
          ? 0
          : speed < 6.0
            ? Math.min(1, (speed - 0.35) / 2.0) * (1 - Math.max(0, (speed - 4.5) / 2.5))
            : 0;
      const wRun = speed >= 4.5 ? Math.min(1, (speed - 4.5) / 2.5) : 0;

      idleAction?.setEffectiveWeight(wIdle);
      walkAction?.setEffectiveWeight(wWalk);
      runAction?.setEffectiveWeight(wRun);
      mixer.update(dt);

      // Post-mixer right-arm raise when aiming firearm
      if ((isAiming || holdingGun) && bones['mixamorig:RightArm']) {
        bones['mixamorig:RightArm'].rotation.x -= isAiming ? 0.85 : 0.35;
      }
      return;
    }

    // Female Mixamo Rig (Lucia & female pedestrians)
    if (isDancer && mixer && speed < 0.25 && !isAiming) {
      mixer.update(dt);
      return;
    }

    const isMoving = speed > 0.25;
    const freq = speed > 6.2 ? 11.5 : 7.8;
    const stride = Math.min(0.68, speed * 0.095);
    const phase = time * freq;
    const swing = isMoving ? Math.sin(phase) * stride : 0;
    const kneeL = isMoving ? Math.max(0, -Math.cos(phase)) * stride * 1.15 : 0.04;
    const kneeR = isMoving ? Math.max(0, Math.cos(phase)) * stride * 1.15 : 0.04;

    // Legs (+X swings thigh forward +Z, -X bends knee backward -Z)
    setBoneDelta('mixamorig:LeftUpLeg', swing, 0, 0);
    setBoneDelta('mixamorig:RightUpLeg', -swing, 0, 0);
    setBoneDelta('mixamorig:LeftLeg', -kneeL, 0, 0);
    setBoneDelta('mixamorig:RightLeg', -kneeR, 0, 0);

    // Subtle Spine breathing & pelvic counter-twist
    const breathe = Math.sin(time * 2.4) * 0.025;
    setBoneDelta('mixamorig:Spine1', breathe + (speed > 6 ? 0.12 : 0.03), swing * 0.14, 0);

    // Arms (From Mixamo T-Pose: +1.32 around localX lowers arms cleanly to sides!)
    if (punchPhase > 0) {
      setBoneDelta('mixamorig:LeftArm', 1.1, 0, -0.4);
      setBoneDelta('mixamorig:RightArm', 0.3, 0, -1.35 * Math.sin(punchPhase * Math.PI));
    } else if (isAiming || holdingGun) {
      // Raise right arm forward (+Z) to grip weapon
      setBoneDelta(
        'mixamorig:RightArm',
        0.18,
        0,
        isAiming ? -1.48 + recoil * 0.22 : -1.05
      );
      setBoneDelta('mixamorig:RightForeArm', 0, 0, isAiming ? -0.18 : -0.45);
      setBoneDelta(
        'mixamorig:LeftArm',
        isAiming ? 0.35 : 1.28,
        0,
        isAiming ? 1.15 : swing * 0.45
      );
    } else if (isSwimming) {
      setBoneDelta('mixamorig:LeftArm', 0.4, 0, Math.sin(time * 5.5) * 1.1);
      setBoneDelta('mixamorig:RightArm', 0.4, 0, Math.cos(time * 5.5) * 1.1);
    } else {
      setBoneDelta('mixamorig:LeftArm', 1.32, 0, -swing * 0.65);
      setBoneDelta('mixamorig:RightArm', 1.32, 0, swing * 0.65);
      setBoneDelta('mixamorig:LeftForeArm', 0, 0, 0.18);
      setBoneDelta('mixamorig:RightForeArm', 0, 0, -0.18);
    }
  };

  return {
    root,
    gunMesh: gunGroup,
    muzzleFlash,
    nameSprite,
    animate,
    setWeaponVisual: applyWeaponSpec,
  };
}

export interface VehicleVisual {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Object3D[];
  paintMat: THREE.MeshPhysicalMaterial;
  sirenRed?: THREE.MeshStandardMaterial;
  sirenBlue?: THREE.MeshStandardMaterial;
  sirenLight?: THREE.PointLight;
  mainRotor?: THREE.Group;
  tailRotor?: THREE.Mesh;
  damageSmoke: THREE.Mesh;
}

function createAlloyWheel(radius: number, width: number): THREE.Group {
  const wheelGroup = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({
    color: '#121417',
    roughness: 0.78,
    metalness: 0.1,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: '#d4d8e0',
    metalness: 0.92,
    roughness: 0.16,
  });
  const rotorMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    metalness: 0.8,
    roughness: 0.35,
  });

  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 24), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;

  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.68, radius * 0.68, width + 0.015, 18),
    rimMat
  );
  rim.rotation.z = Math.PI / 2;

  const brakeDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.5, radius * 0.5, width * 0.4, 14),
    rotorMat
  );
  brakeDisc.rotation.z = Math.PI / 2;

  wheelGroup.add(tire, rim, brakeDisc);
  return wheelGroup;
}

function buildContouredCarMesh(
  profilePoints: Array<[number, number]>,
  width: number,
  mat: THREE.Material
): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(profilePoints[0][0], profilePoints[0][1]);
  for (let i = 1; i < profilePoints.length; i++) {
    shape.lineTo(profilePoints[i][0], profilePoints[i][1]);
  }
  shape.closePath();

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: width - 0.24,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.1,
    bevelSegments: 4,
  });
  // Shape X = Z (length along car), Shape Y = Y (height), Extrude Z = X (width)
  extrude.center();
  extrude.rotateY(Math.PI / 2);
  const mesh = new THREE.Mesh(extrude, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function createVehicleVisual(kind: VehicleKind, hexColor: string): VehicleVisual {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: kind === 'police' ? '#0b0f17' : hexColor,
    metalness: 0.72,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });

  const secondaryMat = new THREE.MeshStandardMaterial({
    color: kind === 'police' ? '#f1f5f9' : '#14181f',
    metalness: 0.65,
    roughness: 0.3,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#070b12',
    metalness: 0.9,
    roughness: 0.05,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.86,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#fffbeb',
    emissiveIntensity: 2.5,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: '#dc2626',
    emissive: '#ef4444',
    emissiveIntensity: 2.2,
  });

  const wheels: THREE.Object3D[] = [];
  let sirenRed: THREE.MeshStandardMaterial | undefined;
  let sirenBlue: THREE.MeshStandardMaterial | undefined;
  let sirenLight: THREE.PointLight | undefined;
  let mainRotor: THREE.Group | undefined;
  let tailRotor: THREE.Mesh | undefined;

  if (kind === 'helicopter') {
    // Sculpted Aerodynamic Vice Maverick Helicopter (+Z forward)
    const fuselageProfile: Array<[number, number]> = [
      [-2.4, 0.55],
      [1.6, 0.45],
      [2.85, 0.75],
      [2.55, 1.48],
      [1.15, 2.22],
      [-1.45, 2.25],
      [-2.55, 1.65],
    ];
    const fuselage = buildContouredCarMesh(fuselageProfile, 1.95, paintMat);
    fuselage.position.set(0, 1.38, 0.25);

    const canopy = new THREE.Mesh(
      new THREE.SphereGeometry(1.08, 20, 16),
      glassMat
    );
    canopy.scale.set(0.88, 0.72, 1.48);
    canopy.position.set(0, 1.52, 1.55);

    const tailBoom = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.42, 4.9, 12),
      secondaryMat
    );
    tailBoom.rotation.x = Math.PI / 2;
    tailBoom.position.set(0, 1.72, -4.1);
    tailBoom.castShadow = true;

    const finShape = new THREE.Shape();
    finShape.moveTo(-0.5, 0);
    finShape.lineTo(0.45, 0);
    finShape.lineTo(-0.1, 1.65);
    finShape.lineTo(-0.65, 1.55);
    finShape.closePath();
    const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.1, bevelEnabled: false });
    finGeo.rotateY(Math.PI / 2);
    const tailFin = new THREE.Mesh(finGeo, paintMat);
    tailFin.position.set(-0.05, 1.65, -6.3);

    const skidMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      metalness: 0.85,
      roughness: 0.28,
    });
    for (const sx of [-0.98, 0.98]) {
      const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.6, 10), skidMat);
      skid.rotation.x = Math.PI / 2;
      skid.position.set(sx, 0.16, 0.35);
      for (const sz of [-0.8, 1.25]) {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.82, 8), skidMat);
        strut.position.set(sx * 0.85, 0.54, sz);
        strut.rotation.z = sx > 0 ? 0.28 : -0.28;
        bodyGroup.add(strut);
      }
      bodyGroup.add(skid);
    }

    mainRotor = new THREE.Group();
    mainRotor.position.set(0, 2.52, 0.2);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.38, 10), skidMat);
    mast.position.set(0, -0.12, 0);
    const bladeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.5, roughness: 0.35 });
    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.035, 0.32), bladeMat);
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.035, 10.6), bladeMat);
    // Subtle translucent rotor blur disc
    const blurDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(5.3, 5.3, 0.01, 28),
      new THREE.MeshBasicMaterial({
        color: '#94a3b8',
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
      })
    );
    mainRotor.add(mast, blade1, blade2, blurDisc);

    tailRotor = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.7, 0.16), bladeMat);
    tailRotor.position.set(0.18, 2.45, -6.45);

    bodyGroup.add(fuselage, canopy, tailBoom, tailFin, mainRotor, tailRotor);
  } else if (kind === 'boat') {
    // Sleek Deep-V Planing Offshore Powerboat (+Z forward)
    const boatShape = new THREE.Shape();
    boatShape.moveTo(-1.25, -3.4);
    boatShape.lineTo(1.25, -3.4);
    boatShape.lineTo(1.32, 1.1);
    boatShape.quadraticCurveTo(1.05, 3.2, 0, 4.4);
    boatShape.quadraticCurveTo(-1.05, 3.2, -1.32, 1.1);
    boatShape.closePath();

    const hullGeo = new THREE.ExtrudeGeometry(boatShape, {
      depth: 0.85,
      bevelEnabled: true,
      bevelThickness: 0.18,
      bevelSize: 0.16,
      bevelSegments: 4,
    });
    hullGeo.rotateX(Math.PI / 2);
    const hull = new THREE.Mesh(hullGeo, paintMat);
    hull.position.set(0, 0.92, 0);
    hull.castShadow = true;

    const cockpit = new THREE.Mesh(
      new THREE.BoxGeometry(1.95, 0.25, 3.4),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.55 })
    );
    cockpit.position.set(0, 0.98, -0.7);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.48, 1.15), glassMat);
    windshield.position.set(0, 1.24, 0.95);
    windshield.rotation.x = -0.52;

    const engines = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.78, 0.58), secondaryMat);
    engines.position.set(0, 0.72, -3.7);

    bodyGroup.add(hull, cockpit, windshield, engines);
  } else if (kind === 'supercar' || kind === 'sports' || kind === 'police') {
    // High-Poly Sculpted Ferrari 458 GLB + Custom Clearcoat Paint & Spinning Alloy Wheels!
    if (kind === 'police') {
      sirenRed = new THREE.MeshStandardMaterial({
        color: '#dc2626',
        emissive: '#ef4444',
        emissiveIntensity: 0.5,
      });
      sirenBlue = new THREE.MeshStandardMaterial({
        color: '#2563eb',
        emissive: '#3b82f6',
        emissiveIntensity: 0.5,
      });
      const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.06, 0.22), secondaryMat);
      barBase.position.set(0, 1.24, -0.12);
      const barL = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.09, 0.18), sirenRed);
      barL.position.set(-0.26, 1.28, -0.12);
      const barR = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.09, 0.18), sirenBlue);
      barR.position.set(0.26, 1.28, -0.12);
      sirenLight = new THREE.PointLight('#ef4444', 0, 28);
      sirenLight.position.set(0, 2.2, 0);
      bodyGroup.add(barBase, barL, barR, sirenLight);
    }

    const mountFerrari = (assets: LoadedGameAssets) => {
      const carModel = assets.ferrariGltf.scene.clone(true);
      // Ferrari GLB faces -Z natively; rotate Math.PI so +Z is forward!
      carModel.rotation.y = Math.PI;
      if (kind === 'police') {
        carModel.scale.set(1.04, 1.08, 1.04);
      }

      const bodyNode = carModel.getObjectByName('body') as THREE.Mesh | undefined;
      if (bodyNode) {
        bodyNode.material = paintMat;
      }
      const glassNode = carModel.getObjectByName('glass') as THREE.Mesh | undefined;
      if (glassNode) {
        glassNode.material = glassMat;
      }
      const trimNode = carModel.getObjectByName('trim') as THREE.Mesh | undefined;
      if (trimNode && kind === 'police') {
        trimNode.material = secondaryMat;
      }

      carModel.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });

      for (const wName of ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr']) {
        const wObj = carModel.getObjectByName(wName);
        if (wObj) wheels.push(wObj);
      }

      // Ground Contact Ambient Occlusion Shadow Plane (`ferrari_ao.png`)!
      const aoPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(0.655 * 4, 1.3 * 4),
        new THREE.MeshBasicMaterial({
          map: assets.ferrariAoTex,
          blending: THREE.MultiplyBlending,
          toneMapped: false,
          transparent: true,
          premultipliedAlpha: true,
        })
      );
      aoPlane.rotation.x = -Math.PI / 2;
      aoPlane.position.y = 0.015;
      aoPlane.renderOrder = 2;
      carModel.add(aoPlane);

      bodyGroup.add(carModel);
    };

    assetRegistry.onReady(mountFerrari);
  } else {
    // Contoured Multi-Curved Muscle V8 & Mammoth Armored SUV (+Z forward, NO stacked boxes!)
    const isSUV = kind === 'suv';
    const w = isSUV ? 2.18 : 2.02;
    const wheelR = isSUV ? 0.44 : 0.37;

    const profile: Array<[number, number]> = isSUV
      ? [
          [-2.42, 0.38],
          [2.38, 0.38],
          [2.46, 0.96],
          [1.25, 1.08],
          [0.65, 1.78],
          [-2.15, 1.76],
          [-2.44, 1.08],
        ]
      : [
          [-2.35, 0.32],
          [2.35, 0.30],
          [2.42, 0.78],
          [0.95, 0.88],
          [0.25, 1.38],
          [-1.15, 1.36],
          [-2.25, 0.88],
        ];

    const bodyMesh = buildContouredCarMesh(profile, w, paintMat);
    bodyMesh.position.set(0, isSUV ? 1.06 : 0.84, 0);
    bodyGroup.add(bodyMesh);

    // Flush Tinted Cabin Glass Insert
    const glassProfile: Array<[number, number]> = isSUV
      ? [
          [1.12, 1.12],
          [0.62, 1.71],
          [-2.02, 1.70],
          [-2.28, 1.12],
        ]
      : [
          [0.85, 0.91],
          [0.22, 1.33],
          [-1.08, 1.31],
          [-1.88, 0.91],
        ];
    const cabinGlass = buildContouredCarMesh(glassProfile, w + 0.03, glassMat);
    cabinGlass.position.set(0, isSUV ? 1.41 : 1.11, isSUV ? -0.52 : -0.45);
    bodyGroup.add(cabinGlass);

    // Chrome Grille & Headlights / Taillights
    const grille = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.62, isSUV ? 0.36 : 0.22, 0.08),
      secondaryMat
    );
    grille.position.set(0, isSUV ? 0.78 : 0.62, 2.42);
    bodyGroup.add(grille);

    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.08), headlightMat);
      hl.position.set(side * (w * 0.36), isSUV ? 0.82 : 0.64, 2.43);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.08), taillightMat);
      tl.position.set(side * (w * 0.34), isSUV ? 0.88 : 0.70, -2.40);
      bodyGroup.add(hl, tl);
    }

    const wheelCoords: Array<[number, number]> = [
      [-w / 2 + 0.08, 1.42],
      [w / 2 - 0.08, 1.42],
      [-w / 2 + 0.08, -1.45],
      [w / 2 - 0.08, -1.45],
    ];
    for (const [wx, wz] of wheelCoords) {
      const wg = createAlloyWheel(wheelR, 0.3);
      wg.position.set(wx, wheelR, wz);
      root.add(wg);
      wheels.push(wg);
    }
  }

  const damageSmoke = new THREE.Mesh(
    new THREE.SphereGeometry(0.65, 8, 8),
    new THREE.MeshBasicMaterial({
      color: '#334155',
      transparent: true,
      opacity: 0.45,
    })
  );
  damageSmoke.position.set(0, 1.25, 1.5);
  damageSmoke.visible = false;
  bodyGroup.add(damageSmoke);

  return {
    root,
    bodyGroup,
    wheels,
    paintMat,
    sirenRed,
    sirenBlue,
    sirenLight,
    mainRotor,
    tailRotor,
    damageSmoke,
  };
}
