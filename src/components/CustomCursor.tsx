import React, { useEffect, useRef } from 'react';
import { CursorState } from '../types';

interface CustomCursorProps {
  cursorState: CursorState;
}

export const CustomCursor: React.FC<CustomCursorProps> = ({ cursorState }) => {
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const pos = useRef({ x: -100, y: -100 });
  const ringPos = useRef({ x: -100, y: -100 });
  const down = useRef(false);

  useEffect(() => {
    const isFinePointer = window.matchMedia('(pointer: fine)').matches;
    if (!isFinePointer) return;

    const onMove = (e: MouseEvent) => {
      pos.current.x = e.clientX;
      pos.current.y = e.clientY;
    };
    const onDown = () => {
      down.current = true;
    };
    const onUp = () => {
      down.current = false;
    };

    window.addEventListener('mousemove', onMove, { passive: true });
    window.addEventListener('mousedown', onDown);
    window.addEventListener('mouseup', onUp);

    let rafId = 0;
    const tick = () => {
      ringPos.current.x += (pos.current.x - ringPos.current.x) * 0.18;
      ringPos.current.y += (pos.current.y - ringPos.current.y) * 0.18;

      const vx = pos.current.x - ringPos.current.x;
      const vy = pos.current.y - ringPos.current.y;
      const speed = Math.min(1.35, Math.hypot(vx, vy) * 0.015);

      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${pos.current.x}px, ${pos.current.y}px, 0) translate(-50%, -50%) scale(${down.current ? 0.65 : 1})`;
      }
      if (ringRef.current) {
        const baseScale = cursorState.active ? 1.65 : down.current ? 0.8 : 1 + speed * 0.25;
        ringRef.current.style.transform = `translate3d(${ringPos.current.x}px, ${ringPos.current.y}px, 0) translate(-50%, -50%) scale(${baseScale})`;
      }

      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('mouseup', onUp);
    };
  }, [cursorState.active]);

  return (
    <div className="pointer-events-none fixed inset-0 z-[100] hidden md:block">
      {/* Outer Spring Ring */}
      <div
        ref={ringRef}
        className="fixed left-0 top-0 flex items-center justify-center rounded-full transition-[width,height,border-color,background-color] duration-200"
        style={{
          width: cursorState.active ? 48 : 36,
          height: cursorState.active ? 48 : 36,
          border: `1px solid ${cursorState.accent || 'rgba(148, 163, 184, 0.38)'}`,
          background: cursorState.active
            ? 'radial-gradient(circle, rgba(76,242,255,0.07) 0%, rgba(168,85,247,0.02) 100%)'
            : 'rgba(255,255,255,0.01)',
          boxShadow: 'none',
        }}
      >
        {cursorState.label && (
          <span
            className="absolute -top-5 whitespace-nowrap rounded-full bg-[#050711]/90 px-2 py-0.5 font-mono text-[8px] font-bold tracking-[0.18em] text-white border border-white/15 shadow-md"
            style={{ color: cursorState.accent || '#ffffff' }}
          >
            {cursorState.label}
          </span>
        )}
      </div>

      {/* Inner Precision Core */}
      <div
        ref={dotRef}
        className="fixed left-0 top-0 h-1.5 w-1.5 rounded-full bg-white/90"
      />
    </div>
  );
};
