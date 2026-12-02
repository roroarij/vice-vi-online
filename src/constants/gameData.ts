import {
  MissionDef,
  RadioStation,
  RadioStationId,
  VehicleKind,
  VehicleSpec,
  WeaponId,
  WeaponSpec,
} from '../types/game';

export const ROAD_X = [-240, -120, 0, 120];
export const ROAD_Z = [-240, -120, 0, 120, 240];
export const ROAD_WIDTH = 18;
export const SIDEWALK_WIDTH = 3.8;
export const BEACH_START_X = 142;
export const WATER_START_X = 192;

export const STREET_NAMES_X: Record<number, string> = {
  [-240]: 'Leonida Financial Blvd',
  [-120]: 'Downtown Vice Ave',
  [0]: 'Washington Palm Blvd',
  [120]: 'Ocean Drive',
};

export const STREET_NAMES_Z: Record<number, string> = {
  [-240]: 'North Vice Causeway',
  [-120]: 'Starfish Harbor Way',
  [0]: 'Vice Central Pkwy',
  [120]: 'Flamingo Strip',
  [240]: 'South Gator Keys Rd',
};

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  unarmed: {
    id: 'unarmed',
    name: 'Unarmed / Melee',
    shortName: 'FISTS',
    damage: 28,
    fireRate: 2.4,
    range: 3.1,
    spread: 0.1,
    pellets: 1,
    automatic: false,
    ammoCost: 0,
    price: 0,
  },
  pistol: {
    id: 'pistol',
    name: '9mm Tactical Pistol',
    shortName: '9MM PISTOL',
    damage: 32,
    fireRate: 4.5,
    range: 95,
    spread: 0.014,
    pellets: 1,
    automatic: false,
    ammoCost: 1,
    price: 350,
  },
  smg: {
    id: 'smg',
    name: 'Vice Micro-SMG',
    shortName: 'MICRO SMG',
    damage: 20,
    fireRate: 11.5,
    range: 80,
    spread: 0.035,
    pellets: 1,
    automatic: true,
    ammoCost: 1,
    price: 1200,
  },
  shotgun: {
    id: 'shotgun',
    name: 'Pump Combat Shotgun',
    shortName: 'SHOTGUN',
    damage: 19,
    fireRate: 1.35,
    range: 42,
    spread: 0.085,
    pellets: 8,
    automatic: false,
    ammoCost: 1,
    price: 2200,
  },
  rifle: {
    id: 'rifle',
    name: 'Leonida Carbine M4',
    shortName: 'CARBINE',
    damage: 29,
    fireRate: 9.2,
    range: 155,
    spread: 0.016,
    pellets: 1,
    automatic: true,
    ammoCost: 1,
    price: 3800,
  },
  rpg: {
    id: 'rpg',
    name: 'Vortex RPG Launcher',
    shortName: 'RPG-7',
    damage: 260,
    fireRate: 0.55,
    range: 180,
    spread: 0.005,
    pellets: 1,
    automatic: false,
    explosive: true,
    ammoCost: 1,
    price: 8500,
  },
};

export const WEAPON_ORDER: WeaponId[] = [
  'unarmed',
  'pistol',
  'smg',
  'shotgun',
  'rifle',
  'rpg',
];

export const VEHICLES: Record<VehicleKind, VehicleSpec> = {
  supercar: {
    kind: 'supercar',
    brand: 'Grotti',
    name: 'Cheetah VI',
    maxSpeed: 56,
    acceleration: 38,
    handling: 3.1,
    mass: 1350,
    maxHealth: 260,
    price: 4500,
  },
  muscle: {
    kind: 'muscle',
    brand: 'Declasse',
    name: 'Tulip V8 Classic',
    maxSpeed: 46,
    acceleration: 31,
    handling: 2.65,
    mass: 1650,
    maxHealth: 310,
    price: 1800,
  },
  sports: {
    kind: 'sports',
    brand: 'Bravado',
    name: 'Banshee Roadster',
    maxSpeed: 51,
    acceleration: 35,
    handling: 2.95,
    mass: 1420,
    maxHealth: 270,
    price: 3200,
  },
  suv: {
    kind: 'suv',
    brand: 'Mammoth',
    name: 'Patriot Enforcer',
    maxSpeed: 39,
    acceleration: 25,
    handling: 2.25,
    mass: 2450,
    maxHealth: 480,
    price: 2600,
  },
  police: {
    kind: 'police',
    brand: 'Vapid',
    name: 'VCPD Interceptor',
    maxSpeed: 50,
    acceleration: 34,
    handling: 2.85,
    mass: 1750,
    maxHealth: 360,
    price: 3500,
  },
  boat: {
    kind: 'boat',
    brand: 'Shitzu',
    name: 'Jetmax Offshore',
    maxSpeed: 48,
    acceleration: 30,
    handling: 2.35,
    mass: 1500,
    maxHealth: 320,
    price: 3000,
    isWater: true,
  },
  helicopter: {
    kind: 'helicopter',
    brand: 'Buckingham',
    name: 'Vice Maverick',
    maxSpeed: 62,
    acceleration: 32,
    handling: 2.4,
    mass: 1900,
    maxHealth: 380,
    price: 6500,
    isAir: true,
  },
};

