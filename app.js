// app.js - Unified Core (v9 baseline)
// 기준 세대: v9 스타일 단일화 (Desktop/Mobile 공통 로직 유지)
// 원칙: 기존 public API 함수명 유지, 레거시 중복 분기는 최소화

const storage = (function() {
  const memStore = {};
  return {
    set: (key, val) => {
      try { localStorage.setItem(key, val); } 
      catch (e) { memStore[key] = val; }
    },
    get: (key) => {
      try { return localStorage.getItem(key) || memStore[key]; }
      catch (e) { return memStore[key]; }
    }
  };
})();

const safeGet = (id) => document.getElementById(id);
const els = (selector) => Array.from(document.querySelectorAll(selector));

const STORAGE_KEYS = {
  gemini: "SUNO_GEMINI_API_KEY",
  claude: "SUNO_CLAUDE_API_KEY",
  openai: "SUNO_OPENAI_API_KEY",
  lmStudioApiKey: "SUNO_LMSTUDIO_API_KEY",
  getSongBpmApiKey: "SUNO_GETSONGBPM_API_KEY",
  provider: "SUNO_ACTIVE_PROVIDER",
  customTags: "SUNO_CUSTOM_TAGS",
  lmStudioUrl: "SUNO_LMSTUDIO_URL",
  lmStudioModel: "SUNO_LMSTUDIO_MODEL"
};

const AI_PROVIDERS = {
  GEMINI: "gemini",
  CLAUDE: "claude",
  OPENAI: "openai",
  LM_STUDIO: "lm_studio",
};

const GEMINI_MODEL = "gemini-3-flash-preview";

const PROVIDER_LABELS = {
  [AI_PROVIDERS.GEMINI]: "Gemini",
  [AI_PROVIDERS.CLAUDE]: "Claude",
  [AI_PROVIDERS.OPENAI]: "OpenAI",
  [AI_PROVIDERS.LM_STUDIO]: "LM Studio (Local)",
};

const state = {
  selectedGenres: new Set(),
  selectedMetaTags: new Set(),
  selectedThemes: new Set(),
  /** DEV 테스트 시나리오 적용 시 결과 영역에 표시할 라벨 (없으면 빈 문자열) */
  devScenarioLabel: "",
  manualVocalOverrides: {
    male: false,
    female: false,
    rapMale: false,
    rapFemale: false,
  },
  styleAnalysis: {
    source: "",
    styleTags: [],
    moodTags: [],
    bpmHint: null,
    instrumentation: [],
    analysisExcludeTags: [],
    styleAnalysisCorrected: false,
    vocals: {
      main: { maleCount: 0, femaleCount: 0, description: "" },
      rap: { maleCount: 0, femaleCount: 0, description: "" },
    },
  },
};

const TEST_SCENARIOS = [
  {
    id: "kpop_ballad_mix",
    label: "DEV · K-pop 발라드 (한/영)",
    theme: "비 오는 날 카페에서 헤어진 연인을 그리는 발라드",
    language: "Korean",
    secondaryLanguage: "English",
    ratio: 75,
    speechStyle: "auto",
    vocals: { male: 1, female: 1, rapMale: 0, rapFemale: 0 },
    bpm: 78,
    key: "A minor",
    length: "Long",
    styleTags: ["k-pop", "ballad", "emotional", "rainy", "piano"]
  },
  {
    id: "edm_drop",
    label: "DEV · EDM Drop",
    theme: "새벽 도시를 가르는 질주감과 강렬한 클럽 드롭",
    language: "English",
    secondaryLanguage: "None",
    ratio: 100,
    speechStyle: "auto",
    vocals: { male: 0, female: 1, rapMale: 0, rapFemale: 0 },
    bpm: 128,
    key: "F minor",
    length: "Normal",
    styleTags: ["edm", "festival", "big room", "drop", "energetic"]
  },
  {
    id: "hiphop_dual_rap",
    label: "DEV · 힙합 듀얼 랩",
    theme: "현실의 압박을 뚫고 올라가는 자기 확신 서사",
    language: "Korean",
    secondaryLanguage: "English",
    ratio: 80,
    speechStyle: "auto",
    vocals: { male: 0, female: 0, rapMale: 1, rapFemale: 1 },
    bpm: 92,
    key: "D minor",
    length: "Normal",
    styleTags: ["hip hop", "trap", "808", "gritty", "urban"]
  },
  {
    id: "idol_group",
    label: "DEV · 아이돌 그룹",
    theme: "청량한 여름 밤, 팀 케미와 성장 스토리",
    language: "Korean",
    secondaryLanguage: "English",
    ratio: 70,
    speechStyle: "auto",
    vocals: { male: 2, female: 2, rapMale: 1, rapFemale: 1 },
    bpm: 118,
    key: "G major",
    length: "Long",
    styleTags: ["k-pop", "dance pop", "bright", "catchy", "youthful"]
  },
  {
    id: "lofi_chill",
    label: "DEV · Lo-fi Chill",
    theme: "창가에 앉아 빗소리를 듣는 고요한 밤의 독백",
    language: "Korean",
    secondaryLanguage: "None",
    ratio: 100,
    speechStyle: "auto",
    vocals: { male: 1, female: 0, rapMale: 0, rapFemale: 0 },
    bpm: 72,
    key: "C major",
    length: "Short",
    styleTags: ["lofi", "chillhop", "jazzy", "warm", "nostalgic"]
  },
  {
    id: "fallback_vocals_gender_hint",
    label: "DEV · Vocals Fallback Test (All 0)",
    theme: "감성적인 발라드, 남성 보컬 곡",
    language: "Korean",
    secondaryLanguage: "None",
    ratio: 100,
    speechStyle: "auto",
    vocals: { male: 0, female: 0, rapMale: 0, rapFemale: 0 },
    bpm: 86,
    key: "E minor",
    length: "Normal",
    styleTags: ["ballad", "pop", "emotional", "melodic"]
  },
  {
    id: "kpop_emotional_dance_test",
    label: "DEV: K-pop Emotional Dance",
    devBanner: true,
    devBannerText:
      "DEV · K-pop Emotional Dance — KPOP_EMOTIONAL_DANCE_TEMPLATE + 여성 보컬/남성 랩 코멘트 규칙 검증 (Style / Exclude / Lyrics 확인)",
    theme:
      "비 오는 밤, 연인에게 못한 말을 바람에게 부탁하는 감성적인 K-pop 댄스 곡",
    language: "Korean",
    secondaryLanguage: "None",
    ratio: 100,
    speechStyle: "auto",
    vocals: { male: 0, female: 1, rapMale: 1, rapFemale: 0 },
    bpm: 128,
    key: "F# minor",
    length: "Normal",
    styleTemplateId: "kpop_emotional_dance",
    styleTags: ["rainy night", "emotional hook", "wind metaphor"]
  }
];

function toLangCode(langValue) {
  const map = {
    Korean: "ko",
    English: "en",
    Japanese: "ja",
    Chinese: "zh",
    Chinese_Cantonese: "yue",
    Spanish: "es",
    French: "fr",
    German: "de",
    Thai: "th",
    Vietnamese: "vi",
    Indonesian: "id",
    Instrumental: "inst",
  };
  return map[langValue] || String(langValue || "").toLowerCase();
}

function getVocalCommentLanguageMode(mainLanguageRaw) {
  const lang = String(mainLanguageRaw || "").toLowerCase();
  if (!lang) return "en";
  if (lang.includes("korean") || lang === "ko" || lang.includes("한국")) return "ko";
  return "en";
}

/** data.js의 KPOP_EMOTIONAL_DANCE_TEMPLATE (없으면 빈 객체) */
function getKpopEmotionalDanceTemplate() {
  if (typeof KPOP_EMOTIONAL_DANCE_TEMPLATE !== "undefined" && KPOP_EMOTIONAL_DANCE_TEMPLATE) {
    return KPOP_EMOTIONAL_DANCE_TEMPLATE;
  }
  return { baseStyleTags: [], baseExcludeTags: [] };
}

function getStyleTemplateById(templateId) {
  if (!templateId) return null;
  if (typeof STYLE_TEMPLATES_BY_ID !== "undefined" && STYLE_TEMPLATES_BY_ID[templateId]) {
    return STYLE_TEMPLATES_BY_ID[templateId];
  }
  if (templateId === "kpop_emotional_dance") return getKpopEmotionalDanceTemplate();
  return null;
}

/** DEV 시나리오: 템플릿 baseStyleTags + 시나리오 styleTags 병합 후 state.styleAnalysis에 반영 */
function seedStyleAnalysisFromDevTemplate(scenario) {
  const tpl = getStyleTemplateById(scenario.styleTemplateId);
  if (!tpl || !Array.isArray(tpl.baseStyleTags)) return;
  const extra = scenario.styleTags || [];
  const seen = new Set();
  const merged = [];
  [...tpl.baseStyleTags, ...extra].forEach((t) => {
    const k = String(t).toLowerCase();
    if (!seen.has(k)) {
      seen.add(k);
      merged.push(String(t));
    }
  });
  state.styleAnalysis = {
    ...state.styleAnalysis,
    styleTags: merged,
    moodTags: [],
    analysisExcludeTags: [...(tpl.baseExcludeTags || [])],
    styleAnalysisCorrected: true,
  };
}

function updateDevScenarioBanner() {
  const el = safeGet("dev-scenario-result-banner");
  if (!el) return;
  if (state.devScenarioLabel) {
    el.textContent = state.devScenarioLabel;
    el.classList.remove("hidden");
  } else {
    el.textContent = "";
    el.classList.add("hidden");
  }
}

function isVocalCentricStyleAnalysis(vocals) {
  if (!vocals || typeof vocals !== "object") return false;
  const m = vocals.main || {};
  const r = vocals.rap || {};
  const total =
    (Number(m.maleCount) || 0) +
    (Number(m.femaleCount) || 0) +
    (Number(r.maleCount) || 0) +
    (Number(r.femaleCount) || 0);
  const hasDesc =
    String(m.description || "").trim().length > 0 || String(r.description || "").trim().length > 0;
  return total > 0 || hasDesc;
}

/**
 * 스타일 분석 결과 후처리: EDM/클럽 과다 + 보컬 중심이면 K-pop 감성 댄스/팝 템플릿으로 교정
 * @returns {{ styleTags: string[], moodTags: string[], excludeTags: string[], corrected: boolean }}
 */
function normalizeStyleTags(styleAnalysisResult) {
  const styleTags = Array.isArray(styleAnalysisResult?.styleTags)
    ? styleAnalysisResult.styleTags.map((t) => String(t).trim()).filter(Boolean)
    : [];
  const moodTags = Array.isArray(styleAnalysisResult?.moodTags)
    ? styleAnalysisResult.moodTags.map((t) => String(t).trim()).filter(Boolean)
    : [];
  const vocals = styleAnalysisResult?.vocals;
  const bpmHint = styleAnalysisResult?.bpmHint;

  const tpl = getKpopEmotionalDanceTemplate();
  const tplStyles = Array.isArray(tpl.baseStyleTags) ? [...tpl.baseStyleTags] : [];
  const tplExcludes = Array.isArray(tpl.baseExcludeTags) ? [...tpl.baseExcludeTags] : [];

  const edmTokenRe =
    /\b(edm|electronic\s+dance\s+music|big\s*room|bigroom|nightclub|club\s+banger|hard\s*edm|dubstep|techno|trance(\s+anthem)?|rave|festival\s+edm|eurodance|hardstyle|brostep)\b/i;
  const edmPhraseRe =
    /(build[\s-]*up|\bdrop\b|heavy\s+beat|drum\s+machine|chanting|driving\s+bass|bassline|synthesizer)/i;

  const tagLooksEdm = (tag) => {
    const s = String(tag).toLowerCase();
    return edmTokenRe.test(s) || edmPhraseRe.test(s);
  };

  const poolText = [...styleTags, ...moodTags].join(" ").toLowerCase();
  const hasEdmSignal =
    edmTokenRe.test(poolText) ||
    (edmPhraseRe.test(poolText) &&
      /\b(edm|dance\s+music|electronic|club|festival|big\s*room)\b/i.test(poolText));

  const highEnergy =
    /\b(high\s+energy|uplifting|driving|energetic|anthem)\b/i.test(poolText) &&
    /\b(edm|electronic|dance|club|festival|drop)\b/i.test(poolText);

  const vocalCentric = isVocalCentricStyleAnalysis(vocals);
  const fastBpm = Number(bpmHint) >= 118;

  const shouldCorrect =
    vocalCentric && (hasEdmSignal || highEnergy || (fastBpm && /\b(drop|build)\b/i.test(poolText)));

  if (!shouldCorrect) {
    return { styleTags, moodTags, excludeTags: [], corrected: false };
  }

  const stripEdmFromList = (list) =>
    list.filter((tag) => !tagLooksEdm(tag) && !edmPhraseRe.test(String(tag).toLowerCase()));

  let nextStyle = stripEdmFromList(styleTags);
  let nextMood = stripEdmFromList(moodTags);

  const seen = new Set(nextStyle.map((t) => t.toLowerCase()));
  tplStyles.forEach((t) => {
    const k = String(t).toLowerCase();
    if (!seen.has(k)) {
      seen.add(k);
      nextStyle.unshift(String(t));
    }
  });

  const excludeTags = tplExcludes.map(String);

  console.info(
    "[normalizeStyleTags] K-pop emotional dance correction applied (EDM/club tilt + vocal-centric)."
  );

  return {
    styleTags: nextStyle,
    moodTags: nextMood,
    excludeTags,
    corrected: true,
  };
}

function numOrNull(v) {
  const n = parseInt(String(v ?? "").trim(), 10);
  return Number.isFinite(n) ? n : null;
}

/**
 * v9 단일 입력 조립 함수
 * - UI 폼 상태를 Suno 프롬프트 입력 객체 하나로 통합한다.
 * - generatePrompt / updatePromptPreview에서 이 객체를 공통 사용한다.
 */
