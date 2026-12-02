import * as THREE from 'three';
import { CharacterId, VehicleKind, WeaponId } from '../types/game';

export interface CharacterRig {
  root: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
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

export function createNameplateSprite(text: string, badgeColor = '#00e5ff'): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(9, 13, 22, 0.78)';
  ctx.beginPath();
  ctx.roundRect(14, 12, 228, 40, 12);
  ctx.fill();

  ctx.strokeStyle = badgeColor;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.font = 'bold 22px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text.slice(0, 16), 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.1, 0.52, 1);
  sprite.position.set(0, 2.35, 0);
  return sprite;
}

export function createCharacterRig(
  archetype: CharacterArchetype,
  nameTag?: { label: string; color: string }
): CharacterRig {
  const root = new THREE.Group();

  // Outfit palette per archetype
  let skinHex = '#d99b78';
  let topHex = '#ec4899';
  let pantsHex = '#1e3a8a';
  let hairHex = '#1c1917';
  let vestHex: string | null = null;
  let hatHex: string | null = null;

  const civilianPalette = [
    { skin: '#f1c27d', top: '#38bdf8', pants: '#f8fafc', hair: '#451a03' },
    { skin: '#8d5524', top: '#fb7185', pants: '#1e293b', hair: '#09090b' },
    { skin: '#e0ac69', top: '#facc15', pants: '#334155', hair: '#27272a' },
    { skin: '#c68642', top: '#a855f7', pants: '#0f172a', hair: '#18181b' },
    { skin: '#ffdbac', top: '#34d399', pants: '#475569', hair: '#78350f' },
  ];

  if (archetype === 'lucia') {
    skinHex = '#d2956e';
    topHex = '#f43f5e'; // Iconic pink/coral Vice crop tank
    pantsHex = '#1d4ed8'; // Fitted denim
    hairHex = '#181110';
  } else if (archetype === 'jason') {
    skinHex = '#e0aa84';
    topHex = '#0f766e'; // Tropical button-up / tank
    pantsHex = '#334155';
    hairHex = '#422814';
    hatHex = '#1e293b'; // Backwards cap vibe
  } else if (archetype === 'police') {
    skinHex = '#e0ac69';
    topHex = '#172554'; // VCPD dark navy uniform
    pantsHex = '#0f172a';
    hairHex = '#1e293b';
    hatHex = '#172554';
  } else if (archetype === 'swat') {
    skinHex = '#cbd5e1';
    topHex = '#090d16';
    pantsHex = '#111827';
    vestHex = '#1e293b';
    hatHex = '#090d16';
  } else if (archetype === 'cartel') {
    skinHex = '#c68642';
    topHex = '#dc2626'; // Tropical red cartel shirt
    pantsHex = '#f8fafc';
    vestHex = '#27272a';
  } else {
    const p = civilianPalette[Math.floor(Math.random() * civilianPalette.length)];
    skinHex = p.skin;
    topHex = p.top;
    pantsHex = archetype === 'civilian_beach' ? '#f97316' : p.pants;
    hairHex = p.hair;
  }

  const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.72 });
  const topMat = new THREE.MeshStandardMaterial({ color: topHex, roughness: 0.65 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.78 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.6 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.85 });

  // Torso pivot
  const torso = new THREE.Group();
  torso.position.set(0, 0.92, 0);
  root.add(torso);

  const chest = new THREE.Mesh(
    new THREE.BoxGeometry(archetype === 'lucia' ? 0.44 : 0.5, 0.56, 0.26),
    topMat
  );
  chest.position.set(0, 0.28, 0);
  chest.castShadow = true;
  torso.add(chest);

  if (vestHex) {
    const vest = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.44, 0.31),
      new THREE.MeshStandardMaterial({ color: vestHex, roughness: 0.5 })
    );
    vest.position.set(0, 0.3, 0);
    torso.add(vest);
  }

  // Head
  const head = new THREE.Group();
  head.position.set(0, 0.62, 0);
  torso.add(head);

  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.32), skinMat);
  skull.position.set(0, 0.17, 0);
  skull.castShadow = true;
  head.add(skull);

  // Sunglasses / visor
  const shades = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.07, 0.05),
    new THREE.MeshStandardMaterial({ color: '#090d16', metalness: 0.85, roughness: 0.15 })
  );
  shades.position.set(0, 0.2, 0.16);
  head.add(shades);

  if (hatHex) {
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, 0.11, 0.36),
      new THREE.MeshStandardMaterial({ color: hatHex, roughness: 0.6 })
    );
    cap.position.set(0, 0.34, 0);
    head.add(cap);
  } else {
    const hair = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, archetype === 'lucia' ? 0.26 : 0.13, 0.35),
      hairMat
    );
    hair.position.set(0, archetype === 'lucia' ? 0.26 : 0.33, archetype === 'lucia' ? -0.04 : 0);
    head.add(hair);
  }

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.32, 0.52, 0);
  const lArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.54, 0.15), skinMat);
  lArmMesh.position.set(0, -0.24, 0);
  lArmMesh.castShadow = true;
  leftArm.add(lArmMesh);
  torso.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.32, 0.52, 0);
  const rArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.54, 0.15), skinMat);
  rArmMesh.position.set(0, -0.24, 0);
  rArmMesh.castShadow = true;
  rightArm.add(rArmMesh);
  torso.add(rightArm);

  // Gun attachment on right hand
  const gunMesh = new THREE.Group();
  gunMesh.position.set(0, -0.48, 0.16);
  const gunBodyMat = new THREE.MeshStandardMaterial({
    color: '#18181b',
    metalness: 0.8,
    roughness: 0.28,
  });
  const gunBarrel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.45), gunBodyMat);
  gunBarrel.position.set(0, 0.04, 0.14);
  gunMesh.add(gunBarrel);

  const muzzleFlash = new THREE.Mesh(
    new THREE.ConeGeometry(0.14, 0.38, 6),
    new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.92 })
  );
  muzzleFlash.rotation.x = Math.PI / 2;
  muzzleFlash.position.set(0, 0.05, 0.48);
  muzzleFlash.visible = false;
  gunMesh.add(muzzleFlash);
  gunMesh.visible = false;
  rightArm.add(gunMesh);

  // Legs
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.13, 0.92, 0);
  const lLegMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.78, 0.19),
    archetype === 'civilian_beach' ? skinMat : pantsMat
  );
  lLegMesh.position.set(0, -0.39, 0);
  lLegMesh.castShadow = true;
  const lShoe = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.12, 0.27), shoeMat);
  lShoe.position.set(0, -0.82, 0.04);
  leftLeg.add(lLegMesh, lShoe);
  root.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.13, 0.92, 0);
  const rLegMesh = lLegMesh.clone();
  const rShoe = lShoe.clone();
  rightLeg.add(rLegMesh, rShoe);
  root.add(rightLeg);

  let nameSprite: THREE.Sprite | undefined;
  if (nameTag) {
    nameSprite = createNameplateSprite(nameTag.label, nameTag.color);
    root.add(nameSprite);
  }

  const setWeaponVisual = (weapon: WeaponId) => {
    if (weapon === 'unarmed') {
      gunMesh.visible = false;
      return;
    }
    gunMesh.visible = true;
    if (weapon === 'pistol') {
      gunBarrel.scale.set(0.85, 0.85, 0.65);
    } else if (weapon === 'smg') {
      gunBarrel.scale.set(0.95, 1.0, 0.85);
    } else if (weapon === 'shotgun') {
      gunBarrel.scale.set(1.1, 0.95, 1.35);
    } else if (weapon === 'rifle') {
      gunBarrel.scale.set(1.0, 1.05, 1.5);
    } else if (weapon === 'rpg') {
      gunBarrel.scale.set(1.65, 1.65, 2.0);
    }
  };

  const animate: CharacterRig['animate'] = ({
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
      torso.position.y = 0.25;
      return;
    }
    root.rotation.x = isSwimming ? 0.55 : 0;
    torso.position.y = 0.92 + (speed > 0.4 ? Math.abs(Math.sin(time * 10)) * 0.04 : Math.sin(time * 2.2) * 0.015);

    const stride = Math.min(1.1, speed * 0.14);
    const freq = speed > 6 ? 12.5 : 8.5;
    const swing = speed > 0.25 ? Math.sin(time * freq) * stride : 0;

    leftLeg.rotation.x = swing;
    rightLeg.rotation.x = -swing;

    if (punchPhase > 0) {
      rightArm.rotation.x = -1.45 * Math.sin(punchPhase * Math.PI);
      leftArm.rotation.x = -0.55;
    } else if (isAiming || gunMesh.visible) {
      rightArm.rotation.x = -Math.PI / 2 + recoil * 0.38;
      leftArm.rotation.x = isAiming ? -1.25 : -swing * 0.65;
    } else if (isSwimming) {
      leftArm.rotation.x = Math.sin(time * 6) * 1.2;
      rightArm.rotation.x = Math.cos(time * 6) * 1.2;
    } else {
      leftArm.rotation.x = -swing * 0.8;
      rightArm.rotation.x = swing * 0.8;
    }
  };

  return {
    root,
    torso,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    gunMesh,
    muzzleFlash,
    nameSprite,
    animate,
    setWeaponVisual,
  };
}