export const RADIO_STATIONS: Record<RadioStationId, RadioStation> = {
  off: {
    id: 'off',
    name: 'RADIO OFF',
    freq: '---',
    genre: 'Engine Audio Only',
    color: '#94a3b8',
  },
  vice_fm: {
    id: 'vice_fm',
    name: 'FLASH / VICE FM',
    freq: '86.0 FM',
    genre: '80s/VI Outrun Synthwave',
    color: '#f43f5e',
  },
  caliente: {
    id: 'caliente',
    name: 'RADIO ESPANTOSO VI',
    freq: '98.5 FM',
    genre: 'Latin Club & Tropical Groove',
    color: '#f59e0b',
  },
  leonida_bass: {
    id: 'leonida_bass',
    name: 'LEONIDA UNDERGROUND',
    freq: '104.2 FM',
    genre: 'Miami Bass & Dark Electro',
    color: '#a855f7',
  },
  ocean_chill: {
    id: 'ocean_chill',
    name: 'OCEAN DRIVE SUNSET',
    freq: '91.7 FM',
    genre: 'Dreamy Sunset Lo-Fi',
    color: '#06b6d4',
  },
};

export const RADIO_ORDER: RadioStationId[] = [
  'vice_fm',
  'caliente',
  'leonida_bass',
  'ocean_chill',
  'off',
];

export const MISSIONS: MissionDef[] = [
  {
    id: 'vault_heist',
    title: 'The Leonida Reserve Heist',
    giver: 'Raul Bautista',
    description:
      'Storm the Downtown Financial Reserve, crack the gold vault, fight past VCPD tactical response, and deliver the take to Starfish Pier.',
    reward: 35000,
    startPos: { x: -165, z: -45 },
    color: '#f43f5e',
  },
  {
    id: 'street_race',
    title: 'Ocean Drive Neon Sprint',
    giver: 'Roxy "Nitro" Vega',
    description:
      'Grab a high-speed ride and tear through 6 neon checkpoints from South Ocean Drive to Downtown Financial before the clock runs out.',
    reward: 18000,
    startPos: { x: 108, z: 195 },
    color: '#06b6d4',
  },
  {
    id: 'yacht_raid',
    title: 'Offshore Cartel Yacht Raid',
    giver: 'DreQuan Priest',
    description:
      'Take a Jetmax Speedboat or Maverick Helicopter offshore to El Rubio’s anchored yacht, neutralize armed cartel guards, and extract the package.',
    reward: 28000,
    startPos: { x: 185, z: -55 },
    color: '#f59e0b',
  },
  {
    id: 'bounty_hunt',
    title: 'VIP Syndicate Hit',
    giver: 'Leonida Fixer',
    description:
      'Track down an armored syndicate convoy boss fortified near North Causeway, eliminate his bodyguards, and escape any police pursuit.',
    reward: 16000,
    startPos: { x: -15, z: 95 },
    color: '#a855f7',
  },
];

export const CUSTOMS_LOCATIONS = [
  { name: 'Vice Customs Downtown', x: -175, z: 175 },
  { name: 'Beachside Spray & Tune', x: 58, z: -175 },
];

export const HELIPAD_LOCATIONS = [
  { name: 'Downtown Financial Helipad', x: -180, y: 0.4, z: 60 },
  { name: 'Ocean Marina Helipad', x: 166, y: 0.4, z: 155 },
];

export const BOAT_DOCK_LOCATIONS = [
  { name: 'Vice Pier Marina North', x: 206, z: -58 },
  { name: 'Vice Pier Marina South', x: 206, z: 78 },
  { name: 'Yacht Escape Dock', x: 326, z: -65 },
];

export const VEHICLE_COLORS = [
  '#b91c1c', // Rosso Corsa Metallic
  '#14171c', // Nero Daytona Carbon
  '#f1f5f9', // Bianco Fuji Pearl
  '#475569', // Grigio Silverstone
  '#1d4ed8', // Blu Tour de France
  '#ca8a04', // Giallo Triplo Strato
  '#065f46', // Verde Abetone
  '#9a3412', // Rame Copper Metallic
  '#cbd5e1', // Argento Nurburgring
];

export const BOT_ROSTER = [
  { id: 'bot-razor', name: 'Razor_VI', character: 'jason' as const, color: '#ff2a85' },
  { id: 'bot-catalina', name: 'Catalina_305', character: 'lucia' as const, color: '#00e5ff' },
  { id: 'bot-tommy', name: 'VercettiGhost', character: 'jason' as const, color: '#facc15' },
  { id: 'bot-valeria', name: 'Valeria_Keys', character: 'lucia' as const, color: '#a855f7' },
  { id: 'bot-rico', name: 'Rico_Leonida', character: 'jason' as const, color: '#f97316' },
  { id: 'bot-mia', name: 'Mia_OceanDr', character: 'lucia' as const, color: '#10b981' },
];