function buildPromptInputState() {
  const mainLangRaw = safeGet("language")?.value || "Korean";
  const subLangRaw = safeGet("secondary-language")?.value || "None";
  const themeText = safeGet("theme")?.value.trim() || "";
  const speechStyle = safeGet("lyrics-tone")?.value || "auto";

  const bpmRaw = safeGet("bpm-value")?.value || "";
  const bpmPreset = [...state.selectedMetaTags].find((t) => /bpm/i.test(String(t)));
  const bpm = numOrNull(bpmRaw);

  const duration = safeGet("song-duration")?.value || "Normal";
  let lengthHint = "about 3:00";
  if (duration === "Short") lengthHint = "about 1:30";
  else if (duration === "Long") lengthHint = "about 4:15";
  else if (duration === "Full") lengthHint = "about 5:00+";

  // key 입력 필드가 없는 레이아웃도 있으므로 태그/선택 기반으로만 완화 추론
  const keyPreset = [...state.selectedMetaTags].find((t) => /major|minor|key/i.test(String(t))) || null;

  let vocals = {
    male: numOrNull(safeGet("male-vocal-count")?.value) || 0,
    female: numOrNull(safeGet("female-vocal-count")?.value) || 0,
    rapMale: numOrNull(safeGet("male-rap-count")?.value) || 0,
    rapFemale: numOrNull(safeGet("female-rap-count")?.value) || 0,
  };

  // 최소 방어: 보컬/랩 인원이 모두 0이고 Instrumental이 아니면 메인 보컬 1명 기본값
  const totalVoices = vocals.male + vocals.female + vocals.rapMale + vocals.rapFemale;
  if (mainLangRaw !== "Instrumental" && totalVoices === 0) {
    vocals = { ...vocals, male: 1 };
  }

  return {
    theme: themeText,
    // 참고용 입력은 스타일 분석 전용으로만 보관 (최종 가사 생성 본문에 직접 삽입 금지)
    styleAnalysisInput: safeGet("song-query")?.value.trim() || "",
    language: toLangCode(mainLangRaw),
    languageRaw: mainLangRaw,
    secondaryLanguage: subLangRaw,
    speechStyle,
    vocals,
    music: {
      bpm,
      bpmPreset: bpmPreset || null,
      key: null,
      keyPreset,
      lengthHint,
    },
    styleInsights: {
      styleTags: [...(state.styleAnalysis?.styleTags || [])],
      moodTags: [...(state.styleAnalysis?.moodTags || [])],
      analysisExcludeTags: [...(state.styleAnalysis?.analysisExcludeTags || [])],
      bpmHint: state.styleAnalysis?.bpmHint ?? null,
      instrumentation: [...(state.styleAnalysis?.instrumentation || [])],
      vocals: {
        main: {
          maleCount: state.styleAnalysis?.vocals?.main?.maleCount ?? 0,
          femaleCount: state.styleAnalysis?.vocals?.main?.femaleCount ?? 0,
          description: state.styleAnalysis?.vocals?.main?.description || "",
        },
        rap: {
          maleCount: state.styleAnalysis?.vocals?.rap?.maleCount ?? 0,
          femaleCount: state.styleAnalysis?.vocals?.rap?.femaleCount ?? 0,
          description: state.styleAnalysis?.vocals?.rap?.description || "",
        },
      },
    },
    tracks: numOrNull(safeGet("track-count")?.value) || 1,
  };
}

let lastAnalyzedQuery = "";

function init() {
  console.log("Suno Architect Core Ready.");
  
  const currentP = storage.get(STORAGE_KEYS.provider);
  if (currentP) {
    const providerSelect = safeGet("api-provider");
    if (providerSelect) providerSelect.value = currentP;
  }

  setupApiDrawer();
  fillAllTags();
  setupGenreTabs();
  setupSearch();
  setupMetaTagChips();
  setupCollapsibleMetaTags();
  setupTechTabs();
  setupStepNavigation();
  setupThemePresets();
  setupStructureAndVocals();
  setupSongQueryField();
  loadCustomTags();

  const langSel = safeGet("language");
  const secLangSel = safeGet("secondary-language");
  const ratioSlider = safeGet("lyric-ratio-slider");
  const ratioToggle = safeGet("lyric-ratio-toggle");

  if (langSel) langSel.value = "Korean";
  if (secLangSel) secLangSel.value = "English";
  if (ratioSlider) ratioSlider.value = 70;
  if (ratioToggle) ratioToggle.checked = true;
  
  updateLyricRatioDisplay(70);
  updatePromptPreview();
  
  const genBtn = safeGet("generate-btn");
  if (genBtn) genBtn.onclick = generatePrompt;

  setupLyricRatioSlider();
  setupThemeAutoAnalysis();
  setupPromptDebugToggle();
  setupTestScenarioPanel();
  setupVocalOverrideTracking();
  
  const clearBtn = safeGet("clear-all");
  if (clearBtn) clearBtn.onclick = clearAllSelections;
  const mClearBtn = safeGet("clear-all-mobile");
  if (mClearBtn) mClearBtn.onclick = clearAllSelections;

  const mSave = safeGet("save-key-btn-mobile");
  if (mSave) mSave.onclick = saveMobileKey; // 모바일 호환용 alias
  const saveBtn = safeGet("save-key-btn");
  if (saveBtn) saveBtn.onclick = saveApiSettings;

  // Step 3 고정 결과 카드의 필드별 복사 버튼 바인딩
  bindFieldCopyButtons(safeGet("result-section"));
  safeGet("result-empty-hint")?.classList.remove("hidden");
  updateDevScenarioBanner();
}

function setupVocalOverrideTracking() {
  const mapping = [
    { id: "male-vocal-count", key: "male" },
    { id: "female-vocal-count", key: "female" },
    { id: "male-rap-count", key: "rapMale" },
    { id: "female-rap-count", key: "rapFemale" },
  ];
  mapping.forEach(({ id, key }) => {
    const el = safeGet(id);
    if (!el) return;
    const markManual = () => { state.manualVocalOverrides[key] = true; };
    el.addEventListener("input", markManual);
    el.addEventListener("change", markManual);
  });
}

function applyStyleAnalysisToUI(styleAnalysisResult) {
  if (!styleAnalysisResult || typeof styleAnalysisResult !== "object") return;
  const vocals = styleAnalysisResult.vocals || {};
  const main = vocals.main || {};
  const rap = vocals.rap || {};

  const setCountIfAuto = (id, overrideKey, value) => {
    if (!Number.isFinite(Number(value))) return;
    const el = safeGet(id);
    if (!el) return;
    if (state.manualVocalOverrides[overrideKey]) return;
    el.value = String(Math.max(0, Number(value)));
  };

  setCountIfAuto("male-vocal-count", "male", main.maleCount ?? 0);
  setCountIfAuto("female-vocal-count", "female", main.femaleCount ?? 0);
  setCountIfAuto("male-rap-count", "rapMale", rap.maleCount ?? 0);
  setCountIfAuto("female-rap-count", "rapFemale", rap.femaleCount ?? 0);

  // 분석 결과 인원합이 0일 때 최소 기본값 보정 (사용자 수동 입력이 없는 경우에만)
  const current = {
    male: numOrNull(safeGet("male-vocal-count")?.value) || 0,
    female: numOrNull(safeGet("female-vocal-count")?.value) || 0,
    rapMale: numOrNull(safeGet("male-rap-count")?.value) || 0,
    rapFemale: numOrNull(safeGet("female-rap-count")?.value) || 0,
  };
  const currentTotal = current.male + current.female + current.rapMale + current.rapFemale;
  const anyManualOverride = Object.values(state.manualVocalOverrides || {}).some(Boolean);
  if (currentTotal === 0 && !anyManualOverride) {
    const hintText = [
      main.description || "",
      rap.description || "",
      ...(styleAnalysisResult.styleTags || []),
      ...(styleAnalysisResult.moodTags || []),
    ].join(" ").toLowerCase();

    const femaleHint = /(female|woman|girl|여성|여자)/i.test(hintText);
    const maleHint = /(male|man|boy|남성|남자)/i.test(hintText);

    if (femaleHint && !maleHint) {
      const femaleEl = safeGet("female-vocal-count");
      if (femaleEl) femaleEl.value = "1";
    } else {
      // male hint or unknown -> 남성 보컬 1명 기본
      const maleEl = safeGet("male-vocal-count");
      if (maleEl) maleEl.value = "1";
    }
  }

  if (Number.isFinite(Number(styleAnalysisResult.bpmHint))) {
    const bpmInput = safeGet("bpm-value");
    if (bpmInput && !String(bpmInput.value || "").trim()) {
      bpmInput.value = String(Number(styleAnalysisResult.bpmHint));
    }
  }

  if (typeof updateVocalDashboard === "function") updateVocalDashboard();
}

function setupTestScenarioPanel() {
  const select = safeGet("dev-test-scenario-select");
  const applyBtn = safeGet("dev-test-scenario-apply");
  const runNowToggle = safeGet("dev-test-run-now");
  if (!select || !applyBtn) return;

  select.innerHTML = TEST_SCENARIOS.map((s) => `<option value="${s.id}">${s.label}</option>`).join("");
  if (runNowToggle) runNowToggle.checked = false;

  applyBtn.onclick = () => {
    const scenarioId = select.value;
    const runNow = !!runNowToggle?.checked;
    applyTestScenario(scenarioId, { runNow });
  };
}

function activateScenarioTag(tag) {
  if (!tag) return;
  const normalized = String(tag).trim().toLowerCase();
  if (!normalized) return;

  const chips = els(".tag-chip");
  let matched = false;
  chips.forEach((chip) => {
    const val = String(chip.dataset.value || "").trim().toLowerCase();
    const text = String(chip.textContent || "").trim().toLowerCase();
    if (val === normalized || text === normalized || text.includes(normalized) || normalized.includes(text)) {
      matched = true;
      if (!chip.classList.contains("active")) chip.click();
    }
  });

  if (!matched) {
    selectOrAddTagHybrid(tag, tag, "main-genre-container");
  }
}

function applyTestScenario(id, options = {}) {
  const scenario = TEST_SCENARIOS.find((s) => s.id === id);
  if (!scenario) {
    alert("선택한 테스트 시나리오를 찾지 못했습니다.");
    return;
  }

  clearAllSelections(false);
  state.manualVocalOverrides = { male: false, female: false, rapMale: false, rapFemale: false };

  if (!scenario.styleTemplateId) {
    state.styleAnalysis.analysisExcludeTags = [];
    state.styleAnalysis.styleAnalysisCorrected = false;
    state.styleAnalysis.styleTags = [];
    state.styleAnalysis.moodTags = [];
  }

  state.devScenarioLabel = scenario.devBanner ? (scenario.devBannerText || `DEV · ${scenario.label}`) : "";
  updateDevScenarioBanner();

  const themeEl = safeGet("theme");
  if (themeEl) themeEl.value = scenario.theme || "";

  const languageEl = safeGet("language");
  if (languageEl && scenario.language) languageEl.value = scenario.language;

  const secondaryEl = safeGet("secondary-language");
  if (secondaryEl && scenario.secondaryLanguage) secondaryEl.value = scenario.secondaryLanguage;

  const speechEl = safeGet("lyrics-tone");
  if (speechEl && scenario.speechStyle) speechEl.value = scenario.speechStyle;

  const ratioSlider = safeGet("lyric-ratio-slider");
  const ratioToggle = safeGet("lyric-ratio-toggle");
  if (ratioToggle) ratioToggle.checked = true;
  if (ratioSlider && Number.isFinite(Number(scenario.ratio))) {
    ratioSlider.value = String(Number(scenario.ratio));
    if (typeof updateLyricRatioDisplay === "function") updateLyricRatioDisplay(ratioSlider.value);
  }

  const setNum = (idVal, n) => {
    const el = safeGet(idVal);
    if (el && Number.isFinite(Number(n))) el.value = String(Number(n));
  };
  setNum("male-vocal-count", scenario.vocals?.male ?? 0);
  setNum("female-vocal-count", scenario.vocals?.female ?? 0);
  setNum("male-rap-count", scenario.vocals?.rapMale ?? 0);
  setNum("female-rap-count", scenario.vocals?.rapFemale ?? 0);

  const bpmEl = safeGet("bpm-value");
  if (bpmEl && Number.isFinite(Number(scenario.bpm))) bpmEl.value = String(Number(scenario.bpm));

  const durationEl = safeGet("song-duration");
  if (durationEl && scenario.length) durationEl.value = scenario.length;

  if (scenario.styleTemplateId) {
    seedStyleAnalysisFromDevTemplate(scenario);
    const tpl = getStyleTemplateById(scenario.styleTemplateId);
    if (tpl?.baseStyleTags) tpl.baseStyleTags.forEach(activateScenarioTag);
  }

  (scenario.styleTags || []).forEach(activateScenarioTag);
  if (scenario.key) {
    selectOrAddTagHybrid(`${scenario.key} key`, `${scenario.key} key`, "tech-structure");
  }

  if (typeof updateVocalDashboard === "function") updateVocalDashboard();
  renderSelectionBar();
  updatePromptPreview();

  if (window.goToStep) window.goToStep(2);

  if (options.runNow) {
    generatePrompt();
  }
}

function saveApiSettings() {
  const provider = safeGet("api-provider")?.value || "gemini";
  const gKey = safeGet("api-key-gemini")?.value.trim();
  const cKey = safeGet("api-key-claude")?.value.trim();
  const oKey = safeGet("api-key-openai")?.value.trim();
  const lmKey = safeGet("api-key-lm-studio")?.value.trim();
  const lmUrl = safeGet("api-url-lm-studio")?.value.trim();
  const lmModel = safeGet("api-model-lm-studio")?.value.trim();
  const getsongbpmKey = safeGet("api-key-getsongbpm")?.value.trim();

  if (gKey) storage.set(STORAGE_KEYS.gemini, gKey);
  if (cKey) storage.set(STORAGE_KEYS.claude, cKey);
  if (oKey) storage.set(STORAGE_KEYS.openai, oKey);
  if (lmKey) storage.set(STORAGE_KEYS.lmStudioApiKey, lmKey);
  if (lmUrl) storage.set(STORAGE_KEYS.lmStudioUrl, lmUrl);
  if (lmModel) storage.set(STORAGE_KEYS.lmStudioModel, lmModel);
  if (getsongbpmKey) storage.set(STORAGE_KEYS.getSongBpmApiKey, getsongbpmKey);
  
  storage.set(STORAGE_KEYS.provider, provider);
  alert(`${provider.toUpperCase()} 설정 및 키가 저장되었습니다.`);
  
  // 모든 종류의 설정 창 닫기 시도 (데스크탑/모바일 공통 지원)
  const drawer = safeGet("api-drawer");
  const panel = safeGet("api-panel");
  if (drawer) drawer.classList.add("hidden");
  if (panel) panel.classList.add("hidden");
}

// v9 기준으로 통일: 모바일 저장 버튼도 동일한 저장 로직 사용
function saveMobileKey() {
  saveApiSettings();
}

const TECH_STRUCTURE_TAGS = [
  "[Intro]", "[Verse]", "[Chorus]", "[Bridge]", "[Outro]", "[Pre-Chorus]", "[Post-Chorus]",
  "[Bass Drop]", "[Build-up]", "[Breakdown]", "[Interlude]", "[Solo]", "[Drop]", "[Fade out]", "[Cinematic]"
];

