import React from 'react';
import {
  X,
  Compass,
  Sparkles,
  Orbit,
  Atom,
  MousePointerClick,
  Move,
  Zap,
  Layers,
  ChevronsUpDown,
  Rocket,
  Hand,
  Bomb,
} from 'lucide-react';
import { CursorState, EXPERIMENTS, RouteId } from '../types';
import { soundEngine } from '../utils/sound';

interface GuideStep {
  icon: React.ReactNode;
  title: string;
  desc: string;
}

interface PageGuideContent {
  badge: string;
  headline: string;
  summary: string;
  steps: GuideStep[];
  shortcutTip: string;
}

const GUIDE_CONTENT: Record<RouteId, PageGuideContent> = {
  portal: {
    badge: '00 // ARCHIVE PORTAL GUIDE',
    headline: '인터랙티브 포털 로비',
    summary:
      '중앙의 커스텀 GLSL 리퀴드 메탈 코어와 3개의 실험실 차원을 연결하는 메인 허브입니다. 마우스 움직임과 카드 탐색에 따라 공간의 파동과 색채가 실시간으로 반응합니다.',
    steps: [
      {
        icon: <Layers className="h-4 w-4 text-cyan-300" />,
        title: '3D 틸트 카드 & 실시간 셰이더 프리뷰',
        desc: '하단 3개의 실험실 카드 위에 마우스를 올리면, 중앙 3D 코어의 파동 주파수와 컬러 스펙트럼이 해당 공간의 테마로 미리 변형됩니다.',
      },
      {
        icon: <MousePointerClick className="h-4 w-4 text-violet-300" />,
        title: '코어 에너지 증폭 (클릭 · 홀드)',
        desc: '배경 공간을 마우스로 클릭하고 누르고 있으면 중앙 코어의 변위와 자이로 링 회전 속도가 증폭됩니다.',
      },
      {
        icon: <Compass className="h-4 w-4 text-rose-300" />,
        title: '즉시 차원 이동 & 신스 사운드',
        desc: '상단 내비게이션 바 또는 우측 상단 SOUND 버튼을 켜면 모든 인터랙션에 반응하는 실시간 Web Audio 신스 사운드를 함께 즐길 수 있습니다.',
      },
    ],
    shortcutTip: '키보드 [1] NEBULA • [2] ODYSSEY • [3] GRAVITY 즉시 워프',
  },
  nebula: {
    badge: '01 // NEBULA UNIVERSE GUIDE',
    headline: '파티클 모핑 & 유체 셰이더 유니버스',
    summary:
      '32,000개의 커스텀 GLSL 파티클과 도메인 워핑(Domain-Warped) 유체 배경 셰이더가 마우스 역장과 충격파에 실시간으로 반응하는 디지털 우주입니다.',
    steps: [
      {
        icon: <Move className="h-4 w-4 text-cyan-300" />,
        title: '마우스 유체 소용돌이 & 역장 모드',
        desc: '커서를 움직여 파티클에 흐름을 만들고, 하단 툴바에서 VORTEX(소용돌이), REPULSE(반발 방어막), GRAVITY(중력장) 모드를 전환해 보세요.',
      },
      {
        icon: <Zap className="h-4 w-4 text-rose-300" />,
        title: '블랙홀 응축 & 초신성 충격파',
        desc: '화면을 클릭·홀드하면 파티클이 블랙홀처럼 강하게 응축되며, 마우스를 떼거나 [Space] 키를 누르면 구형 충격파가 폭발합니다.',
      },
      {
        icon: <Sparkles className="h-4 w-4 text-indigo-300" />,
        title: '5가지 3D 형태 모핑 & 컬러 스펙트럼',
        desc: '하단 도크 버튼(또는 [Q][W][E][R][T] 키)으로 구체, 입체 BISUE 타이포, 나선 은하, 토러스 매듭, 유체 파동해로 부드럽게 변형할 수 있습니다.',
      },
    ],
    shortcutTip: '[Q~T] 형태 모핑 • [Space] 충격파 폭발 • 상단 [0] 로비 복귀',
  },
  odyssey: {
    badge: '02 // CINEMATIC ODYSSEY GUIDE',
    headline: '스크롤 시네마틱 3D 월드 투어',
    summary:
      '3D 스플라인(Catmull-Rom) 카메라 레일을 타고 흑요석 모놀리스부터 하이퍼드라이브 터널까지 5개의 초현실 건축 챕터를 관통하는 시네마틱 투어입니다.',
    steps: [
      {
        icon: <ChevronsUpDown className="h-4 w-4 text-fuchsia-300" />,
        title: '스무스 스크롤 비행 & 패럴랙스',
        desc: '마우스 휠, 트랙패드, 또는 방향키(↑/↓)로 전진·후진 비행하며, 커서 위치에 따라 카메라 시선과 기울기(Roll)가 입체적으로 반응합니다.',
      },
      {
        icon: <Rocket className="h-4 w-4 text-amber-200" />,
        title: '오토 크루즈 & 하이퍼 부스트',
        desc: '우측 하단 AUTO-CRUISE로 자동 유람 비행을 켜거나, HOLD BOOST 버튼을 누르고 있으면 시야각(FOV)이 확장되며 고속 비행합니다.',
      },
      {
        icon: <Orbit className="h-4 w-4 text-cyan-300" />,
        title: '챕터 레일 스크러버',
        desc: '화면 우측의 CH.01 ~ CH.05 네비게이터를 클릭하면 원하는 건축 챕터 구간으로 즉시 이동할 수 있습니다.',
      },
    ],
    shortcutTip: '[마우스 휠 / ↑↓] 전후 비행 • 우측 도트 클릭 시 챕터 직행',
  },
  gravity: {
    badge: '03 // GRAVITY & KINETIC GUIDE',
    headline: '3D 물리 엔진 놀이터 & 키네틱 타이포',
    summary:
      '실시간 3D 강체 물리 엔진(cannon-es)과 배경 키네틱 타이포그래피가 결합된 공간입니다. 투명 유리 오브젝트 너머로 배경 타이포가 실제로 광학 굴절됩니다.',
    steps: [
      {
        icon: <Hand className="h-4 w-4 text-amber-200" />,
        title: '3D 글자 & 오브젝트 집어 던지기',
        desc: '입체 B·I·S·U·E 블록이나 도형을 마우스로 직접 클릭·드래그해 휘두르고 다른 오브젝트를 향해 세게 집어 던져 보세요.',
      },
      {
        icon: <Bomb className="h-4 w-4 text-rose-300" />,
        title: '빈 공간 클릭 충격파 & 대폭발',
        desc: '오브젝트가 없는 배경을 클릭하면 그 지점에서 충격파가 터지며, 하단 EXPLODE 버튼이나 [Space] 키로 전체 폭발을 일으킬 수 있습니다.',
      },
      {
        icon: <Atom className="h-4 w-4 text-violet-300" />,
        title: '무중력 · 블랙홀 · 초탄성 모드',
        desc: '하단 도크에서 EARTH 1G, ZERO-G(무중력), BLACK HOLE(중앙 자기장 회오리), HYPER BOUNCE 모드를 바꾸고 새 오브젝트를 소환해 보세요.',
      },
    ],
    shortcutTip: '[드래그] 집어 던지기 • [빈 곳 클릭 / Space] 충격파 폭발',
  },
};

