import React, { useRef, useState } from 'react';
import { clientToLocal } from '../game/viewport';

interface MobileJoystickProps {
  onMove: (dx: number, dy: number) => void;
}

export const MobileJoystick: React.FC<MobileJoystickProps> = ({ onMove }) => {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0, active: false });

  const maxRadius = 38;

  const updateFromPoint = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const local = clientToLocal(el, clientX, clientY);
    const cx = el.clientWidth / 2;
    const cy = el.clientHeight / 2;
    const dx = local.x - cx;
    const dy = local.y - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxRadius, dist);
    const angle = Math.atan2(dy, dx);
    const kx = dist > 0 ? Math.cos(angle) * clamped : 0;
    const ky = dist > 0 ? Math.sin(angle) * clamped : 0;

    setKnob({ x: kx, y: ky, active: true });
    onMove(kx / maxRadius, ky / maxRadius);
  };

  const reset = () => {
    activePointerId.current = null;
    setKnob({ x: 0, y: 0, active: false });
    onMove(0, 0);
  };

  return (
    <div
      ref={baseRef}
      onPointerDown={(e) => {
        e.stopPropagation();
        activePointerId.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        updateFromPoint(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (activePointerId.current !== e.pointerId) return;
        e.stopPropagation();
        updateFromPoint(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (activePointerId.current !== e.pointerId) return;
        e.stopPropagation();
        reset();
      }}
      onPointerCancel={(e) => {
        if (activePointerId.current !== e.pointerId) return;
        e.stopPropagation();
        reset();
      }}
      className="relative flex h-[112px] w-[112px] short-landscape:h-[94px] short-landscape:w-[94px] touch-none items-center justify-center rounded-full border-2 border-slate-500/60 bg-[#0F1419]/55 backdrop-blur-xs"
      aria-label="Cần điều khiển di chuyển"
    >
      <div className="pointer-events-none h-10 w-10 short-landscape:h-8 short-landscape:w-8 rounded-full border border-slate-600/50" />
      <div
        className={`pointer-events-none absolute h-12 w-12 short-landscape:h-10 short-landscape:w-10 rounded-full border-2 transition-colors ${
          knob.active
            ? 'border-amber-400 bg-amber-500/40'
            : 'border-slate-400/70 bg-slate-700/70'
        }`}
        style={{
          transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
        }}
      />
    </div>
  );
};
