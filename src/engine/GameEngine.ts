import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  BOAT_DOCK_LOCATIONS,
  BOT_ROSTER,
  CUSTOMS_LOCATIONS,
  HELIPAD_LOCATIONS,
  MISSIONS,
  RADIO_ORDER,
  ROAD_X,
  ROAD_Z,
  STREET_NAMES_X,
  STREET_NAMES_Z,
  VEHICLE_COLORS,
  VEHICLES,
  WATER_START_X,
  WEAPONS,
} from '../constants/gameData';
import {
  ActiveMissionState,
  CharacterId,
  ChatMessage,
  FeedEvent,
  HUDSnapshot,
  MinimapEntity,
  MissionId,
  RadioStationId,
  RemotePlayerPacket,
  VehicleKind,
  WeatherKind,
  WeaponId,
} from '../types/game';
import { AudioEngine } from './AudioEngine';
import { assetRegistry } from './AssetManager';
import {
  CharacterArchetype,
  CharacterRig,
  createCharacterRig,
  createNameplateSprite,
  createVehicleVisual,
  VehicleVisual,
} from './Entities';
import { NetworkManager, NetworkShotEvent } from './NetworkManager';
import { VFXManager } from './VFXManager';
import { buildLeonidaWorld, WorldHandles } from './WorldBuilder';

interface WorldVehicle {
  id: string;
  kind: VehicleKind;
  color: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  speed: number;
  vy: number;
  health: number;
  maxHealth: number;
  sirenOn: boolean;
  driverType: 'none' | 'player' | 'traffic' | 'police' | 'bot';
  driverRefId?: string;
  roadAxis?: 'x' | 'z';
  roadCoord?: number;
  roadDir?: 1 | -1;
  turnCooldown: number;
  panicTimer: number;
  visual: VehicleVisual;
}

interface WorldNPC {
  id: string;
  role: 'civilian' | 'police' | 'swat' | 'cartel' | 'vip';
  rig: CharacterRig;
  x: number;
  y: number;
  z: number;
  rotY: number;
  vx: number;
  vz: number;
  health: number;
  maxHealth: number;
  weapon: WeaponId;
  state: 'wander' | 'flee' | 'combat' | 'dead';
  shootCooldown: number;
  aiTimer: number;
  deadTimer: number;
  missionTag?: string;
}

interface BotAgent {
  id: string;
  name: string;
  character: CharacterId;
  color: string;
  rig: CharacterRig;
  x: number;
  y: number;
  z: number;
  rotY: number;
  health: number;
  weapon: WeaponId;
  vehicleId: string | null;
  hostileToPlayer: boolean;
  shootCooldown: number;
  respawnTimer: number;
  aiTimer: number;
  targetX: number;
  targetZ: number;
}

interface RemotePeerRender {
  packet: RemotePlayerPacket;
  rig: CharacterRig;
  vehicleVisual: VehicleVisual | null;
  vehicleKind: VehicleKind | null;
  lastSeen: number;
}

