import React, { useState } from 'react';
import { Volume2, VolumeX, Maximize2, Minimize2, Sparkles, Compass, Orbit, Atom, CircleHelp } from 'lucide-react';
import { CursorState, EXPERIMENTS, RouteId } from '../types';
import { soundEngine } from '../utils/sound';

interface GlobalHUDProps {
  activeRoute: RouteId;
  onNavigate: (route: RouteId) => void;
  onOpenGuide: () => void;
  fps: number;
  setCursorState: React.Dispatch<React.SetStateAction<CursorState>>;
}

const ROUTE_ICONS: Record<RouteId, React.ReactNode> = {
  portal: <Compass className="h-3.5 w-3.5" />,
  nebula: <Sparkles className="h-3.5 w-3.5" />,
  odyssey: <Orbit className="h-3.5 w-3.5" />,
  gravity: <Atom className="h-3.5 w-3.5" />,
};

export const GlobalHUD: React.FC<GlobalHUDProps> = ({
  activeRoute,
  onNavigate,
  onOpenGuide,
  fps,
  setCursorState,
}) => {
  const [soundOn, setSoundOn] = useState(soundEngine.isEnabled());
  const [isFullscreen, setIsFullscreen] = useState(false);

  const handleToggleSound = () => {
    const next = soundEngine.toggle();
    setSoundOn(next);
  };

  const handleToggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.();
      setIsFullscreen(false);
    }
  };

  const currentExp = EXPERIMENTS.find((e) => e.id === activeRoute) ?? EXPERIMENTS[0];

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-50 flex items-center justify-between px-4 py-3.5 sm:px-7 sm:py-5">
      {/* Brand + Live Telemetry */}
      <button
        type="button"
        onClick={() => onNavigate('portal')}
        onMouseEnter={() => {
          soundEngine.playHover();
          setCursorState({ label: 'HUB', active: true, accent: '#4cf2ff' });
        }}
        onMouseLeave={() => setCursorState({ label: '', active: false })}
        className="pointer-events-auto group flex items-center gap-3 rounded-full glass-pill px-3.5 py-2 transition hover:border-cyan-400/40"
        aria-label="BISUE LAB 메인 포털로 이동"
      >
        <span className="relative flex h-2.5 w-2.5 items-center justify-center">
          <span
            className="relative inline-flex h-2 w-2 rounded-full opacity-90"
            style={{ backgroundColor: currentExp.accentHex }}
          />
        </span>
        <span className="font-display text-sm font-extrabold tracking-[0.22em] text-white">
          BISUE <span className="text-white/40">//</span> LAB
        </span>
        <span className="hidden border-l border-white/10 pl-3 font-mono text-[10px] tracking-widest text-cyan-300/80 lg:inline-block">
          {fps} FPS • WEBGL2
        </span>
      </button>

      {/* Central Experiment Switcher Dock */}
      <nav
        aria-label="인터랙션 실험실 내비게이션"
        className="pointer-events-auto flex items-center gap-1 rounded-full glass-panel p-1.5"
      >
        {EXPERIMENTS.map((exp) => {
          const isActive = exp.id === activeRoute;
          return (
            <button
              key={exp.id}
              type="button"
              onClick={() => onNavigate(exp.id)}
              onMouseEnter={() => {
                soundEngine.playHover();
                setCursorState({ label: exp.code, active: true, accent: exp.accentHex });
              }}
              onMouseLeave={() => setCursorState({ label: '', active: false })}
              className={`relative flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-[11px] font-medium tracking-wider transition-all duration-300 sm:px-4 ${
                isActive
                  ? 'bg-white/12 text-white'
                  : 'text-white/55 hover:bg-white/5 hover:text-white/90'
              }`}
            >
              {isActive && (
                <span
                  className="absolute inset-x-3 -bottom-[1px] h-[2px] rounded-full"
                  style={{
                    background: `linear-gradient(90deg, transparent, ${exp.accentHex}, transparent)`,
                  }}
                />
              )}
              <span style={{ color: isActive ? exp.accentHex : undefined }}>
                {ROUTE_ICONS[exp.id]}
              </span>
              <span className="hidden opacity-50 md:inline">{exp.code}</span>
              <span className={isActive ? 'inline' : 'hidden sm:inline'}>{exp.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Right Guide, Audio Synth & Fullscreen Controls */}
      <div className="pointer-events-auto flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            soundEngine.playHover();
            onOpenGuide();
          }}
          onMouseEnter={() => {
            setCursorState({ label: 'GUIDE', active: true, accent: '#38bdf8' });
          }}
          onMouseLeave={() => setCursorState({ label: '', active: false })}
          className="flex h-9 items-center gap-1.5 rounded-full glass-pill px-3 font-mono text-[11px] tracking-wider text-white/70 transition hover:border-white/25 hover:text-white"
          aria-label="현재 페이지 조작 가이드 열기"
        >
          <CircleHelp className="h-3.5 w-3.5 text-cyan-300/85" />
          <span className="hidden lg:inline">GUIDE</span>
        </button>

        <button
          type="button"
          onClick={handleToggleSound}
          onMouseEnter={() => {
            setCursorState({ label: 'AUDIO', active: true, accent: '#a855f7' });
          }}
          onMouseLeave={() => setCursorState({ label: '', active: false })}
          className={`flex h-9 items-center gap-2 rounded-full glass-pill px-3.5 font-mono text-[11px] tracking-wider transition ${
            soundOn
              ? 'border-cyan-400/45 text-cyan-200 shadow-[0_0_18px_rgba(76,242,255,0.2)]'
              : 'text-white/55 hover:border-white/25 hover:text-white'
          }`}
          aria-label={soundOn ? '사운드 끄기' : '인터랙티브 신스 사운드 켜기'}
        >
          {soundOn ? <Volume2 className="h-3.5 w-3.5 text-cyan-300" /> : <VolumeX className="h-3.5 w-3.5" />}
          <span className="hidden md:inline">{soundOn ? 'SYNTH ON' : 'SOUND'}</span>
        </button>

        <button
          type="button"
          onClick={handleToggleFullscreen}
          onMouseEnter={() => {
            soundEngine.playHover();
            setCursorState({ label: 'VIEW', active: true, accent: '#f43f8e' });
          }}
          onMouseLeave={() => setCursorState({ label: '', active: false })}
          className="hidden h-9 w-9 items-center justify-center rounded-full glass-pill text-white/60 transition hover:border-white/25 hover:text-white sm:flex"
          aria-label="전체화면 전환"
        >
          {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>
      </div>
    </header>
  );
};
