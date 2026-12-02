import React, { useEffect, useState } from 'react';
import { CharacterId } from '../types/game';
import { assetRegistry } from '../engine/AssetManager';
import { Radio, ShieldAlert, Sparkles, Users } from 'lucide-react';

interface MainMenuProps {
  onStart: (opts: {
    playerName: string;
    character: CharacterId;
    roomCode: string;
    botsEnabled: boolean;
  }) => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({ onStart }) => {
  const [playerName, setPlayerName] = useState(
    () => `Vice_${Math.floor(100 + Math.random() * 899)}`
  );
  const [character, setCharacter] = useState<CharacterId>('lucia');
  const [roomCode, setRoomCode] = useState('VICE-GLOBAL');
  const [botsEnabled, setBotsEnabled] = useState(true);
  const [loadPct, setLoadPct] = useState<number>(assetRegistry.loaded ? 100 : 12);

  useEffect(() => {
    assetRegistry.loadAll((pct) => setLoadPct(pct)).catch(() => setLoadPct(100));
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onStart({ playerName, character, roomCode, botsEnabled });
  };

  return (
    <div className="menu-backdrop">
      <div className="menu-panel">
        <div className="menu-badge">LEONIDA STATE • ONLINE &amp; SOLO SANDBOX</div>
        <h1 className="menu-title">
          GRAND LEONIDA <span>VI</span>
        </h1>
        <p className="menu-subtitle">
          VICE BEACH &amp; BRICKELL — RIGGED 3D CHARACTERS, SCULPTED EXOTICS, HEISTS &amp; P2P ONLINE
        </p>

        <form onSubmit={handleSubmit} className="menu-form">
          <div className="menu-row">
            <div className="menu-field">
              <label>SOCIAL CALLSIGN</label>
              <input
                type="text"
                maxLength={16}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Enter callsign..."
              />
            </div>

            <div className="menu-field">
              <label>SESSION CODE</label>
              <input
                type="text"
                maxLength={18}
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                placeholder="VICE-GLOBAL"
              />
            </div>
          </div>

          <div className="menu-field">
            <label>PROTAGONIST (SWITCH ANYTIME WITH [V])</label>
            <div className="char-grid">
              <button
                type="button"
                className={`char-card ${character === 'lucia' ? 'active' : ''}`}
                onClick={() => setCharacter('lucia')}
              >
                <div className="char-avatar lucia-gradient">L</div>
                <div>
                  <div className="char-name">Lucia Caminos</div>
                  <div className="char-desc">Ocean Drive • Vault &amp; Street Specialist</div>
                </div>
              </button>

              <button
                type="button"
                className={`char-card ${character === 'jason' ? 'active' : ''}`}
                onClick={() => setCharacter('jason')}
              >
                <div className="char-avatar jason-gradient">J</div>
                <div>
                  <div className="char-name">Jason Duval</div>
                  <div className="char-desc">Leonida Keys • Tactical &amp; Air Recon</div>
                </div>
              </button>
            </div>
          </div>

          <label className="bot-toggle">
            <input
              type="checkbox"
              checked={botsEnabled}
              onChange={(e) => setBotsEnabled(e.target.checked)}
            />
            <span>
              Enable <strong>AI Free-Roam Rival Players</strong> + Autonomous Pedestrians, Road
              Traffic &amp; 5-Star VCPD Tactical Response
            </span>
          </label>

          <button type="submit" className="enter-btn">
            {loadPct < 100
              ? `STREAMING 3D MODELS (${loadPct}%) — ENTER LEONIDA`
              : 'ENTER LEONIDA ONLINE'}
          </button>
        </form>

        <div className="menu-features">
          <div>
            <Users size={14} /> Global WebRTC + Multi-Tab Sync
          </div>
          <div>
            <ShieldAlert size={14} /> 5-Star VCPD, SWAT &amp; Air Support
          </div>
          <div>
            <Radio size={14} /> 4 Live In-Car Radio Stations
          </div>
          <div>
            <Sparkles size={14} /> PBR Clearcoat, Wet Roads &amp; IBL
          </div>
        </div>
      </div>
    </div>
  );
};
