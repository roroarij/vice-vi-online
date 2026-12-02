import React, { useState } from 'react';
import { RADIO_STATIONS, WEAPONS } from '../constants/gameData';
import { ChatMessage, FeedEvent, HUDSnapshot } from '../types/game';
import { Minimap } from './Minimap';
import { Radio, Send, Smartphone, Star, Users } from 'lucide-react';

interface HUDProps {
  hud: HUDSnapshot;
  feed: FeedEvent[];
  chats: ChatMessage[];
  chatOpen: boolean;
  onOpenPhone: () => void;
  onToggleChat: (open: boolean) => void;
  onSendChat: (text: string) => void;
}

export const HUD: React.FC<HUDProps> = ({
  hud,
  feed,
  chats,
  chatOpen,
  onOpenPhone,
  onToggleChat,
  onSendChat,
}) => {
  const [draft, setDraft] = useState('');
  const weaponSpec = WEAPONS[hud.currentWeapon];
  const radioSpec = RADIO_STATIONS[hud.radio];

  const submitChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (draft.trim()) {
      onSendChat(draft);
      setDraft('');
    }
    onToggleChat(false);
  };

  return (
    <div className="hud-layer">
      {/* Center Aiming Crosshair */}
      {!hud.isWasted && (
        <div className={`crosshair ${hud.inVehicle ? 'vehicle' : ''}`}>
          <span />
        </div>
      )}

      {/* Top-Left Session Status, Event Feed & Multiplayer Chat */}
      <div className="hud-top-left">
        <div className="session-pill">
          <Users size={14} />
          <span>{hud.roomCode}</span>
          <span className="dot">•</span>
          <span>
            {hud.onlineCount} ONLINE{hud.botCount > 0 ? ` + ${hud.botCount} AI` : ''}
          </span>
          <span className="dot">•</span>
          <span>{hud.fps} FPS</span>
        </div>

        <div className="feed-stack">
          {feed.slice(-4).map((ev) => (
            <div key={ev.id} className="feed-item" style={{ borderLeftColor: ev.color }}>
              {ev.text}
            </div>
          ))}
        </div>

        <div className="chat-panel">
          <div className="chat-messages">
            {chats.slice(-5).map((m) => (
              <div key={m.id} className="chat-line">
                <strong style={{ color: m.senderColor }}>{m.sender}:</strong>{' '}
                <span>{m.text}</span>
              </div>
            ))}
          </div>
          {chatOpen ? (
            <form onSubmit={submitChat} className="chat-form">
              <input
                autoFocus
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') onToggleChat(false);
                }}
                placeholder="Send message to lobby..."
              />
              <button type="submit">
                <Send size={14} />
              </button>
            </form>
          ) : (
            <button
              type="button"
              className="chat-hint-btn"
              onClick={() => onToggleChat(true)}
            >
              [T] Lobby Chat
            </button>
          )}
        </div>
      </div>

      {/* Top-Right Wanted Stars, Cash & Equipped Weapon */}
      <div className="hud-top-right">
        <div className={`wanted-row ${hud.wantedSearching ? 'searching' : ''}`}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Star
              key={n}
              size={22}
              className={`wanted-star ${n <= hud.wanted ? 'active' : ''}`}
              fill={n <= hud.wanted ? '#facc15' : 'transparent'}
            />
          ))}
        </div>
        {hud.wanted > 0 && hud.wantedSearching && (
          <div className="evade-bar">
            <div
              style={{ width: `${(1 - hud.wantedCooldownRatio) * 100}%` }}
            />
          </div>
        )}

        <div className="cash-readout">${hud.cash.toLocaleString()}</div>

        <div className="weapon-readout">
          <span className="w-name">{weaponSpec.shortName}</span>
          <span className="w-ammo">
            {hud.currentWeapon === 'unarmed' ? 'MELEE' : `${hud.ammo[hud.currentWeapon] || 0}`}
          </span>
        </div>

        <div className="quick-actions-row">
          <button type="button" className="hud-chip-btn" onClick={onOpenPhone}>
            <Smartphone size={14} /> [P] Phone / Heists
          </button>
        </div>
      </div>

      {/* Top-Center Active Mission Objective Banner */}
      {hud.activeMission && (
        <div className="mission-hud-bar">
          <div className="mission-hud-header">
            <span className="m-tag">{hud.activeMission.title}</span>
            {hud.activeMission.progressText && (
              <span className="m-prog">{hud.activeMission.progressText}</span>
            )}
            {hud.activeMission.timerSeconds !== undefined && (
              <span className="m-timer">
                {Math.max(0, Math.ceil(hud.activeMission.timerSeconds))}s
              </span>
            )}
          </div>
          <div className="mission-hud-inst">{hud.activeMission.stageInstruction}</div>
        </div>
      )}

      {/* Nearby Interactive Prompt */}
      {hud.nearInteractPrompt && !hud.isWasted && (
        <div className="interact-prompt">{hud.nearInteractPrompt}</div>
      )}

      {/* Bottom-Left Rotating GPS Minimap */}
      <Minimap hud={hud} />

      {/* Bottom-Right Vehicle Speedometer, Radio & Controls Guide */}
      <div className="hud-bottom-right">
        {hud.inVehicle && (
          <div className="vehicle-cluster">
            <div className="radio-pill" style={{ borderColor: radioSpec.color }}>
              <Radio size={14} style={{ color: radioSpec.color }} />
              <span>{radioSpec.name}</span>
              <small>[R]</small>
            </div>
            <div className="speedo-box">
              <div className="veh-model">{hud.vehicleName}</div>
              <div className="speed-digits">
                <strong>{hud.speedMph}</strong> <span>MPH</span>
                {hud.vehicleKind === 'helicopter' && (
                  <em className="alt-badge">{hud.altitudeFt} FT</em>
                )}
              </div>
              <div className="veh-hp-track">
                <div style={{ width: `${hud.vehicleHealthRatio * 100}%` }} />
              </div>
            </div>
          </div>
        )}

        <div className="controls-strip">
          {hud.vehicleKind === 'helicopter' ? (
            <span>
              <b>SPACE</b> Climb • <b>CTRL/Q</b> Descend • <b>WASD</b> Fly • <b>F</b> Land/Exit
            </span>
          ) : hud.inVehicle ? (
            <span>
              <b>WASD</b> Drive • <b>SPACE</b> Drift • <b>SHIFT</b> Nitro • <b>R</b> Radio •{' '}
              <b>H</b> {hud.vehicleKind === 'police' ? 'Siren' : 'Horn'} • <b>F</b> Exit
            </span>
          ) : (
            <span>
              <b>WASD</b> Move • <b>SHIFT</b> Sprint • <b>LMB/RMB</b> Shoot/Aim • <b>F</b>{' '}
              Enter/Carjack • <b>TAB</b> Weapons • <b>P</b> Phone • <b>V</b> Switch Hero
            </span>
          )}
        </div>
      </div>

      {/* Cinematic MISSION PASSED Overlay */}
      {hud.missionBanner && (
        <div className="cinematic-banner passed">
          <h2>{hud.missionBanner.title}</h2>
          <p>{hud.missionBanner.subtitle}</p>
          {hud.missionBanner.reward && (
            <div className="banner-reward">+${hud.missionBanner.reward.toLocaleString()}</div>
          )}
        </div>
      )}

      {/* Cinematic WASTED Overlay */}
      {hud.isWasted && (
        <div className="cinematic-banner wasted">
          <h2>WASTED</h2>
          <p>Emergency Medical Services en route to Ocean Drive...</p>
        </div>
      )}
    </div>
  );
};
