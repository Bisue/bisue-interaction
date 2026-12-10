import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CustomCursor } from './components/CustomCursor';
import { GlobalHUD } from './components/GlobalHUD';
import { PageGuideModal } from './components/PageGuideModal';
import { PortalHub } from './pages/PortalHub';
import { NebulaUniverse } from './pages/NebulaUniverse';
import { OdysseyTour } from './pages/OdysseyTour';
import { GravityPlayground } from './pages/GravityPlayground';
import { CursorState, EXPERIMENTS, RouteId } from './types';
import { soundEngine } from './utils/sound';

function parseHashRoute(): RouteId {
  const raw = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  if (raw === 'nebula' || raw === 'odyssey' || raw === 'gravity') {
    return raw;
  }
  return 'portal';
}

const AUTO_GUIDE_STORAGE_KEY = 'bisue_lab_disable_auto_guide';

export const App: React.FC = () => {
  const [route, setRoute] = useState<RouteId>(() => parseHashRoute());
  const [warpTarget, setWarpTarget] = useState<RouteId | null>(null);
  const [fps, setFps] = useState<number>(60);
  const [cursorState, setCursorState] = useState<CursorState>({
    label: '',
    active: false,
  });

  const [autoShowDisabled, setAutoShowDisabled] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(AUTO_GUIDE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const visitedPagesRef = useRef<Set<RouteId>>(new Set());
  const [guideOpen, setGuideOpen] = useState<boolean>(false);

  const transitioningRef = useRef(false);

  // Show guide modal automatically on first entry to each page (unless disabled)
  useEffect(() => {
    if (!visitedPagesRef.current.has(route)) {
      visitedPagesRef.current.add(route);
      if (!autoShowDisabled) {
        setGuideOpen(true);
      }
    }
  }, [route, autoShowDisabled]);

  const handleToggleAutoShow = useCallback((disable: boolean) => {
    setAutoShowDisabled(disable);
    try {
      if (disable) {
        window.localStorage.setItem(AUTO_GUIDE_STORAGE_KEY, '1');
      } else {
        window.localStorage.removeItem(AUTO_GUIDE_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const navigateTo = useCallback(
    (next: RouteId) => {
      if (next === route || transitioningRef.current) return;
      transitioningRef.current = true;
      soundEngine.playWarp();
      setWarpTarget(next);
      setCursorState({ label: '', active: false });

      window.setTimeout(() => {
        setGuideOpen(false);
        window.location.hash = next === 'portal' ? '#/' : `#/${next}`;
        setRoute(next);
      }, 340);

      window.setTimeout(() => {
        setWarpTarget(null);
        transitioningRef.current = false;
      }, 760);
    },
    [route]
  );

  // Sync browser back/forward hash navigation
  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHashRoute();
      setRoute(parsed);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Global keyboard shortcuts: Esc closes modal first (else Portal), 0 -> Portal, 1 -> Nebula, 2 -> Odyssey, 3 -> Gravity
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (guideOpen) {
          setGuideOpen(false);
          return;
        }
        navigateTo('portal');
      } else if (e.key === 'Enter' && guideOpen) {
        setGuideOpen(false);
      } else if (e.key === '0') {
        navigateTo('portal');
      } else if (e.key === '1') {
        navigateTo('nebula');
      } else if (e.key === '2') {
        navigateTo('odyssey');
      } else if (e.key === '3') {
        navigateTo('gravity');
      } else if (e.key === '?') {
        setGuideOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigateTo, guideOpen]);

  // Live FPS telemetry monitor
  useEffect(() => {
    let frames = 0;
    let last = performance.now();
    let rafId = 0;

    const loop = (now: number) => {
      frames++;
      if (now - last >= 600) {
        setFps(Math.min(144, Math.round((frames * 1000) / (now - last))));
        frames = 0;
        last = now;
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const targetMeta = warpTarget
    ? EXPERIMENTS.find((e) => e.id === warpTarget)
    : null;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#04050a] text-white">
      {/* Subtle Film Grain */}
      <div className="film-grain" />

      {/* Custom Magnetic Dual-Ring Cursor */}
      <CustomCursor cursorState={cursorState} />

      {/* Global Luxury Floating Navigation & Audio HUD */}
      <GlobalHUD
        activeRoute={route}
        onNavigate={navigateTo}
        onOpenGuide={() => setGuideOpen(true)}
        fps={fps}
        setCursorState={setCursorState}
      />

      {/* Per-Page First-Entry Interactive Guide Modal */}
      <PageGuideModal
        route={route}
        isOpen={guideOpen}
        autoShowDisabled={autoShowDisabled}
        onClose={() => setGuideOpen(false)}
        onToggleAutoShow={handleToggleAutoShow}
        setCursorState={setCursorState}
      />

      {/* Active WebGL Experience Viewport */}
      <main className="relative h-full w-full">
        {route === 'portal' && (
          <PortalHub onNavigate={navigateTo} setCursorState={setCursorState} />
        )}
        {route === 'nebula' && <NebulaUniverse setCursorState={setCursorState} />}
        {route === 'odyssey' && <OdysseyTour setCursorState={setCursorState} />}
        {route === 'gravity' && <GravityPlayground setCursorState={setCursorState} />}
      </main>

      {/* Dimensional Iridescent Warp Transition Overlay */}
      <div
        className={`pointer-events-none fixed inset-0 z-[80] flex flex-col items-center justify-center transition-opacity duration-300 ${
          warpTarget ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(15,19,38,0.96) 0%, rgba(4,5,10,0.99) 75%)',
        }}
      >
        {targetMeta && (
          <div className="flex flex-col items-center text-center">
            <span
              className="font-mono text-xs font-bold tracking-[0.35em]"
              style={{ color: targetMeta.accentHex }}
            >
              WARPING // DIMENSION {targetMeta.code}
            </span>
            <span className="mt-2 font-display text-3xl font-extrabold tracking-[0.14em] text-iridescent sm:text-5xl">
              {targetMeta.label}
            </span>
            <span className="mt-1.5 text-xs text-white/60">{targetMeta.korTitle}</span>
          </div>
        )}
      </div>
    </div>
  );
};

export default App;
