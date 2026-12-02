export type CharacterId = 'lucia' | 'jason';

export type WeaponId =
  | 'unarmed'
  | 'pistol'
  | 'smg'
  | 'shotgun'
  | 'rifle'
  | 'rpg';

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  shortName: string;
  damage: number;
  fireRate: number; // shots per second
  range: number;
  spread: number;
  pellets: number;
  automatic: boolean;
  explosive?: boolean;
  ammoCost: number;
  price: number;
}

export type VehicleKind =
  | 'supercar'
  | 'muscle'
  | 'sports'
  | 'suv'
  | 'police'
  | 'boat'
  | 'helicopter';

export interface VehicleSpec {
  kind: VehicleKind;
  name: string;
  brand: string;
  maxSpeed: number;
  acceleration: number;
  handling: number;
  mass: number;
  maxHealth: number;
  price: number;
  isWater?: boolean;
  isAir?: boolean;
}

export type WeatherKind = 'sunset' | 'sunny' | 'night' | 'rain';

export type RadioStationId =
  | 'off'
  | 'vice_fm'
  | 'caliente'
  | 'leonida_bass'
  | 'ocean_chill';

export interface RadioStation {
  id: RadioStationId;
  name: string;
  freq: string;
  genre: string;
  color: string;
}

export type MissionId =
  | 'vault_heist'
  | 'street_race'
  | 'yacht_raid'
  | 'bounty_hunt';

export interface MissionDef {
  id: MissionId;
  title: string;
  giver: string;
  description: string;
  reward: number;
  startPos: { x: number; z: number };
  color: string;
}

export interface ActiveMissionState {
  id: MissionId;
  title: string;
  stageIndex: number;
  stageInstruction: string;
  targetPos: { x: number; y?: number; z: number } | null;
  progressText?: string;
  timerSeconds?: number;
  reward: number;
}

export interface RemotePlayerPacket {
  id: string;
  name: string;
  character: CharacterId;
  x: number;
  y: number;
  z: number;
  rotY: number;
  vx: number;
  vz: number;
  health: number;
  wanted: number;
  weapon: WeaponId;
  inVehicleKind: VehicleKind | null;
  vehicleColor: string | null;
  vehicleRotY: number;
  isShooting: boolean;
  sirenOn: boolean;
  isBot?: boolean;
  timestamp: number;
}

export interface ChatMessage {
  id: string;
  sender: string;
  senderColor: string;
  text: string;
  timestamp: number;
  isSystem?: boolean;
}

export interface FeedEvent {
  id: string;
  text: string;
  color: string;
  timestamp: number;
}

export interface MinimapEntity {
  x: number;
  z: number;
  rotY?: number;
  kind:
    | 'remote_player'
    | 'bot_player'
    | 'police'
    | 'mission_start'
    | 'mission_target'
    | 'customs'
    | 'heli'
    | 'boat'
    | 'hostile';
  label?: string;
  color?: string;
}

export interface HUDSnapshot {
  health: number;
  maxHealth: number;
  armor: number;
  maxArmor: number;
  stamina: number;
  cash: number;
  wanted: number;
  wantedSearching: boolean;
  wantedCooldownRatio: number;
  character: CharacterId;
  currentWeapon: WeaponId;
  ammo: Record<WeaponId, number>;
  inVehicle: boolean;
  vehicleName: string;
  vehicleKind: VehicleKind | null;
  vehicleHealthRatio: number;
  speedMph: number;
  altitudeFt: number;
  sirenOn: boolean;
  radio: RadioStationId;
  weather: WeatherKind;
  timeOfDay: number; // 0..24
  clockText: string;
  districtName: string;
  streetName: string;
  nearInteractPrompt: string | null;
  activeMission: ActiveMissionState | null;
  missionBanner: { title: string; subtitle: string; reward?: number } | null;
  isWasted: boolean;
  playerPos: { x: number; y: number; z: number; rotY: number };
  cameraYaw: number;
  minimapEntities: MinimapEntity[];
  onlineCount: number;
  botCount: number;
  roomCode: string;
  playerName: string;
  botsEnabled: boolean;
  fps: number;
}