export class GameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private world: WorldHandles;
  private vfx: VFXManager;
  public audio: AudioEngine;
  public network: NetworkManager;

  //Callbacks to React UI
  private onHudUpdate: (hud: HUDSnapshot) => void;
  private onFeedEvent: (ev: FeedEvent) => void;
  private onChatMessage: (msg: ChatMessage) => void;

  // Session & Player State
  public menuMode = true;
  public uiOverlayOpen = false;
  public playerName = 'VicePlayer';
  public character: CharacterId = 'lucia';
  private partnerSavedPos: Record<CharacterId, { x: number; z: number }> = {
    lucia: { x: 108, z: 14 },
    jason: { x: -105, z: 48 },
  };
  private playerRig: CharacterRig;

  private px = 108;
  private py = 0.12;
  private pz = 14;
  private pvx = 0;
  private pvy = 0;
  private pvz = 0;
  private pRotY = 0;

  private health = 100;
  private maxHealth = 100;
  private armor = 50;
  private maxArmor = 100;
  private stamina = 100;
  private cash = 5500;

  private wanted = 0;
  private wantedCrimeTimer = 0; // time since last police sighting
  private wantedSearching = false;
  private policeSpawnTimer = 0;

  // Police Helicopter Entity (spawns at 3+ stars)
  private policeHeliGroup: THREE.Group | null = null;
  private policeHeliRotor: THREE.Group | null = null;
  private policeHeliPos = new THREE.Vector3(0, 42, 0);
  private policeHeliShootTimer = 0;

  private currentWeapon: WeaponId = 'pistol';
  private ammo: Record<WeaponId, number> = {
    unarmed: 9999,
    pistol: 120,
    smg: 240,
    shotgun: 48,
    rifle: 180,
    rpg: 8,
  };
  private fireCooldown = 0;
  private recoil = 0;
  private punchPhase = 0;
  private muzzleTimer = 0;

  private currentVehicle: WorldVehicle | null = null;
  private radioStation: RadioStationId = 'vice_fm';
  private weather: WeatherKind = 'sunset';
  private timeOfDay = 18.5; // Golden sunset start
  private customsCooldown = 0;

  // Sky-cam character transition
  private skySwitch: {
    active: boolean;
    t: number;
    from: THREE.Vector3;
    to: THREE.Vector3;
    nextChar: CharacterId;
    swapped: boolean;
  } | null = null;

  // Entities
  private vehicles: WorldVehicle[] = [];
  private npcs: WorldNPC[] = [];
  private bots: BotAgent[] = [];
  public botsEnabled = true;
  private remotePeers = new Map<string, RemotePeerRender>();

  // Missions
  private activeMission: ActiveMissionState | null = null;
  private raceCheckpoints: { x: number; z: number }[] = [];
  private missionObjectiveMesh: THREE.Mesh | null = null;
  private missionBanner: { title: string; subtitle: string; reward?: number } | null = null;
  private missionBannerTimer = 0;
  private isWasted = false;
  private wastedTimer = 0;

  // Camera & Input
  private camYaw = -Math.PI / 2;
  private camPitch = 0.22;
  private camShake = 0;
  private keys = new Set<string>();
  private mouseDownLeft = false;
  private mouseDownRight = false;

  // Loop & Perf
  private rafId = 0;
  private lastTime = performance.now();
  private elapsed = 0;
  private hudAccum = 0;
  private netAccum = 0;
  private botChatAccum = 0;
  private fps = 60;
  private frameCounter = 0;
  private fpsTimer = 0;

  constructor(opts: {
    container: HTMLElement;
    onHudUpdate: (hud: HUDSnapshot) => void;
    onFeedEvent: (ev: FeedEvent) => void;
    onChatMessage: (msg: ChatMessage) => void;
  }) {
    this.container = opts.container;
    this.onHudUpdate = opts.onHudUpdate;
    this.onFeedEvent = opts.onFeedEvent;
    this.onChatMessage = opts.onChatMessage;

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    this.container.appendChild(this.renderer.domElement);

    // Scene & Camera (Realistic 35mm cinema lens FOV)
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      52,
      this.container.clientWidth / this.container.clientHeight,
      0.25,
      1500
    );

    // Post-processing with subtle realistic highlight bloom
    this.composer = new EffectComposer(this.renderer);
    const renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(this.container.clientWidth, this.container.clientHeight),
      0.2,
      0.45,
      0.88
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // Begin async load of rigged GLB characters & sculpted Ferrari GLB
    assetRegistry.loadAll().catch(() => {});

    // World, VFX, Audio
    this.world = buildLeonidaWorld(this.scene, this.renderer);
    this.vfx = new VFXManager(this.scene);
    this.audio = new AudioEngine();

    // Player Character Rig
    this.playerRig = createCharacterRig('lucia');
    this.playerRig.setWeaponVisual(this.currentWeapon);
    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.scene.add(this.playerRig.root);

    // Network
    this.network = new NetworkManager({
      onRemoteState: (pkt) => this.handleRemoteState(pkt),
      onRemoteLeave: (pid) => this.handleRemoteLeave(pid),
      onRemoteShot: (shot) => this.handleRemoteShot(shot),
      onChat: (msg) => this.onChatMessage(msg),
      onSystemEvent: (text) => this.pushFeed(text, '#38bdf8'),
    });

    // Populate Living World (Parked Exotic Cars, Boats, Helicopters, Traffic, Pedestrians, Rival Bots)
    this.populateInitialVehicles();
    this.populatePedestrians(52);
    this.populateBots();

    this.bindInputs();
    this.loop = this.loop.bind(this);
    this.rafId = requestAnimationFrame(this.loop);
  }

  public startSession(opts: {
    playerName: string;
    character: CharacterId;
    roomCode: string;
    botsEnabled: boolean;
  }) {
    this.audio.unlock();
    this.playerName = opts.playerName.trim() || 'ViceLegend';
    this.setCharacterImmediate(opts.character);
    this.setBotsEnabled(opts.botsEnabled);
    this.network.connect(opts.roomCode);
    this.menuMode = false;
    this.pushFeed(`Welcome to Leonida, ${this.playerName}! Lobby: ${this.network.roomCode}`, '#ff2a85');
  }

  private setCharacterImmediate(charId: CharacterId) {
    this.character = charId;
    this.scene.remove(this.playerRig.root);
    this.playerRig = createCharacterRig(charId);
    this.playerRig.setWeaponVisual(this.currentWeapon);
    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.playerRig.root.visible = !this.currentVehicle;
    this.scene.add(this.playerRig.root);
  }

  public triggerCharacterSwitch(target?: CharacterId) {
    const next: CharacterId = target || (this.character === 'lucia' ? 'jason' : 'lucia');
    if (next === this.character || this.skySwitch?.active) return;

    if (this.currentVehicle) {
      this.exitVehicle();
    }
    this.partnerSavedPos[this.character] = { x: this.px, z: this.pz };
    const dest = this.partnerSavedPos[next];

    this.skySwitch = {
      active: true,
      t: 0,
      from: new THREE.Vector3(this.px, this.py, this.pz),
      to: new THREE.Vector3(dest.x, this.world.getGroundHeight(dest.x, dest.z), dest.z),
      nextChar: next,
      swapped: false,
    };
    this.pushFeed(
      `Switching protagonist to ${next === 'lucia' ? 'Lucia Caminos' : 'Jason Duval'}...`,
      '#c084fc'
    );
  }

  public setBotsEnabled(enabled: boolean) {
    this.botsEnabled = enabled;
    for (const b of this.bots) {
      b.rig.root.visible = enabled && !b.vehicleId;
    }
  }

  public setWeather(w: WeatherKind) {
    this.weather = w;
    this.world.setWeatherEnv(w);
    this.pushFeed(`Leonida Atmosphere set to ${w.toUpperCase()}`, '#38bdf8');
  }

  public selectWeapon(w: WeaponId) {
    this.currentWeapon = w;
    this.playerRig.setWeaponVisual(w);
  }

  public cycleRadio() {
    const idx = RADIO_ORDER.indexOf(this.radioStation);
    const next = RADIO_ORDER[(idx + 1) % RADIO_ORDER.length];
    this.radioStation = next;
    this.audio.setRadioStation(next);
  }

  public buyWeaponOrAmmo(w: WeaponId): boolean {
    const spec = WEAPONS[w];
    if (this.cash < spec.price) {
      this.pushFeed('Insufficient funds at Ammu-Nation!', '#ef4444');
      return false;
    }
    this.cash -= spec.price;
    const addAmmo = w === 'rpg' ? 6 : w === 'shotgun' ? 32 : 120;
    this.ammo[w] = (this.ammo[w] || 0) + addAmmo;
    this.selectWeapon(w);
    this.audio.playCashChime();
    this.pushFeed(`Purchased ${spec.name} (+${addAmmo} RDS)`, '#22c55e');
    return true;
  }

  public buyBodyArmor(): boolean {
    if (this.cash < 500) {
      this.pushFeed('Need $500 for Heavy Body Armor!', '#ef4444');
      return false;
    }
    this.cash -= 500;
    this.armor = this.maxArmor;
    this.health = this.maxHealth;
    this.audio.playCashChime();
    this.pushFeed('Restored Full Health & Heavy Body Armor', '#38bdf8');
    return true;
  }

  public bribePolice(): boolean {
    if (this.wanted === 0) return false;
    const cost = this.wanted * 600;
    if (this.cash < cost) {
      this.pushFeed(`Need $${cost} to bribe VCPD dispatch!`, '#ef4444');
      return false;
    }
    this.cash -= cost;
    this.clearWanted();
    this.audio.playCashChime();
    this.pushFeed('VCPD Dispatch called off the pursuit!', '#facc15');
    return true;
  }

  public requestVehicleDelivery(kind: VehicleKind): boolean {
    const spec = VEHICLES[kind];
    if (this.cash < spec.price) {
      this.pushFeed(`Need $${spec.price.toLocaleString()} for ${spec.name} delivery!`, '#ef4444');
      return false;
    }
    this.cash -= spec.price;
    this.audio.playCashChime();

    let sx = this.px + Math.sin(this.pRotY) * 7 + 4;
    let sz = this.pz + Math.cos(this.pRotY) * 7;
    if (kind === 'boat') {
      sx = WATER_START_X + 14;
      sz = this.pz;
    }
    const sy = kind === 'boat' ? -0.42 : this.world.getGroundHeight(sx, sz);
    const color = VEHICLE_COLORS[Math.floor(Math.random() * VEHICLE_COLORS.length)];
    this.spawnVehicle({
      kind,
      color,
      x: sx,
      y: sy,
      z: sz,
      rotY: this.pRotY,
      driverType: 'none',
    });
    this.pushFeed(
      `Mechanic delivered ${spec.brand} ${spec.name} ${kind === 'boat' ? 'offshore' : 'nearby'}!`,
      '#00e5ff'
    );
    return true;
  }

  public sendChat(text: string) {
    const clean = text.trim().slice(0, 140);
    if (!clean) return;
    const msg: ChatMessage = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sender: this.playerName,
      senderColor: '#ff2a85',
      text: clean,
      timestamp: Date.now(),
    };
    this.onChatMessage(msg);
    this.network.broadcastChat(msg);
  }

  // ===========================================================================
  // WORLD POPULATION (VEHICLES, TRAFFIC, PEDESTRIANS, BOTS)
  // ===========================================================================
  private spawnVehicle(opts: {
    kind: VehicleKind;
    color: string;
    x: number;
    y: number;
    z: number;
    rotY: number;
    driverType: WorldVehicle['driverType'];
    driverRefId?: string;
    roadAxis?: 'x' | 'z';
    roadCoord?: number;
    roadDir?: 1 | -1;
  }): WorldVehicle {
    const spec = VEHICLES[opts.kind];
    const visual = createVehicleVisual(opts.kind, opts.color);
    visual.root.position.set(opts.x, opts.y, opts.z);
    visual.root.rotation.y = opts.rotY;
    this.scene.add(visual.root);

    const v: WorldVehicle = {
      id: `veh-${Math.random().toString(36).slice(2, 9)}`,
      kind: opts.kind,
      color: opts.color,
      x: opts.x,
      y: opts.y,
      z: opts.z,
      rotY: opts.rotY,
      speed: 0,
      vy: 0,
      health: spec.maxHealth,
      maxHealth: spec.maxHealth,
      sirenOn: opts.kind === 'police' && opts.driverType === 'police',
      driverType: opts.driverType,
      driverRefId: opts.driverRefId,
      roadAxis: opts.roadAxis,
      roadCoord: opts.roadCoord,
      roadDir: opts.roadDir,
      turnCooldown: 0,
      panicTimer: 0,
      visual,
    };
    this.vehicles.push(v);
    return v;
  }

  private populateInitialVehicles() {
    // Signature Parked Exotic & Sports Cars along Ocean Drive & Downtown
    this.spawnVehicle({
      kind: 'supercar',
      color: '#b91c1c',
      x: 113.5,
      y: 0.14,
      z: 22,
      rotY: 0,
      driverType: 'none',
    });
    this.spawnVehicle({
      kind: 'sports',
      color: '#f1f5f9',
      x: 113.5,
      y: 0.14,
      z: 6,
      rotY: 0,
      driverType: 'none',
    });
    this.spawnVehicle({
      kind: 'muscle',
      color: '#14171c',
      x: 113.5,
      y: 0.14,
      z: 185,
      rotY: Math.PI,
      driverType: 'none',
    });
    this.spawnVehicle({
      kind: 'police',
      color: '#0f172a',
      x: -152,
      y: 0.14,
      z: -42,
      rotY: Math.PI / 2,
      driverType: 'none',
    });
    this.spawnVehicle({
      kind: 'suv',
      color: '#1e293b',
      x: -44,
      y: 0.14,
      z: -55,
      rotY: 0,
      driverType: 'none',
    });

    // Helicopters on Helipads
    for (const hp of HELIPAD_LOCATIONS) {
      this.spawnVehicle({
        kind: 'helicopter',
        color: '#ff2a85',
        x: hp.x,
        y: hp.y,
        z: hp.z,
        rotY: Math.PI / 4,
        driverType: 'none',
      });
    }

    // Jetmax Speedboats at Marina Piers & Offshore Yacht
    for (const dock of BOAT_DOCK_LOCATIONS) {
      this.spawnVehicle({
        kind: 'boat',
        color: '#00e5ff',
        x: dock.x,
        y: -0.42,
        z: dock.z,
        rotY: 0,
        driverType: 'none',
      });
    }

    // 20 Autonomous Road Traffic Vehicles across Avenues & Streets
    const trafficKinds: VehicleKind[] = ['sports', 'muscle', 'suv', 'supercar'];
    for (let i = 0; i < 20; i++) {
      const onNS = i % 2 === 0;
      const dir: 1 | -1 = i % 4 < 2 ? 1 : -1;
      const kind = trafficKinds[i % trafficKinds.length];
      const color = VEHICLE_COLORS[i % VEHICLE_COLORS.length];

      if (onNS) {
        const rx = ROAD_X[i % ROAD_X.length];
        const laneX = rx + (dir === 1 ? 4.3 : -4.3);
        const z = -220 + ((i * 47) % 440);
        this.spawnVehicle({
          kind,
          color,
          x: laneX,
          y: 0.14,
          z,
          rotY: dir === 1 ? 0 : Math.PI,
          driverType: 'traffic',
          roadAxis: 'z',
          roadCoord: rx,
          roadDir: dir,
        });
      } else {
        const rz = ROAD_Z[i % ROAD_Z.length];
        const laneZ = rz + (dir === 1 ? 4.3 : -4.3);
        const x = -220 + ((i * 39) % 310);
        this.spawnVehicle({
          kind,
          color,
          x,
          y: 0.14,
          z: laneZ,
          rotY: dir === 1 ? Math.PI / 2 : -Math.PI / 2,
          driverType: 'traffic',
          roadAxis: 'x',
          roadCoord: rz,
          roadDir: dir,
        });
      }
    }
  }

  private spawnNPC(opts: {
    role: WorldNPC['role'];
    archetype: CharacterArchetype;
    x: number;
    z: number;
    weapon: WeaponId;
    health?: number;
    missionTag?: string;
    label?: string;
  }): WorldNPC {
    const rig = createCharacterRig(
      opts.archetype,
      opts.label ? { label: opts.label, color: '#ef4444' } : undefined
    );
    rig.setWeaponVisual(opts.weapon);
    const y = this.world.getGroundHeight(opts.x, opts.z);
    rig.root.position.set(opts.x, y, opts.z);
    this.scene.add(rig.root);

    const maxHealth = opts.health || (opts.role === 'swat' ? 140 : opts.role === 'vip' ? 220 : 80);
    const npc: WorldNPC = {
      id: `npc-${Math.random().toString(36).slice(2, 9)}`,
      role: opts.role,
      rig,
      x: opts.x,
      y,
      z: opts.z,
      rotY: Math.random() * Math.PI * 2,
      vx: 0,
      vz: 0,
      health: maxHealth,
      maxHealth,
      weapon: opts.weapon,
      state: opts.role === 'civilian' ? 'wander' : 'combat',
      shootCooldown: 0.6 + Math.random() * 0.8,
      aiTimer: Math.random() * 4,
      deadTimer: 0,
      missionTag: opts.missionTag,
    };
    this.npcs.push(npc);
    return npc;
  }

  private populatePedestrians(count: number) {
    for (let i = 0; i < count; i++) {
      const isBeach = i % 3 === 0;
      let x = 0;
      let z = 0;
      if (isBeach) {
        x = 134 + Math.random() * 46;
        z = -250 + Math.random() * 500;
      } else {
        const rx = ROAD_X[i % ROAD_X.length];
        const side = i % 2 === 0 ? 1 : -1;
        x = rx + side * 11.2;
        z = -260 + Math.random() * 520;
      }
      this.spawnNPC({
        role: 'civilian',
        archetype: isBeach ? 'civilian_beach' : 'civilian_city',
        x,
        z,
        weapon: 'unarmed',
      });
    }
  }

  private populateBots() {
    BOT_ROSTER.forEach((b, idx) => {
      const rig = createCharacterRig(b.character, { label: `${b.name} [AI]`, color: b.color });
      const weapon: WeaponId = idx % 2 === 0 ? 'smg' : 'rifle';
      rig.setWeaponVisual(weapon);

      const rx = ROAD_X[idx % ROAD_X.length];
      const x = rx + 11;
      const z = -160 + idx * 65;
      const y = this.world.getGroundHeight(x, z);
      rig.root.position.set(x, y, z);
      this.scene.add(rig.root);

      let vehicleId: string | null = null;
      // Half the bots cruise in custom exotics along the avenues!
      if (idx % 2 === 0) {
        const veh = this.spawnVehicle({
          kind: idx === 0 ? 'supercar' : 'sports',
          color: b.color,
          x: rx + 4.3,
          y: 0.14,
          z,
          rotY: 0,
          driverType: 'bot',
          driverRefId: b.id,
          roadAxis: 'z',
          roadCoord: rx,
          roadDir: 1,
        });
        vehicleId = veh.id;
        rig.root.visible = false;
      }

      this.bots.push({
        id: b.id,
        name: b.name,
        character: b.character,
        color: b.color,
        rig,
        x,
        y,
        z,
        rotY: 0,
        health: 120,
        weapon,
        vehicleId,
        hostileToPlayer: false,
        shootCooldown: 0.5,
        respawnTimer: 0,
        aiTimer: 2 + idx,
        targetX: 110,
        targetZ: 0,
      });
    });
  }

  // ===========================================================================
  // MISSIONS & HEISTS SYSTEM
  // ===========================================================================
  public startMission(id: MissionId) {
    const def = MISSIONS.find((m) => m.id === id);
    if (!def) return;

    // Clean up any leftover mission NPCs
    this.cleanupMissionEntities();

    if (id === 'vault_heist') {
      this.activeMission = {
        id,
        title: def.title,
        stageIndex: 0,
        stageInstruction: 'Storm the Leonida Reserve Vault entrance & eliminate security!',
        targetPos: { x: -170, z: -62 },
        reward: def.reward,
      };
      for (let i = 0; i < 4; i++) {
        this.spawnNPC({
          role: 'swat',
          archetype: 'swat',
          x: -168 + (i % 2) * 7,
          z: -56 - Math.floor(i / 2) * 8,
          weapon: 'rifle',
          missionTag: 'heist_guard',
        });
      }
      this.setMissionBeacon(-170, 0.2, -62, '#f43f5e');
    } else if (id === 'street_race') {
      this.raceCheckpoints = [
        { x: 120, z: 80 },
        { x: 120, z: -120 },
        { x: 120, z: -240 },
        { x: 0, z: -240 },
        { x: 0, z: 0 },
        { x: 120, z: 120 },
      ];
      this.activeMission = {
        id,
        title: def.title,
        stageIndex: 0,
        stageInstruction: 'Race through Checkpoint 1 / 6 along Ocean Drive!',
        targetPos: this.raceCheckpoints[0],
        progressText: '1 / 6',
        timerSeconds: 95,
        reward: def.reward,
      };
      this.setMissionBeacon(this.raceCheckpoints[0].x, 0.2, this.raceCheckpoints[0].z, '#06b6d4');
    } else if (id === 'yacht_raid') {
      this.activeMission = {
        id,
        title: def.title,
        stageIndex: 0,
        stageInstruction:
          'Board El Rubio’s offshore Mega-Yacht (Boat at Marina Pier or Helicopter) & clear Cartel guards!',
        targetPos: { x: 344, y: 1.8, z: -65 },
        reward: def.reward,
      };
      const guardCoords = [
        [338, -62],
        [350, -62],
        [344, -70],
        [339, -76],
        [350, -76],
      ];
      for (const [gx, gz] of guardCoords) {
        this.spawnNPC({
          role: 'cartel',
          archetype: 'cartel',
          x: gx,
          z: gz,
          weapon: 'smg',
          missionTag: 'yacht_guard',
        });
      }
      this.setMissionBeacon(344, 1.8, -65, '#f59e0b');
    } else if (id === 'bounty_hunt') {
      this.activeMission = {
        id,
        title: def.title,
        stageIndex: 0,
        stageInstruction: 'Eliminate the Syndicate Boss & his armed detail near North Causeway!',
        targetPos: { x: -118, z: -215 },
        reward: def.reward,
      };
      this.spawnNPC({
        role: 'vip',
        archetype: 'cartel',
        x: -118,
        z: -215,
        weapon: 'rifle',
        health: 240,
        missionTag: 'bounty_vip',
        label: 'SYNDICATE BOSS',
      });
      for (const dx of [-6, 6]) {
        this.spawnNPC({
          role: 'cartel',
          archetype: 'cartel',
          x: -118 + dx,
          z: -210,
          weapon: 'smg',
          missionTag: 'bounty_guard',
        });
      }
      this.setMissionBeacon(-118, 0.2, -215, '#a855f7');
    }

    this.pushFeed(`CONTRACT STARTED: ${def.title}`, def.color);
  }

  private setMissionBeacon(x: number, y: number, z: number, color: string) {
    if (this.missionObjectiveMesh) {
      this.scene.remove(this.missionObjectiveMesh);
      this.missionObjectiveMesh.geometry.dispose();
      (this.missionObjectiveMesh.material as THREE.Material).dispose();
      this.missionObjectiveMesh = null;
    }
    const geo = new THREE.CylinderGeometry(3.8, 3.8, 22, 24, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.missionObjectiveMesh = new THREE.Mesh(geo, mat);
    this.missionObjectiveMesh.position.set(x, y + 11, z);
    this.scene.add(this.missionObjectiveMesh);
  }

  private cleanupMissionEntities() {
    if (this.missionObjectiveMesh) {
      this.scene.remove(this.missionObjectiveMesh);
      this.missionObjectiveMesh = null;
    }
    for (let i = this.npcs.length - 1; i >= 0; i--) {
      if (this.npcs[i].missionTag) {
        this.scene.remove(this.npcs[i].rig.root);
        this.npcs.splice(i, 1);
      }
    }
  }

  private updateMission(dt: number) {
    const m = this.activeMission;
    if (!m) return;

    if (this.missionObjectiveMesh) {
      this.missionObjectiveMesh.rotation.y += dt * 1.6;
    }

    const ax = this.currentVehicle ? this.currentVehicle.x : this.px;
    const az = this.currentVehicle ? this.currentVehicle.z : this.pz;

    if (m.id === 'vault_heist') {
      if (m.stageIndex === 0) {
        const guardsAlive = this.npcs.filter(
          (n) => n.missionTag === 'heist_guard' && n.state !== 'dead'
        ).length;
        m.progressText = `${4 - guardsAlive}/4 Guards`;
        if (guardsAlive === 0 && Math.hypot(ax - -170, az - -62) < 9) {
          m.stageIndex = 1;
          m.stageInstruction = 'GOLD SECURED! Lose or outrun VCPD to Starfish Marina Pier!';
          m.targetPos = { x: 192, z: 78 };
          m.progressText = '$35,000 BAG';
          this.addWanted(3);
          this.setMissionBeacon(192, 0.8, 78, '#22c55e');
          this.pushFeed('VAULT BREACHED! Deliver the gold to Starfish Marina Pier!', '#facc15');
        }
      } else if (m.stageIndex === 1) {
        if (Math.hypot(ax - 192, az - 78) < 10) {
          this.completeMission();
        }
      }
    } else if (m.id === 'street_race') {
      if (m.timerSeconds !== undefined) {
        m.timerSeconds -= dt;
        if (m.timerSeconds <= 0) {
          this.pushFeed('MISSION FAILED: Out of time!', '#ef4444');
          this.cleanupMissionEntities();
          this.activeMission = null;
          return;
        }
      }
      const cp = this.raceCheckpoints[m.stageIndex];
      if (cp && Math.hypot(ax - cp.x, az - cp.z) < 12) {
        this.audio.playCashChime();
        m.stageIndex++;
        if (m.stageIndex >= this.raceCheckpoints.length) {
          this.completeMission();
        } else {
          const nextCp = this.raceCheckpoints[m.stageIndex];
          m.targetPos = nextCp;
          m.progressText = `${m.stageIndex + 1} / ${this.raceCheckpoints.length}`;
          m.stageInstruction = `Checkpoint ${m.stageIndex + 1} / ${this.raceCheckpoints.length}! Keep flooring it!`;
          this.setMissionBeacon(nextCp.x, 0.2, nextCp.z, '#06b6d4');
        }
      }
    } else if (m.id === 'yacht_raid') {
      if (m.stageIndex === 0) {
        const guardsAlive = this.npcs.filter(
          (n) => n.missionTag === 'yacht_guard' && n.state !== 'dead'
        ).length;
        m.progressText = `${5 - guardsAlive}/5 Sicarios`;
        if (guardsAlive === 0 && Math.hypot(ax - 344, az - -65) < 14) {
          m.stageIndex = 1;
          m.stageInstruction = 'BRIEFCASE ACQUIRED! Return to Ocean Drive Drop-off!';
          m.targetPos = { x: 136, z: -55 };
          m.progressText = 'EXTRACTING';
          this.addWanted(2);
          this.setMissionBeacon(136, 0.2, -55, '#22c55e');
        }
      } else if (m.stageIndex === 1) {
        if (Math.hypot(ax - 136, az - -55) < 10) {
          this.completeMission();
        }
      }
    } else if (m.id === 'bounty_hunt') {
      const vipAlive = this.npcs.some(
        (n) => n.missionTag === 'bounty_vip' && n.state !== 'dead'
      );
      if (m.stageIndex === 0 && !vipAlive) {
        this.completeMission();
      }
    }
  }

  private completeMission() {
    if (!this.activeMission) return;
    const reward = this.activeMission.reward;
    const title = this.activeMission.title;
    this.cash += reward;
    this.clearWanted();
    this.audio.playMissionFanfare();
    this.missionBanner = {
      title: 'MISSION PASSED',
      subtitle: `${title} — RESPECT +`,
      reward,
    };
    this.missionBannerTimer = 5.0;
    this.pushFeed(`COMPLETED ${title} (+$${reward.toLocaleString()})`, '#22c55e');
    this.cleanupMissionEntities();
    this.activeMission = null;
  }

  // ===========================================================================
  // WANTED SYSTEM & POLICE PURSUIT
  // ===========================================================================
  private addWanted(starsDelta: number, minStars = 1) {
    const prev = this.wanted;
    this.wanted = Math.min(5, Math.max(this.wanted, minStars, prev + starsDelta));
    this.wantedCrimeTimer = 0;
    this.wantedSearching = false;
  }

  public clearWanted() {
    this.wanted = 0;
    this.wantedCrimeTimer = 0;
    this.wantedSearching = false;
    if (this.policeHeliGroup) {
      this.scene.remove(this.policeHeliGroup);
      this.policeHeliGroup = null;
      this.policeHeliRotor = null;
    }
    // Calm remaining police NPCs by despawning distant ones
    for (let i = this.npcs.length - 1; i >= 0; i--) {
      if (this.npcs[i].role === 'police' || (this.npcs[i].role === 'swat' && !this.npcs[i].missionTag)) {
        this.scene.remove(this.npcs[i].rig.root);
        this.npcs.splice(i, 1);
      }
    }
  }

  private updateWantedSystem(dt: number) {
    if (this.wanted <= 0) return;

    const tx = this.currentVehicle ? this.currentVehicle.x : this.px;
    const tz = this.currentVehicle ? this.currentVehicle.z : this.pz;

    // Check if any police unit has line-of-sight (< 68m)
    let seenByPolice = false;
    for (const n of this.npcs) {
      if ((n.role === 'police' || n.role === 'swat') && n.state !== 'dead') {
        if (Math.hypot(n.x - tx, n.z - tz) < 65) {
          seenByPolice = true;
          break;
        }
      }
    }
    for (const v of this.vehicles) {
      if (v.driverType === 'police' && v.health > 0) {
        if (Math.hypot(v.x - tx, v.z - tz) < 75) {
          seenByPolice = true;
          break;
        }
      }
    }

    if (seenByPolice) {
      this.wantedCrimeTimer = 0;
      this.wantedSearching = false;
    } else {
      this.wantedCrimeTimer += dt;
      if (this.wantedCrimeTimer > 4) {
        this.wantedSearching = true;
      }
      if (this.wantedCrimeTimer > 18) {
        this.clearWanted();
        this.pushFeed('Evaded VCPD pursuit!', '#38bdf8');
        return;
      }
    }

    // Spawn Tactical Reinforcements up to cap based on Wanted Level
    this.policeSpawnTimer -= dt;
    if (this.policeSpawnTimer <= 0) {
      this.policeSpawnTimer = Math.max(3.2, 8.5 - this.wanted * 1.1);
      const activeOfficers = this.npcs.filter(
        (n) => (n.role === 'police' || n.role === 'swat') && n.state !== 'dead' && !n.missionTag
      ).length;
      const activeCruisers = this.vehicles.filter(
        (v) => v.driverType === 'police' && v.health > 0
      ).length;

      const maxOfficers = this.wanted * 2 + 1;
      const maxCruisers = this.wanted >= 2 ? Math.min(4, this.wanted) : 0;

      if (activeOfficers < maxOfficers && tx < WATER_START_X) {
        const angle = Math.random() * Math.PI * 2;
        const dist = 36 + Math.random() * 20;
        const sx = Math.max(-310, Math.min(138, tx + Math.cos(angle) * dist));
        const sz = Math.max(-300, Math.min(300, tz + Math.sin(angle) * dist));
        if (!this.isInsideBuilding(sx, sz, 0.8)) {
          const isSwat = this.wanted >= 4;
          this.spawnNPC({
            role: isSwat ? 'swat' : 'police',
            archetype: isSwat ? 'swat' : 'police',
            x: sx,
            z: sz,
            weapon: isSwat ? 'rifle' : this.wanted >= 3 ? 'smg' : 'pistol',
          });
        }
      }

      if (activeCruisers < maxCruisers && tx < WATER_START_X) {
        const rx = ROAD_X.reduce((best, r) =>
          Math.abs(r - tx) < Math.abs(best - tx) ? r : best
        );
        const sz = tz + (Math.random() > 0.5 ? 65 : -65);
        this.spawnVehicle({
          kind: 'police',
          color: '#0f172a',
          x: rx,
          y: 0.14,
          z: Math.max(-280, Math.min(280, sz)),
          rotY: sz > tz ? Math.PI : 0,
          driverType: 'police',
        });
      }
    }

    // 3+ Stars: VCPD Police Maverick Helicopter overhead with Searchlight!
    if (this.wanted >= 3) {
      if (!this.policeHeliGroup) {
        const vis = createVehicleVisual('helicopter', '#0f172a');
        this.policeHeliGroup = vis.root;
        this.policeHeliRotor = vis.mainRotor || null;
        // Downward Spotlight Cone
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(9, 36, 16, 1, true),
          new THREE.MeshBasicMaterial({
            color: '#fef9c3',
            transparent: true,
            opacity: 0.16,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        cone.position.set(0, -18, 0);
        this.policeHeliGroup.add(cone);
        this.policeHeliPos.set(tx + 40, 36, tz + 40);
        this.scene.add(this.policeHeliGroup);
        this.pushFeed('VCPD Air Support Maverick inbound!', '#ef4444');
      }

      const orbitX = tx + Math.cos(this.elapsed * 0.55) * 26;
      const orbitZ = tz + Math.sin(this.elapsed * 0.55) * 26;
      this.policeHeliPos.x += (orbitX - this.policeHeliPos.x) * dt * 1.4;
      this.policeHeliPos.z += (orbitZ - this.policeHeliPos.z) * dt * 1.4;
      this.policeHeliPos.y = 34 + Math.sin(this.elapsed * 1.8) * 1.5;

      this.policeHeliGroup.position.copy(this.policeHeliPos);
      this.policeHeliGroup.lookAt(tx, this.policeHeliPos.y - 3, tz);
      if (this.policeHeliRotor) {
        this.policeHeliRotor.rotation.y += dt * 26;
      }

      this.policeHeliShootTimer -= dt;
      if (this.policeHeliShootTimer <= 0 && !this.isWasted) {
        this.policeHeliShootTimer = 1.9;
        const targetVec = new THREE.Vector3(
          tx + (Math.random() - 0.5) * 3.5,
          1.2,
          tz + (Math.random() - 0.5) * 3.5
        );
        this.vfx.spawnTracer(this.policeHeliPos.clone(), targetVec, '#fde047');
        this.audio.playShot('rifle', 0.35);
        if (Math.random() < 0.35) {
          this.damagePlayer(7);
        }
      }
    }
  }

  // ===========================================================================
  // COMBAT, SHOOTING, EXPLOSIONS & HEALTH
  // ===========================================================================
  private tryFireWeapon() {
    if (this.fireCooldown > 0 || this.isWasted) return;
    if (this.currentVehicle && this.currentVehicle.kind === 'helicopter') return;

    const weapon = this.currentVehicle ? 'smg' : this.currentWeapon;
    const spec = WEAPONS[weapon];

    if (spec.ammoCost > 0 && (this.ammo[weapon] || 0) <= 0) {
      this.fireCooldown = 0.35;
      this.pushFeed(`Out of ${spec.shortName} ammo! Visit Ammu-Nation or Phone.`, '#f97316');
      return;
    }

    this.ammo[weapon] = Math.max(0, (this.ammo[weapon] || 0) - spec.ammoCost);
    this.fireCooldown = 1 / spec.fireRate;
    this.recoil = 1.0;
    this.muzzleTimer = 0.055;
    this.audio.playShot(weapon, 1.0);

    if (weapon === 'unarmed') {
      this.punchPhase = 0.01;
      this.performMeleeHit();
      return;
    }

    // Origin from player shoulder / vehicle window, aimed where camera looks!
    const origin = this.currentVehicle
      ? new THREE.Vector3(this.currentVehicle.x, this.currentVehicle.y + 1.35, this.currentVehicle.z)
      : new THREE.Vector3(this.px, this.py + 1.42, this.pz);

    const aimDir = new THREE.Vector3();
    this.camera.getWorldDirection(aimDir);
    // Converge toward camera aim point 60m ahead
    const camTarget = this.camera.position.clone().add(aimDir.multiplyScalar(65));
    const baseDir = camTarget.sub(origin).normalize();

    // Alert nearby civilians
    this.triggerPanicNear(origin.x, origin.z, 48);

    if (spec.explosive) {
      this.vfx.spawnRocket(origin, baseDir, this.network.localId);
      this.network.broadcastShot({
        shooterId: this.network.localId,
        shooterName: this.playerName,
        origin: [origin.x, origin.y, origin.z],
        dir: [baseDir.x, baseDir.y, baseDir.z],
        weapon,
      });
      return;
    }

    for (let p = 0; p < spec.pellets; p++) {
      const dir = baseDir
        .clone()
        .add(
          new THREE.Vector3(
            (Math.random() - 0.5) * spec.spread,
            (Math.random() - 0.5) * spec.spread,
            (Math.random() - 0.5) * spec.spread
          )
        )
        .normalize();

      this.resolveBallisticRay(origin, dir, spec.range, spec.damage, weapon, true);
    }
  }

  private performMeleeHit() {
    const fx = Math.sin(this.pRotY);
    const fz = Math.cos(this.pRotY);
    for (const npc of this.npcs) {
      if (npc.state === 'dead') continue;
      const dx = npc.x - this.px;
      const dz = npc.z - this.pz;
      const dist = Math.hypot(dx, dz);
      if (dist < 2.6 && (dx * fx + dz * fz) / (dist + 0.001) > 0.2) {
        this.damageNPC(npc, 38, true);
        this.vfx.spawnImpactSparks(new THREE.Vector3(npc.x, npc.y + 1.2, npc.z), '#ef4444', 4);
        break;
      }
    }
  }

  private resolveBallisticRay(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxRange: number,
    damage: number,
    weapon: WeaponId,
    isLocalPlayer: boolean
  ) {
    let bestDist = maxRange;
    let hitType: 'none' | 'building' | 'npc' | 'vehicle' | 'bot' | 'remote' = 'none';
    let hitNpc: WorldNPC | null = null;
    let hitVeh: WorldVehicle | null = null;
    let hitBot: BotAgent | null = null;
    let hitRemoteId: string | null = null;

    // 1. Building Raycast (sampled AABB intersection)
    for (const b of this.world.colliders) {
      const t = this.intersectRayAABB(origin, dir, b);
      if (t !== null && t < bestDist) {
        bestDist = t;
        hitType = 'building';
      }
    }

    // 2. NPCs
    for (const npc of this.npcs) {
      if (npc.state === 'dead') continue;
      const center = new THREE.Vector3(npc.x, npc.y + 1.0, npc.z);
      const t = this.intersectRaySphere(origin, dir, center, 0.72);
      if (t !== null && t < bestDist) {
        bestDist = t;
        hitType = 'npc';
        hitNpc = npc;
      }
    }

    // 3. Vehicles
    for (const v of this.vehicles) {
      if (v === this.currentVehicle || v.health <= 0) continue;
      const center = new THREE.Vector3(v.x, v.y + 0.95, v.z);
      const t = this.intersectRaySphere(origin, dir, center, 2.25);
      if (t !== null && t < bestDist) {
        bestDist = t;
        hitType = 'vehicle';
        hitVeh = v;
      }
    }

    // 4. AI Rival Bots
    if (this.botsEnabled) {
      for (const b of this.bots) {
        if (b.respawnTimer > 0 || b.vehicleId) continue;
        const center = new THREE.Vector3(b.x, b.y + 1.0, b.z);
        const t = this.intersectRaySphere(origin, dir, center, 0.78);
        if (t !== null && t < bestDist) {
          bestDist = t;
          hitType = 'bot';
          hitBot = b;
        }
      }
    }

    // 5. Remote Multiplayer Human Peers
    if (isLocalPlayer) {
      for (const [pid, peer] of this.remotePeers.entries()) {
        const center = new THREE.Vector3(peer.packet.x, peer.packet.y + 1.0, peer.packet.z);
        const t = this.intersectRaySphere(origin, dir, center, 0.95);
        if (t !== null && t < bestDist) {
          bestDist = t;
          hitType = 'remote';
          hitRemoteId = pid;
        }
      }
    }

    const endPos = origin.clone().add(dir.clone().multiplyScalar(bestDist));
    this.vfx.spawnTracer(origin, endPos, isLocalPlayer ? '#fef08a' : '#fb7185');

    if (hitType === 'building') {
      this.vfx.spawnImpactSparks(endPos, '#fde047', 3);
    } else if (hitType === 'npc' && hitNpc) {
      this.vfx.spawnImpactSparks(endPos, '#ef4444', 5);
      this.damageNPC(hitNpc, damage, isLocalPlayer);
    } else if (hitType === 'vehicle' && hitVeh) {
      this.vfx.spawnImpactSparks(endPos, '#fb923c', 5);
      this.damageVehicle(hitVeh, damage, isLocalPlayer);
    } else if (hitType === 'bot' && hitBot) {
      this.vfx.spawnImpactSparks(endPos, '#ef4444', 5);
      this.damageBot(hitBot, damage, isLocalPlayer);
    }

    if (isLocalPlayer) {
      this.network.broadcastShot({
        shooterId: this.network.localId,
        shooterName: this.playerName,
        origin: [origin.x, origin.y, origin.z],
        dir: [dir.x, dir.y, dir.z],
        weapon,
        hitPlayerId: hitRemoteId || undefined,
        damage: hitRemoteId ? damage : undefined,
      });
    }
  }

  private damageNPC(npc: WorldNPC, dmg: number, byPlayer: boolean) {
    if (npc.state === 'dead') return;
    npc.health -= dmg;
    if (byPlayer && (npc.role === 'civilian' || npc.role === 'police' || npc.role === 'swat')) {
      this.addWanted(npc.role === 'civilian' ? 1 : 2);
    }
    if (npc.health <= 0) {
      npc.state = 'dead';
      npc.deadTimer = 14;
      npc.rig.animate({
        dt: 0.016,
        time: this.elapsed,
        speed: 0,
        isAiming: false,
        isSwimming: false,
        recoil: 0,
        punchPhase: 0,
        dead: true,
      });
      const dropAmt = npc.role === 'vip' ? 2500 : 60 + Math.floor(Math.random() * 140);
      this.vfx.spawnCashDrop(npc.x, npc.z, npc.y, dropAmt);
    } else if (npc.role !== 'civilian') {
      npc.state = 'combat';
    } else {
      npc.state = 'flee';
    }
  }

  private damageBot(bot: BotAgent, dmg: number, byPlayer: boolean) {
    bot.health -= dmg;
    if (byPlayer) bot.hostileToPlayer = true;
    if (bot.health <= 0) {
      bot.respawnTimer = 10;
      bot.rig.root.visible = false;
      this.vfx.spawnCashDrop(bot.x, bot.z, bot.y, 500);
      if (byPlayer) {
        this.pushFeed(`You eliminated rival ${bot.name} (+$500 Bounty Drop)`, '#ff2a85');
      }
    }
  }

  private damageVehicle(v: WorldVehicle, dmg: number, byPlayer: boolean) {
    if (v.health <= 0) return;
    v.health -= dmg;
    if (v.driverType === 'traffic') {
      v.panicTimer = 12;
    }
    if (v.health < v.maxHealth * 0.4) {
      v.visual.damageSmoke.visible = true;
    }
    if (v.health <= 0) {
      this.detonateExplosion(new THREE.Vector3(v.x, v.y + 0.8, v.z), byPlayer);
      v.visual.paintMat.color.set('#18181b');
      v.visual.paintMat.roughness = 0.95;
      v.speed = 0;
      if (this.currentVehicle === v) {
        this.exitVehicle();
        this.damagePlayer(65);
      }
      if (v.driverType === 'bot' && v.driverRefId) {
        const bot = this.bots.find((b) => b.id === v.driverRefId);
        if (bot) {
          bot.vehicleId = null;
          this.damageBot(bot, 200, byPlayer);
        }
      }
      v.driverType = 'none';
    }
  }

  private detonateExplosion(pos: THREE.Vector3, byPlayer: boolean) {
    this.vfx.spawnExplosion(pos);
    this.audio.playExplosion(1.0);
    this.camShake = Math.min(1.2, this.camShake + 0.75);
    this.triggerPanicNear(pos.x, pos.z, 75);

    if (byPlayer) {
      this.addWanted(2, 2);
    }

    // Blast radius damage to NPCs, Vehicles, Bots, Player
    const blastRadius = 11.5;
    for (const npc of this.npcs) {
      if (npc.state === 'dead') continue;
      const d = Math.hypot(npc.x - pos.x, npc.z - pos.z);
      if (d < blastRadius) {
        this.damageNPC(npc, (1 - d / blastRadius) * 220, byPlayer);
      }
    }

    for (const v of this.vehicles) {
      if (v.health <= 0) continue;
      const d = Math.hypot(v.x - pos.x, v.z - pos.z);
      if (d < blastRadius && d > 0.4) {
        this.damageVehicle(v, (1 - d / blastRadius) * 260, byPlayer);
      }
    }

    const pDist = Math.hypot(
      (this.currentVehicle ? this.currentVehicle.x : this.px) - pos.x,
      (this.currentVehicle ? this.currentVehicle.z : this.pz) - pos.z
    );
    if (pDist < blastRadius) {
      this.damagePlayer((1 - pDist / blastRadius) * 85);
    }
  }

  private damagePlayer(amount: number) {
    if (this.isWasted || this.menuMode) return;
    let rem = amount;
    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, rem * 0.75);
      this.armor -= absorbed;
      rem -= absorbed;
    }
    this.health -= rem;
    this.camShake = Math.min(0.6, this.camShake + 0.22);

    if (this.health <= 0) {
      this.health = 0;
      this.isWasted = true;
      this.wastedTimer = 4.2;
      if (this.currentVehicle) {
        this.exitVehicle();
      }
      this.pushFeed('WASTED — Leonida Medical Response dispatched', '#ef4444');
    }
  }

  private respawnPlayer() {
    this.isWasted = false;
    this.health = this.maxHealth;
    this.armor = 50;
    this.clearWanted();
    // Hospital respawn near Ocean Drive Plaza
    this.px = 108;
    this.pz = 14;
    this.py = this.world.getGroundHeight(this.px, this.pz);
    this.playerRig.root.rotation.x = 0;
    this.cash = Math.max(0, this.cash - 250);
  }

  private triggerPanicNear(x: number, z: number, radius: number) {
    for (const npc of this.npcs) {
      if (npc.role === 'civilian' && npc.state === 'wander') {
        if (Math.hypot(npc.x - x, npc.z - z) < radius) {
          npc.state = 'flee';
          npc.aiTimer = 9;
        }
      }
    }
    for (const v of this.vehicles) {
      if (v.driverType === 'traffic' && Math.hypot(v.x - x, v.z - z) < radius) {
        v.panicTimer = 10;
      }
    }
  }

  // ===========================================================================
  // ENTER / CARJACK / EXIT VEHICLE
  // ===========================================================================
  public toggleEnterExitVehicle() {
    if (this.isWasted || this.skySwitch?.active) return;

    if (this.currentVehicle) {
      this.exitVehicle();
      return;
    }

    // Find closest alive vehicle within 5.5m
    let best: WorldVehicle | null = null;
    let bestD = 5.8;
    for (const v of this.vehicles) {
      if (v.health <= 0) continue;
      const d = Math.hypot(v.x - this.px, v.z - this.pz);
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }

    if (!best) return;

    // Carjacking occupied traffic / police / bot car!
    if (best.driverType === 'traffic') {
      this.spawnNPC({
        role: 'civilian',
        archetype: 'civilian_city',
        x: best.x - Math.cos(best.rotY) * 2.2,
        z: best.z + Math.sin(best.rotY) * 2.2,
        weapon: 'unarmed',
      }).state = 'flee';
      this.triggerPanicNear(best.x, best.z, 28);
      if (Math.random() < 0.45) {
        this.addWanted(1);
      }
      this.pushFeed(`Carjacked ${VEHICLES[best.kind].brand} ${VEHICLES[best.kind].name}`, '#f59e0b');
    } else if (best.driverType === 'police') {
      this.addWanted(2, 2);
      this.pushFeed('Commandeered VCPD Interceptor!', '#ef4444');
    } else if (best.driverType === 'bot' && best.driverRefId) {
      const bot = this.bots.find((b) => b.id === best.driverRefId);
      if (bot) {
        bot.vehicleId = null;
        bot.x = best.x - 2.3;
        bot.z = best.z;
        bot.rig.root.visible = this.botsEnabled;
        bot.hostileToPlayer = true;
      }
    }

    best.driverType = 'player';
    this.currentVehicle = best;
    this.playerRig.root.visible = false;
    this.camYaw = best.rotY + Math.PI;
  }

  private exitVehicle() {
    const v = this.currentVehicle;
    if (!v) return;
    v.driverType = 'none';
    this.px = v.x - Math.cos(v.rotY) * 2.6;
    this.pz = v.z + Math.sin(v.rotY) * 2.6;
    this.py = Math.max(this.world.getGroundHeight(this.px, this.pz), v.y);
    this.pvy = 0;
    this.currentVehicle = null;
    this.playerRig.root.visible = true;
    this.playerRig.root.position.set(this.px, this.py, this.pz);
  }

  // ===========================================================================
  // PHYSICS & AI SIMULATION STEP
  // ===========================================================================
  private updatePlayerAndVehicle(dt: number) {
    if (this.isWasted) {
      this.wastedTimer -= dt;
      if (this.wastedTimer <= 0) {
        this.respawnPlayer();
      }
      return;
    }

    // Sky-cam character switch animation
    if (this.skySwitch?.active) {
      this.skySwitch.t += dt * 0.65;
      if (this.skySwitch.t >= 0.5 && !this.skySwitch.swapped) {
        this.skySwitch.swapped = true;
        this.px = this.skySwitch.to.x;
        this.py = this.skySwitch.to.y;
        this.pz = this.skySwitch.to.z;
        this.setCharacterImmediate(this.skySwitch.nextChar);
      }
      if (this.skySwitch.t >= 1) {
        this.skySwitch = null;
      }
      return;
    }

    // Weapon cooldown & muzzle flash
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.recoil > 0) this.recoil = Math.max(0, this.recoil - dt * 6);
    if (this.punchPhase > 0) {
      this.punchPhase += dt * 3.2;
      if (this.punchPhase >= 1) this.punchPhase = 0;
    }
    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      this.playerRig.muzzleFlash.visible = this.muzzleTimer > 0;
    }

    // Automatic fire while holding LMB
    if (this.mouseDownLeft && !this.uiOverlayOpen && !this.menuMode) {
      const w = this.currentVehicle ? 'smg' : this.currentWeapon;
      if (WEAPONS[w].automatic || this.fireCooldown <= -0.02) {
        this.tryFireWeapon();
      }
    }

    // Keyboard camera turn fallback (Q/E or Left/Right Arrows when on foot)
    if (!this.uiOverlayOpen) {
      if (this.keys.has('ArrowLeft')) this.camYaw += dt * 2.1;
      if (this.keys.has('ArrowRight')) this.camYaw -= dt * 2.1;
    }

    // Pick up nearby cash drops
    const checkX = this.currentVehicle ? this.currentVehicle.x : this.px;
    const checkZ = this.currentVehicle ? this.currentVehicle.z : this.pz;
    for (let i = this.vfx.cashPickups.length - 1; i >= 0; i--) {
      const c = this.vfx.cashPickups[i];
      if (Math.hypot(c.x - checkX, c.z - checkZ) < 2.8) {
        this.cash += c.amount;
        this.audio.playCashChime();
        this.scene.remove(c.mesh);
        this.vfx.cashPickups.splice(i, 1);
      }
    }

    // Ammu-Nation walk-up refill prompt check (-58, -62 front door at x = -40, z = -62)
    if (this.customsCooldown > 0) this.customsCooldown -= dt;

    if (this.currentVehicle) {
      this.drivePlayerVehicle(dt);
    } else {
      this.movePlayerOnFoot(dt);
    }
  }

  private movePlayerOnFoot(dt: number) {
    let moveForward = 0;
    let moveRight = 0;
    if (!this.uiOverlayOpen && !this.menuMode) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveForward += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveForward -= 1;
      if (this.keys.has('KeyD')) moveRight += 1;
      if (this.keys.has('KeyA')) moveRight -= 1;
    }

    const isSwimming = this.px > WATER_START_X + 2 && this.world.getGroundHeight(this.px, this.pz) < -0.5;
    const sprinting = this.keys.has('ShiftLeft') && this.stamina > 5 && !isSwimming;
    if (sprinting && (moveForward !== 0 || moveRight !== 0)) {
      this.stamina = Math.max(0, this.stamina - dt * 14);
    } else {
      this.stamina = Math.min(100, this.stamina + dt * 18);
    }

    const topSpeed = isSwimming ? 5.2 : sprinting ? 9.6 : 5.4;

    // Camera forward direction projected onto XZ
    const fwdX = -Math.sin(this.camYaw);
    const fwdZ = -Math.cos(this.camYaw);
    const rightX = Math.cos(this.camYaw);
    const rightZ = -Math.sin(this.camYaw);

    let wishX = fwdX * moveForward + rightX * moveRight;
    let wishZ = fwdZ * moveForward + rightZ * moveRight;
    const len = Math.hypot(wishX, wishZ);
    if (len > 0.001) {
      wishX /= len;
      wishZ /= len;
      this.pvx = THREE.MathUtils.lerp(this.pvx, wishX * topSpeed, dt * 11);
      this.pvz = THREE.MathUtils.lerp(this.pvz, wishZ * topSpeed, dt * 11);
      if (!this.mouseDownRight) {
        const targetRot = Math.atan2(wishX, wishZ);
        this.pRotY = this.lerpAngle(this.pRotY, targetRot, dt * 12);
      }
    } else {
      this.pvx = THREE.MathUtils.lerp(this.pvx, 0, dt * 12);
      this.pvz = THREE.MathUtils.lerp(this.pvz, 0, dt * 12);
    }

    if (this.mouseDownRight || this.muzzleTimer > 0) {
      this.pRotY = this.lerpAngle(this.pRotY, Math.atan2(fwdX, fwdZ), dt * 20);
    }

    const nextX = this.px + this.pvx * dt;
    const nextZ = this.pz + this.pvz * dt;
    if (!this.isInsideBuilding(nextX, this.pz, 0.55)) {
      this.px = Math.max(-355, Math.min(520, nextX));
    } else {
      this.pvx = 0;
    }
    if (!this.isInsideBuilding(this.px, nextZ, 0.55)) {
      this.pz = Math.max(-345, Math.min(345, nextZ));
    } else {
      this.pvz = 0;
    }

    // Vertical Jump & Ground / Water Buoyancy
    const groundY = this.world.getGroundHeight(this.px, this.pz);
    if (isSwimming) {
      this.py = -0.95 + Math.sin(this.elapsed * 3) * 0.06;
      this.pvy = 0;
    } else {
      if (this.keys.has('Space') && !this.uiOverlayOpen && Math.abs(this.py - groundY) < 0.08) {
        this.pvy = 6.8;
      }
      this.pvy -= 18.5 * dt;
      this.py += this.pvy * dt;
      if (this.py <= groundY) {
        this.py = groundY;
        this.pvy = 0;
      }
    }

    const speed = Math.hypot(this.pvx, this.pvz);
    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.playerRig.root.rotation.y = this.pRotY;
    this.playerRig.animate({
      dt,
      time: this.elapsed,
      speed,
      isAiming: this.mouseDownRight || this.muzzleTimer > 0,
      isSwimming,
      recoil: this.recoil,
      punchPhase: this.punchPhase,
      dead: false,
    });
  }

  private drivePlayerVehicle(dt: number) {
    const v = this.currentVehicle!;
    const spec = VEHICLES[v.kind];

    const throttle =
      !this.uiOverlayOpen && (this.keys.has('KeyW') || this.keys.has('ArrowUp')) ? 1 : 0;
    const brake =
      !this.uiOverlayOpen && (this.keys.has('KeyS') || this.keys.has('ArrowDown')) ? 1 : 0;
    const steerLeft = !this.uiOverlayOpen && this.keys.has('KeyA') ? 1 : 0;
    const steerRight = !this.uiOverlayOpen && this.keys.has('KeyD') ? 1 : 0;
    const handbrake = !this.uiOverlayOpen && this.keys.has('Space');
    const boost = !this.uiOverlayOpen && this.keys.has('ShiftLeft');

    if (v.kind === 'helicopter') {
      // Vice Maverick 3D Flight Physics
      const climb = (!this.uiOverlayOpen && this.keys.has('Space') ? 1 : 0) -
        (!this.uiOverlayOpen && (this.keys.has('ControlLeft') || this.keys.has('KeyX') || this.keys.has('KeyQ')) ? 1 : 0);

      v.vy = THREE.MathUtils.lerp(v.vy, climb * 16, dt * 3.5);
      v.y = Math.max(this.world.getGroundHeight(v.x, v.z), Math.min(135, v.y + v.vy * dt));

      const airborne = v.y > this.world.getGroundHeight(v.x, v.z) + 0.6;
      if (airborne) {
        v.rotY += (steerLeft - steerRight) * 1.75 * dt;
        const targetFwd = (throttle - brake) * spec.maxSpeed * (boost ? 1.2 : 1.0);
        v.speed = THREE.MathUtils.lerp(v.speed, targetFwd, dt * 1.8);
      } else {
        v.speed = THREE.MathUtils.lerp(v.speed, 0, dt * 4);
      }

      const nx = v.x + Math.sin(v.rotY) * v.speed * dt;
      const nz = v.z + Math.cos(v.rotY) * v.speed * dt;
      if (!this.isInsideBuildingHeight(nx, v.y, nz, 2.8)) {
        v.x = Math.max(-360, Math.min(560, nx));
        v.z = Math.max(-350, Math.min(350, nz));
      } else {
        v.speed *= -0.35;
        this.damageVehicle(v, 18, false);
      }

      v.visual.root.position.set(v.x, v.y, v.z);
      v.visual.root.rotation.y = v.rotY;
      v.visual.bodyGroup.rotation.x = THREE.MathUtils.lerp(
        v.visual.bodyGroup.rotation.x,
        (throttle - brake) * 0.22,
        dt * 5
      );
      v.visual.bodyGroup.rotation.z = THREE.MathUtils.lerp(
        v.visual.bodyGroup.rotation.z,
        (steerRight - steerLeft) * 0.26,
        dt * 5
      );
      if (v.visual.mainRotor) v.visual.mainRotor.rotation.y += dt * 28;
      if (v.visual.tailRotor) v.visual.tailRotor.rotation.x += dt * 32;

      this.px = v.x;
      this.py = v.y;
      this.pz = v.z;
      this.camYaw = this.lerpAngle(this.camYaw, v.rotY + Math.PI, dt * 2.8);
      return;
    }

    // Land Car or Offshore Speedboat Physics
    const boostMult = boost ? 1.24 : 1.0;
    if (throttle > 0) {
      v.speed += spec.acceleration * boostMult * dt;
    } else if (brake > 0) {
      v.speed -= (v.speed > 0 ? spec.acceleration * 1.45 : spec.acceleration * 0.65) * dt;
    } else {
      v.speed *= Math.pow(0.28, dt);
    }

    if (handbrake && v.kind !== 'boat') {
      v.speed *= Math.pow(0.14, dt);
    }

    v.speed = THREE.MathUtils.clamp(v.speed, -18, spec.maxSpeed * boostMult);

    const steerInput = steerLeft - steerRight;
    const speedFactor = Math.min(1, Math.abs(v.speed) / 8);
    const driftMult = handbrake ? 1.55 : 1.0;
    const dirSign = v.speed >= -0.2 ? 1 : -1;
    v.rotY += steerInput * spec.handling * driftMult * speedFactor * dirSign * dt;

    // Drift Tire Smoke & Skidmarks
    const isDrifting =
      v.kind !== 'boat' &&
      Math.abs(v.speed) > 14 &&
      (handbrake || Math.abs(steerInput) > 0.65);
    if (isDrifting) {
      const rearX = v.x - Math.sin(v.rotY) * 1.7;
      const rearZ = v.z - Math.cos(v.rotY) * 1.7;
      this.vfx.spawnTireSmoke(rearX, v.y, rearZ);
      this.vfx.spawnSkidMark(rearX, rearZ, v.rotY);
    }

    const nx = v.x + Math.sin(v.rotY) * v.speed * dt;
    const nz = v.z + Math.cos(v.rotY) * v.speed * dt;

    if (v.kind === 'boat') {
      // Boats stay on Atlantic ocean water (x > WATER_START_X - 4)
      if (nx > WATER_START_X - 3 && !this.isInsideBuilding(nx, nz, 2.5)) {
        v.x = Math.min(620, nx);
        v.z = Math.max(-360, Math.min(360, nz));
      } else {
        v.speed *= -0.35;
      }
      v.y = -0.4 + Math.sin(this.elapsed * 3.2) * 0.08;
      v.visual.bodyGroup.rotation.x = -Math.min(0.22, Math.max(0, v.speed * 0.005));
      v.visual.bodyGroup.rotation.z = (steerRight - steerLeft) * 0.16;
    } else {
      // Land Car collision & stunt ramps & water hazard
      if (!this.isInsideBuilding(nx, nz, 1.55)) {
        v.x = Math.max(-355, Math.min(220, nx));
        v.z = Math.max(-345, Math.min(345, nz));
      } else {
        if (Math.abs(v.speed) > 16) {
          this.damageVehicle(v, Math.abs(v.speed) * 0.9, false);
          this.vfx.spawnImpactSparks(new THREE.Vector3(v.x, v.y + 0.7, v.z), '#fb923c', 6);
        }
        v.speed *= -0.35;
      }

      const prevGround = v.y;
      const groundH = this.world.getGroundHeight(v.x, v.z);
      // Launch upward if leaving a stunt ramp at speed!
      if (groundH > 0.6 && Math.abs(v.speed) > 20 && groundH > prevGround) {
        v.vy = Math.max(v.vy, (groundH - prevGround) / Math.max(0.008, dt) * 0.85);
      }
      v.vy -= 21 * dt;
      v.y += v.vy * dt;
      if (v.y <= groundH) {
        v.y = groundH;
        v.vy = 0;
      }

      // Spin wheels & body suspension roll
      for (const w of v.visual.wheels) {
        w.rotation.x += (v.speed * dt) / 0.4;
      }
      v.visual.bodyGroup.rotation.z = THREE.MathUtils.lerp(
        v.visual.bodyGroup.rotation.z,
        steerInput * (v.speed / 45) * 0.12,
        dt * 8
      );

      // Hit NPCs if speeding into them
      if (Math.abs(v.speed) > 10) {
        for (const npc of this.npcs) {
          if (npc.state === 'dead') continue;
          if (Math.hypot(npc.x - v.x, npc.z - v.z) < 2.2) {
            this.damageNPC(npc, Math.abs(v.speed) * 3.5, true);
          }
        }
      }

      // Check Vice Customs Pay 'n' Spray Garage Bays!
      if (this.customsCooldown <= 0) {
        for (const c of CUSTOMS_LOCATIONS) {
          if (Math.abs(v.x - c.x) < 5.5 && Math.abs(v.z - c.z) < 6.5) {
            this.customsCooldown = 8;
            v.health = v.maxHealth;
            v.visual.damageSmoke.visible = false;
            const freshColor =
              VEHICLE_COLORS[Math.floor(Math.random() * VEHICLE_COLORS.length)];
            if (v.kind !== 'police') {
              v.color = freshColor;
              v.visual.paintMat.color.set(freshColor);
            }
            this.clearWanted();
            this.audio.playCashChime();
            this.pushFeed(
              `${c.name}: Vehicle Repaired, Resprayed & Wanted Stars Cleared!`,
              '#00e5ff'
            );
          }
        }
      }
    }

    v.visual.root.position.set(v.x, v.y, v.z);
    v.visual.root.rotation.y = v.rotY;
    this.px = v.x;
    this.py = v.y;
    this.pz = v.z;

    if (Math.abs(v.speed) > 2 && !this.mouseDownRight) {
      this.camYaw = this.lerpAngle(this.camYaw, v.rotY + Math.PI, dt * 2.6);
    }
  }

  private updateTrafficAndPoliceVehicles(dt: number) {
    let loudestSiren = 0;
    const px = this.currentVehicle ? this.currentVehicle.x : this.px;
    const pz = this.currentVehicle ? this.currentVehicle.z : this.pz;

    for (const v of this.vehicles) {
      // Animate Police Lightbars
      if (v.sirenOn && v.visual.sirenRed && v.visual.sirenBlue && v.visual.sirenLight) {
        const flashRed = Math.sin(this.elapsed * 18) > 0;
        v.visual.sirenRed.emissiveIntensity = flashRed ? 3.5 : 0.2;
        v.visual.sirenBlue.emissiveIntensity = flashRed ? 0.2 : 3.5;
        v.visual.sirenLight.color.set(flashRed ? '#ef4444' : '#3b82f6');
        v.visual.sirenLight.intensity = 6;

        const dist = Math.hypot(v.x - px, v.z - pz);
        if (dist < 110) {
          loudestSiren = Math.max(loudestSiren, 1 - dist / 110);
        }
      } else if (v.visual.sirenLight) {
        v.visual.sirenLight.intensity = 0;
      }

      if (v === this.currentVehicle || v.health <= 0) continue;

      if (v.driverType === 'traffic' || v.driverType === 'bot') {
        if (v.driverType === 'bot' && !this.botsEnabled) {
          v.visual.root.visible = false;
          continue;
        }
        v.visual.root.visible = true;

        if (v.turnCooldown > 0) v.turnCooldown -= dt;
        if (v.panicTimer > 0) v.panicTimer -= dt;

        // Check obstacle ahead (player or another car)
        const fwdX = Math.sin(v.rotY);
        const fwdZ = Math.cos(v.rotY);
        let blocked = false;
        if (v.panicTimer <= 0) {
          const pdx = px - v.x;
          const pdz = pz - v.z;
          const pDist = Math.hypot(pdx, pdz);
          if (pDist < 12 && (pdx * fwdX + pdz * fwdZ) / (pDist + 0.01) > 0.78) {
            blocked = true;
          }
          for (const other of this.vehicles) {
            if (other === v || other.health <= 0) continue;
            const odx = other.x - v.x;
            const odz = other.z - v.z;
            const oDist = Math.hypot(odx, odz);
            if (oDist < 11 && (odx * fwdX + odz * fwdZ) / (oDist + 0.01) > 0.82) {
              blocked = true;
              break;
            }
          }
        }

        const cruiseSpeed =
          v.driverType === 'bot' ? 25 : v.panicTimer > 0 ? 29 : blocked ? 0 : 16;
        v.speed = THREE.MathUtils.lerp(v.speed, cruiseSpeed, dt * 3.5);
        v.x += fwdX * v.speed * dt;
        v.z += fwdZ * v.speed * dt;

        // Turn cleanly at road intersections or wrap at map boundaries
        if (v.turnCooldown <= 0) {
          if (v.roadAxis === 'z') {
            for (const rz of ROAD_Z) {
              if (Math.abs(v.z - rz) < 2.2 && Math.random() < 0.28) {
                const newDir: 1 | -1 = v.x > 60 ? -1 : Math.random() > 0.5 ? 1 : -1;
                v.roadAxis = 'x';
                v.roadCoord = rz;
                v.roadDir = newDir;
                v.z = rz + (newDir === 1 ? 4.3 : -4.3);
                v.rotY = newDir === 1 ? Math.PI / 2 : -Math.PI / 2;
                v.turnCooldown = 4.0;
                break;
              }
            }
            if (Math.abs(v.z) > 295) {
              v.roadDir = (v.roadDir === 1 ? -1 : 1) as 1 | -1;
              v.x = (v.roadCoord || 0) + (v.roadDir === 1 ? 4.3 : -4.3);
              v.rotY = v.roadDir === 1 ? 0 : Math.PI;
              v.turnCooldown = 3;
            }
          } else {
            for (const rx of ROAD_X) {
              if (Math.abs(v.x - rx) < 2.2 && (v.x > 112 || Math.random() < 0.32)) {
                const newDir: 1 | -1 = Math.random() > 0.5 ? 1 : -1;
                v.roadAxis = 'z';
                v.roadCoord = rx;
                v.roadDir = newDir;
                v.x = rx + (newDir === 1 ? 4.3 : -4.3);
                v.rotY = newDir === 1 ? 0 : Math.PI;
                v.turnCooldown = 4.0;
                break;
              }
            }
            if (v.x < -305 || v.x > 125) {
              v.roadDir = v.x > 125 ? -1 : 1;
              v.z = (v.roadCoord || 0) + (v.roadDir === 1 ? 4.3 : -4.3);
              v.rotY = v.roadDir === 1 ? Math.PI / 2 : -Math.PI / 2;
              v.turnCooldown = 3;
            }
          }
        }

        v.visual.root.position.set(v.x, v.y, v.z);
        v.visual.root.rotation.y = v.rotY;
        for (const w of v.visual.wheels) w.rotation.x += (v.speed * dt) / 0.4;

        if (v.driverType === 'bot' && v.driverRefId) {
          const bot = this.bots.find((b) => b.id === v.driverRefId);
          if (bot) {
            bot.x = v.x;
            bot.y = v.y;
            bot.z = v.z;
            bot.rotY = v.rotY;
          }
        }
      } else if (v.driverType === 'police') {
        // Police Cruiser Pursuit AI
        v.sirenOn = this.wanted > 0;
        const dx = px - v.x;
        const dz = pz - v.z;
        const dist = Math.hypot(dx, dz);
        const desiredYaw = Math.atan2(dx, dz);
        v.rotY = this.lerpAngle(v.rotY, desiredYaw, dt * 2.4);
        const targetSpd = dist > 9 ? 31 : 8;
        v.speed = THREE.MathUtils.lerp(v.speed, targetSpd, dt * 2.5);

        const nx = v.x + Math.sin(v.rotY) * v.speed * dt;
        const nz = v.z + Math.cos(v.rotY) * v.speed * dt;
        if (!this.isInsideBuilding(nx, nz, 1.6) && nx < WATER_START_X - 4) {
          v.x = nx;
          v.z = nz;
        } else {
          v.rotY += 0.9;
          v.speed *= -0.4;
        }

        // Ram damage if colliding with player vehicle
        if (this.currentVehicle && dist < 4.2 && v.speed > 16) {
          this.damageVehicle(this.currentVehicle, 8 * dt, false);
        }

        v.visual.root.position.set(v.x, v.y, v.z);
        v.visual.root.rotation.y = v.rotY;
        for (const w of v.visual.wheels) w.rotation.x += (v.speed * dt) / 0.4;
      } else if (v.kind === 'boat') {
        // Gentle idle bobbing for parked boats
        v.y = -0.42 + Math.sin(this.elapsed * 2.4 + v.z) * 0.06;
        v.visual.root.position.y = v.y;
      }
    }

    this.audio.updateVehicleAndSiren({
      inVehicle: !!this.currentVehicle,
      vehicleKind: this.currentVehicle ? this.currentVehicle.kind : null,
      speed: this.currentVehicle ? this.currentVehicle.speed : 0,
      drifting:
        !!this.currentVehicle &&
        this.currentVehicle.kind !== 'boat' &&
        this.currentVehicle.kind !== 'helicopter' &&
        Math.abs(this.currentVehicle.speed) > 15 &&
        this.keys.has('Space'),
      sirenIntensity: loudestSiren,
      elapsed: this.elapsed,
    });
  }

  private updateNPCsAndBots(dt: number) {
    const px = this.currentVehicle ? this.currentVehicle.x : this.px;
    const py = this.currentVehicle ? this.currentVehicle.y : this.py;
    const pz = this.currentVehicle ? this.currentVehicle.z : this.pz;

    for (let i = this.npcs.length - 1; i >= 0; i--) {
      const npc = this.npcs[i];
      if (npc.state === 'dead') {
        npc.deadTimer -= dt;
        if (npc.deadTimer <= 0) {
          this.scene.remove(npc.rig.root);
          this.npcs.splice(i, 1);
          // Respawn civilian to keep city vibrant forever
          if (npc.role === 'civilian') {
            this.populatePedestrians(1);
          }
        }
        continue;
      }

      const dx = px - npc.x;
      const dz = pz - npc.z;
      const dist = Math.hypot(dx, dz);

      if (npc.state === 'wander') {
        npc.aiTimer -= dt;
        if (npc.aiTimer <= 0) {
          npc.aiTimer = 3 + Math.random() * 5;
          // Walk along N/S sidewalk or beach promenade
          npc.rotY = Math.random() > 0.5 ? 0 : Math.PI;
        }
        const spd = 1.65;
        const nx = npc.x + Math.sin(npc.rotY) * spd * dt;
        const nz = npc.z + Math.cos(npc.rotY) * spd * dt;
        if (!this.isInsideBuilding(nx, nz, 0.55) && nx < WATER_START_X - 2 && Math.abs(nz) < 300) {
          npc.x = nx;
          npc.z = nz;
        } else {
          npc.rotY += Math.PI;
        }
        npc.y = this.world.getGroundHeight(npc.x, npc.z);
        npc.rig.root.position.set(npc.x, npc.y, npc.z);
        npc.rig.root.rotation.y = npc.rotY;
        npc.rig.animate({
          dt,
          time: this.elapsed + i,
          speed: spd,
          isAiming: false,
          isSwimming: false,
          recoil: 0,
          punchPhase: 0,
          dead: false,
        });
      } else if (npc.state === 'flee') {
        npc.aiTimer -= dt;
        if (npc.aiTimer <= 0) npc.state = 'wander';
        npc.rotY = Math.atan2(-dx, -dz);
        const spd = 6.2;
        const nx = npc.x + Math.sin(npc.rotY) * spd * dt;
        const nz = npc.z + Math.cos(npc.rotY) * spd * dt;
        if (!this.isInsideBuilding(nx, nz, 0.55) && nx < WATER_START_X - 2) {
          npc.x = nx;
          npc.z = nz;
        }
        npc.y = this.world.getGroundHeight(npc.x, npc.z);
        npc.rig.root.position.set(npc.x, npc.y, npc.z);
        npc.rig.root.rotation.y = npc.rotY;
        npc.rig.animate({
          dt,
          time: this.elapsed + i,
          speed: spd,
          isAiming: false,
          isSwimming: false,
          recoil: 0,
          punchPhase: 0,
          dead: false,
        });
      } else if (npc.state === 'combat') {
        // Police, SWAT, Cartel & Syndicate AI Combat
        npc.rotY = Math.atan2(dx, dz);
        let spd = 0;
        if (dist > 18 && dist < 85 && !npc.missionTag?.includes('yacht')) {
          spd = 4.6;
          const nx = npc.x + Math.sin(npc.rotY) * spd * dt;
          const nz = npc.z + Math.cos(npc.rotY) * spd * dt;
          if (!this.isInsideBuilding(nx, nz, 0.55) && nx < WATER_START_X - 2) {
            npc.x = nx;
            npc.z = nz;
          }
        }
        npc.y = this.world.getGroundHeight(npc.x, npc.z);
        npc.rig.root.position.set(npc.x, npc.y, npc.z);
        npc.rig.root.rotation.y = npc.rotY;

        npc.shootCooldown -= dt;
        if (npc.shootCooldown <= 0 && dist < 58 && !this.isWasted && !this.menuMode) {
          npc.shootCooldown = npc.role === 'swat' ? 0.55 : 0.95 + Math.random() * 0.45;
          const origin = new THREE.Vector3(npc.x, npc.y + 1.4, npc.z);
          const target = new THREE.Vector3(
            px + (Math.random() - 0.5) * 2.6,
            py + 1.0,
            pz + (Math.random() - 0.5) * 2.6
          );
          this.vfx.spawnTracer(origin, target, '#fb7185');
          this.audio.playShot(npc.weapon, Math.max(0.15, 1 - dist / 65));

          if (Math.random() < 0.36) {
            if (this.currentVehicle) {
              this.damageVehicle(this.currentVehicle, 7, false);
            } else {
              this.damagePlayer(npc.role === 'swat' ? 8 : 5);
            }
          }
        }

        npc.rig.animate({
          dt,
          time: this.elapsed + i,
          speed: spd,
          isAiming: dist < 58,
          isSwimming: false,
          recoil: 0,
          punchPhase: 0,
          dead: false,
        });
      }
    }

    // Update Autonomous Rival Free-Roam Bots (when solo or botsEnabled)
    if (this.botsEnabled) {
      for (const b of this.bots) {
        if (b.respawnTimer > 0) {
          b.respawnTimer -= dt;
          if (b.respawnTimer <= 0) {
            b.health = 120;
            b.hostileToPlayer = false;
            b.x = 108;
            b.z = -120 + Math.random() * 240;
            b.y = this.world.getGroundHeight(b.x, b.z);
            b.rig.root.visible = true;
          }
          continue;
        }
        if (b.vehicleId) continue; // Driven by updateTrafficAndPoliceVehicles

        b.aiTimer -= dt;
        if (b.aiTimer <= 0) {
          b.aiTimer = 6 + Math.random() * 6;
          b.targetX = ROAD_X[Math.floor(Math.random() * ROAD_X.length)] + 11;
          b.targetZ = -200 + Math.random() * 400;
        }

        const dx = (b.hostileToPlayer ? px : b.targetX) - b.x;
        const dz = (b.hostileToPlayer ? pz : b.targetZ) - b.z;
        const dist = Math.hypot(dx, dz);
        b.rotY = Math.atan2(dx, dz);

        let spd = 0;
        if (dist > (b.hostileToPlayer ? 16 : 3)) {
          spd = 5.2;
          const nx = b.x + Math.sin(b.rotY) * spd * dt;
          const nz = b.z + Math.cos(b.rotY) * spd * dt;
          if (!this.isInsideBuilding(nx, nz, 0.55)) {
            b.x = nx;
            b.z = nz;
          }
        }
        b.y = this.world.getGroundHeight(b.x, b.z);
        b.rig.root.position.set(b.x, b.y, b.z);
        b.rig.root.rotation.y = b.rotY;

        if (b.hostileToPlayer && dist < 48 && !this.isWasted) {
          b.shootCooldown -= dt;
          if (b.shootCooldown <= 0) {
            b.shootCooldown = 0.7;
            this.vfx.spawnTracer(
              new THREE.Vector3(b.x, b.y + 1.4, b.z),
              new THREE.Vector3(px, py + 1.1, pz),
              '#c084fc'
            );
            this.audio.playShot(b.weapon, 0.45);
            if (Math.random() < 0.35) this.damagePlayer(6);
          }
        }

        b.rig.animate({
          dt,
          time: this.elapsed,
          speed: spd,
          isAiming: b.hostileToPlayer,
          isSwimming: false,
          recoil: 0,
          punchPhase: 0,
          dead: false,
        });
      }

      // Occasional ambient AI lobby callout when playing solo so session feels alive
      this.botChatAccum += dt;
      if (this.botChatAccum > 38 && this.remotePeers.size === 0 && !this.menuMode) {
        this.botChatAccum = 0;
        const speaker = this.bots[Math.floor(Math.random() * this.bots.length)];
        const lines = [
          'Anyone down to hit the Leonida Reserve Vault downtown?',
          'Just hit 165 mph down Ocean Drive in the Cheetah VI!',
          'Watch out near Starfish Way, VCPD cruisers everywhere.',
          'Grabbing the Maverick heli from Ocean Marina pad!',
          'Sunset over Vice Beach looks unreal right now.',
        ];
        this.onChatMessage({
          id: `botmsg-${Date.now()}`,
          sender: `${speaker.name} [AI]`,
          senderColor: speaker.color,
          text: lines[Math.floor(Math.random() * lines.length)],
          timestamp: Date.now(),
        });
      }
    }
  }

  private updateRockets(dt: number) {
    for (let i = this.vfx.rockets.length - 1; i >= 0; i--) {
      const r = this.vfx.rockets[i];
      r.life -= dt;
      const step = r.vel.clone().multiplyScalar(dt);
      const nextPos = r.pos.clone().add(step);

      this.vfx.spawnTireSmoke(r.pos.x, r.pos.y, r.pos.z);

      let hit = r.life <= 0 || nextPos.y <= this.world.getGroundHeight(nextPos.x, nextPos.z);
      if (!hit && this.isInsideBuildingHeight(nextPos.x, nextPos.y, nextPos.z, 0.3)) {
        hit = true;
      }
      if (!hit) {
        for (const v of this.vehicles) {
          if (v.health > 0 && Math.hypot(v.x - nextPos.x, v.z - nextPos.z) < 2.6 && Math.abs(v.y + 1 - nextPos.y) < 2.2) {
            hit = true;
            break;
          }
        }
      }

      r.pos.copy(nextPos);
      r.mesh.position.copy(r.pos);

      if (hit) {
        this.detonateExplosion(r.pos, r.ownerId === this.network.localId);
        this.scene.remove(r.mesh);
        this.vfx.rockets.splice(i, 1);
      }
    }
  }

  // ===========================================================================
  // REMOTE MULTIPLAYER PEER SYNC
  // ===========================================================================
  private handleRemoteState(pkt: RemotePlayerPacket) {
    let peer = this.remotePeers.get(pkt.id);
    if (!peer) {
      const rig = createCharacterRig(pkt.character, { label: pkt.name, color: '#00e5ff' });
      rig.setWeaponVisual(pkt.weapon);
      rig.root.position.set(pkt.x, pkt.y, pkt.z);
      this.scene.add(rig.root);
      peer = {
        packet: pkt,
        rig,
        vehicleVisual: null,
        vehicleKind: null,
        lastSeen: performance.now(),
      };
      this.remotePeers.set(pkt.id, peer);
    }
    peer.packet = pkt;
    peer.lastSeen = performance.now();
    peer.rig.setWeaponVisual(pkt.weapon);

    // Manage remote player's vehicle visual
    if (pkt.inVehicleKind !== peer.vehicleKind) {
      if (peer.vehicleVisual) {
        this.scene.remove(peer.vehicleVisual.root);
        peer.vehicleVisual = null;
      }
      peer.vehicleKind = pkt.inVehicleKind;
      if (pkt.inVehicleKind) {
        peer.vehicleVisual = createVehicleVisual(pkt.inVehicleKind, pkt.vehicleColor || '#00e5ff');
        const tag = createNameplateSprite(pkt.name, '#00e5ff');
        tag.position.set(0, 2.8, 0);
        peer.vehicleVisual.root.add(tag);
        this.scene.add(peer.vehicleVisual.root);
      }
    }
  }

  private handleRemoteLeave(playerId: string) {
    const peer = this.remotePeers.get(playerId);
    if (!peer) return;
    this.pushFeed(`${peer.packet.name} left Leonida`, '#94a3b8');
    this.scene.remove(peer.rig.root);
    if (peer.vehicleVisual) {
      this.scene.remove(peer.vehicleVisual.root);
    }
    this.remotePeers.delete(playerId);
  }

  private handleRemoteShot(shot: NetworkShotEvent) {
    const origin = new THREE.Vector3(...shot.origin);
    const dir = new THREE.Vector3(...shot.dir);

    if (shot.weapon === 'rpg') {
      this.vfx.spawnRocket(origin, dir, shot.shooterId);
    } else {
      const end = origin.clone().add(dir.clone().multiplyScalar(65));
      this.vfx.spawnTracer(origin, end, '#00e5ff');
    }

    const dist = origin.distanceTo(new THREE.Vector3(this.px, this.py, this.pz));
    if (dist < 85) {
      this.audio.playShot(shot.weapon, Math.max(0.2, 1 - dist / 85));
    }

    if (shot.hitPlayerId === this.network.localId && shot.damage) {
      this.damagePlayer(shot.damage);
      if (this.isWasted) {
        this.pushFeed(`Eliminated by ${shot.shooterName}!`, '#ef4444');
      }
    }
  }

  private updateRemotePeers(dt: number) {
    const now = performance.now();
    for (const [pid, peer] of this.remotePeers.entries()) {
      if (now - peer.lastSeen > 8000) {
        this.handleRemoteLeave(pid);
        continue;
      }
      const p = peer.packet;
      if (peer.vehicleVisual && p.inVehicleKind) {
        peer.rig.root.visible = false;
        peer.vehicleVisual.root.position.lerp(new THREE.Vector3(p.x, p.y, p.z), dt * 12);
        peer.vehicleVisual.root.rotation.y = this.lerpAngle(
          peer.vehicleVisual.root.rotation.y,
          p.vehicleRotY,
          dt * 12
        );
        if (peer.vehicleVisual.mainRotor) {
          peer.vehicleVisual.mainRotor.rotation.y += dt * 26;
        }
      } else {
        peer.rig.root.visible = true;
        peer.rig.root.position.lerp(new THREE.Vector3(p.x, p.y, p.z), dt * 12);
        peer.rig.root.rotation.y = this.lerpAngle(peer.rig.root.rotation.y, p.rotY, dt * 12);
        const spd = Math.hypot(p.vx, p.vz);
        peer.rig.animate({
          dt,
          time: this.elapsed,
          speed: spd,
          isAiming: p.isShooting,
          isSwimming: p.x > WATER_START_X + 2,
          recoil: p.isShooting ? 0.5 : 0,
          punchPhase: 0,
          dead: p.health <= 0,
        });
      }
    }
  }

  // ===========================================================================
  // CAMERA CONTROLLER (MENU FLYOVER, SKY-SWITCH, ADS, VEHICLE CHASE)
  // ===========================================================================
  private updateCamera(dt: number) {
    if (this.menuMode) {
      // Street-level cinematic tracking shot down Ocean Drive showing Ferraris, palms & architecture
      const cz = Math.sin(this.elapsed * 0.11) * 95;
      this.camera.position.set(126, 5.2 + Math.sin(this.elapsed * 0.35) * 1.2, cz + 22);
      this.camera.lookAt(96, 4.0, cz - 18);
      return;
    }

    if (this.skySwitch?.active) {
      const t = this.skySwitch.t;
      const arcY = 4 + Math.sin(t * Math.PI) * 95;
      const cur = new THREE.Vector3().lerpVectors(this.skySwitch.from, this.skySwitch.to, t);
      this.camera.position.set(cur.x + 8, arcY, cur.z + 12);
      this.camera.lookAt(cur.x, 1, cur.z);
      return;
    }

    if (this.isWasted) {
      this.camera.position.lerp(new THREE.Vector3(this.px + 4, this.py + 14, this.pz + 4), dt * 1.4);
      this.camera.lookAt(this.px, this.py, this.pz);
      return;
    }

    let targetFov = 52;
    let dist = 3.45;
    let heightOffset = 1.52;
    let shoulderOffset = 0.46;

    if (this.currentVehicle) {
      const v = this.currentVehicle;
      const absSpd = Math.abs(v.speed);
      dist = v.kind === 'helicopter' ? 11.5 : 6.15 + Math.min(1.8, absSpd * 0.035);
      heightOffset = v.kind === 'helicopter' ? 3.4 : 1.72;
      shoulderOffset = 0;
      targetFov = 54 + Math.min(13, absSpd * 0.22);
    } else if (this.mouseDownRight) {
      dist = 1.85;
      heightOffset = 1.54;
      shoulderOffset = 0.56;
      targetFov = 38;
    }

    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, dt * 8);
    this.camera.updateProjectionMatrix();

    const anchorX = this.currentVehicle ? this.currentVehicle.x : this.px;
    const anchorY = (this.currentVehicle ? this.currentVehicle.y : this.py) + heightOffset;
    const anchorZ = this.currentVehicle ? this.currentVehicle.z : this.pz;

    const rightX = Math.cos(this.camYaw) * shoulderOffset;
    const rightZ = -Math.sin(this.camYaw) * shoulderOffset;

    const camX = anchorX + rightX + Math.sin(this.camYaw) * Math.cos(this.camPitch) * dist;
    const camY = Math.max(
      this.world.getGroundHeight(anchorX, anchorZ) + 0.55,
      anchorY + Math.sin(this.camPitch) * dist
    );
    const camZ = anchorZ + rightZ + Math.cos(this.camYaw) * Math.cos(this.camPitch) * dist;

    if (this.camShake > 0) {
      this.camShake = Math.max(0, this.camShake - dt * 2.4);
    }
    const shakeX = (Math.random() - 0.5) * this.camShake;
    const shakeY = (Math.random() - 0.5) * this.camShake;

    this.camera.position.set(camX + shakeX, camY + shakeY, camZ);

    const lookDist = 32;
    const lookX = anchorX + rightX - Math.sin(this.camYaw) * Math.cos(this.camPitch) * lookDist;
    const lookY = anchorY - Math.sin(this.camPitch) * lookDist;
    const lookZ = anchorZ + rightZ - Math.cos(this.camYaw) * Math.cos(this.camPitch) * lookDist;
    this.camera.lookAt(lookX, lookY, lookZ);
  }

  // ===========================================================================
  // MAIN ANIMATION LOOP & HUD SNAPSHOT
  // ===========================================================================
  private loop(now: number) {
    this.rafId = requestAnimationFrame(this.loop);
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.elapsed += dt;

    // FPS counter
    this.frameCounter++;
    this.fpsTimer += dt;
    if (this.fpsTimer >= 0.5) {
      this.fps = Math.round(this.frameCounter / this.fpsTimer);
      this.frameCounter = 0;
      this.fpsTimer = 0;
    }

    // Progress gentle day clock
    this.timeOfDay = (this.timeOfDay + dt * 0.03) % 24;
    if (this.missionBannerTimer > 0) {
      this.missionBannerTimer -= dt;
      if (this.missionBannerTimer <= 0) this.missionBanner = null;
    }

    this.world.updateEnvironment(dt, this.elapsed, this.weather, this.timeOfDay);
    // Keep rain centered around camera
    this.world.rainPoints.position.set(this.camera.position.x, 0, this.camera.position.z);

    if (!this.menuMode) {
      this.updatePlayerAndVehicle(dt);
      this.updateMission(dt);
      this.updateWantedSystem(dt);
    }
    this.updateTrafficAndPoliceVehicles(dt);
    this.updateNPCsAndBots(dt);
    this.updateRockets(dt);
    this.updateRemotePeers(dt);
    this.vfx.update(dt, this.elapsed);
    this.updateCamera(dt);

    // Broadcast local state at ~18Hz
    if (!this.menuMode) {
      this.netAccum += dt;
      if (this.netAccum >= 0.055) {
        this.netAccum = 0;
        this.network.broadcastState({
          id: this.network.localId,
          name: this.playerName,
          character: this.character,
          x: this.currentVehicle ? this.currentVehicle.x : this.px,
          y: this.currentVehicle ? this.currentVehicle.y : this.py,
          z: this.currentVehicle ? this.currentVehicle.z : this.pz,
          rotY: this.pRotY,
          vx: this.pvx,
          vz: this.pvz,
          health: this.health,
          wanted: this.wanted,
          weapon: this.currentWeapon,
          inVehicleKind: this.currentVehicle ? this.currentVehicle.kind : null,
          vehicleColor: this.currentVehicle ? this.currentVehicle.color : null,
          vehicleRotY: this.currentVehicle ? this.currentVehicle.rotY : 0,
          isShooting: this.muzzleTimer > 0,
          sirenOn: !!this.currentVehicle?.sirenOn,
          timestamp: Date.now(),
        });
      }
    }

    // Push HUD snapshot to React at ~20Hz
    this.hudAccum += dt;
    if (this.hudAccum >= 0.05) {
      this.hudAccum = 0;
      this.emitHudSnapshot();
    }

    this.composer.render();
  }

  private emitHudSnapshot() {
    const x = this.currentVehicle ? this.currentVehicle.x : this.px;
    const y = this.currentVehicle ? this.currentVehicle.y : this.py;
    const z = this.currentVehicle ? this.currentVehicle.z : this.pz;

    // Context prompt (nearby vehicle / Ammu-Nation / Mission corona)
    let prompt: string | null = null;
    if (!this.currentVehicle) {
      for (const v of this.vehicles) {
        if (v.health > 0 && Math.hypot(v.x - x, v.z - z) < 5.5) {
          const spec = VEHICLES[v.kind];
          prompt = `Press [F] to enter ${spec.brand} ${spec.name}`;
          break;
        }
      }
      if (!prompt && Math.hypot(x - -40, z - -62) < 9) {
        prompt = 'Press [P] -> Ammu-Nation to buy Weapons & Body Armor';
      }
    }

    if (!this.activeMission) {
      for (const m of MISSIONS) {
        if (Math.hypot(x - m.startPos.x, z - m.startPos.z) < 5.2) {
          prompt = `Press [E] to start "${m.title}" ($${m.reward.toLocaleString()})`;
          break;
        }
      }
    }

    // Minimap Blips
    const entities: MinimapEntity[] = [];
    for (const c of CUSTOMS_LOCATIONS) {
      entities.push({ x: c.x, z: c.z, kind: 'customs' });
    }
    if (!this.activeMission) {
      for (const m of MISSIONS) {
        entities.push({ x: m.startPos.x, z: m.startPos.z, kind: 'mission_start', color: m.color });
      }
    } else if (this.activeMission.targetPos) {
      entities.push({
        x: this.activeMission.targetPos.x,
        z: this.activeMission.targetPos.z,
        kind: 'mission_target',
      });
    }

    for (const v of this.vehicles) {
      if (v === this.currentVehicle || v.health <= 0) continue;
      if (v.driverType === 'police') {
        entities.push({ x: v.x, z: v.z, kind: 'police' });
      } else if (v.kind === 'helicopter') {
        entities.push({ x: v.x, z: v.z, kind: 'heli' });
      } else if (v.kind === 'boat') {
        entities.push({ x: v.x, z: v.z, kind: 'boat' });
      }
    }

    for (const n of this.npcs) {
      if (n.state === 'dead') continue;
      if (n.role === 'police' || n.role === 'swat') {
        entities.push({ x: n.x, z: n.z, kind: 'police' });
      } else if (n.role === 'cartel' || n.role === 'vip') {
        entities.push({ x: n.x, z: n.z, kind: 'hostile' });
      }
    }

    if (this.botsEnabled) {
      for (const b of this.bots) {
        if (b.respawnTimer <= 0) {
          entities.push({ x: b.x, z: b.z, kind: 'bot_player', color: b.color, label: b.name });
        }
      }
    }

    for (const peer of this.remotePeers.values()) {
      entities.push({
        x: peer.packet.x,
        z: peer.packet.z,
        kind: 'remote_player',
        label: peer.packet.name,
      });
    }

    // Location naming
    const districtName =
      x > WATER_START_X
        ? 'Leonida Atlantic Ocean'
        : x > 135
          ? 'Vice Beach Shoreline'
          : x > 60
            ? 'Ocean Drive Deco District'
            : x > -90
              ? 'Midtown Vice'
              : 'Downtown Leonida Financial';

    const nearestRx = ROAD_X.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
    const nearestRz = ROAD_Z.reduce((a, b) => (Math.abs(b - z) < Math.abs(a - z) ? b : a));
    const streetName =
      Math.abs(x - nearestRx) < Math.abs(z - nearestRz)
        ? STREET_NAMES_X[nearestRx]
        : STREET_NAMES_Z[nearestRz];

    const hrs = Math.floor(this.timeOfDay);
    const mins = Math.floor((this.timeOfDay - hrs) * 60);
    const clockText = `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;

    this.onHudUpdate({
      health: Math.round(this.health),
      maxHealth: this.maxHealth,
      armor: Math.round(this.armor),
      maxArmor: this.maxArmor,
      stamina: Math.round(this.stamina),
      cash: this.cash,
      wanted: this.wanted,
      wantedSearching: this.wantedSearching,
      wantedCooldownRatio: Math.min(1, this.wantedCrimeTimer / 18),
      character: this.character,
      currentWeapon: this.currentWeapon,
      ammo: { ...this.ammo },
      inVehicle: !!this.currentVehicle,
      vehicleName: this.currentVehicle
        ? `${VEHICLES[this.currentVehicle.kind].brand} ${VEHICLES[this.currentVehicle.kind].name}`
        : '',
      vehicleKind: this.currentVehicle ? this.currentVehicle.kind : null,
      vehicleHealthRatio: this.currentVehicle
        ? Math.max(0, this.currentVehicle.health / this.currentVehicle.maxHealth)
        : 1,
      speedMph: this.currentVehicle
        ? Math.round(Math.abs(this.currentVehicle.speed) * 2.75)
        : Math.round(Math.hypot(this.pvx, this.pvz) * 2.2),
      altitudeFt: Math.max(0, Math.round(y * 3.28)),
      sirenOn: !!this.currentVehicle?.sirenOn,
      radio: this.radioStation,
      weather: this.weather,
      timeOfDay: this.timeOfDay,
      clockText,
      districtName,
      streetName,
      nearInteractPrompt: prompt,
      activeMission: this.activeMission ? { ...this.activeMission } : null,
      missionBanner: this.missionBanner,
      isWasted: this.isWasted,
      playerPos: {
        x,
        y,
        z,
        rotY: this.currentVehicle ? this.currentVehicle.rotY : this.pRotY,
      },
      cameraYaw: this.camYaw,
      minimapEntities: entities,
      onlineCount: 1 + this.remotePeers.size,
      botCount: this.botsEnabled ? this.bots.length : 0,
      roomCode: this.network.roomCode,
      playerName: this.playerName,
      botsEnabled: this.botsEnabled,
      fps: this.fps,
    });
  }

  // ===========================================================================
  // INPUT & COLLISION HELPERS
  // ===========================================================================
  private bindInputs() {
    const onResize = () => {
      if (!this.container) return;
      const w = this.container.clientWidth;
      const h = this.container.clientHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.composer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    window.addEventListener('keydown', (e) => {
      this.audio.unlock();
      if (this.menuMode || this.uiOverlayOpen) return;
      this.keys.add(e.code);

      if (e.code === 'KeyF') {
        this.toggleEnterExitVehicle();
      } else if (e.code === 'KeyE') {
        // Start nearby mission corona if standing near one, otherwise enter/exit vehicle
        if (!this.activeMission) {
          const x = this.currentVehicle ? this.currentVehicle.x : this.px;
          const z = this.currentVehicle ? this.currentVehicle.z : this.pz;
          const nearM = MISSIONS.find((m) => Math.hypot(x - m.startPos.x, z - m.startPos.z) < 5.5);
          if (nearM) {
            this.startMission(nearM.id);
            return;
          }
        }
      } else if (e.code === 'KeyR') {
        if (this.currentVehicle) {
          this.cycleRadio();
        }
      } else if (e.code === 'KeyH') {
        if (this.currentVehicle) {
          if (this.currentVehicle.kind === 'police') {
            this.currentVehicle.sirenOn = !this.currentVehicle.sirenOn;
          } else {
            this.audio.playHorn();
          }
        }
      } else if (e.code === 'KeyV') {
        this.triggerCharacterSwitch();
      } else if (e.code === 'Digit1') this.selectWeapon('unarmed');
      else if (e.code === 'Digit2') this.selectWeapon('pistol');
      else if (e.code === 'Digit3') this.selectWeapon('smg');
      else if (e.code === 'Digit4') this.selectWeapon('shotgun');
      else if (e.code === 'Digit5') this.selectWeapon('rifle');
      else if (e.code === 'Digit6') this.selectWeapon('rpg');
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    this.renderer.domElement.addEventListener('mousedown', (e) => {
      this.audio.unlock();
      if (this.menuMode || this.uiOverlayOpen) return;
      if (document.pointerLockElement !== this.renderer.domElement) {
        this.renderer.domElement.requestPointerLock?.();
      }
      if (e.button === 0) {
        this.mouseDownLeft = true;
        this.tryFireWeapon();
      } else if (e.button === 2) {
        this.mouseDownRight = true;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseDownLeft = false;
      if (e.button === 2) this.mouseDownRight = false;
    });

    window.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('mousemove', (e) => {
      if (this.menuMode || this.uiOverlayOpen) return;
      if (document.pointerLockElement === this.renderer.domElement) {
        const sens = this.mouseDownRight ? 0.0016 : 0.0024;
        this.camYaw -= e.movementX * sens;
        this.camPitch = THREE.MathUtils.clamp(
          this.camPitch + e.movementY * sens,
          -0.45,
          1.15
        );
      }
    });
  }

  public releasePointerLock() {
    this.keys.clear();
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }

  private pushFeed(text: string, color: string) {
    this.onFeedEvent({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text,
      color,
      timestamp: Date.now(),
    });
  }

  private isInsideBuilding(x: number, z: number, radius: number): boolean {
    for (const c of this.world.colliders) {
      if (
        x + radius > c.minX &&
        x - radius < c.maxX &&
        z + radius > c.minZ &&
        z - radius < c.maxZ
      ) {
        return true;
      }
    }
    return false;
  }

  private isInsideBuildingHeight(x: number, y: number, z: number, radius: number): boolean {
    for (const c of this.world.colliders) {
      if (
        y < c.maxY &&
        x + radius > c.minX &&
        x - radius < c.maxX &&
        z + radius > c.minZ &&
        z - radius < c.maxZ
      ) {
        return true;
      }
    }
    return false;
  }

  private intersectRaySphere(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    center: THREE.Vector3,
    radius: number
  ): number | null {
    const oc = origin.clone().sub(center);
    const b = oc.dot(dir);
    const c = oc.dot(oc) - radius * radius;
    const disc = b * b - c;
    if (disc < 0) return null;
    const t = -b - Math.sqrt(disc);
    return t >= 0 ? t : null;
  }

  private intersectRayAABB(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    box: { minX: number; maxX: number; minZ: number; maxZ: number; maxY: number }
  ): number | null {
    const invX = 1 / (dir.x || 1e-6);
    const invY = 1 / (dir.y || 1e-6);
    const invZ = 1 / (dir.z || 1e-6);

    const t1 = (box.minX - origin.x) * invX;
    const t2 = (box.maxX - origin.x) * invX;
    const t3 = (0 - origin.y) * invY;
    const t4 = (box.maxY - origin.y) * invY;
    const t5 = (box.minZ - origin.z) * invZ;
    const t6 = (box.maxZ - origin.z) * invZ;

    const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4), Math.min(t5, t6));
    const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4), Math.max(t5, t6));

    if (tmax < 0 || tmin > tmax) return null;
    return tmin >= 0 ? tmin : tmax;
  }

  private lerpAngle(a: number, b: number, t: number): number {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * Math.min(1, t);
  }

  public dispose() {
    cancelAnimationFrame(this.rafId);
    this.network.disconnect();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
