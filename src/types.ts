export type RouteId = 'portal' | 'nebula' | 'odyssey' | 'gravity' | 'coaster';

export interface ExperimentMeta {
  id: RouteId;
  code: string;
  label: string;
  title: string;
  korTitle: string;
  subtitle: string;
  techBadge: string;
  accent: string;
  accentHex: string;
  secondaryHex: string;
}

export const EXPERIMENTS: ExperimentMeta[] = [
  {
    id: 'portal',
    code: '00',
    label: 'PORTAL',
    title: 'ARCHIVE HUB',
    korTitle: '인터랙티브 포털 로비',
    subtitle: '홀로그램 리퀴드 셰이더 코어와 3개의 차원을 연결하는 메인 전시장',
    techBadge: 'GLSL IRIDESCENCE • BLOOM',
    accent: 'from-cyan-300 via-violet-400 to-rose-400',
    accentHex: '#4cf2ff',
    secondaryHex: '#a855f7',
  },
  {
    id: 'nebula',
    code: '01',
    label: 'NEBULA',
    title: 'PARTICLE & FLUID UNIVERSE',
    korTitle: '파티클 모핑 & 유체 셰이더 유니버스',
    subtitle: '32,000개의 커스텀 GLSL 파티클 모핑과 실시간 마우스 중력장·블랙홀 충격파',
    techBadge: '32K GPGPU SHADER • CURL FLUID',
    accent: 'from-cyan-300 via-sky-400 to-indigo-400',
    accentHex: '#38bdf8',
    secondaryHex: '#818cf8',
  },
  {
    id: 'odyssey',
    code: '02',
    label: 'ODYSSEY',
    title: 'CINEMATIC 3D WORLD TOUR',
    korTitle: '스크롤 시네마틱 3D 월드 투어',
    subtitle: '스무스 스크롤 카메라 레일을 타고 5개의 초현실 3D 아키텍처 챕터를 관통하는 여정',
    techBadge: 'SPLINE CAMERA • 5 CHAPTERS',
    accent: 'from-violet-300 via-fuchsia-400 to-rose-400',
    accentHex: '#c084fc',
    secondaryHex: '#f43f8e',
  },
  {
    id: 'gravity',
    code: '03',
    label: 'GRAVITY',
    title: '3D PHYSICS & KINETIC LAB',
    korTitle: '3D 물리 엔진 놀이터 & 키네틱 타이포',
    subtitle: '크롬·유리 입체 타이포와 오브젝트를 집어 던지고 무중력·블랙홀·폭발을 실험하는 공간',
    techBadge: 'RIGID-BODY 3D • KINETIC TYPO',
    accent: 'from-amber-200 via-rose-400 to-violet-400',
    accentHex: '#fb7185',
    secondaryHex: '#fef08a',
  },
  {
    id: 'coaster',
    code: '04',
    label: 'COASTER',
    title: 'ALPINE HYPER COASTER',
    korTitle: '리얼리스틱 3D 롤러코스터',
    subtitle: '산악 호수와 숲을 배경으로 80도 급강하, 360도 수직 루프, 배럴롤 레일을 스크롤로 질주',
    techBadge: 'REALISTIC SKY & WATER • 360° LOOP',
    accent: 'from-amber-200 via-sky-300 to-emerald-300',
    accentHex: '#38bdf8',
    secondaryHex: '#f59e0b',
  },
];

export type CursorState = {
  label: string;
  active: boolean;
  accent?: string;
};
