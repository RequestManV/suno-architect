# Copilot Instructions (Suno AI Music Architect)

## 1) 프로젝트 개요 (Big Picture)
이 프로젝트는 **로컬 브라우저에서 실행되는 단일 페이지 앱**입니다.  
`index.html`이 메인 UI/입력 인터페이스이고, JS 3개(`data.js`, `prompt.js`, `app.js`)로 **프롬프트 생성 → Gemini API 호출 → 결과 표시** 흐름을 완성합니다.

### 주요 역할 분리
- `index.html`  
  - UI 구조 (입력 폼, 태그 선택, 결과 화면 등)
  - HTML 템플릿 + 최소한의 탭 스위치 로직
- `data.js`  
  - 공통 **장르/테마 데이터**: `SUNO_DATA` 전역 객체로 제공
- `prompt.js`  
  - **시스템 프롬프트** 템플릿 (정해진 출력 형식 및 규칙)
  - 출력은 반드시 `## 🎵 Track N:` 구조를 준수해야 함
- `app.js`  
  - 사용자 입력 수집 (테마, 언어, 태그, 고급 옵션)
  - `prompt.js` 템플릿에 입력값 결합 → **Gemini API 호출**
  - API 응답 파싱 → 결과 UI 렌더링

---

## 2) 주요 파일 & 역할 (AI 작업 시 우선 확인)

### ✅ `index.html`
- UI 및 DOM 구조
- **데이터는 절대 이곳에서 직접 정의하지 않음** (모두 `data.js` 참조)
- `data.js` → `prompt.js` → `app.js` 순서로 로드되어야 함

### ✅ `data.js`
- `window.SUNO_DATA`에 **장르/테마 데이터** 저장
- `app.js`가 이 데이터를 읽어 태그/프리셋을 렌더링

### ✅ `prompt.js`
- `SYSTEM_PROMPT`에서 **출력 형식을 강제**함
- 파싱 로직(`app.js`의 `parseAndDisplayResult`)이 이 형태에 의존

### ✅ `app.js`
- 입력 수집 → 프롬프트 생성 → API 호출 → 결과 파싱 + UI 렌더링
- `parseAndDisplayResult()`가 `## 🎵 Track N:` 기반으로 탭을 생성
- `updateSelectionBar()` 가 태그 선택 상태를 바텀 바에 표시

---

## 3) AI 에이전트가 반드시 지켜야 할 규칙

### 3-1) 출력 형식 고정 (절대 변경 금지)
`prompt.js`의 `SYSTEM_PROMPT`에서 요구하는 출력 양식을 반드시 지켜야 합니다.

- `## 🎵 Track N:` → 각 트랙 구분
- `### Lyrics`, `### Style of Music`, `### Image Prompt` 등 세부 섹션
- `### Title`이 있으면 탭 제목에 반영됨

---

### 3-2) 태그/칩 선정
- `.tag-chip.active`가 선택된 상태
- `data-tag` 또는 텍스트가 프롬프트에 포함
- 선택 결과는 `updateSelectionBar()`로 하단 바에 반영

---

### 3-3) Gemini API Key
- `localStorage.gemini_api_key`로 저장 / 로드
- 키 없으면 생성/추출 버튼이 작동하지 않음

---

## 4) 실행 & 테스트

### 로컬 실행
1. 브라우저에서 `index.html` 열기
2. (권장) `python -m http.server 8000` → `http://localhost:8000`

### 점검 포인트
1. 콘솔 에러 (`F12`) 확인
2. “프롬프트 결과 → Track 탭” 생성여부 확인
3. `SYSTEM_PROMPT` 출력 형식이 맞는지 검증

---

## 5) 주요 개선 포인트 (이미 적용 완료됨)
- **장르/테마 데이터 중복 제거** (`data.js`로 통합)
- **UI 초기화 로직 통합** (`app.js` `initData()`로 통제)
- **프롬프트 파싱 강화** (`extractBlock` / `extractLine` 확실히 동작)

---

## 6) 앞으로 할 수 있는 추가 개선 (선택)
- `prompt.js` → **프롬프트 구조 확장**
- `app.js` → **결과 자르기/정규화 개선**
- UI → **모바일 레이아웃 개선 / 탭 UX 개선**

---

✅ 이 안내서로 충분히 작업이 가능하며, 이제부터는 **새 코드/수정 사항을 이 구조에 맞춰 추가**하시면 됩니다.# Copilot Instructions (Suno AI Music Architect)

