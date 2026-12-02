import React from 'react';
import { WEAPON_ORDER, WEAPONS } from '../constants/gameData';
import { WeaponId } from '../types/game';

interface WeaponWheelProps {
  currentWeapon: WeaponId;
  ammo: Record<WeaponId, number>;
  onSelect: (w: WeaponId) => void;
}

export const WeaponWheel: React.FC<WeaponWheelProps> = ({
  currentWeapon,
  ammo,
  onSelect,
}) => {
  const activeSpec = WEAPONS[currentWeapon];

  return (
    <div className="wheel-overlay">
      <div className="wheel-circle">
        <div className="wheel-center">
          <div className="wheel-weapon-title">{activeSpec.name}</div>
          <div className="wheel-weapon-stat">DMG {activeSpec.damage} • RNG {activeSpec.range}m</div>
        </div>
        {WEAPON_ORDER.map((wId, idx) => {
          const angle = (idx / WEAPON_ORDER.length) * Math.PI * 2 - Math.PI / 2;
          const r = 128;
          const x = Math.cos(angle) * r;
          const y = Math.sin(angle) * r;
          const spec = WEAPONS[wId];
          const isSelected = currentWeapon === wId;
          return (
            <button
              key={wId}
              type="button"
              className={`wheel-slot ${isSelected ? 'selected' : ''}`}
              style={{
                transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`,
              }}
              onMouseEnter={() => onSelect(wId)}
              onClick={() => onSelect(wId)}
            >
              <span className="slot-key">[{idx + 1}]</span>
              <span className="slot-name">{spec.shortName}</span>
              <span className="slot-ammo">
                {wId === 'unarmed' ? '∞' : `${ammo[wId] || 0} RDS`}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
