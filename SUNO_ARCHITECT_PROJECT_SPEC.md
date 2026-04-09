# Suno Architect: 최종 통합 프로젝트 명세서 (Project Full Spec)

이 문서는 **Suno Architect V5.1**의 전반적인 아키텍처, 핵심 로직, UI/UX 디자인 가이드 및 향후 유지보수를 위한 모든 정보를 담고 있습니다. 새로운 채팅 세션에서 작업 시 이 파일을 가장 먼저 참조하십시오.

---

## 🚀 1. 프로젝트 개요 & 비전
- **목표**: Suno AI 사용자를 위한 전문가급 음악 기획 및 프롬프트 생성 엔진.
- **핵심 가치**: 사용자 경험의 단순화(One-click analysis)와 출력 품질의 극대화(Billboard quality).
- **플랫폼**: 데스크탑(`index.html`) 및 모바일(`Suno_Architect_Mobile.html`) 통합 지원.

## 🛠 2. 기술 아키텍처 (Tech Stack)
- **Frontend**: 순수 HTML5, CSS3 (Vanilla), JavaScript (ES6+).
- **AI Core**: Google Gemini API (`v1beta` 엔드포인트 고정).
- **Design**: Glassmorphism 기반의 현대적 UI, FontAwesome 아이콘 시스템.
- **Storage**: `LocalStorage`와 `MemoryStore`를 결합한 하이브리드 상태 관리.

## 🧠 3. 핵심 시스템 (Core Intelligence)

### A. 지능형 스타일 분석 및 정직성 프로토콜 (Honesty Protocol)
- **로직**: 사용자가 노래 제목을 입력하면 AI 호출 전 **유튜브 URL**을 먼저 확인.
- **분석**: 입력된 정보가 부족하면 추측하지 않고 사용자에게 추가 정보(유튜브 주소 등)를 요청하는 대화형 피드백 루프 작동.
- **매핑**: 분석 결과(`JSON`)에서 장르, 악기, 분위기뿐만 아니라 **보컬 인원(남/여 노래 및 랩)**까지 추출하여 UI에 자동 반영.

### B. 지능형 모델 탐색 시스템 (v17.7)
- **동적 발견**: `ListModels` API를 통해 현재 키로 사용 가능한 모델 최신화.
- **우선순위**: `Lite` 계열 모델 ➔ `Flash` 계열 모델 ➔ `gemini-1.5-flash` (최종 폴백).
- **버전 관리**: 모든 호출은 안정성이 검증된 `v1beta` 환경에서 수행.

### C. 프롬프트 엔진 (`prompt.js`)
- **작법**: 'Billboard Professional Songwriter' 페르소나 적용.
- **Style 필드**: 사용자가 선택한 모든 태그를 누락 없이 영어로 번역/나열하여 사운드 밀도 극대화.
- **가사 구조**: `[Style: ...]`, `[Section: ...]`, `[Instrumental: ...]` 등 Suno V3.5+ 최신 문법 완벽 대응.

## 🎨 4. UI/UX 디자인 시스템

### A. 3단계 워크플로우 (Step Navigation)
1. **Step 1 (Theme & Lang)**: 주제 선택 및 가사 언어/비중 설정.
2. **Step 2 (Styles & Tech)**: 보컬 인원, 장르 탭, 고급 메타 태그, BPM 설정.
3. **Step 3 (Result)**: 탭 형식의 트랙 결과 표시 및 전체 복사 기능.

### B. 주요 컴포넌트
- **Selection Bar**: 현재 선택된 모든 태그를 실시간으로 하단 바에 표시.
- **Vocal Dashboard**: 인원 설정에 따라 실시간 가이드를 제공하는 인터랙티브 대시보드.
- **Genre Tabs**: 'Main', 'Sub', 'Mood' 등 카테고리별 장르 브라우징.

## 📋 5. 데이터 엔터티 (`data.js`)
- **THEME_PRESETS**: 감정별로 분류된 대규모 주제 라이브러리.
- **TAG_DISPLAY_NAMES**: 영문 태그와 한글 표시명/아이콘 간의 매핑 테이블.
- **KEYWORD_TAG_MAP**: 특정 아티스트나 곡 제목 입력 시 관련 태그를 자동으로 불러오는 사전(Dictionary).

## ⚠️ 6. 유지보수 및 작업 규칙 (Critical Rules)
> [!IMPORTANT]
> 1. **모델 설정 보존**: `v1beta`와 `Lite` 모델 우선 정책을 절대 변경하지 말 것.
> 2. **캐시 무효화**: 코드 수정 후 HTML 내 스크립트 호출 부의 버전(`?v=17.x`)을 반드시 업데이트할 것.
> 3. **보컬 인원 동기화**: `vocal_counts` 데이터가 `vocal-dashboard` 및 개별 수치 입력창과 항상 연동되도록 유지할 것.

---
**Last Updated**: 2026-04-09
**Current Version**: v17.7 (Bulletproof API & Vocal Automation Enabled)