## 1) 프로젝트 개요 (Big Picture)
이 프로젝트는 **로컬 브라우저에서 실행되는 단일 페이지 앱**입니다.  
`index.html`이 메인 UI/입력 인터페이스이고, JS 3개(`data.js`, `prompt.js`, `app.js`)로 **프롬프트 생성 → Gemini API 호출 → 결과 표시** 흐름을 완성합니다.

### 주요 역할 분리
- `index.html`  
  - UI 구조 (입력 폼, 태그 선택, 결과 화면 등)
  - HTML 템플릿 + 최소한의 탭 스위치 로직
- `data.js`  
  - 공통 **장르/테마 데이터**: `SUNO_DATA` 전역 객체로 제공
- `prompt.js`  
  - **시스템 프롬프트** 템플릿 (정해진 출력 형식 및 규칙)
  - 출력은 반드시 `## 🎵 Track N:` 구조를 준수해야 함
- `app.js`  
  - 사용자 입력 수집 (테마, 언어, 태그, 고급 옵션)
  - `prompt.js` 템플릿에 입력값 결합 → **Gemini API 호출**
  - API 응답 파싱 → 결과 UI 렌더링

---

## 2) 주요 파일 & 역할 (AI 작업 시 우선 확인)

### ✅ `index.html`
- UI 및 DOM 구조
- **데이터는 절대 이곳에서 직접 정의하지 않음** (모두 `data.js` 참조)
- `data.js` → `prompt.js` → `app.js` 순서로 로드되어야 함

### ✅ `data.js`
- `window.SUNO_DATA`에 **장르/테마 데이터** 저장
- `app.js`가 이 데이터를 읽어 태그/프리셋을 렌더링

### ✅ `prompt.js`
- `SYSTEM_PROMPT`에서 **출력 형식을 강제**함
- 파싱 로직(`app.js`의 `parseAndDisplayResult`)이 이 형태에 의존

### ✅ `app.js`
- 입력 수집 → 프롬프트 생성 → API 호출 → 결과 파싱 + UI 렌더링
- `parseAndDisplayResult()`가 `## 🎵 Track N:` 기반으로 탭을 생성
- `updateSelectionBar()` 가 태그 선택 상태를 바텀 바에 표시

---

## 3) AI 에이전트가 반드시 지켜야 할 규칙

### 3-1) 출력 형식 고정 (절대 변경 금지)
`prompt.js`의 `SYSTEM_PROMPT`에서 요구하는 출력 양식을 반드시 지켜야 합니다.

- `## 🎵 Track N:` → 각 트랙 구분
- `### Lyrics`, `### Style of Music`, `### Image Prompt` 등 세부 섹션
- `### Title`이 있으면 탭 제목에 반영됨

---

### 3-2) 태그/칩 선정
- `.tag-chip.active`가 선택된 상태
- `data-tag` 또는 텍스트가 프롬프트에 포함
- 선택 결과는 `updateSelectionBar()`로 하단 바에 반영

---

### 3-3) Gemini API Key
- `localStorage.gemini_api_key`로 저장 / 로드
- 키 없으면 생성/추출 버튼이 작동하지 않음

---

## 4) 실행 & 테스트

### 로컬 실행
1. 브라우저에서 `index.html` 열기
2. (권장) `python -m http.server 8000` → `http://localhost:8000`

### 점검 포인트
1. 콘솔 에러 (`F12`) 확인
2. “프롬프트 결과 → Track 탭” 생성여부 확인
3. `SYSTEM_PROMPT` 출력 형식이 맞는지 검증

---

## 5) 주요 개선 포인트 (이미 적용 완료됨)
- **장르/테마 데이터 중복 제거** (`data.js`로 통합)
- **UI 초기화 로직 통합** (`app.js` `initData()`로 통제)
- **프롬프트 파싱 강화** (`extractBlock` / `extractLine` 확실히 동작)

---

## 6) 앞으로 할 수 있는 추가 개선 (선택)
- `prompt.js` → **프롬프트 구조 확장**
- `app.js` → **결과 자르기/정규화 개선**
- UI → **모바일 레이아웃 개선 / 탭 UX 개선**

---

✅ 이 안내서로 충분히 작업이 가능하며, 이제부터는 **새 코드/수정 사항을 이 구조에 맞춰 추가**하시면 됩니다.