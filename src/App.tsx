import React, { useEffect, useRef, useState } from 'react';
import { HUD } from './components/HUD';
import { MainMenu } from './components/MainMenu';
import { PhoneUI } from './components/PhoneUI';
import { WeaponWheel } from './components/WeaponWheel';
import { GameEngine } from './engine/GameEngine';
import {
  CharacterId,
  ChatMessage,
  FeedEvent,
  HUDSnapshot,
} from './types/game';

const INITIAL_HUD: HUDSnapshot = {
  health: 100,
  maxHealth: 100,
  armor: 50,
  maxArmor: 100,
  stamina: 100,
  cash: 5500,
  wanted: 0,
  wantedSearching: false,
  wantedCooldownRatio: 0,
  character: 'lucia',
  currentWeapon: 'pistol',
  ammo: { unarmed: 9999, pistol: 120, smg: 240, shotgun: 48, rifle: 180, rpg: 8 },
  inVehicle: false,
  vehicleName: '',
  vehicleKind: null,
  vehicleHealthRatio: 1,
  speedMph: 0,
  altitudeFt: 0,
  sirenOn: false,
  radio: 'vice_fm',
  weather: 'sunset',
  timeOfDay: 18.5,
  clockText: '18:30',
  districtName: 'Ocean Drive Deco District',
  streetName: 'Ocean Drive',
  nearInteractPrompt: null,
  activeMission: null,
  missionBanner: null,
  isWasted: false,
  playerPos: { x: 108, y: 0.12, z: 14, rotY: 0 },
  cameraYaw: -Math.PI / 2,
  minimapEntities: [],
  onlineCount: 1,
  botCount: 6,
  roomCode: 'VICE-GLOBAL',
  playerName: 'VicePlayer',
  botsEnabled: true,
  fps: 60,
};

export const App: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [inMenu, setInMenu] = useState(true);
  const [hud, setHud] = useState<HUDSnapshot>(INITIAL_HUD);
  const [feed, setFeed] = useState<FeedEvent[]>([]);
  const [chats, setChats] = useState<ChatMessage[]>([
    {
      id: 'welcome-msg',
      sender: 'LEONIDA NET',
      senderColor: '#00e5ff',
      text: 'Connected to Vice Beach Live Sandbox. Press [P] for Heists & Exotic Deliveries!',
      timestamp: Date.now(),
      isSystem: true,
    },
  ]);

  const [phoneOpen, setPhoneOpen] = useState(false);
  const [wheelOpen, setWheelOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);

  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new GameEngine({
      container: mountRef.current,
      onHudUpdate: (snap) => setHud(snap),
      onFeedEvent: (ev) =>
        setFeed((prev) => [...prev.slice(-12), ev]),
      onChatMessage: (msg) =>
        setChats((prev) => [...prev.slice(-24), msg]),
    });
    engineRef.current = engine;
    (window as unknown as { __viceEngine?: GameEngine }).__viceEngine = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Sync UI overlay state with pointer lock / player controls
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const anyOpen = phoneOpen || wheelOpen || chatOpen;
    engine.uiOverlayOpen = anyOpen;
    if (anyOpen) {
      engine.releasePointerLock();
    }
  }, [phoneOpen, wheelOpen, chatOpen]);

  // Global UI Hotkeys (Tab = Weapon Wheel, P = Phone, T = Chat)
  useEffect(() => {
    if (inMenu) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (chatOpen) return;
      if (e.code === 'Tab') {
        e.preventDefault();
        setWheelOpen(true);
      } else if (e.code === 'KeyP') {
        e.preventDefault();
        setPhoneOpen((prev) => !prev);
      } else if (e.code === 'KeyT') {
        e.preventDefault();
        setChatOpen(true);
      } else if (e.code === 'Escape') {
        setPhoneOpen(false);
        setWheelOpen(false);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        setWheelOpen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [inMenu, chatOpen]);

  const handleStart = (opts: {
    playerName: string;
    character: CharacterId;
    roomCode: string;
    botsEnabled: boolean;
  }) => {
    engineRef.current?.startSession(opts);
    setInMenu(false);
  };

  return (
    <div className="game-root">
      <div ref={mountRef} className="webgl-mount" />

      {inMenu ? (
        <MainMenu onStart={handleStart} />
      ) : (
        <>
          <HUD
            hud={hud}
            feed={feed}
            chats={chats}
            chatOpen={chatOpen}
            onOpenPhone={() => setPhoneOpen((p) => !p)}
            onToggleChat={(open) => setChatOpen(open)}
            onSendChat={(txt) => engineRef.current?.sendChat(txt)}
          />

          {wheelOpen && (
            <WeaponWheel
              currentWeapon={hud.currentWeapon}
              ammo={hud.ammo}
              onSelect={(w) => engineRef.current?.selectWeapon(w)}
            />
          )}

          {phoneOpen && (
            <PhoneUI
              hud={hud}
              onClose={() => setPhoneOpen(false)}
              onStartMission={(id) => engineRef.current?.startMission(id)}
              onDeliverVehicle={(vk) => engineRef.current?.requestVehicleDelivery(vk)}
              onBuyWeapon={(w) => engineRef.current?.buyWeaponOrAmmo(w)}
              onBuyArmor={() => engineRef.current?.buyBodyArmor()}
              onBribePolice={() => engineRef.current?.bribePolice()}
              onSwitchCharacter={(c) => engineRef.current?.triggerCharacterSwitch(c)}
              onSetWeather={(w) => engineRef.current?.setWeather(w)}
              onChangeLobby={(code) => engineRef.current?.network.connect(code)}
              onToggleBots={(en) => engineRef.current?.setBotsEnabled(en)}
            />
          )}
        </>
      )}
    </div>
  );
};