// UI 표시용 한글 매핑
const TAG_DISPLAY_NAMES = {
  // 메인 장르 (Main Genres)
  "K-Pop": "K-팝", "Pop": "팝", "Ballad": "발라드", "R&B / Soul": "R&B / 소울", "Hip-hop / Rap": "힙합 / 랩",
  "Lo-fi / Chill": "로파이 / 칠", "City Pop": "시티팝", "Indie Pop": "인디 팝", "Indie Rock": "인디 록",
  "Rock": "록", "Metal": "메탈", "Jazz": "재즈", "Blues": "블루스", "Funk / Groove": "펑크 / 그루브",
  "Disco / Nu-Disco": "디스코", "House": "하우스", "EDM / Festival": "EDM / 페스티벌", "Future Bass": "퓨처 베이스",
  "Trap / 808": "트랩 / 808", "Drill / UK Rap": "드릴", "Boom Bap": "붐뱁", "Electronic / IDM": "일렉트로닉",
  "Ambient / Drone": "앰비언트", "Cinematic / Score": "시네마틱", "Orchestral / Symphonic": "오케스트라",
  "Acoustic / Folk": "어쿠스틱 / 포크", "Country / Americana": "컨트리", "Latin / Reggaeton": "라틴 / 레게톤",
  "Afrobeats": "아프로비트", "Reggae / Ska": "레게 / 스카", "J-Pop": "J-팝", "C-Pop": "C-팝",
  "Game / Chiptune": "게임 / 칩튠", "Synthwave / Retrowave": "신스웨이브", "Hyperpop": "하이퍼팝",
  "Gospel / Worship": "가스펠", "Jazzhop / Chillhop": "재즈힙합",

  // 서브 장르 (Sub Genres)
  "Melodic Trap": "멜로딕 트랩", "Cloud Rap": "클라우드 랩", "Jersey Club": "저지 클럽", "Phonk": "폰크",
  "Bedroom Pop": "베드룸 팝", "Dream Pop": "드림 팝", "Shoegaze": "슈게이즈", "Pop Punk": "팝 펑크",
  "Emo Rock": "이모 록", "Alternative Rock": "얼터너티브 록", "Post Rock": "포스트 록", "Math Rock": "매스 록",
  "Progressive House": "프로그레시브 하우스", "Deep House": "딥 하우스", "Tech House": "테크 하우스",
  "Future House": "퓨처 하우스", "Big Room": "빅 룸", "Psytrance": "싸이트랜스", "Hardstyle": "하드스타일",
  "UK Garage": "UK 개러지", "Drum & Bass / Liquid": "드럼 앤 베이스", "Bossa Nova": "보사노바",
  "Neo Soul": "네오 소울", "Contemporary R&B": "컨템포러리 R&B", "Neo Classical": "네오 클래식",
  "Trailer / Hybrid Orchestral": "트레일러 음악",

  // 곡 구조 (Section Tags)
  "[Intro]": "도입부 (Intro)", "[Verse]": "절 (Verse)", "[Chorus]": "후렴 (Chorus)", "[Bridge]": "브릿지 (Bridge)",
  "[Outro]": "종결 (Outro)", "[Pre-Chorus]": "빌드업 (Pre-Cho)", "[Post-Chorus]": "후렴 뒤 (Post-Cho)",
  "[Bass Drop]": "베이스 드랍", "[Build-up]": "고조 (Build-up)", "[Breakdown]": "브레이크다운",
  "[Interlude]": "간주 (Interlude)", "[Solo]": "솔로 (Solo)", "[Drop]": "드랍 (Drop)", "[Fade out]": "서서히 사라짐", "[Cinematic]": "영화적 연출",
  
  // 보컬 스타일 & 효과 (Vocal Styles & Effects)
  "Male Vocal": "남자 보컬", "Female Vocal": "여자 보컬", "Male Rap": "남자 랩", "Female Rap": "여자 랩",
  "Duo Vocals": "남녀 듀엣", "Group Vocals": "그룹 보컬", "Child Vocal": "어린이 목소리",
  "[Autotune]": "오토튠", "[Reverb]": "잔향 (리버브)", "[Echo]": "에코", "[Delay]": "딜레이", "[Distortion]": "왜곡 (디스토션)",
  "[Chorus Effect]": "코러스 효과", "[Flanger]": "플랜저", "[Phaser]": "페이저", "[Vocoder]": "보코더", "[Talkbox]": "토크박스",
  "[Harmonies]": "화음 (하모니)", "[Backing Vocals]": "백킹 보컬", "[Doubling]": "더블링", "[Vocal Layering]": "보컬 레이어링", "[Ad-libs]": "애드리브",
  "[Whispered]": "속삭임", "[Screamed]": "스크리밍", "[Shouted]": "샤우팅", "[Spoken Word]": "나레이션", "[Laughing]": "웃음소리",
  "[Crying]": "울음소리", "[Sighing]": "한숨소리", "[Breathing]": "숨소리", "[Humming]": "허밍", "[Chanting]": "떼창 (챈팅)",
  "[Pitched Up]": "고음 피치", "[Pitched Down]": "저음 피치", "[Reverse Vocal]": "역재생 보컬", "[Chopped Vocal]": "찹 보컬", "[Glitch Vocal]": "글리치 보컬",
  "[Megaphone]": "메가폰 효과", "[Telephone]": "전화기 효과", "[Radio Filter]": "라디오 필터", "[Lo-fi Filter]": "로파이 필터", "[Muffled]": "먹먹한 소리",
  "[Stereo Panning]": "스테레오 팬", "[Wide Stereo]": "와이드 스테레오", "[High Pass Filter]": "하이패스 필터", "[Low Pass Filter]": "로우패스 필터",
  "[Vocal Synth]": "보컬 신스", "[Cybernetic]": "사이버네틱", "[Ghostly]": "유령 같은", "[Divine Glow]": "성스러운", "[Dark Power]": "어두운 힘",
  
  // 악기 및 사운드
  "Acoustic Guitar": "어쿠스틱 기타", "Electric Guitar": "일렉 기타", "Bass Guitar": "베이스 기타", "Piano": "피아노", "Grand Piano": "그랜드 피아노",
  "Synthesizer": "신디사이저", "808 Bass": "808 베이스", "Sub Bass": "서브 베이스", "Strings Section": "현악기", "Brass Section": "관악기", "Drum Kit": "드럼 세트"
};

// 주제 키워드 기반 태그 자동 매핑 (V7.5)
const KEYWORD_TAG_MAP = {
  "애니": ["Anime style", "J-Pop"],
  "애니메이션": ["Anime style", "J-Pop"],
  "애니스타일": ["Anime style", "J-Pop"],
  "밝은": ["Bright and Happy"],
  "행복한": ["Bright and Happy"],
  "신나는": ["Energetic", "Energetic and Party Vibes"],
  "에너지": ["Energetic", "Energetic and Party Vibes"],
  "슬픈": ["Sad but Beautiful"],
  "우울한": ["Sad but Beautiful"],
  "어두운": ["Cruel and Dark"],
  "다크": ["Cruel and Dark"],
  "잔잔한": ["Calm and Peaceful"],
  "평온한": ["Calm and Peaceful"],
  "락": ["Rock"],
  "로큰롤": ["Rock"],
  "힙합": ["Hip-hop / Rap"],
  "랩": ["Hip-hop / Rap"],
  
  // 패키지형 추천 (V7.6)
  "아이브 - I AM": ["K-Pop", "High-pitched Female Vocal", "Future Bass", "Cinematic", "Dance Pop"],
  "아이브 - Ditto": ["K-Pop", "Jersey Club", "Bedroom Pop", "Whisper", "Nostalgic"],
  "아이유 - 팔레트": ["K-Pop", "Synthpop", "R&B", "Mellow", "Sweet Female Vocal"],
  "아이유 - Palette": ["K-Pop", "Synthpop", "R&B", "Mellow", "Sweet Female Vocal"],
  "뉴진스 - Ditto": ["K-Pop", "Jersey Club", "Bedroom Pop", "Whispering Female Vocal", "Nostalgic"],
  "로파이": ["Lo-fi / Chill", "90 BPM", "Vinyl Crackle", "Mellow", "Dreamy"],
  "메탈": ["Metal", "Aggressive", "Distortion", "Powerful Drum", "Fast"],
  "시네마틱": ["Cinematic / Score", "Orchestral Strings & Brass Section", "Epic Cinematic Progression", "Grand Finale"]
};

function getTagIcon(text) {
  const t = text.toLowerCase();
  if (t.includes("intro") || t.includes("outro")) return '<i class="fa-solid fa-flag"></i> ';
  if (t.includes("verse")) return '<i class="fa-solid fa-lines-leaning"></i> ';
  if (t.includes("chorus")) return '<i class="fa-solid fa-star"></i> ';
  if (t.includes("vocal") || t.includes("tune") || t.includes("voice")) return '<i class="fa-solid fa-microphone-lines"></i> ';
  if (t.includes("instrument") || t.includes("guitar") || t.includes("piano") || t.includes("drum")) return '<i class="fa-solid fa-guitar"></i> ';
  if (t.includes("drop") || t.includes("build") || t.includes("bolt")) return '<i class="fa-solid fa-bolt"></i> ';
  return '<i class="fa-solid fa-tag"></i> ';
}

function createTagChip(item, groupKey, isCustom = false) {
  // item이 객체인 경우 {en, ko} 구조로 간주 (V8.6)
  const isObj = typeof item === 'object' && item !== null && item.en;
  const text = isObj ? item.en : item;
  const displayName = isObj ? item.ko : (TAG_DISPLAY_NAMES[text] || text);

  const chip = document.createElement("div");
  chip.className = "tag-chip";
  if (state[groupKey] && state[groupKey].has(text)) chip.classList.add("active");
  
  if (isCustom) chip.dataset.isCustom = "true";
  chip.dataset.value = text;
  chip.dataset.group = groupKey;

  chip.innerHTML = getTagIcon(text) + displayName;

  chip.onclick = (e) => {
    if (e.target.classList.contains("tag-remove-x")) return;
    e.preventDefault();
    const set = state[groupKey];
    if (chip.classList.toggle("active")) set.add(text);
    else set.delete(text);
    renderSelectionBar();
    updatePromptPreview();
  };

  if (isCustom) {
    const xBtn = document.createElement("span");
    xBtn.className = "tag-remove-x";
    xBtn.innerHTML = "&times;";
    xBtn.title = "태그 삭제";
    xBtn.onclick = (e) => {
      e.stopPropagation();
      if (confirm(`'${displayName}' 태그를 삭제하시겠습니까?`)) {
        if (state[groupKey]) state[groupKey].delete(text);
        chip.remove();
        renderSelectionBar();
        updatePromptPreview();
        saveCustomTags();
      }
    };
    chip.appendChild(xBtn);
  }

  return chip;
}

function fillAllTags() {
  if (!window.GENRES) { setTimeout(fillAllTags, 200); return; }
  const mapping = [
    { id: "main-genre-container", list: window.GENRES, key: "selectedGenres" },
    { id: "sub-genre-container", list: window.SUBGENRES, key: "selectedGenres" },
    { id: "detail-genre-container", list: [...(window.GENRE_DETAILS || []), ...(window.GENRE_MOODS || [])], key: "selectedGenres" },
    { id: "tech-structure", list: TECH_STRUCTURE_TAGS, key: "selectedMetaTags" },
    { id: "tech-vocal", list: window.VOCAL_EFFECTS, key: "selectedMetaTags" },
    { id: "tech-instrument", list: window.INSTRUMENTS_SOUNDS, key: "selectedMetaTags" },
    { id: "v85-tempo-container", list: window.TEMPO_TYPES || [], key: "selectedMetaTags" }
  ];
  mapping.forEach(m => {
    const container = safeGet(m.id);
    if (!container) return;
    container.innerHTML = "";
    
    // 객체 여부를 고려하여 중복 제거 (en 또는 일반 문자열 기준)
    const seen = new Set();
    const list = m.list || [];
    list.forEach(item => {
      const val = (typeof item === 'object' && item !== null) ? item.en : item;
      if (val && !seen.has(val)) {
        seen.add(val);
        container.appendChild(createTagChip(item, m.key));
      }
    });
  });
  updatePromptPreview();
}

function setupMetaTagChips() {
  els(".tag-chip[data-tag]").forEach(chip => {
    const val = chip.dataset.tag;
    chip.onclick = () => {
      if (chip.classList.toggle("active")) state.selectedMetaTags.add(val);
      else state.selectedMetaTags.delete(val);
      renderSelectionBar();
    };
  });
}

function renderSelectionBar() {
  const bar = safeGet("selection-bar");
  const inner = safeGet("selected-tags-inner") || safeGet("selected-tags-wrapper");
  if (!bar || !inner) return;

  const all = [...state.selectedThemes, ...state.selectedGenres, ...state.selectedMetaTags];
  bar.classList.toggle("hidden", all.length === 0);
  if (bar.style) bar.style.display = all.length === 0 ? "none" : "block"; // Mobile Support
  
  inner.innerHTML = "";
  all.forEach(tag => {
    let displayTag = tag;
    const item = document.createElement("div");
    item.className = "selected-tag-item";
    
    if (TAG_DISPLAY_NAMES[tag]) displayTag = TAG_DISPLAY_NAMES[tag];
    
    // 2. data.js의 통합 객체에서 검색 (성능 고려하여 필요 시 확장)
    const allDataSources = [
      ...(window.GENRE_DETAILS || []), 
      ...(window.GENRE_MOODS || []),
      ...(window.VOCAL_TONES || []),
      ...(window.SONG_STRUCTURES || [])
    ];
    const found = allDataSources.find(d => typeof d === 'object' && d.en === tag);
    if (found) displayTag = found.ko;

    // 3. 테마(Theme) 검색 (기존 로직)
    if (tag.length > 20 && window.THEME_PRESETS) {
      const themeFound = window.THEME_PRESETS.find(p => p.prompt === tag);
      if (themeFound) displayTag = themeFound.name;
    }

    item.innerHTML = `<span>${displayTag}</span><span class="remove-btn">×</span>`;
    item.querySelector(".remove-btn").onclick = () => {
      state.selectedThemes.delete(tag);
      state.selectedGenres.delete(tag);
      state.selectedMetaTags.delete(tag);
      els(".tag-chip").forEach(c => {
        const cText = c.textContent.trim();
        if (cText === tag || cText === displayTag) c.classList.remove("active");
      });
      renderSelectionBar();
      updatePromptPreview();
    };
    inner.appendChild(item);
  });
}

// 모든 선택 내역 초기화 엔진 (V9.8)
function clearAllSelections(showConfirm = true) {
  if (showConfirm && !confirm("모든 선택 내역을 지우시겠습니까?")) return;
  
  // 1. 데이터(State) 초기화
  state.selectedGenres.clear();
  state.selectedMetaTags.clear();
  state.selectedThemes.clear();
  
  // 2. UI 칩 비활성화
  els(".tag-chip.active").forEach(chip => chip.classList.remove("active"));
  
  // 3. 화면 갱신 및 저장
  renderSelectionBar();
  updatePromptPreview();
}

// 완전 초기화 후 처음으로 (V9.9)
function fullResetAndStartOver() {
    if (!confirm("모든 기획 내용(주제, 참고곡 포함)을 초기화하고 처음으로 돌아가시겠습니까?")) return;
    
    // 1. 태그 상태 초기화
    clearAllSelections(false);
    
    // 2. 입력 필드 초기화
    const songInput = safeGet("song-query");
    const themeInput = safeGet("theme");
    if (songInput) songInput.value = "";
    if (themeInput) themeInput.value = "";
    
    // 3. 1단계로 이동
    if (window.goToStep) window.goToStep(1);
}

/**
 * 2) UI 제어
 */
function setupGenreTabs() {
  els(".tab-btn[data-genre-target]").forEach(btn => {
    btn.onclick = () => {
      els(".tab-btn[data-genre-target]").forEach(b => b.classList.remove("active"));
      els(".genre-group-panel").forEach(p => p.classList.remove("active"));
      btn.classList.add("active");
      const target = safeGet(btn.dataset.genreTarget);
      if (target) target.classList.add("active");
    };
  });
}

