import React, { useState } from 'react';
import { MISSIONS, VEHICLES, WEAPON_ORDER, WEAPONS } from '../constants/gameData';
import {
  CharacterId,
  HUDSnapshot,
  MissionId,
  VehicleKind,
  WeatherKind,
  WeaponId,
} from '../types/game';
import {
  Briefcase,
  Car,
  CloudSun,
  Crosshair,
  Globe,
  Shield,
  UserCheck,
  X,
} from 'lucide-react';

interface PhoneUIProps {
  hud: HUDSnapshot;
  onClose: () => void;
  onStartMission: (id: MissionId) => void;
  onDeliverVehicle: (kind: VehicleKind) => void;
  onBuyWeapon: (w: WeaponId) => void;
  onBuyArmor: () => void;
  onBribePolice: () => void;
  onSwitchCharacter: (c: CharacterId) => void;
  onSetWeather: (w: WeatherKind) => void;
  onChangeLobby: (roomCode: string) => void;
  onToggleBots: (enabled: boolean) => void;
}

type TabKey = 'missions' | 'vehicles' | 'weapons' | 'world' | 'lobby';

export const PhoneUI: React.FC<PhoneUIProps> = ({
  hud,
  onClose,
  onStartMission,
  onDeliverVehicle,
  onBuyWeapon,
  onBuyArmor,
  onBribePolice,
  onSwitchCharacter,
  onSetWeather,
  onChangeLobby,
  onToggleBots,
}) => {
  const [tab, setTab] = useState<TabKey>('missions');
  const [roomInput, setRoomInput] = useState(hud.roomCode);

  const vehicleKeys: VehicleKind[] = [
    'supercar',
    'sports',
    'muscle',
    'suv',
    'police',
    'boat',
    'helicopter',
  ];

  return (
    <div className="phone-wrapper">
      <div className="phone-device">
        <div className="phone-statusbar">
          <span>LEONIDA 5G</span>
          <span>{hud.clockText}</span>
          <button type="button" className="phone-close" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div className="phone-nav">
          <button
            type="button"
            className={tab === 'missions' ? 'active' : ''}
            onClick={() => setTab('missions')}
            title="Heists & Contracts"
          >
            <Briefcase size={16} />
            <span>Heists</span>
          </button>
          <button
            type="button"
            className={tab === 'vehicles' ? 'active' : ''}
            onClick={() => setTab('vehicles')}
            title="Vehicle Delivery"
          >
            <Car size={16} />
            <span>Rides</span>
          </button>
          <button
            type="button"
            className={tab === 'weapons' ? 'active' : ''}
            onClick={() => setTab('weapons')}
            title="Ammu-Nation & Fixer"
          >
            <Crosshair size={16} />
            <span>Arms</span>
          </button>
          <button
            type="button"
            className={tab === 'world' ? 'active' : ''}
            onClick={() => setTab('world')}
            title="Character & Weather"
          >
            <CloudSun size={16} />
            <span>World</span>
          </button>
          <button
            type="button"
            className={tab === 'lobby' ? 'active' : ''}
            onClick={() => setTab('lobby')}
            title="Multiplayer Lobby"
          >
            <Globe size={16} />
            <span>Online</span>
          </button>
        </div>

        <div className="phone-body">
          {tab === 'missions' && (
            <div className="phone-list">
              <div className="phone-section-title">FIXER CONTRACTS &amp; HEISTS</div>
              {MISSIONS.map((m) => (
                <div key={m.id} className="phone-card">
                  <div className="phone-card-head">
                    <strong>{m.title}</strong>
                    <span className="reward-pill">${m.reward.toLocaleString()}</span>
                  </div>
                  <p>{m.description}</p>
                  <button
                    type="button"
                    className="phone-action-btn"
                    onClick={() => {
                      onStartMission(m.id);
                      onClose();
                    }}
                  >
                    ACCEPT CONTRACT
                  </button>
                </div>
              ))}
            </div>
          )}

          {tab === 'vehicles' && (
            <div className="phone-list">
              <div className="phone-section-title">PEGASUS &amp; MECHANIC DELIVERY</div>
              {vehicleKeys.map((vk) => {
                const v = VEHICLES[vk];
                return (
                  <div key={vk} className="phone-card compact">
                    <div>
                      <strong>
                        {v.brand} {v.name}
                      </strong>
                      <div className="sub-meta">
                        {v.isAir ? 'AIRCRAFT' : v.isWater ? 'OFFSHORE BOAT' : 'LAND EXOTIC'}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="phone-action-btn small"
                      onClick={() => {
                        onDeliverVehicle(vk);
                        onClose();
                      }}
                    >
                      ${v.price.toLocaleString()}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'weapons' && (
            <div className="phone-list">
              <div className="phone-section-title">TACTICAL &amp; VCPD DISPATCH</div>
              <div className="phone-card compact">
                <div>
                  <strong>
                    <Shield size={13} /> Full Health &amp; Heavy Armor
                  </strong>
                  <div className="sub-meta">Instant tactical vest &amp; medkit</div>
                </div>
                <button type="button" className="phone-action-btn small" onClick={onBuyArmor}>
                  $500
                </button>
              </div>

              <div className="phone-card compact">
                <div>
                  <strong>Bribe VCPD Authorities</strong>
                  <div className="sub-meta">Clear all Wanted Stars immediately</div>
                </div>
                <button
                  type="button"
                  className="phone-action-btn small"
                  disabled={hud.wanted === 0}
                  onClick={onBribePolice}
                >
                  {hud.wanted === 0 ? 'CLEAN' : `$${hud.wanted * 600}`}
                </button>
              </div>

              {WEAPON_ORDER.filter((w) => w !== 'unarmed').map((w) => {
                const spec = WEAPONS[w];
                return (
                  <div key={w} className="phone-card compact">
                    <div>
                      <strong>{spec.name}</strong>
                      <div className="sub-meta">Owned Ammo: {hud.ammo[w] || 0} RDS</div>
                    </div>
                    <button
                      type="button"
                      className="phone-action-btn small"
                      onClick={() => onBuyWeapon(w)}
                    >
                      ${spec.price.toLocaleString()}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'world' && (
            <div className="phone-list">
              <div className="phone-section-title">
                <UserCheck size={14} /> SWITCH PROTAGONIST (SKY-CAM)
              </div>
              <div className="phone-btn-grid">
                <button
                  type="button"
                  className={`phone-grid-btn ${hud.character === 'lucia' ? 'active' : ''}`}
                  onClick={() => {
                    onSwitchCharacter('lucia');
                    onClose();
                  }}
                >
                  Lucia Caminos
                </button>
                <button
                  type="button"
                  className={`phone-grid-btn ${hud.character === 'jason' ? 'active' : ''}`}
                  onClick={() => {
                    onSwitchCharacter('jason');
                    onClose();
                  }}
                >
                  Jason Duval
                </button>
              </div>

              <div className="phone-section-title" style={{ marginTop: 12 }}>
                LEONIDA ATMOSPHERE &amp; WEATHER
              </div>
              <div className="phone-btn-grid">
                {(['sunset', 'sunny', 'night', 'rain'] as WeatherKind[]).map((wk) => (
                  <button
                    key={wk}
                    type="button"
                    className={`phone-grid-btn ${hud.weather === wk ? 'active' : ''}`}
                    onClick={() => onSetWeather(wk)}
                  >
                    {wk.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab === 'lobby' && (
            <div className="phone-list">
              <div className="phone-section-title">VICE ONLINE SESSION</div>
              <div className="phone-card">
                <div className="sub-meta">ACTIVE ROOM: {hud.roomCode}</div>
                <div style={{ marginTop: 4, fontSize: 13 }}>
                  Connected Humans: <strong>{hud.onlineCount}</strong> • AI Rivals:{' '}
                  <strong>{hud.botCount}</strong>
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                  <input
                    type="text"
                    value={roomInput}
                    onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
                    className="phone-input"
                    placeholder="Room code..."
                  />
                  <button
                    type="button"
                    className="phone-action-btn small"
                    onClick={() => onChangeLobby(roomInput)}
                  >
                    JOIN
                  </button>
                </div>
              </div>

              <div className="phone-card compact">
                <div>
                  <strong>AI Free-Roam Rival Bots</strong>
                  <div className="sub-meta">Keep world competitive when solo</div>
                </div>
                <button
                  type="button"
                  className="phone-action-btn small"
                  onClick={() => onToggleBots(!hud.botsEnabled)}
                >
                  {hud.botsEnabled ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