interface PageGuideModalProps {
  route: RouteId;
  isOpen: boolean;
  autoShowDisabled: boolean;
  onClose: () => void;
  onToggleAutoShow: (disable: boolean) => void;
  setCursorState: React.Dispatch<React.SetStateAction<CursorState>>;
}

export const PageGuideModal: React.FC<PageGuideModalProps> = ({
  route,
  isOpen,
  autoShowDisabled,
  onClose,
  onToggleAutoShow,
  setCursorState,
}) => {
  if (!isOpen) return null;

  const content = GUIDE_CONTENT[route];
  const meta = EXPERIMENTS.find((e) => e.id === route) ?? EXPERIMENTS[0];

  const handleClose = () => {
    soundEngine.playHover();
    setCursorState({ label: '', active: false });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-modal-title"
    >
      {/* Dimmed Backdrop (click to close) */}
      <div
        onClick={handleClose}
        className="absolute inset-0 bg-[#03040a]/72 backdrop-blur-md transition-opacity"
      />

      {/* Modal Card */}
      <div className="relative z-10 w-full max-w-lg overflow-hidden rounded-3xl glass-panel border-iridescent p-6 shadow-[0_24px_80px_rgba(0,0,0,0.85)] sm:p-7">
        {/* Subtle Top Accent Glow */}
        <div
          className="pointer-events-none absolute -top-24 left-1/2 h-44 w-72 -translate-x-1/2 rounded-full opacity-20 blur-3xl"
          style={{ backgroundColor: meta.accentHex }}
        />

        {/* Header */}
        <div className="relative flex items-start justify-between gap-4">
          <div>
            <span
              className="font-mono text-[10px] font-bold tracking-[0.24em]"
              style={{ color: meta.accentHex }}
            >
              {content.badge}
            </span>
            <h2
              id="guide-modal-title"
              className="mt-1 break-keep font-display text-xl font-extrabold tracking-tight text-white sm:text-2xl"
            >
              {content.headline}
            </h2>
          </div>

          <button
            type="button"
            onClick={handleClose}
            onMouseEnter={() => setCursorState({ label: 'CLOSE', active: true, accent: meta.accentHex })}
            onMouseLeave={() => setCursorState({ label: '', active: false })}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.05] text-white/65 transition hover:border-white/25 hover:bg-white/10 hover:text-white"
            aria-label="가이드 모달 닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Summary */}
        <p className="relative mt-2.5 break-keep text-xs leading-relaxed text-slate-300/85 sm:text-[13px]">
          {content.summary}
        </p>

        {/* 3 Interaction Guide Rows */}
        <div className="relative mt-5 space-y-2.5">
          {content.steps.map((step, i) => (
            <div
              key={i}
              className="flex items-start gap-3.5 rounded-2xl border border-white/[0.06] bg-white/[0.03] p-3.5"
            >
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#080b16]">
                {step.icon}
              </div>
              <div>
                <div className="break-keep text-xs font-bold text-white sm:text-[13px]">
                  {step.title}
                </div>
                <p className="mt-0.5 break-keep text-[11px] leading-relaxed text-slate-300/75 sm:text-xs">
                  {step.desc}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Shortcut Bar */}
        <div className="relative mt-4 rounded-xl border border-white/[0.06] bg-black/30 px-3.5 py-2 text-center font-mono text-[10px] tracking-wider text-slate-300/75">
          {content.shortcutTip}
        </div>

        {/* Footer: Auto-show opt-out toggle & Primary Enter Button */}
        <div className="relative mt-5 flex flex-col-reverse gap-3 border-t border-white/[0.08] pt-4 sm:flex-row sm:items-center sm:justify-between">
          <label
            onMouseEnter={() => setCursorState({ label: 'OPT', active: true })}
            onMouseLeave={() => setCursorState({ label: '', active: false })}
            className="inline-flex items-center gap-2 text-xs text-slate-300/75 select-none hover:text-white"
          >
            <input
              type="checkbox"
              checked={autoShowDisabled}
              onChange={(e) => onToggleAutoShow(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-white/25 bg-white/10 accent-cyan-400"
            />
            <span>페이지 진입 시 자동 안내 끄기</span>
          </label>

          <button
            type="button"
            onClick={handleClose}
            onMouseEnter={() => setCursorState({ label: 'START', active: true, accent: meta.accentHex })}
            onMouseLeave={() => setCursorState({ label: '', active: false })}
            className="inline-flex items-center justify-center rounded-full border border-white/20 bg-white/12 px-5 py-2 font-mono text-xs font-bold tracking-wider text-white transition hover:border-white/40 hover:bg-white/20"
          >
            체험 시작하기 [ESC]
          </button>
        </div>
      </div>
    </div>
  );
};