function setupTechTabs() {
  els(".tech-tabs .tab-btn").forEach(btn => {
    btn.onclick = () => {
      els(".tech-tabs .tab-btn").forEach(b => b.classList.remove("active"));
      els(".tech-panel").forEach(p => { p.classList.add("hidden"); p.classList.remove("active"); });
      btn.classList.add("active");
      const target = safeGet(btn.dataset.techTarget);
      if (target) { target.classList.remove("hidden"); target.classList.add("active"); }
    };
  });
}

function setupCollapsibleMetaTags() {
  const trigger = safeGet("meta-tags-trigger");
  const body = safeGet("meta-tags-body");
  if (!trigger || !body) return;
  trigger.onclick = () => {
    const open = body.classList.toggle("open");
    const icon = trigger.querySelector(".collapse-icon");
    if (icon) icon.style.transform = open ? "rotate(90deg)" : "rotate(0)";
  };
}

function setActiveStep(stepNumber) {
  const n = Math.max(1, Math.min(3, Number(stepNumber) || 1));
  els(".form-step").forEach((s) => s.classList.remove("active"));
  els("[data-step]").forEach((node) => {
    const stepNum = Number(node.dataset.step);
    node.classList.toggle("active", stepNum === n);
    if (node.classList.contains("step-dot") || node.classList.contains("step")) {
      node.classList.toggle("completed", stepNum < n);
    }
  });
  const target = safeGet("step-" + n);
  if (target) target.classList.add("active");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function setupStepNavigation() {
  // HTML onclick과 재사용을 위해 단일 API 노출
  window.nextStep = setActiveStep;
  window.prevStep = setActiveStep;
  window.goToStep = setActiveStep;

  els(".step-nav .step, .steps-indicator .step-dot").forEach((node) => {
    node.addEventListener("click", () => setActiveStep(Number(node.dataset.step)));
  });
}

function setupSearch() {
  els(".genre-search").forEach(input => {
    input.oninput = () => {
      const q = input.value.toLowerCase().trim();
      const containerId = input.dataset.targetContainer;
      const container = safeGet(containerId);
      if (container) {
        let visibleCount = 0;
        container.querySelectorAll(".tag-chip").forEach(c => {
          const isMatch = c.textContent.toLowerCase().includes(q);
          c.style.display = isMatch ? "inline-flex" : "none";
          if (isMatch) visibleCount++;
        });
        
        // 검색 결과 없을 때 가이드 (V7.6)
        if (visibleCount === 0 && q.length > 0) {
          input.placeholder = `"${q}" 엔터로 나만의 태그 추가`;
        } else {
          input.placeholder = "장르 검색 또는 입력 후 엔터...";
        }
      }
    };

    // 엔터 시 커스텀 태그 추가 (V7.6)
    input.onkeydown = (e) => {
      if (e.key === "Enter") {
        const val = input.value.trim();
        if (val) {
          // 키워드 맵에서 먼저 영문 매핑 시도 (V8.3)
          let autoEng = null;
          for (const k in KEYWORD_TAG_MAP) {
            if (val.includes(k)) {
              autoEng = KEYWORD_TAG_MAP[k][0]; 
              break;
            }
          }
          addCustomTag(val, input.dataset.targetContainer, autoEng);
          input.value = "";
          // 리스트 초기화
          const container = safeGet(input.dataset.targetContainer);
          if (container) container.querySelectorAll(".tag-chip").forEach(c => c.style.display = "inline-flex");
        }
      }
    };
  });
}

function addCustomTag(text, targetContainerId, engName = null) {
  if (!text) return;
  
  const internalValue = engName || text; // 영문명이 있으면 영문명을 값으로 사용 (V7.8.1)
  if (engName && engName !== text) {
    TAG_DISPLAY_NAMES[internalValue] = text; // 매핑 데이터에 한글 이름 등록
  }

  // 이미 있는 태그인지 확인 (영문 값으로 비교)
  let existing = null;
  els(".tag-chip").forEach(chip => {
    const chipVal = chip.dataset.value;
    if (chipVal === internalValue) existing = chip;
  });

  if (existing) {
    if (!existing.classList.contains("active")) existing.click();
    return;
  }

  const container = safeGet(targetContainerId) || document.querySelector(".chips-container");
  if (!container) return;

  let groupKey = "selectedGenres";
  if (targetContainerId && (targetContainerId.includes("tech") || targetContainerId.includes("structure") || targetContainerId.includes("vocal"))) {
      groupKey = "selectedMetaTags";
  }

  // 새 태그 생성 및 추가
  const chip = createTagChip(internalValue, groupKey, true);
  container.appendChild(chip);
  
  // 즉시 선택 상태로 전환 및 프롬프트 갱신
  if (!state[groupKey].has(internalValue)) {
      state[groupKey].add(internalValue);
      chip.classList.add("active");
  }
  
  renderSelectionBar();
  updatePromptPreview();
  saveCustomTags();
}

/**
 * UI 입력창에서 태그 추가 호출 (V13.2)
 */
function addCustomTagFromUI(inputId, containerId, groupKey) {
    const input = safeGet(inputId);
    if (!input) return;
    const val = input.value.trim();
    if (!val) return;
    
    addCustomTag(val, containerId);
    input.value = ""; // 입력창 비우기
}

// 커스텀 태그 영구 저장 로직 (V7.9)
function saveCustomTags() {
  const customTags = [];
  els(".tag-chip").forEach(chip => {
    // AI가 생성했거나 수동으로 추가된 커스텀 칩 식별
    // 여기서는 칩 생성 시 명시적인 데이터나 클래스가 부족하므로, 
    // 기본 데이터베이스(GENRES 등)에 없는 것을 커스텀으로 간주하거나 
    // 생성 시점에 특수 속성을 부여하는 것이 좋음.
    // 일단 selectOrAddTagHybrid에서 생성된 것들을 추적하기 위해 data-custom 속성 활용 제안
    if (chip.dataset.isCustom === "true") {
      customTags.push({
        text: TAG_DISPLAY_NAMES[chip.dataset.value] || chip.textContent.trim(),
        value: chip.dataset.value,
        group: chip.dataset.group,
        container: chip.parentNode.id
      });
    }
  });
  storage.set(STORAGE_KEYS.customTags, JSON.stringify(customTags));
}

function loadCustomTags() {
  const data = storage.get(STORAGE_KEYS.customTags);
  if (!data) return;
  try {
    const tags = JSON.parse(data);
    tags.forEach(t => {
      // 복원 시에는 단순히 UI에 추가만 함 (addCustomTag의 내부 로직 활용)
      // 무한 루프 방지를 위해 saveCustomTags 호출하지 않는 내부 버전 필요할 수 있음
      restoreCustomTag(t.text, t.container, t.value, t.group);
    });
  } catch (e) { console.error("커스텀 태그 로드 실패", e); }
}

function restoreCustomTag(ko, containerId, en, group) {
  if (en !== ko) TAG_DISPLAY_NAMES[en] = ko;
  const container = safeGet(containerId);
  if (!container) return;

  const chip = createTagChip(en, group, true);
  chip.dataset.value = en;
  chip.dataset.group = group;
  container.prepend(chip);
}

/**
 * 3) Prompt Generation & API
 */
function getCurrentProvider() {
  const selected = safeGet("api-provider")?.value || storage.get(STORAGE_KEYS.provider) || AI_PROVIDERS.GEMINI;
  if (selected === AI_PROVIDERS.LM_STUDIO) return AI_PROVIDERS.LM_STUDIO;
  if (selected === "lmstudio") return AI_PROVIDERS.LM_STUDIO;
  return selected;
}

/**
 * System Prompt Call Contract
 * - analyzeSongStyleWithAI(...) MUST use getStyleAnalysisPrompt(...)
 *   => STYLE_ANALYSIS_SYSTEM_PROMPT only
 * - generatePrompt(...) MUST use getSongGenerationPrompt(...)
 *   => SYSTEM_PROMPT only
 * - callAIProvider(...) 는 전달받은 systemPrompt를 그대로 사용하며, 자체 기본값으로 섞지 않는다.
 */
function getStyleAnalysisPrompt(inputState) {
  void inputState;
  return (typeof STYLE_ANALYSIS_SYSTEM_PROMPT !== "undefined") ? STYLE_ANALYSIS_SYSTEM_PROMPT : "";
}

function getSongGenerationPrompt(inputState) {
  void inputState;
  return (typeof SYSTEM_PROMPT !== "undefined") ? SYSTEM_PROMPT : "";
}

function buildProviderPromptPayload(promptInputState) {
  const systemPrompt = String(promptInputState?.systemPrompt || "").trim();
  const userPrompt = promptInputState?.userPrompt || "";
  return {
    systemPrompt,
    userPrompt,
    combinedForGemini: `${systemPrompt}\n\nUser Request:\n${userPrompt}`.trim(),
  };
}

async function callAIProvider(provider, promptInputState) {
  const p = provider || AI_PROVIDERS.GEMINI;
  const payload = buildProviderPromptPayload(promptInputState);

  if (p === AI_PROVIDERS.GEMINI) {
    const apiKey = storage.get(STORAGE_KEYS.gemini) || safeGet("api-key-gemini")?.value.trim() || safeGet("api-key")?.value.trim();
    if (!apiKey) return { error: "Gemini API 키가 필요합니다." };

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const userText = String(payload.userPrompt ?? "");
    const systemText = String(payload.systemPrompt || "").trim();

    const geminiBody = {
      contents: [{ role: "user", parts: [{ text: userText }] }],
      generationConfig: {
        temperature: 0.9,
        maxOutputTokens: 8192,
      },
    };
    if (systemText) {
      geminiBody.systemInstruction = { role: "system", parts: [{ text: systemText }] };
    }

    const headers = { "Content-Type": "application/json" };
    const resp = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(geminiBody),
    });

    if (!resp.ok) {
      const errJson = await resp.json().catch(() => null);
      throw new Error(`Gemini 호출 실패 (${resp.status}): ${errJson?.error?.message || resp.statusText}`);
    }

    const data = await resp.json().catch(() => ({}));
    const apiErrMsg = data?.error?.message;

    if (data.error) {
      return { error: `Gemini 호출 실패: ${apiErrMsg || "Gemini API Error"}` };
    }

    const candidates = data?.candidates;
    if (!Array.isArray(candidates) || candidates.length === 0) {
      const blockReason = data?.promptFeedback?.blockReason;
      const hint = blockReason ? `prompt 차단: ${blockReason}` : "candidates가 없거나 비어 있습니다.";
      return { error: `Gemini 응답 없음 — ${hint}` };
    }

    const first = candidates[0];
    const text = first?.content?.parts?.[0]?.text || "";
    if (!text) {
      const fr = first?.finishReason;
      return { error: fr ? `Gemini 응답 텍스트가 비어 있습니다 (finishReason: ${fr}).` : "Gemini 응답 텍스트가 비어 있습니다." };
    }
    return { text };
  }

  if (p === AI_PROVIDERS.CLAUDE) {
    const apiKey = storage.get(STORAGE_KEYS.claude) || safeGet("api-key-claude")?.value.trim();
    if (!apiKey) return { error: "Claude API 키가 필요합니다." };
    const resp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "dangerously-allow-api-key-from-browser": "true",
      },
      body: JSON.stringify({
        model: "claude-3-5-sonnet-20241022",
        max_tokens: 4000,
        system: payload.systemPrompt,
        messages: [{ role: "user", content: payload.userPrompt }],
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (data.error) return { error: data.error.message || "Claude API Error" };
    const text = data?.content?.[0]?.text || "";
    return text ? { text } : { error: "Claude 응답 텍스트가 비어 있습니다." };
  }

  if (p === AI_PROVIDERS.OPENAI) {
    const apiKey = storage.get(STORAGE_KEYS.openai) || safeGet("api-key-openai")?.value.trim();
    if (!apiKey) return { error: "OpenAI API 키가 필요합니다." };
    const resp = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: payload.systemPrompt },
          { role: "user", content: payload.userPrompt },
        ],
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (data.error) return { error: data.error.message || "OpenAI API Error" };
    const text = data?.choices?.[0]?.message?.content || "";
    return text ? { text } : { error: "OpenAI 응답 텍스트가 비어 있습니다." };
  }

  if (p === AI_PROVIDERS.LM_STUDIO) {
    const configuredBase = safeGet("api-url-lm-studio")?.value.trim() || storage.get(STORAGE_KEYS.lmStudioUrl) || "http://localhost:1234/v1";
    const normalizedBase = configuredBase.replace(/\/+$/, "");
    const endpoint = /\/chat\/completions$/i.test(normalizedBase) ? normalizedBase : `${normalizedBase}/chat/completions`;
    const model = safeGet("api-model-lm-studio")?.value.trim() || storage.get(STORAGE_KEYS.lmStudioModel) || "local-model";
    const apiKey = safeGet("api-key-lm-studio")?.value.trim() || storage.get(STORAGE_KEYS.lmStudioApiKey) || "lm-studio";

    try {
      const resp = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: payload.systemPrompt },
            { role: "user", content: payload.userPrompt },
          ],
        }),
      });
      if (!resp.ok) {
        const errorPayload = await resp.json().catch(() => null);
        const detailedMessage = errorPayload?.error?.message;
        if (detailedMessage) {
          return { error: `LM Studio 호출 실패 (HTTP ${resp.status}): ${detailedMessage}` };
        }
        return { error: `LM Studio 호출 실패 (HTTP ${resp.status}): ${resp.statusText || "Unknown Error"}` };
      }
      const data = await resp.json().catch(() => ({}));
      if (data.error) return { error: data.error.message || "LM Studio API Error" };
      const text = data?.choices?.[0]?.message?.content || "";
      return text ? { text } : { error: "LM Studio 응답 텍스트가 비어 있습니다." };
    } catch (_) {
      return { error: "LM Studio 서버에 연결할 수 없습니다. LM Studio 앱의 Local Server가 켜져 있는지 확인하세요." };
    }
  }

  return { error: `지원하지 않는 provider: ${p}` };
}

