# BISUE // LAB — Interactive WebGL & Kinetic Showcase

GitHub Pages 호스팅을 위해 설계된 **100% 클라이언트 사이드 WebGL2 · 커스텀 GLSL 셰이더 · 3D 물리 엔진 인터랙티브 아트 아카이브**입니다.

## ✨ 수록된 5개의 인터랙티브 공간

- **`00 // PORTAL` (`#/`)** — 마우스 움직임과 포털 카드 호버에 따라 형태와 스펙트럼이 실시간 변형되는 홀로그램 리퀴드 메탈 코어 & 3D 틸트 갤러리 허브
- **`01 // NEBULA` (`#/nebula`)** — **32,000개 커스텀 GLSL 파티클 모핑**(퀀텀 구체 ↔ 입체 `BISUE` 타이포 ↔ 나선 은하 ↔ 토러스 매듭 ↔ 유체 파동해) + 도메인 워핑 유체 배경 셰이더 + 마우스 소용돌이/블랙홀 응축/초신성 충격파
- **`02 // ODYSSEY` (`#/odyssey`)** — 스무스 스크롤·오토크루즈·하이퍼부스트로 3D 스플라인 레일을 비행하며 5개 초현실 건축 챕터를 관통하는 시네마틱 월드 투어
- **`03 // GRAVITY` (`#/gravity`)** — `cannon-es` 3D 강체 물리 엔진으로 입체 `BISUE` 타이포와 크롬·광학 굴절 유리 오브젝트를 마우스로 집어 던지고, 무중력·블랙홀·트램펄린·충격파 폭발을 실험하는 공간
- **`04 // COASTER` (`#/coaster`)** — 물리 대기 산란 하늘(`Sky`), 픽셀 단위 다중 바이옴 알파인 설산·침엽수림·잔물결 호수 위를 **스크롤과 실제 중력 가속 물리**로 질주하는 360도 수직 루프·배럴롤 리얼리스틱 3D 롤러코스터

## 🚀 로컬 실행 및 빌드

```bash
npm install
npm run dev
npm run build
```

## 🌐 GitHub Pages 배포 방법

1. 이 프로젝트를 GitHub 저장소 `main` 브랜치에 Push합니다.
2. GitHub 저장소의 **Settings → Pages → Build and deployment → Source**를 **`GitHub Actions`** 로 선택합니다.
3. 포함된 `.github/workflows/deploy.yml` 워크플로우가 자동으로 정적 번들(`dist/`)을 빌드하여 GitHub Pages에 배포합니다 (`base: './'` 및 해시 라우팅 적용으로 서브패스에서도 404 없이 완벽 동작).
