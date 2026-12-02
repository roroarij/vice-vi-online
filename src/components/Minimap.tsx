import React, { useEffect, useRef } from 'react';
import {
  BEACH_START_X,
  ROAD_WIDTH,
  ROAD_X,
  ROAD_Z,
  WATER_START_X,
} from '../constants/gameData';
import { HUDSnapshot } from '../types/game';

interface MinimapProps {
  hud: HUDSnapshot;
}

export const Minimap: React.FC<MinimapProps> = ({ hud }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const scale = 0.62; // pixels per world meter

    ctx.clearRect(0, 0, w, h);
    ctx.save();

    // Clip rounded radar frame
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 14);
    ctx.clip();

    // Dark urban background
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    // Center on player & rotate with camera yaw so Up = Camera Forward!
    ctx.translate(w / 2, h / 2);
    ctx.rotate(hud.cameraYaw + Math.PI);
    ctx.scale(scale, scale);
    ctx.translate(-hud.playerPos.x, -hud.playerPos.z);

    // Beach Sand
    ctx.fillStyle = '#d6bc8b';
    ctx.fillRect(BEACH_START_X, -420, WATER_START_X - BEACH_START_X, 840);

    // Atlantic Ocean Water
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(WATER_START_X, -500, 550, 1000);

    // Offshore Cartel Mega-Yacht silhouette
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(334, -109, 22, 58);

    // Road Network
    ctx.fillStyle = '#334155';
    for (const rx of ROAD_X) {
      ctx.fillRect(rx - ROAD_WIDTH / 2, -330, ROAD_WIDTH, 660);
    }
    for (const rz of ROAD_Z) {
      ctx.fillRect(-330, rz - ROAD_WIDTH / 2, 468, ROAD_WIDTH);
    }

    // GPS Route Line to Active Mission Target
    if (hud.activeMission?.targetPos) {
      ctx.strokeStyle = '#d946ef';
      ctx.lineWidth = 5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(hud.playerPos.x, hud.playerPos.z);
      ctx.lineTo(hud.activeMission.targetPos.x, hud.activeMission.targetPos.z);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Draw Blips
    for (const e of hud.minimapEntities) {
      ctx.beginPath();
      if (e.kind === 'police') {
        ctx.fillStyle = Math.floor(Date.now() / 180) % 2 === 0 ? '#ef4444' : '#3b82f6';
        ctx.arc(e.x, e.z, 5.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'mission_target') {
        ctx.fillStyle = '#facc15';
        ctx.arc(e.x, e.z, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      } else if (e.kind === 'mission_start') {
        ctx.fillStyle = e.color || '#f43f5e';
        ctx.fillRect(e.x - 6, e.z - 6, 12, 12);
      } else if (e.kind === 'customs') {
        ctx.fillStyle = '#00e5ff';
        ctx.arc(e.x, e.z, 5.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'remote_player') {
        ctx.fillStyle = '#00e5ff';
        ctx.arc(e.x, e.z, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (e.kind === 'bot_player') {
        ctx.fillStyle = e.color || '#c084fc';
        ctx.arc(e.x, e.z, 5.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'hostile') {
        ctx.fillStyle = '#ef4444';
        ctx.arc(e.x, e.z, 5.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'heli' || e.kind === 'boat') {
        ctx.fillStyle = '#e2e8f0';
        ctx.arc(e.x, e.z, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();

    // Player Arrow in Center
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(hud.playerPos.rotY + hud.cameraYaw);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(6, 7);
    ctx.lineTo(0, 4);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Police Red/Blue Flash Border when Wanted
    if (hud.wanted > 0) {
      ctx.strokeStyle =
        Math.floor(Date.now() / 220) % 2 === 0
          ? 'rgba(239, 68, 68, 0.85)'
          : 'rgba(59, 130, 246, 0.85)';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, w - 4, h - 4);
    }
  }, [hud]);

  return (
    <div className="minimap-shell">
      <canvas ref={canvasRef} width={220} height={155} className="minimap-canvas" />
      <div className="vitals-bars">
        <div className="vital-track">
          <div
            className="vital-fill health"
            style={{ width: `${(hud.health / hud.maxHealth) * 100}%` }}
          />
        </div>
        <div className="vital-track">
          <div
            className="vital-fill armor"
            style={{ width: `${(hud.armor / hud.maxArmor) * 100}%` }}
          />
        </div>
        <div className="vital-track thin">
          <div className="vital-fill stamina" style={{ width: `${hud.stamina}%` }} />
        </div>
      </div>
      <div className="location-strip">
        <span className="street-label">{hud.streetName}</span>
        <span className="district-label">{hud.districtName}</span>
      </div>
    </div>
  );
};