async function generatePrompt() {
  const inputState = buildPromptInputState();
  const themeInput = safeGet("theme");
  const themeText = themeInput?.value.trim() || "";
  const hasSelectedThemes = state.selectedThemes && state.selectedThemes.size > 0;
  
  if (!themeText && !hasSelectedThemes) { 
    alert("작사할 주제를 입력해 주세요. 참고 곡 정보는 스타일 분석 전용입니다."); 
    if (themeInput) themeInput.focus(); 
    return; 
  }

  const provider = getCurrentProvider();
  console.log("Active Provider Captured:", provider);

  const geminiKey = storage.get(STORAGE_KEYS.gemini) || safeGet("api-key-gemini")?.value.trim() || safeGet("api-key")?.value.trim();
  if (provider === AI_PROVIDERS.GEMINI && !geminiKey) {
    alert("Gemini API 키가 필요합니다. 설정 메뉴에서 입력해 주세요.");
    window.toggleApiSettings();
    return;
  }

  const btn = safeGet("generate-btn");
  const loader = safeGet("loader") || els(".loader")[0];
  if (btn) btn.disabled = true;
  if (loader) loader.classList.remove("hidden");

  const styleParts = [...state.selectedGenres, ...state.selectedMetaTags];
  const structure = safeGet("song-structure")?.value || "auto";
  const vocal = safeGet("vocal-timbre")?.value || "auto";
  const secLang = inputState.secondaryLanguage || "None";
  
  const previewArea = safeGet("prompt-preview");
  const finalPrompt = (previewArea && previewArea.value.trim()) ? previewArea.value.trim() : `주제: ${inputState.theme || themeText}
스타일: ${styleParts.join(", ")}
곡 구성: ${structure}
보컬 음색: ${vocal}
언어: ${inputState.languageRaw || "Korean"} (서브: ${secLang})
보컬 인원: Male ${inputState.vocals.male}, Female ${inputState.vocals.female}, Male Rap ${inputState.vocals.rapMale}, Female Rap ${inputState.vocals.rapFemale}
길이 힌트: ${inputState.music.lengthHint}
BPM: ${inputState.music.bpm ?? "auto"}${inputState.music.bpmPreset ? ` (preset: ${inputState.music.bpmPreset})` : ""}
트랙 수: ${inputState.tracks}`;

  // NOTE: prompt.js로 넘기는 입력은 buildPromptInputState() 기준으로 단일화한다.
  const userRequest = finalPrompt;

  try {
    const aiResult = await callAIProvider(provider, {
      // prompt.js 시스템 프롬프트 + 사용자 메시지를 provider 공통 경로로 전달
      systemPrompt: getSongGenerationPrompt(inputState),
      userPrompt: userRequest,
      inputState,
    });
    if (aiResult.error) throw new Error(aiResult.error);
    const resultText = aiResult.text;

    if (resultText) {
      // DEBUG: JSON 파싱 실패 원인 추적용 원문 로그
      // 예) "여기 결과입니다:\n```json\n{...}\n```" 또는 "## Track...\n... (비JSON)"
      console.log("[DEBUG] Raw LLM response before parseAndDisplayResult:", resultText);
      window.goToStep(3); // Result Step
      const resSec = safeGet("result-section") || safeGet("step-3");
      if (resSec) {
        resSec.classList.remove("hidden");
        await parseAndDisplayResult(resultText);
        resSec.scrollIntoView({ behavior: "smooth" });
      }
    }
  } catch (e) {
    console.error(e);
    alert("오류 발생: " + e.message);
  } finally {
    if (btn) btn.disabled = false;
    if (loader) loader.classList.add("hidden");
  }
}

function tryParsePromptJson(raw) {
  const text = String(raw || "").trim();
  if (!text) return null;

  const candidates = [];
  candidates.push(text);

  // ```json ... ``` 형태 대응
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenced && fenced[1]) candidates.push(fenced[1].trim());

  // 텍스트 중간 JSON 블록 대응
  const firstBrace = text.indexOf("{");
  const lastBrace = text.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(text.slice(firstBrace, lastBrace + 1).trim());
  }

  const isObject = (v) => v && typeof v === "object" && !Array.isArray(v);
  const looksLikeJsonObjectString = (v) => {
    const s = String(v || "").trim();
    return s.startsWith("{") && s.endsWith("}");
  };

  for (const c of candidates) {
    try {
      // 1차 파싱
      const parsed = JSON.parse(c);

      // 규칙 1: 최종적으로 객체만 허용
      if (isObject(parsed)) {
        return parsed;
      }

      // 규칙 2: 배열 래핑 1회 언랩 ([{...}] -> {...})
      if (Array.isArray(parsed)) {
        if (parsed.length > 0 && isObject(parsed[0])) {
          return parsed[0];
        }
        continue;
      }

      // 규칙 3: 문자열 래핑 1회 언랩 ("{...}" -> {...})
      if (typeof parsed === "string" && looksLikeJsonObjectString(parsed)) {
        try {
          const reparsed = JSON.parse(parsed);
          if (isObject(reparsed)) {
            return reparsed;
          }
        } catch (_) {
          // 문자열 2차 파싱 실패 시 다음 후보로 이동
        }
      }
    } catch (_) {}
  }

  return null;
}

function normalizeMusicalKey(rawKey) {
  const key = String(rawKey || "").trim();
  if (!key) return null;
  if (/(major|minor)$/i.test(key)) return key;
  return `${key} minor`;
}

function appendBpmAndKeyToStyle(styleTags, bpmKeyInfo = {}) {
  const tags = Array.isArray(styleTags) ? styleTags.map((v) => String(v).trim()).filter(Boolean) : [];
  const bpm = Number.isFinite(Number(bpmKeyInfo?.bpm)) ? Number(bpmKeyInfo.bpm) : null;
  const key = normalizeMusicalKey(bpmKeyInfo?.key);
  const withMeta = [...tags];
  if (bpm !== null) withMeta.push(`BPM ${bpm}`);
  if (key) withMeta.push(`Key ${key}`);
  return withMeta.join(", ");
}

function parseSongAndArtistFromQuery() {
  const raw = String(safeGet("song-query")?.value || "").trim();
  if (!raw) return { songTitle: "", artistName: "" };
  const parts = raw.split(/\s*[-–—]\s*/).map((s) => s.trim()).filter(Boolean);
  if (parts.length >= 2) return { artistName: parts[0], songTitle: parts.slice(1).join(" - ") };
  const byParts = raw.split(/\s+by\s+/i).map((s) => s.trim()).filter(Boolean);
  if (byParts.length >= 2) return { songTitle: byParts[0], artistName: byParts.slice(1).join(" by ") };
  return { songTitle: "", artistName: "" };
}

function parseSingleBpmValue(input) {
  const raw = String(input ?? "").trim();
  if (!raw) return null;
  // Reject range-like values explicitly (e.g. "80-100", "80~100", "80 to 100")
  if (/(\d+\s*[-~]\s*\d+)|(\d+\s+to\s+\d+)/i.test(raw)) return null;
  const matched = raw.match(/\d{2,3}/);
  if (!matched) return null;
  const bpm = Number(matched[0]);
  if (!Number.isFinite(bpm) || bpm < 40 || bpm > 240) return null;
  return Math.round(bpm);
}

async function fetchBpmFromGetSongBpmApi(songTitle, artistName) {
  const apiKey = String(
    safeGet("api-key-getsongbpm")?.value?.trim() || storage.get(STORAGE_KEYS.getSongBpmApiKey) || ""
  ).trim();
  if (!apiKey || !songTitle || !artistName) return null;
  const lookup = `${songTitle} ${artistName}`.trim();
  const url = `https://api.getsongbpm.com/search/?api_key=${encodeURIComponent(apiKey)}&type=both&lookup=${encodeURIComponent(lookup)}`;
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const data = await resp.json().catch(() => null);
    const song = data?.song || (Array.isArray(data?.search) ? data.search[0] : null);
    const tempo = parseSingleBpmValue(song?.tempo);
    if (!Number.isFinite(tempo) || tempo <= 0) return null;
    return {
      bpm: tempo,
      key: normalizeMusicalKey(song?.key_of),
      label: "실제 BPM",
      sourceType: "getsongbpm",
      warning: "",
    };
  } catch (_) {
    return null;
  }
}

async function fetchBpmFromGeminiEstimate(songTitle, artistName, styleTags) {
  const geminiKey = String(storage.get(STORAGE_KEYS.gemini) || safeGet("api-key-gemini")?.value.trim() || "").trim();
  if (!geminiKey) return null;

  const genre = (styleTags || []).slice(0, 3).join(", ") || "unknown";
  const mood = (state.styleAnalysis?.moodTags || []).slice(0, 4).join(", ") || "unknown";
  const styleDescription = [
    ...(styleTags || []),
    ...(state.styleAnalysis?.instrumentation || []),
  ].join(", ") || "unknown";

  const estimationPrompt = `You are a music expert. Based on the following song information, provide the most accurate BPM and musical key possible.

Rules:
- If you know this specific song, use its actual real BPM and Key.
- If estimating, output ONE specific BPM number (example: 92), never a range.
- Never output a BPM range such as "80-100" or "80~100".
- Base your estimate on mood, energy, and genre combination.
- Return JSON only.

Song info: ${songTitle || "unknown"} by ${artistName || "unknown"}
Genre: ${genre}
Mood: ${mood}
Style description: ${styleDescription}

Respond in this exact JSON format only:
{
  "bpm": 128,
  "key": "A minor",
  "bpm_confidence": "high/medium/low",
  "bpm_source": "known/estimated"
}`;

  const aiResult = await callAIProvider(AI_PROVIDERS.GEMINI, {
    systemPrompt: "You are a music BPM and key estimation assistant. Output valid JSON only.",
    userPrompt: estimationPrompt,
    inputState: {},
  });
  if (aiResult?.error || !aiResult?.text) return null;
  const parsed = tryParsePromptJson(aiResult.text);
  if (!parsed) return null;
  const bpm = parseSingleBpmValue(parsed.bpm);
  if (!Number.isFinite(bpm) || bpm <= 0) return null;
  const confidence = String(parsed.bpm_confidence || "medium").toLowerCase();
  const source = String(parsed.bpm_source || "estimated").toLowerCase();
  const isKnown = source === "known";
  return {
    bpm: Math.round(bpm),
    key: normalizeMusicalKey(parsed.key),
    label: isKnown ? "실제 BPM" : "AI 추정 BPM",
    sourceType: "gemini",
    warning: confidence === "low" ? "⚠ BPM은 추정값입니다" : "",
  };
}

function getGenreBasedBpmEstimate(styleTags) {
  const pool = (styleTags || []).join(" ").toLowerCase();
  if (/\b(ballad|acoustic|lofi|chill)\b/.test(pool)) return 78;
  if (/\b(edm|club|house|dance|festival|trance|techno)\b/.test(pool)) return 128;
  if (/\b(hip hop|hiphop|trap|boom bap|drill)\b/.test(pool)) return 92;
  if (/\b(k-pop|kpop|pop)\b/.test(pool)) return 110;
  return 100;
}

async function detectBpmAndKey(styleTags) {
  const manualBpm = numOrNull(safeGet("bpm-value")?.value);
  if (manualBpm !== null) return { bpm: manualBpm, key: null, label: "실제 BPM", sourceType: "manual", warning: "" };

  const { songTitle, artistName } = parseSongAndArtistFromQuery();
  const fromApi = await fetchBpmFromGetSongBpmApi(songTitle, artistName);
  if (fromApi) return fromApi;

  const fromGemini = await fetchBpmFromGeminiEstimate(songTitle, artistName, styleTags);
  if (fromGemini) return fromGemini;

  return {
    bpm: getGenreBasedBpmEstimate(styleTags),
    key: null,
    label: "장르 기반 추정",
    sourceType: "genre",
    warning: "⚠ BPM은 추정값입니다",
  };
}

function inferVocalGenderFromAnalysis() {
  const vocals = state.styleAnalysis?.vocals || {};
  const main = vocals.main || {};
  const rap = vocals.rap || {};
  const maleCount =
    (Number(main.maleCount) || 0) +
    (Number(rap.maleCount) || 0);
  const femaleCount =
    (Number(main.femaleCount) || 0) +
    (Number(rap.femaleCount) || 0);
  if (maleCount > 0 && femaleCount > 0) return "Both";
  if (femaleCount > 0) return "Female";
  if (maleCount > 0) return "Male";
  return "Both";
}

function calculateWeirdnessValue() {
  const moodPool = [
    ...(state.styleAnalysis?.moodTags || []),
    ...(state.styleAnalysis?.styleTags || []),
  ]
    .map((t) => String(t).toLowerCase())
    .join(" ");

  if (/\b(experimental|avant[\s-]?garde|psychedelic|glitch|abstract)\b/i.test(moodPool)) {
    return 68;
  }
  if (/\b(edm|club|festival|house|techno|trance|big room|bigroom|drop)\b/i.test(moodPool)) {
    return 50;
  }
  if (/\b(ballad|pop|emotional|sentimental|acoustic|soft|calm)\b/i.test(moodPool)) {
    return 28;
  }
  return 35;
}

function calculateStyleInfluenceValue(styleTags) {
  const tags = Array.isArray(styleTags) ? styleTags.map((t) => String(t).trim()).filter(Boolean) : [];
  const lowInfoCount = tags.filter((t) =>
    /^(music|song|good|nice|modern|trendy|vibe|mood)$/i.test(String(t).toLowerCase())
  ).length;
  const concreteCount = tags.length - lowInfoCount;

  if (state.styleAnalysis?.styleAnalysisCorrected) return 80;
  if (concreteCount >= 5) return 80;
  if (concreteCount > 0 && concreteCount < 5) return 55;
  return 65;
}

function buildMoreOptionsPayload(styleTags) {
  const vocalGender = inferVocalGenderFromAnalysis();
  const weirdness = calculateWeirdnessValue();
  const styleInfluence = calculateStyleInfluenceValue(styleTags);
  return {
    vocalGender,
    lyricsMode: "Manual",
    weirdness,
    styleInfluence,
  };
}

function formatMoreOptionsText(options) {
  if (!options) return "";
  return [
    `Vocal Gender: ${options.vocalGender}`,
    `Lyrics Mode: ${options.lyricsMode}`,
    `Weirdness: ${options.weirdness}%`,
    `Style Influence: ${options.styleInfluence}%`,
  ].join("\n");
}

function formatMoreOptionsCopyText(options) {
  if (!options) return "";
  return `Vocal Gender: ${options.vocalGender} | Weirdness: ${options.weirdness}% | Style Influence: ${options.styleInfluence}%`;
}

function processNotes(notesInput, styleMusicString, lyricsString) {
  const notesRaw = String(notesInput || "").trim();
  const styleBase = String(styleMusicString || "").trim();
  const lyricsBase = String(lyricsString || "").trim();
  if (!notesRaw) {
    return {
      styleOfMusic: styleBase,
      lyrics: lyricsBase,
      descriptorCount: 0,
      metaTagCount: 0,
      processed: false,
    };
  }

  const lines = notesRaw.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const metaTags = [];
  const descriptors = [];

  lines.forEach((line) => {
    const fullBracketTag = /^\[[^\]]+\]$/;
    const inlineTagRe = /\[[^\]]+\]/g;
    if (fullBracketTag.test(line)) {
      metaTags.push(line);
      return;
    }

    const foundTags = line.match(inlineTagRe) || [];
    foundTags.forEach((tag) => metaTags.push(String(tag).trim()));
    const leftover = line.replace(inlineTagRe, " ").replace(/\s+/g, " ").trim();
    if (leftover) descriptors.push(leftover);
  });

  const dedupe = (arr) => {
    const seen = new Set();
    const out = [];
    arr.forEach((item) => {
      const v = String(item || "").trim();
      if (!v) return;
      const key = v.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(v);
      }
    });
    return out;
  };

  const uniqueDescriptors = dedupe(descriptors);
  const uniqueMetaTags = dedupe(metaTags);

  let nextStyle = styleBase;
  const bpmKeyPattern = /,?\s*BPM\s*\d+.*$/i;
  if (uniqueDescriptors.length > 0) {
    const descriptorText = uniqueDescriptors.join(", ");
    if (!nextStyle) {
      nextStyle = descriptorText;
    } else if (bpmKeyPattern.test(nextStyle)) {
      nextStyle = nextStyle.replace(
        bpmKeyPattern,
        `, ${descriptorText}$&`
      );
    } else {
      nextStyle += `, ${descriptorText}`;
    }
  }

  const normalizeLine = (s) => String(s || "").trim().toLowerCase();
  const lyricLines = lyricsBase.split(/\r?\n/).map(normalizeLine);
  const tagsToInsert = uniqueMetaTags.filter((tag) => !lyricLines.includes(normalizeLine(tag)));

  let nextLyrics = lyricsBase;
  if (tagsToInsert.length > 0) {
    const tagBlock = tagsToInsert.join("\n");
    nextLyrics = nextLyrics ? `${tagBlock}\n\n${nextLyrics}` : tagBlock;
  }

  return {
    styleOfMusic: nextStyle,
    lyrics: nextLyrics,
    descriptorCount: uniqueDescriptors.length,
    metaTagCount: tagsToInsert.length,
    processed: uniqueDescriptors.length > 0 || tagsToInsert.length > 0,
  };
}

