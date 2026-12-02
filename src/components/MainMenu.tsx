import React, { useState } from 'react';
import { CharacterId } from '../types/game';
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onStart({ playerName, character, roomCode, botsEnabled });
  };

  return (
    <div className="menu-backdrop">
      <div className="menu-panel">
        <div className="menu-badge">SERVERLESS P2P MULTIPLAYER • AI LIVING WORLD</div>
        <h1 className="menu-title">
          LEONIDA <span>VI</span>
        </h1>
        <p className="menu-subtitle">
          VICE BEACH OPEN-WORLD SANDBOX — HEISTS, EXOTIC CARS, HELICOPTERS, BOATS &amp; LIVE P2P
        </p>

        <form onSubmit={handleSubmit} className="menu-form">
          <div className="menu-row">
            <div className="menu-field">
              <label>CALLSIGN / GAMERTAG</label>
              <input
                type="text"
                maxLength={16}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Enter callsign..."
              />
            </div>

            <div className="menu-field">
              <label>MULTIPLAYER LOBBY CODE</label>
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
            <label>SELECT PROTAGONIST (SWITCH ANYTIME WITH [V])</label>
            <div className="char-grid">
              <button
                type="button"
                className={`char-card ${character === 'lucia' ? 'active' : ''}`}
                onClick={() => setCharacter('lucia')}
              >
                <div className="char-avatar lucia-gradient">L</div>
                <div>
                  <div className="char-name">Lucia Caminos</div>
                  <div className="char-desc">Ocean Drive Specialist • Vault &amp; Street Ops</div>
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
                  <div className="char-desc">Keys Wheelman • Tactical &amp; Air Recon</div>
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
              Populate session with <strong>AI Rival Free-Roam Players</strong> + 70+ Pedestrians,
              Traffic &amp; VCPD Police (playable solo or with live online players)
            </span>
          </label>

          <button type="submit" className="enter-btn">
            ENTER LEONIDA ONLINE
          </button>
        </form>

        <div className="menu-features">
          <div>
            <Users size={15} /> Global WebRTC + Multi-Tab Sync
          </div>
          <div>
            <ShieldAlert size={15} /> 5-Star VCPD, SWAT &amp; Heli Pursuit
          </div>
          <div>
            <Radio size={15} /> 4 Live Synth Vice Radio Stations
          </div>
          <div>
            <Sparkles size={15} /> 4 Heists, Boats, Helis &amp; Customs
          </div>
        </div>
      </div>
    </div>
  );
};