export interface VehicleVisual {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Mesh[];
  paintMat: THREE.MeshPhysicalMaterial;
  sirenRed?: THREE.MeshStandardMaterial;
  sirenBlue?: THREE.MeshStandardMaterial;
  sirenLight?: THREE.PointLight;
  mainRotor?: THREE.Group;
  tailRotor?: THREE.Mesh;
  headlightBeamL?: THREE.Mesh;
  headlightBeamR?: THREE.Mesh;
  damageSmoke: THREE.Mesh;
}

export function createVehicleVisual(kind: VehicleKind, hexColor: string): VehicleVisual {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: kind === 'police' ? '#0f172a' : hexColor,
    metalness: 0.65,
    roughness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const secondaryMat = new THREE.MeshStandardMaterial({
    color: kind === 'police' ? '#f8fafc' : '#111827',
    metalness: 0.5,
    roughness: 0.35,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#090d16',
    metalness: 0.9,
    roughness: 0.08,
    transparent: true,
    opacity: 0.84,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#fef08a',
    emissiveIntensity: 2.2,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#ef4444',
    emissiveIntensity: 2.0,
  });

  const wheels: THREE.Mesh[] = [];
  let sirenRed: THREE.MeshStandardMaterial | undefined;
  let sirenBlue: THREE.MeshStandardMaterial | undefined;
  let sirenLight: THREE.PointLight | undefined;
  let mainRotor: THREE.Group | undefined;
  let tailRotor: THREE.Mesh | undefined;

  if (kind === 'helicopter') {
    // Vice Maverick Helicopter (+Z is forward)
    const fuselage = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.9, 5.2), paintMat);
    fuselage.position.set(0, 1.65, 0.2);
    fuselage.castShadow = true;

    const noseGlass = new THREE.Mesh(new THREE.BoxGeometry(1.95, 1.35, 1.8), glassMat);
    noseGlass.position.set(0, 1.75, 2.3);
    noseGlass.rotation.x = 0.24;

    const tailBoom = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.6, 5.4), secondaryMat);
    tailBoom.position.set(0, 1.95, -4.4);
    tailBoom.castShadow = true;

    const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.65, 0.95), paintMat);
    tailFin.position.set(0, 2.55, -6.8);

    // Landing skids
    const skidMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.8 });
    for (const sx of [-1.05, 1.05]) {
      const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.8, 8), skidMat);
      skid.rotation.x = Math.PI / 2;
      skid.position.set(sx, 0.22, 0.3);
      const strut1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.9, 6), skidMat);
      strut1.position.set(sx * 0.85, 0.62, 1.3);
      const strut2 = strut1.clone();
      strut2.position.set(sx * 0.85, 0.62, -0.8);
      bodyGroup.add(skid, strut1, strut2);
    }

    // Main Rotor
    mainRotor = new THREE.Group();
    mainRotor.position.set(0, 2.85, 0.2);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.45, 8), skidMat);
    mast.position.set(0, -0.15, 0);
    const bladeMat = new THREE.MeshStandardMaterial({ color: '#090d16', roughness: 0.4 });
    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.05, 0.38), bladeMat);
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 10.8), bladeMat);
    mainRotor.add(mast, blade1, blade2);

    tailRotor = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.8, 0.22), bladeMat);
    tailRotor.position.set(0.22, 2.55, -6.9);

    bodyGroup.add(fuselage, noseGlass, tailBoom, tailFin, mainRotor, tailRotor);
  } else if (kind === 'boat') {
    // Jetmax Offshore Speedboat (+Z forward)
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 6.8), paintMat);
    lowerHull.position.set(0, 0.55, -0.2);
    lowerHull.castShadow = true;

    const bowCone = new THREE.Mesh(new THREE.ConeGeometry(1.32, 2.6, 4), paintMat);
    bowCone.rotation.x = Math.PI / 2;
    bowCone.rotation.y = Math.PI / 4;
    bowCone.scale.set(1, 1, 0.52);
    bowCone.position.set(0, 0.62, 4.1);
    bowCone.castShadow = true;

    const deckInset = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.25, 4.0),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 })
    );
    deckInset.position.set(0, 1.02, -0.5);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.55, 0.9), glassMat);
    windshield.position.set(0, 1.32, 1.1);
    windshield.rotation.x = -0.45;

    const twinOutboard = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 0.65), secondaryMat);
    twinOutboard.position.set(0, 0.72, -3.7);

    bodyGroup.add(lowerHull, bowCone, deckInset, windshield, twinOutboard);
  } else {
    // Land Vehicles (+Z is forward)
    const isSuper = kind === 'supercar';
    const isSUV = kind === 'suv';
    const isRoadster = kind === 'sports';
    const isPolice = kind === 'police';

    const w = isSUV ? 2.28 : isSuper ? 2.18 : 2.08;
    const len = isSUV ? 4.95 : isSuper ? 4.75 : 4.65;
    const chassisH = isSUV ? 0.88 : isSuper ? 0.58 : 0.72;
    const cabinH = isSUV ? 0.82 : isSuper ? 0.52 : 0.64;

    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(w, chassisH, len),
      isPolice ? secondaryMat : paintMat
    );
    chassis.position.set(0, 0.42 + chassisH / 2, 0);
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    bodyGroup.add(chassis);

    if (isPolice) {
      // Black front & rear fenders over white center doors
      const frontClip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, chassisH + 0.02, 1.45), paintMat);
      frontClip.position.set(0, 0.42 + chassisH / 2, len / 2 - 0.72);
      const rearClip = frontClip.clone();
      rearClip.position.set(0, 0.42 + chassisH / 2, -len / 2 + 0.72);
      bodyGroup.add(frontClip, rearClip);
    }

    // Cabin / Greenhouse
    if (!isRoadster) {
      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.84, cabinH, isSUV ? len * 0.64 : len * 0.48),
        paintMat
      );
      cabin.position.set(0, 0.42 + chassisH + cabinH / 2 - 0.04, isSuper ? -0.18 : -0.1);
      cabin.castShadow = true;

      const glassWrap = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.86, cabinH * 0.76, isSUV ? len * 0.58 : len * 0.44),
        glassMat
      );
      glassWrap.position.copy(cabin.position);
      bodyGroup.add(cabin, glassWrap);
    } else {
      // Open-top Roadster windshield + roll hoops
      const ws = new THREE.Mesh(new THREE.BoxGeometry(w * 0.82, 0.48, 0.14), glassMat);
      ws.position.set(0, 0.42 + chassisH + 0.2, 0.55);
      ws.rotation.x = -0.45;
      bodyGroup.add(ws);
    }

    // Supercar Rear Wing & Splitter
    if (isSuper) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 0.08, 0.42), secondaryMat);
      wing.position.set(0, 1.32, -len / 2 + 0.25);
      const strutL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.24), secondaryMat);
      strutL.position.set(-w * 0.34, 1.14, -len / 2 + 0.25);
      const strutR = strutL.clone();
      strutR.position.x = w * 0.34;
      bodyGroup.add(wing, strutL, strutR);
    }

    // Police Lightbar
    if (isPolice) {
      sirenRed = new THREE.MeshStandardMaterial({
        color: '#ef4444',
        emissive: '#ef4444',
        emissiveIntensity: 0.4,
      });
      sirenBlue = new THREE.MeshStandardMaterial({
        color: '#3b82f6',
        emissive: '#3b82f6',
        emissiveIntensity: 0.4,
      });
      const barL = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.28), sirenRed);
      barL.position.set(-0.36, 0.42 + chassisH + cabinH + 0.06, -0.05);
      const barR = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.28), sirenBlue);
      barR.position.set(0.36, 0.42 + chassisH + cabinH + 0.06, -0.05);
      sirenLight = new THREE.PointLight('#ef4444', 0, 26);
      sirenLight.position.set(0, 2.3, 0);
      bodyGroup.add(barL, barR, sirenLight);
    }

    // Headlights & Taillights
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.08), headlightMat);
      hl.position.set(side * (w * 0.34), 0.68, len / 2 + 0.02);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.16, 0.08), taillightMat);
      tl.position.set(side * (w * 0.33), 0.72, -len / 2 - 0.02);
      bodyGroup.add(hl, tl);
    }

    // 4 Articulated Wheels
    const wheelR = isSUV ? 0.46 : 0.38;
    const tireGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.32, 16);
    tireGeo.rotateZ(Math.PI / 2);
    const tireMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 });
    const rimGeo = new THREE.CylinderGeometry(wheelR * 0.62, wheelR * 0.62, 0.34, 10);
    rimGeo.rotateZ(Math.PI / 2);
    const rimMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      metalness: 0.85,
      roughness: 0.2,
    });

    const wheelCoords: [number, number][] = [
      [-w / 2 - 0.04, len * 0.31],
      [w / 2 + 0.04, len * 0.31],
      [-w / 2 - 0.04, -len * 0.31],
      [w / 2 + 0.04, -len * 0.31],
    ];
    for (const [wx, wz] of wheelCoords) {
      const tire = new THREE.Mesh(tireGeo, tireMat);
      const rim = new THREE.Mesh(rimGeo, rimMat);
      tire.add(rim);
      tire.position.set(wx, wheelR, wz);
      tire.castShadow = true;
      root.add(tire);
      wheels.push(tire);
    }
  }

  // Damage smoke puff attached to hood
  const damageSmoke = new THREE.Mesh(
    new THREE.SphereGeometry(0.75, 8, 8),
    new THREE.MeshBasicMaterial({
      color: '#334155',
      transparent: true,
      opacity: 0.55,
    })
  );
  damageSmoke.position.set(0, 1.35, 1.6);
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