function bindFieldCopyButtons(scopeEl) {
  if (!scopeEl) return;
  scopeEl.querySelectorAll("[data-copy-target]").forEach((btn) => {
    btn.onclick = async () => {
      const targetId = btn.getAttribute("data-copy-target");
      const target = safeGet(targetId);
      if (!target) return;
      try {
        let textToCopy = target.innerText || target.textContent || "";
        if (targetId === "result-more-options-field") {
          const options = target.dataset.moreOptionsJson ? JSON.parse(target.dataset.moreOptionsJson) : null;
          textToCopy = formatMoreOptionsCopyText(options) || textToCopy;
        }
        await navigator.clipboard.writeText(textToCopy);
        const toast = safeGet("toast");
        if (toast) {
          toast.style.display = "block";
          toast.classList.add("show");
          setTimeout(() => {
            toast.style.display = "none";
            toast.classList.remove("show");
          }, 1800);
        }
      } catch (_) {}
    };
  });
}

function setResultField(id, text) {
  const el = safeGet(id);
  if (!el) return;
  el.textContent = (text && String(text).trim()) ? String(text).trim() : "(없음)";
}

function buildSunoCopyText() {
  const title = safeGet("result-title-field")?.textContent?.trim() || "(없음)";
  const lyrics = safeGet("result-lyrics-field")?.textContent?.trim() || "(없음)";
  const style = safeGet("result-style-field")?.textContent?.trim() || "(없음)";
  const exclude = safeGet("result-exclude-field")?.textContent?.trim() || "(없음)";
  const moreOptions = safeGet("result-more-options-field")?.textContent?.trim() || "(없음)";
  return [
    "Title",
    title,
    "",
    "Lyrics",
    lyrics,
    "",
    "Style of Music",
    style,
    "",
    "Exclude",
    exclude,
    "",
    "More Options",
    moreOptions
  ].join("\n");
}

async function parseAndDisplayResult(raw) {
  /**
   * Final Result JSON Schema (normalized)
   * {
   *   title: string,
   *   lyrics: string,
   *   style_tags: string[],
   *   exclude_tags: string[],
   *   debug_prompt?: string
   * }
   */
  const overview = safeGet("ai-overview");
  if (!overview) return;
  const debugPreview = safeGet("prompt-preview");
  const rawText = String(raw || "").trim();

  const data = tryParsePromptJson(rawText);
  if (!data) {
    const rawHead = rawText.slice(0, 500);
    console.log("[DEBUG] parseAndDisplayResult raw head(500):", rawHead);
    overview.innerHTML = `<div style="color:#fca5a5;">❌ JSON 파싱 실패: 유효한 객체(JSON object)를 찾지 못했습니다.</div><pre style="margin-top:8px;white-space:pre-wrap;max-height:180px;overflow:auto;">${rawHead}</pre>`;
    return;
  }

  const warnMissing = (key, fallbackDesc) => {
    console.warn(`[parseAndDisplayResult] Missing or invalid "${key}". Fallback -> ${fallbackDesc}`);
  };

  // debug_prompt는 결과 카드가 아닌 미리보기 탭 전용
  const debugPrompt = (typeof data.debug_prompt === "string" && data.debug_prompt.trim()) ? data.debug_prompt.trim() : rawText;
  if (debugPreview) debugPreview.value = debugPrompt;

  // 필드 누락/형식오류 방어 + 경고 로그
  let title = "";
  if (typeof data.title === "string") title = data.title.trim();
  else warnMissing("title", '""');

  let lyrics = "";
  if (typeof data.lyrics === "string") lyrics = data.lyrics.trim();
  else warnMissing("lyrics", '""');
  if (lyrics) {
    const filtered = lyrics
      .split(/\r?\n/)
      .filter((line) => !/^\s*\[style\s*:/i.test(String(line || "").trim()))
      .join("\n")
      .trim();
    if (filtered !== lyrics) {
      console.warn('[parseAndDisplayResult] Removed legacy "[Style: ...]" lines from lyrics.');
      lyrics = filtered;
    }
  }

  // 보컬 코멘트 언어 모드 점검 로그 (표시는 변환 없이 원문 유지)
  const currentLangMode = getVocalCommentLanguageMode(safeGet("language")?.value || "");
  const hasKoVocalComment = /\[(여성 보컬|남성 보컬|여성 랩|남성 랩)\s*[–-]/.test(lyrics);
  const hasEnVocalComment = /\[(female vocal|male vocal|female rap|male rap)\s*[–-]/i.test(lyrics);
  if (currentLangMode === "ko" && hasEnVocalComment && !hasKoVocalComment) {
    console.warn('[parseAndDisplayResult] Vocal comment language mismatch: expected Korean comments.');
  }
  if (currentLangMode === "en" && hasKoVocalComment && !hasEnVocalComment) {
    console.warn('[parseAndDisplayResult] Vocal comment language mismatch: expected English comments.');
  }

  let styleTags = [];
  if (Array.isArray(data.style_tags)) {
    styleTags = data.style_tags.map((v) => String(v).trim()).filter(Boolean);
  } else {
    warnMissing("style_tags", "[]");
  }

  let excludeTags = [];
  if (Array.isArray(data.exclude_tags)) {
    excludeTags = data.exclude_tags.map((v) => String(v).trim()).filter(Boolean);
  } else {
    warnMissing("exclude_tags", "[]");
  }

  const notesInput = safeGet("notes-input")?.value || "";
  const bpmKeyInfo = await detectBpmAndKey(styleTags);
  const styleWithBpmKey = appendBpmAndKeyToStyle(styleTags, bpmKeyInfo);
  const notesProcessed = processNotes(notesInput, styleWithBpmKey, lyrics);
  const style = notesProcessed.styleOfMusic;
  lyrics = notesProcessed.lyrics;
  const exclude = excludeTags.join(", ");
  const moreOptions = buildMoreOptionsPayload(styleTags);
  const moreOptionsText = formatMoreOptionsText(moreOptions);

  overview.innerHTML = `<div>프롬프트가 성공적으로 생성되었습니다. 아래 5개 필드에서 개별 복사 또는 전체 복사를 사용할 수 있습니다.</div>`;
  setResultField("result-title-field", title);
  setResultField("result-lyrics-field", lyrics);
  setResultField("result-style-field", style);
  setResultField("result-exclude-field", exclude);
  setResultField("result-more-options-field", moreOptionsText);
  const moreOptionsEl = safeGet("result-more-options-field");
  if (moreOptionsEl) {
    moreOptionsEl.dataset.moreOptionsJson = JSON.stringify(moreOptions);
  }
  const bpmSourceIndicator = safeGet("bpm-source-indicator");
  if (bpmSourceIndicator) {
    const sourceType = bpmKeyInfo?.sourceType || "genre";
    const dotColor =
      sourceType === "getsongbpm" || sourceType === "manual" ? "#22c55e" :
      sourceType === "gemini" ? "#eab308" :
      "#9ca3af";
    const warning = bpmKeyInfo?.warning ? ` ${bpmKeyInfo.warning}` : "";
    bpmSourceIndicator.innerHTML = `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${dotColor};margin-right:6px;"></span>${bpmKeyInfo?.label || "장르 기반 추정"}${warning}`;
    bpmSourceIndicator.classList.remove("hidden");
  }
  const notesIndicator = safeGet("notes-processing-indicator");
  if (notesIndicator) {
    if (notesProcessed.processed) {
      notesIndicator.textContent = `✓ Notes 처리됨: 스타일 텍스트 ${notesProcessed.descriptorCount}개 → Style of Music 추가 / 태그 ${notesProcessed.metaTagCount}개 → Lyrics 삽입`;
      notesIndicator.classList.remove("hidden");
    } else {
      notesIndicator.textContent = "";
      notesIndicator.classList.add("hidden");
    }
  }
  const hasResult = Boolean((title || "").trim() || (lyrics || "").trim());
  const emptyHint = safeGet("result-empty-hint");
  if (emptyHint && hasResult) emptyHint.classList.add("hidden");
  updateDevScenarioBanner();
}

/**
 * 4) Settings & Compatibility
 */
function setupApiDrawer() {
  const drawer = safeGet("api-drawer") || safeGet("api-panel");
  const toggle = safeGet("api-settings-toggle");
  const save = safeGet("save-key-btn");
  const providerSelect = safeGet("api-provider");
  
  const toggleFn = () => { if (drawer) drawer.classList.toggle("hidden"); drawer?.classList.toggle("open"); };
  if (toggle) toggle.onclick = toggleFn;
  window.toggleApiSettings = toggleFn;

  const updateFields = () => {
    const val = providerSelect?.value;
    els(".api-fields").forEach(f => f.classList.add("hidden"));
    safeGet(`${val}-fields`)?.classList.remove("hidden");
    const label = safeGet("current-provider-label");
    if (label) {
      const providerKey = String(val || AI_PROVIDERS.GEMINI);
      const providerLabel = PROVIDER_LABELS[providerKey] || providerKey;
      label.textContent = `Provider: ${providerLabel}`;
    }
  };
  if (providerSelect) providerSelect.onchange = updateFields;

  // 입력 필드 변경 시 미리보기 업데이트 등록
  const inputs = ["song-query", "theme", "notes-input", "language", "secondary-language", "lyrics-tone", "track-count", "male-vocal-count", "female-vocal-count", "male-rap-count", "female-rap-count", "bpm-value", "lyric-ratio-slider", "lyric-ratio-toggle", "song-duration"];
  inputs.forEach(id => {
    const el = safeGet(id);
    if (el) {
      el.addEventListener('input', (e) => {
        if (id === "song-query") handleSongInputAutoSelect(e.target.value);
        updatePromptPreview();
      });
      el.addEventListener('change', updatePromptPreview);
    }
  });

  // Initial Load - Force Gemini as default unless explicitly saved otherwise
  const savedP = storage.get(STORAGE_KEYS.provider);
  if (providerSelect) {
    providerSelect.value = savedP || "gemini";
    updateFields();
  }
  
  const setVal = (id, key) => { const el = safeGet(id); if (el) el.value = storage.get(key) || ""; };
  setVal("api-key-gemini", STORAGE_KEYS.gemini);
  setVal("api-key", STORAGE_KEYS.gemini);
  setVal("api-key-claude", STORAGE_KEYS.claude);
  setVal("api-key-openai", STORAGE_KEYS.openai);
  setVal("api-key-lm-studio", STORAGE_KEYS.lmStudioApiKey);
  setVal("api-url-lm-studio", STORAGE_KEYS.lmStudioUrl);
  setVal("api-model-lm-studio", STORAGE_KEYS.lmStudioModel);
  setVal("api-key-getsongbpm", STORAGE_KEYS.getSongBpmApiKey);

  // 고급 메타 태그 탭 전환 로직 (V6.4)
  const techTabs = els(".tech-tabs .tab-btn");
  if (techTabs.length > 0) {
    techTabs.forEach(btn => {
      btn.onclick = () => {
        const targetId = btn.getAttribute("data-tech-target");
        techTabs.forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        
        els(".tech-panel").forEach(p => {
          p.classList.add("hidden");
          p.classList.remove("active");
        });
        const target = safeGet(targetId);
        if (target) {
          target.classList.remove("hidden");
          target.classList.add("active");
        }
      };
    });
  }
}

function normalizeThemePreset(rawPreset) {
  const baseName = String(rawPreset?.name || rawPreset?.title || rawPreset || "").trim();
  const splitIdx = baseName.indexOf(":");
  const parsedCategory = splitIdx > -1 ? baseName.slice(0, splitIdx).trim() : "일반";
  const parsedTitle = splitIdx > -1 ? baseName.slice(splitIdx + 1).trim() : baseName;
  const promptText = String(rawPreset?.prompt || rawPreset?.fullDescription || rawPreset?.shortDescription || "").trim();
  const shortAuto = promptText.length > 64 ? `${promptText.slice(0, 64)}...` : promptText;
  return {
    id: rawPreset?.id || parsedTitle,
    category: rawPreset?.category || parsedCategory,
    title: rawPreset?.title || parsedTitle,
    shortDescription: rawPreset?.shortDescription || shortAuto || "설명을 확인해 주세요.",
    fullDescription: rawPreset?.fullDescription || rawPreset?.markdown || promptText || "상세 설명이 없습니다.",
    promptValue: rawPreset?.prompt || promptText || parsedTitle,
  };
}

function openPresetDetail(preset) {
  const modal = safeGet("preset-detail-modal");
  const titleEl = safeGet("preset-modal-title");
  const contentEl = safeGet("preset-modal-body");
  if (!modal || !titleEl || !contentEl || !preset) return;
  titleEl.textContent = `${preset.category} · ${preset.title}`;
  const fullText = String(preset.fullDescription || "").trim();
  if (typeof window.marked !== "undefined") {
    contentEl.innerHTML = window.marked.parse(fullText);
  } else {
    contentEl.textContent = fullText;
  }
  modal.classList.remove("hidden");
  modal.setAttribute("aria-hidden", "false");
}

function closePresetDetail() {
  const modal = safeGet("preset-detail-modal");
  if (!modal) return;
  modal.classList.add("hidden");
  modal.setAttribute("aria-hidden", "true");
}

function setupPromptDebugToggle() {
  const toggleBtn = safeGet("prompt-debug-toggle");
  const panel = safeGet("prompt-debug-panel");
  if (!toggleBtn || !panel || toggleBtn.dataset.bound) return;
  toggleBtn.dataset.bound = "1";
  toggleBtn.addEventListener("click", () => {
    const isHidden = panel.classList.toggle("hidden");
    toggleBtn.innerHTML = isHidden
      ? '<i class="fa-solid fa-terminal"></i> 프롬프트 미리보기 (고급)'
      : '<i class="fa-solid fa-terminal"></i> 프롬프트 미리보기 닫기';
  });
}

function setupThemePresets() {
  const container = safeGet("theme-preset-container") || safeGet("theme-preset");
  if (!container || !window.THEME_PRESETS) return;

  container.innerHTML = "";
  const closeBtn = safeGet("preset-modal-close");
  const modal = safeGet("preset-detail-modal");
  if (closeBtn && !closeBtn.dataset.bound) {
    closeBtn.dataset.bound = "1";
    closeBtn.addEventListener("click", closePresetDetail);
  }
  if (modal && !modal.dataset.bound) {
    modal.dataset.bound = "1";
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closePresetDetail();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closePresetDetail();
    });
  }

  window.THEME_PRESETS.forEach((item) => {
    const preset = normalizeThemePreset(item);
    const card = document.createElement("div");
    card.className = "preset-card";
    if (state.selectedThemes.has(preset.promptValue)) card.classList.add("is-active");
    card.innerHTML = `
      <div class="preset-card-title">${preset.title}</div>
      <div class="preset-card-desc">${preset.shortDescription}</div>
      <div class="preset-card-meta">
        <span class="preset-card-category">${preset.category}</span>
        <button type="button" class="preset-detail-btn">자세히</button>
      </div>
    `;

    card.addEventListener("click", () => {
      if (card.classList.toggle("is-active")) {
        state.selectedThemes.add(preset.promptValue);
      } else {
        state.selectedThemes.delete(preset.promptValue);
      }
      renderSelectionBar();
      updatePromptPreview();
    });

    const detailBtn = card.querySelector(".preset-detail-btn");
    if (detailBtn) {
      detailBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        openPresetDetail(preset);
      });
    }

    container.appendChild(card);
  });
}

function setupStructureAndVocals() {
  if (!window.SONG_STRUCTURES || !window.VOCAL_TONES) {
    setTimeout(setupStructureAndVocals, 200);
    return;
  }
  const structCont = safeGet("v81-structure-container");
  const vocalCont = safeGet("v81-vocal-tonal-container");

  if (structCont && window.SONG_STRUCTURES) {
    structCont.innerHTML = "";
    // Basic/Standard 우선 정렬 (V13.0)
    const sortedStructs = [...window.SONG_STRUCTURES].sort((a, b) => {
        const aBasic = a.en.startsWith("Basic");
        const bBasic = b.en.startsWith("Basic");
        if (aBasic && !bBasic) return -1;
        if (!aBasic && bBasic) return 1;
        return 0;
    });
    sortedStructs.forEach(s => {
      const chip = createTagChip(s, "selectedMetaTags");
      structCont.appendChild(chip);
    });
  }

  if (vocalCont && window.VOCAL_TONES) {
    vocalCont.innerHTML = "";
    // Basic/Standard 우선 정렬 (V13.0)
    const sortedTones = [...window.VOCAL_TONES].sort((a, b) => {
        const aBasic = a.en.startsWith("Basic");
        const bBasic = b.en.startsWith("Basic");
        if (aBasic && !bBasic) return -1;
        if (!aBasic && bBasic) return 1;
        return 0;
    });
    sortedTones.forEach(v => {
      const chip = createTagChip(v, "selectedMetaTags");
      vocalCont.appendChild(chip);
    });
  }
}

function setupSongQueryField() {
  const songInput = safeGet("song-query");
  if (songInput) {
    songInput.oninput = (e) => {
      const val = e.target.value.trim();
      const hint = safeGet("theme-usage-hint");
      if (val && hint) hint.style.display = "block";
      else if (hint) hint.style.display = "none";
      // handleSongInputAutoSelect(val); // 자동 호출 제거
    };
  }
}

window.copyAllResult = function() {
  const text = buildSunoCopyText();
  navigator.clipboard.writeText(text).then(() => {
    const t = safeGet("toast");
    if (t) { t.classList.add("show"); setTimeout(() => t.classList.remove("show"), 2000); }
  });
};

function updatePromptPreview() {
  const preview = safeGet("prompt-preview");
  if (!preview) return;
  const inputState = buildPromptInputState();

  // LEGACY_UNUSED_REFERENCE_INPUT:
  // const songQuery = safeGet("song-query")?.value.trim() || "";
  // 최종 생성 프롬프트에는 참고곡/레퍼런스 원문을 직접 주입하지 않는다.
  const userThemeText = safeGet("theme")?.value.trim() || "";
  const selectedThemePrompts = [...state.selectedThemes];
  
  // 가사 컨셉 조합
  let combinedLyricsConcept = "";
  if (selectedThemePrompts.length > 0) {
    combinedLyricsConcept = selectedThemePrompts.join(" / ");
    if (userThemeText) combinedLyricsConcept += " + " + userThemeText;
  } else {
    combinedLyricsConcept = userThemeText || "Standard Lyrics";
  }

  const styleParts = [...state.selectedGenres, ...state.selectedMetaTags];
  
  // 보컬 인원 계산 및 멀티 캐릭터 매칭 엔진 (V13.0 개편)
  const mVocals = inputState.vocals.male;
  const fVocals = inputState.vocals.female;
  const mRaps = inputState.vocals.rapMale;
  const fRaps = inputState.vocals.rapFemale;

  // 지능형 인원 합산: 노래와 랩을 겸할 수 있으므로 각 성별의 최댓값 기준
  const malePerformersCount = Math.max(mVocals, mRaps);
  const femalePerformersCount = Math.max(fVocals, fRaps);

  // 선택된 음색(Timbres) 필터링
  const selectedTones = [...state.selectedMetaTags].filter(t => {
      const isPredefined = window.VOCAL_TONES?.some(v => v.en === t);
      return isPredefined;
  });

  // 성별별 음색 분리 및 할당 전략
  let vocalInstruction = "";
  if (malePerformersCount > 0 || femalePerformersCount > 0) {
      let maleVocalPart = "";
      if (malePerformersCount > 0) {
          const roles = (mVocals > 0 && mRaps > 0) ? "Vocals & Rap" : (mVocals > 0 ? "Vocals" : "Rap");
          maleVocalPart = `${malePerformersCount} Male Performer(s) [${roles}]`;
          // 상세 음색 매칭 (선택된 음색 중 'Male' 단어 포함된 것 우선)
          const mTimbreTags = selectedTones.filter(t => t.toLowerCase().includes("male"));
          if (mTimbreTags.length > 0) maleVocalPart += `: ${mTimbreTags.join(", ")}`;
      }

      let femaleVocalPart = "";
      if (femalePerformersCount > 0) {
          const roles = (fVocals > 0 && fRaps > 0) ? "Vocals & Rap" : (fVocals > 0 ? "Vocals" : "Rap");
          femaleVocalPart = `${femalePerformersCount} Female Performer(s) [${roles}]`;
          // 상세 음색 매칭 (선택된 음색 중 'Female' 단어 포함된 것 우선)
          const fTimbreTags = selectedTones.filter(t => t.toLowerCase().includes("female") || t.toLowerCase().includes("girl"));
          if (fTimbreTags.length > 1 && femalePerformersCount > 1) {
              // 사용자 요청: 다인원 시 개별 음색 할당 (Singer 1: Cute, Singer 2: Husky)
              femaleVocalPart = `${femalePerformersCount} Female Performers (Character Assigned: ${fTimbreTags.map((t, i) => `Singer ${i+1}: ${t}`).join(" / ")})`;
          } else if (fTimbreTags.length > 0) {
              femaleVocalPart += `: ${fTimbreTags.join(", ")}`;
          }
      }

      vocalInstruction = [maleVocalPart, femaleVocalPart].filter(p => p).join(" | ");
      
      // 사용자 보컬 설정에 따른 명시적 캐릭터 매칭 추가 (v15.0)
      let charAssigned = [];
      if (fVocals > 0) charAssigned.push("[Character 1 (Female): Lead Vocalist]");
      if (mVocals > 0) charAssigned.push(`[Character ${charAssigned.length + 1} (Male): Lead Vocalist]`);
      if (fRaps > 0) charAssigned.push(`[Character ${charAssigned.length + 1} (Female): Rapper]`);
      if (mRaps > 0) charAssigned.push(`[Character ${charAssigned.length + 1} (Male): Rapper]`);
      
      if (charAssigned.length > 0) {
          vocalInstruction += ` | Assignment: ${charAssigned.join(", ")}`;
      }

      if (vocalInstruction) styleParts.push(vocalInstruction);

      const dashboardText = safeGet("vocal-dashboard-text");
      if (dashboardText) {
          let summary = [];
          if (malePerformersCount > 0) {
              const mRoles = (mVocals > 0 && mRaps > 0) ? "노래+랩" : (mVocals > 0 ? "노래" : "랩");
              summary.push(`🙋‍♂️ 남성 ${malePerformersCount}명 (${mRoles})`);
          }
          if (femalePerformersCount > 0) {
              const fRoles = (fVocals > 0 && fRaps > 0) ? "노래+랩" : (fVocals > 0 ? "노래" : "랩");
              summary.push(`🙋‍♀️ 여성 ${femalePerformersCount}명 (${fRoles})`);
          }
          
          if (summary.length > 0) {
              dashboardText.innerHTML = summary.join(" / ") + "<br><small style='opacity:0.8; font-size:0.75rem;'>* 음색 태그 선택 시 개별 캐릭터가 할당됩니다.</small>";
              safeGet("vocal-dashboard").style.borderColor = "var(--primary)";
          } else {
              dashboardText.innerText = "인원을 입력하면 자동으로 최적의 역할이 할당됩니다.";
              safeGet("vocal-dashboard").style.borderColor = "rgba(0, 255, 204, 0.15)";
          }
      }
  }

  // BPM 및 템포 추가 (V8.5)
  if (inputState.music.bpm !== null) styleParts.push(`${inputState.music.bpm} BPM`);
  else if (inputState.music.bpmPreset) styleParts.push(String(inputState.music.bpmPreset));

  const lang = inputState.languageRaw || "Korean";
  const vocalCommentLanguageMode = getVocalCommentLanguageMode(lang);
  const secLang = inputState.secondaryLanguage || "None";
  const tracks = String(inputState.tracks || 1);
  
  // 가사 비율 정보 구성 (V8.7)
  const ratioSlider = safeGet("lyric-ratio-slider");
  const ratioToggle = safeGet("lyric-ratio-toggle");
  const ratio = ratioSlider ? ratioSlider.value : 100;
  
  // 토글이 켜져 있을 때만 비율 정보 포함 (V8.7.3)
  const isRatioActive = ratioToggle ? ratioToggle.checked : true;
  const isInstrumental = lang === "Instrumental";
  const duration = safeGet("song-duration")?.value || "Normal";
  
  // 가사 비중 정보 구성 (Instrumental일 경우 제외)
  const ratioInfo = (secLang !== "None" && isRatioActive && !isInstrumental) ? `| Ratio: ${lang} ${ratio}%, ${secLang} ${100 - ratio}%` : "";

  // 곡 규모/길이 전략 (V9.0)
  let scaleInstruction = "";
  if (duration === "Short") scaleInstruction = "Design a concise structure (approx 1:30) with focus on core melody.";
  else if (duration === "Long") scaleInstruction = "Design an extended, epic structure (approx 4:15) with multiple instrumental solos and bridges.";
  else if (duration === "Full") scaleInstruction = "Design a maximalist full-length structure with complex transitions and detailed sections.";
  else scaleInstruction = "Design a standard professional structure (approx 3:00).";

  // 지능형 프롬프트 분할 (V12.0 고도화)
  const normalizedAnalysisTags = [
    ...(state.styleAnalysis?.styleTags || []),
    ...(state.styleAnalysis?.moodTags || []),
  ].filter(Boolean);
  const analyzedStyleTags = normalizedAnalysisTags.join(", ");
  const analysisExcludeHints = [...(state.styleAnalysis?.analysisExcludeTags || [])].filter(Boolean).join(", ");
  const mainVocalDesc = String(state.styleAnalysis?.vocals?.main?.description || "").trim();
  const rapVocalDesc = String(state.styleAnalysis?.vocals?.rap?.description || "").trim();
  const vocalCharacterHints = [
    mainVocalDesc ? `female/male main vocal: ${mainVocalDesc}` : "",
    rapVocalDesc ? `female/male rapper: ${rapVocalDesc}` : "",
  ].filter(Boolean).join(" | ");
  let mainConcept = combinedLyricsConcept || "Standard Lyrics";
  
  // 가사 생성 지능형 지침 선정 (V12.0)
  let lyricsInstructions = "";
  if (isInstrumental) {
    lyricsInstructions = "[Pure Instrumental Track - NO LYRICS]";
  } else {
    const baseTheme = combinedLyricsConcept || "a beautiful emotional story";
    if (!combinedLyricsConcept) {
        // 주제가 비어있을 경우 현재 분위기(Mood) 반영 지시
        const moodTags = [...state.selectedMetaTags].filter(t => !t.startsWith("["));
        const currentMood = moodTags.length > 0 ? moodTags.join(", ") : "emotional and polished";
        lyricsInstructions = `Create highly professional, natural lyrics matching the ${currentMood} atmosphere. Focus on emotional storytelling with rhythmic word choices that match the beat perfectly. Avoid any awkward phrasing. Use professional songwriting techniques (proper rhymes, flow, and cadence).`;
    } else {
        // 주제가 있을 경우 해당 컨셉 유지 + 고품질 지시
        lyricsInstructions = `Theme/Lyrics Concept: ${baseTheme}. Write professional-grade lyrics following this concept strictly. Ensure natural word selection, rhythmic flow that fits the beat, and eliminate all awkward expressions. Follow expert songwriting principles for maximum impact and naturalness.`;
    }

    // 보컬 인원 설정에 따른 가사 내 섹션 태그 강제 지시 (v15.0)
    if (mVocals > 0 || fVocals > 0 || mRaps > 0 || fRaps > 0) {
        let vocalReq = [];
        if (fVocals > 0) vocalReq.push("[Female Singer]");
        if (mVocals > 0) vocalReq.push("[Male Singer]");
        if (fRaps > 0) vocalReq.push("[Female Rapper]");
        if (mRaps > 0) vocalReq.push("[Male Rapper]");
        lyricsInstructions += `\n[IMPORTANT] Explicitly use ${vocalReq.join(", ")} tags at the start of each relevant section in the lyrics to distinguish performers clearly based on your structure design.`;
    }
  }

  const template = `[Architecture Design Request]
- Core Style Guide: ${mainConcept}
- Style Analysis Tags (normalized): ${analyzedStyleTags || "none"}
- Style Analysis Exclude Hints (from template when corrected): ${analysisExcludeHints || "none"}
- Story/Lyrics Reference: ${lyricsInstructions}
- Vocal Character Hints: ${vocalCharacterHints || "none"}
- Vocal Comment Language Mode: ${vocalCommentLanguageMode}
- Song Scale/Duration Plan: ${scaleInstruction}
- Language: ${isInstrumental ? "Instrumental" : lang}${(!isInstrumental && secLang !== "None") ? ' (Sub: ' + secLang + ')' : ''} ${ratioInfo}
- Tracks: ${tracks}
- Style Tags (English ONLY): ${styleParts.join(", ")}

[Mandatory High-Quality Guidelines]
1. Do NOT include any [Style: ...] line inside lyrics.
2. Start each section with performer comment lines like [Female Vocal - soft emotional tone] or [Male Rap - playful light flow], using Vocal Character Hints when available.
3. After performer comment lines, write pure singable lyrics only.
4. Use English Section Tags in [Section: Detail] format (e.g., [Intro], [Chorus]).
5. Include [Instrumental] directions on independent lines when needed.
6. LYRIC QUALITY: Use sophisticated, natural expressions. Follow professional songwriting cadence and ensure every word fits the rhythmic structure perfectly. Avoid simplistic or robotic phrasing.`;

  preview.value = template;
}

/**
 * 참고곡 입력 시 로컬 DB/SONG_GENRE_MAP만 반영 (태그 자동 선택).
 * AI 스타일 분석은 requestManualAnalysis(분석 버튼)에서만 실행한다.
 */
function handleSongInputAutoSelect(text) {
  if (!text || text.length < 2) {
    return { changed: false, foundInLocal: false, query: String(text || "").trim() };
  }

  let changed = false;
  const query = text.trim();
  const normalizedQuery = query.toLowerCase().replace(/\s+/g, '');
  
  // [중요] '아이유 밤편지' 등 주요 곡 로컬 매핑 강화 (V9.5)
  const LOCAL_DB = {
    "밤편지": ["folk", "ballad", "acoustic guitar", "sweet male/female"],
    "ditto": ["new jeans", "house", "uk garage", "emotional"],
    "hype boy": ["pop", "dance", "r&b", "bright"],
    "iu": ["k-pop", "female vocalist"]
  };

  for (const [key, tags] of Object.entries(LOCAL_DB)) {
    if (normalizedQuery.includes(key)) {
      console.log(`로컬 DB 매칭됨: ${key}`);
      tags.forEach(tag => {
        if (selectTagInUI(tag)) changed = true;
      });
      break;
    }
  }

  // 기존 SONG_GENRE_MAP도 확인
  const sortedSongs = Object.keys(SONG_GENRE_MAP).sort((a, b) => b.length - a.length);
  let foundInLocal = false;
  for (const songKey of sortedSongs) {
    if (normalizedQuery.includes(songKey.toLowerCase().replace(/\s+/g, ''))) {
      const tags = SONG_GENRE_MAP[songKey];
      tags.forEach(tag => {
        if (selectTagInUI(tag)) changed = true;
      });
      foundInLocal = true;
      break; 
    }
  }

  if (changed) {
    renderSelectionBar();
    updatePromptPreview();
  }

  return { changed, foundInLocal, query };
}

/**
 * 스타일 분석 API로 보내기 전 입력 정제: http(s) URL 및 URL이 들어 있던 괄호 블록 제거.
 * 예: "djmax - 바람 (https://youtu.be/xxx)" → "djmax - 바람"
 */
function sanitizeStyleInput(text) {
  let s = String(text || "").trim();
  if (!s) return s;
  s = s.replace(/\s*\([^)]*https?:\/\/[^)]*\)/gi, "");
  s = s.replace(/https?:\/\/[^\s)]+/gi, "");
  s = s.replace(/\(\s*\)/g, "");
  s = s.replace(/\s+/g, " ").trim();
  return s;
}

// 스타일 분석 전용 파이프라인 (v17 unified)
async function analyzeSongStyleWithAI(query, type = "song") {
  const rawInput = String(query || "").trim();
  const styleAnalysisInput = sanitizeStyleInput(rawInput);
  const themeInputText = safeGet("theme")?.value.trim() || "";
  const providerSelect = safeGet("api-provider");
  const provider = providerSelect ? providerSelect.value : "gemini";

  let apiKey = "";
  if (provider === "gemini") apiKey = storage.get(STORAGE_KEYS.gemini);
  else if (provider === "claude") apiKey = storage.get(STORAGE_KEYS.claude);
  else if (provider === "openai") apiKey = storage.get(STORAGE_KEYS.openai);
  else if (provider === AI_PROVIDERS.LM_STUDIO || provider === "lm_studio") apiKey = storage.get(STORAGE_KEYS.lmStudioApiKey) || "lm-studio";

  if (!apiKey) {
    alert(`${provider.toUpperCase()} API 키가 설정되지 않았습니다. 설정(톱니바퀴) 메뉴에서 키를 입력해주세요.`);
    return;
  }

  if (lastAnalyzedQuery === styleAnalysisInput && type === "song") return;
  lastAnalyzedQuery = styleAnalysisInput;

  const feedbackInput = safeGet(type === "song" ? "song-query" : "theme");
  const statusEl = safeGet("analysis-status");
  const isSongAnalysis = type === "song";

  if (isSongAnalysis && !rawInput.includes("http") && !rawInput.toLowerCase().includes("youtu") && !rawInput.includes("추가정보")) {
    const feedbackCard = safeGet("analysis-feedback-card");
    if (feedbackCard) {
      feedbackCard.classList.remove("hidden");
      if (statusEl) statusEl.classList.add("hidden");
      alert("해당 노래가 어떤 노래인지 정확히 파악하기 위해, 유튜브 주소를 입력해 주세요!");
      const input = safeGet("extra-info-input");
      if (input) input.focus();
      return;
    }
  }

  if (statusEl) statusEl.classList.remove("hidden");
  if (feedbackInput) feedbackInput.style.border = "1px solid var(--accent)";

  const analysisUserPrompt = `Analyze style traits from input and return JSON only.
[INPUT]
- styleAnalysisInput: "${styleAnalysisInput}"
- themeInput (context only): "${themeInputText}"`;
  const analysisInputState = buildPromptInputState();

  try {
    const promptInputState = {
      systemPrompt: getStyleAnalysisPrompt(analysisInputState),
      userPrompt: analysisUserPrompt,
      inputState: analysisInputState,
    };
    const aiResult = await callAIProvider(provider, promptInputState);
    if (aiResult.error) {
      alert(`${provider.toUpperCase()} 분석 중 오류가 발생했습니다: ${aiResult.error}`);
      return;
    }

    let result = null;
    try {
      const rawJson = String(aiResult.text || "").replace(/```json|```/g, "").trim();
      result = JSON.parse(rawJson);
    } catch (e) {
      console.error("스타일 분석 JSON 파싱 실패:", e);
      return;
    }
    if (!result || typeof result !== "object") return;

    const styleTags = Array.isArray(result.styleTags) ? result.styleTags.map(v => String(v).trim()).filter(Boolean) : [];
    const moodTags = Array.isArray(result.moodTags) ? result.moodTags.map(v => String(v).trim()).filter(Boolean) : [];
    const instrumentation = Array.isArray(result.instrumentation) ? result.instrumentation.map(v => String(v).trim()).filter(Boolean) : [];
    const vocalStyle = Array.isArray(result.vocalStyle) ? result.vocalStyle.map(v => String(v).trim()).filter(Boolean) : [];
    const structureHints = Array.isArray(result.structureHints) ? result.structureHints.map(v => String(v).trim()).filter(Boolean) : [];
    const bpmHint = Number.isFinite(Number(result.bpmHint)) ? Number(result.bpmHint) : null;

    const normalizeCount = (v) => {
      const n = Number(v);
      if (!Number.isFinite(n)) return 0;
      return Math.max(0, Math.round(n));
    };
    const mainVocals = (result.main_vocals && typeof result.main_vocals === "object") ? result.main_vocals : {};
    const rapVocals = (result.rap_vocals && typeof result.rap_vocals === "object") ? result.rap_vocals : {};
    const vocals = {
      main: {
        maleCount: normalizeCount(mainVocals.male_count),
        femaleCount: normalizeCount(mainVocals.female_count),
        description: String(mainVocals.description || "").trim(),
      },
      rap: {
        maleCount: normalizeCount(rapVocals.male_count),
        femaleCount: normalizeCount(rapVocals.female_count),
        description: String(rapVocals.description || "").trim(),
      },
    };

    const normalized = normalizeStyleTags({
      styleTags: [...styleTags, ...vocalStyle],
      moodTags,
      vocals,
      bpmHint,
    });

    state.styleAnalysis = {
      source: styleAnalysisInput,
      styleTags: normalized.styleTags,
      moodTags: normalized.moodTags,
      bpmHint,
      instrumentation,
      vocals,
      analysisExcludeTags: normalized.excludeTags,
      styleAnalysisCorrected: normalized.corrected,
    };

    const applyTags = (tags, containerId) => {
      tags.forEach((tag) => {
        if (tag) selectOrAddTagHybrid(tag, tag, containerId);
      });
    };
    applyTags(normalized.styleTags, "main-genre-container");
    applyTags(normalized.moodTags, "sub-genre-container");
    applyTags(vocalStyle, "v81-vocal-tonal-container");
    applyTags(instrumentation, "tech-instrument");
    applyTags(structureHints, "v81-structure-container");

    applyStyleAnalysisToUI(state.styleAnalysis);

    const feedbackCard = safeGet("analysis-feedback-card");
    if (feedbackCard) feedbackCard.classList.add("hidden");
    renderSelectionBar();
    updatePromptPreview();
  } catch (e) {
    console.error("AI 분석 오류:", e);
    const apiErrorDetail = e.message || "Unknown Error";
    alert(`[분석 오류] 스타일 분석 중 문제가 발생했습니다.\n상세내용: ${apiErrorDetail}`);
  } finally {
    if (feedbackInput) feedbackInput.style.border = "";
    if (statusEl) statusEl.classList.add("hidden");
  }
}

function selectOrAddTagHybrid(ko, en, containerId) {
  if (!ko || !en) return false;
  let foundChip = null;
  els(".tag-chip").forEach(chip => {
    if (chip.dataset.value === en || chip.textContent.includes(ko)) foundChip = chip;
  });

  if (foundChip) {
    if (!foundChip.classList.contains("active")) {
      foundChip.click();
      return true;
    }
    return false;
  }
  addCustomTag(ko, containerId, en);
  return true;
}

// UI에서 태그를 찾아 활성화하는 헬퍼 함수
function selectTagInUI(tagName) {
  let activated = false;
  els(".tag-chip").forEach(chip => {
    const chipVal = chip.dataset.value;
    const chipText = chip.textContent.trim();
    const group = chip.dataset.group;
    
    // 값(en) 또는 표시명(ko) 중 하나라도 일치하면 활성화
    if (chipVal === tagName || chipText.includes(tagName)) {
      if (!chip.classList.contains("active")) {
        chip.classList.add("active");
        if (group && state[group]) {
          state[group].add(chipVal);
          activated = true;
        }
      }
    }
  });
  return activated;
}

// 가사 비율 슬라이더 초기화 및 핸들링 (V8.7)
function setupLyricRatioSlider() {
  const slider = safeGet("lyric-ratio-slider");
  const mainInput = safeGet("main-ratio-input");
  const subInput = safeGet("sub-ratio-input");
  const toggle = safeGet("lyric-ratio-toggle");
  const secondaryLang = safeGet("secondary-language");
  const container = safeGet("lyric-ratio-container");

  if (!slider) return;

  const updateVisibility = () => {
    const isMainInst = safeGet("language")?.value === "Instrumental";
    const isSecLangNone = secondaryLang && secondaryLang.value === "None";
    const isToggleOff = toggle && !toggle.checked;
    
    // 1. 가사 비중 조절 비활성화 로직 (V8.8)
    const isRatioDisabled = isMainInst || isSecLangNone || isToggleOff;
    if (container) container.style.opacity = isRatioDisabled ? "0.4" : "1";
    slider.disabled = isRatioDisabled;
    if (mainInput) mainInput.disabled = isRatioDisabled;
    if (subInput) subInput.disabled = isRatioDisabled;

    // 2. 보컬 관련 UI 전면 비활성화 로직 (V9.2)
    const vocalTargetIds = ["v81-vocal-tonal-container", "male-vocal-count", "female-vocal-count", "male-rap-count", "female-rap-count", "vocal-timbre"];
    vocalTargetIds.forEach(id => {
        const el = safeGet(id);
        if (el) {
            // 입력창/선택창 비활성화
            if (el.tagName === "INPUT" || el.tagName === "SELECT") el.disabled = isMainInst;
            
            // 시각적 피드백 (부모 그룹 투명함 처리)
            const group = el.closest(".input-group") || el;
            group.style.opacity = isMainInst ? "0.4" : "1";
            group.style.pointerEvents = isMainInst ? "none" : "auto";
        }
    });
  };

  slider.oninput = (e) => {
    updateLyricRatioDisplay(e.target.value);
    updatePromptPreview();
  };

  if (toggle) {
    toggle.onchange = () => {
      updateVisibility();
      updatePromptPreview();
    };
  }

  // 수동 입력 이벤트 (V8.7.1 연동 보완)
  if (mainInput) {
    mainInput.oninput = (e) => {
      let val = parseInt(e.target.value || "0");
      if (val > 100) val = 100; if (val < 0) val = 0;
      slider.value = val;
      if (subInput) subInput.value = 100 - val;
      updatePromptPreview();
    };
  }
  if (subInput) {
    subInput.oninput = (e) => {
      let val = parseInt(e.target.value || "0");
      if (val > 100) val = 100; if (val < 0) val = 0;
      slider.value = 100 - val;
      if (mainInput) mainInput.value = 100 - val;
      updatePromptPreview();
    };
  }

  if (secondaryLang) {
    secondaryLang.addEventListener('change', () => {
      updateVisibility();
      updatePromptPreview();
    });
  }

  // 메인 언어 변경 시에도 가사 비중 가시성 업데이트 (V8.8)
  const mainLang = safeGet("language");
  if (mainLang) {
    mainLang.addEventListener('change', () => {
      updateVisibility();
      updatePromptPreview();
    });
  }
  
  updateLyricRatioDisplay(slider.value);
  updateVisibility();
}

function updateLyricRatioDisplay(val) {
  const mainInput = safeGet("main-ratio-input");
  const subInput = safeGet("sub-ratio-input");
  if (mainInput) mainInput.value = val;
  if (subInput) subInput.value = 100 - val;
}

// LEGACY_COMPAT: 과거 자동 분석 훅 유지용. 실제 입력 이벤트 연결은 setupSongQueryField에서 단일 처리.
function setupThemeAutoAnalysis() {
  const songQuery = safeGet("song-query");
  if (!songQuery) return;
  // v9 기준으로 통일하기 위해 legacy oninput 오버라이드 제거
}

// 수동 분석 요청 함수 (V9.7)
function requestManualAnalysis(type) {
    const songInput = safeGet("song-query");
    const themeInput = safeGet("theme");
    
    if (type === "song") {
        const query = songInput?.value.trim();
        if (!query || query.length < 2) {
            alert("분석할 노래 제목이나 가수를 입력해주세요.");
            return;
        }
        const { foundInLocal } = handleSongInputAutoSelect(query);
        if (!foundInLocal) {
            analyzeSongStyleWithAI(query);
        }
    } else {
        const query = themeInput?.value.trim();
        if (!query || query.length < 5) {
            alert("추천받을 주제를 최소 5자 이상 입력해주세요.");
            return;
        }
        analyzeSongStyleWithAI(query, "theme");
    }
}

// [V15.9~16.0] 추가 정보를 포함한 재분석 함수
async function reAnalyzeWithExtraInfo() {
  const query = (safeGet("song-query")?.value || "").trim();
  const extra = (safeGet("extra-info-input")?.value || "").trim();
  if (!extra) {
      alert("유튜브 주소나 아티스트명을 입력해 주세요!");
      return;
  }
  
  // 캐시 무효화 효과를 위해 lastAnalyzedQuery 초기화 및 분석 요청
  lastAnalyzedQuery = null; 
  await analyzeSongStyleWithAI(`${query} (${extra})`, "song");
}

document.addEventListener('DOMContentLoaded', () => {
  if (typeof init === 'function') init();
});
