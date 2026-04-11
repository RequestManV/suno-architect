/**
 * Suno Architect Desktop — Flask frontend
 * API: POST /analyze, POST /generate
 */

const LS_GEMINI = "gemini_key";
const LS_GEMINI_LEGACY = "SUNO_ARCHITECT_GEMINI_KEY";
const LS_GETSONGBPM = "getsongbpm_key";

const POPULAR_GENRES = [
  "Pop", "R&B", "Hip-Hop", "Rock", "Jazz", "Electronic", "EDM", "Ballad",
  "Soul", "Neo-Soul", "Funk", "Disco", "Classical", "Acoustic", "Folk",
  "Country", "Reggae", "Latin", "K-Pop", "J-Pop", "Indie", "Alternative",
  "Metal", "Punk", "Blues", "Gospel", "Trap", "Lo-fi", "Ambient", "Cinematic",
  "City Pop", "Bossa Nova", "Retro Pop", "Indie Pop", "Dream Pop",
  "Soft Rock", "Adult Contemporary", "Singer-Songwriter",
  "Funk Soul", "Gospel Soul", "Jazz Fusion",
  "Afrobeat", "Reggaeton", "Cumbia", "Flamenco",
  "Shuffle Groove", "Finger-picking", "Acoustic Pop",
  "Orchestral Pop", "Chamber Pop", "Baroque Pop",
  "Lo-fi Soul", "Bedroom Pop", "Vintage Soul",
  "Electric Blues", "Jazz Blues", "New Jack Swing",
];

const INSTRUMENT_TAGS = [
  "Piano", "Guitar", "Bass", "Drums", "Synthesizer", "Strings", "Violin",
  "Trumpet", "Saxophone", "Rhodes", "Organ", "Choir", "808", "Hi-hat",
  "Acoustic Guitar", "Electric Guitar", "Flute", "Cello",
  "Ukulele", "Trombone", "Brass Section", "Orchestral Strings", "Clarinet",
  "Harmonica", "Tambourine", "Shaker", "Congas", "Bongo",
  "Finger Snaps", "Claps", "Hand Claps", "Synth Pad", "Electric Piano",
  "Upright Bass", "Double Bass", "Banjo", "Mandolin", "Sitar",
  "Steel Drum", "Marimba", "Vibraphone", "Backing Vocals",
];

const STRUCTURE_TAGS = [
  "Intro", "Verse", "Verse 2", "Pre-Chorus",
  "Chorus", "Post-Chorus", "Bridge", "Outro",
  "Hook", "Drop", "Build-Up", "Interlude",
  "Breakdown", "Refrain", "Coda", "Tag",
];

const BPM_PRESETS = { slow: 70, mid: 100, fast: 130, edm: 145 };

let lastAnalysis = null;
let bpmLockedFromAnalysis = false;

function $(id) {
  return document.getElementById(id);
}

function migrateLocalStorage() {
  const cur = localStorage.getItem(LS_GEMINI);
  if (!cur) {
    const leg = localStorage.getItem(LS_GEMINI_LEGACY);
    if (leg) {
      localStorage.setItem(LS_GEMINI, leg);
    }
  }
}

function getGeminiKey() {
  return (localStorage.getItem(LS_GEMINI) || "").trim();
}

function getGetSongBpmKey() {
  return (localStorage.getItem(LS_GETSONGBPM) || "").trim();
}

function setActiveSteps(step) {
  document.querySelectorAll(".step-nav .step").forEach((el) => {
    el.classList.toggle("active", Number(el.dataset.step) === step);
  });
}

function showToast(msg) {
  const t = $("toast");
  if (!t) return;
  t.textContent = msg;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2000);
}

function showError(msg) {
  const text = msg || "오류가 발생했습니다.";
  console.error("Analyze / server error:", text);
  alert(text);
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderAnalysisCard(a, videoTitle) {
  displayAnalysisResult(a, videoTitle);
}

function displayAnalysisResult(analysis, videoTitle) {
  const card = $("analysis-result-card");
  if (!card) return;
  const a = analysis || {};
  const mood = Array.isArray(a.mood) ? a.mood.join(", ") : String(a.mood || "");
  const inst = Array.isArray(a.instruments) ? a.instruments.join(", ") : String(a.instruments || "");
  const yt =
    videoTitle != null && String(videoTitle).trim() !== ""
      ? `<div class="row"><span class="label">영상 제목</span> ${escapeHtml(String(videoTitle).trim())}</div>`
      : "";
  card.innerHTML = `
    ${yt}
    <div class="row"><span class="label">제목</span> ${escapeHtml(a.title || "")}</div>
    <div class="row"><span class="label">아티스트</span> ${escapeHtml(a.artist || "")}</div>
    <div class="row"><span class="label">BPM</span> <span class="dot-green"></span>${escapeHtml(String(a.bpm ?? ""))} <span style="color:#888;font-size:12px;">(실제 측정값)</span></div>
    <div class="row"><span class="label">Key</span> <span class="dot-green"></span>${escapeHtml(a.key || "")} <span style="color:#888;font-size:12px;">(실제 측정값)</span></div>
    <div class="row"><span class="label">장르</span> ${escapeHtml(a.genre || "")}${a.subgenre ? " / " + escapeHtml(a.subgenre) : ""}</div>
    <div class="row"><span class="label">무드</span> ${escapeHtml(mood)}</div>
    <div class="row"><span class="label">에너지</span> ${escapeHtml(a.energy || "")}</div>
    <div class="row"><span class="label">보컬</span> ${escapeHtml(a.vocal_style || "")}</div>
    <div class="row"><span class="label">악기</span> ${escapeHtml(inst)}</div>
  `;
  $("analysis-card-wrap").classList.remove("hidden");
  card.style.display = "block";
}

async function postJsonFixed(url, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  let data = {};
  try {
    data = await res.json();
  } catch (_) {}
  return { ok: res.ok, status: res.status, data };
}

function displayOrDash(v) {
  const s = v === null || v === undefined ? "" : String(v).trim();
  return s || "—";
}

function formatPercent(n) {
  if (n === null || n === undefined || n === "") return "—";
  const num = Number(n);
  if (!Number.isFinite(num)) return `${String(n).replace(/%/g, "")}%`;
  return `${Math.round(num)}%`;
}

function getSelectedTags(containerId) {
  const c = document.getElementById(containerId);
  if (!c) return [];
  return Array.from(c.querySelectorAll(".genre-chip.active, .tag-btn.selected")).map((el) => {
    return (el.dataset.value || el.textContent || "").trim();
  }).filter(Boolean);
}

function renderChips(containerId, labels) {
  const c = document.getElementById(containerId);
  if (!c) return;
  c.innerHTML = "";
  labels.forEach((label) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "genre-chip tag-btn";
    chip.dataset.value = label;
    chip.textContent = label;
    chip.addEventListener("click", () => {
      chip.classList.toggle("active");
      chip.classList.toggle("selected");
    });
    c.appendChild(chip);
  });
}

function initStructureTags() {
  const container = $("v81-structure-container") || $("structure-tag-container");
  if (!container) return;
  container.innerHTML = "";
  STRUCTURE_TAGS.forEach((tag) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "genre-chip tag-btn";
    btn.textContent = `[${tag}]`;
    btn.dataset.value = `[${tag}]`;
    btn.dataset.structure = tag;
    btn.addEventListener("click", () => {
      btn.classList.toggle("active");
      btn.classList.toggle("selected");
    });
    container.appendChild(btn);
  });
}

function showStructureOrder(structureList) {
  const display = $("structure-flow-display");
  if (!display || !Array.isArray(structureList) || structureList.length === 0) return;
  display.innerHTML = "";
  structureList.forEach((section, index) => {
    const chip = document.createElement("span");
    chip.className = "structure-flow-chip";
    chip.textContent = String(section);
    display.appendChild(chip);
    if (index < structureList.length - 1) {
      const arrow = document.createElement("span");
      arrow.className = "structure-flow-arrow";
      arrow.textContent = "→";
      display.appendChild(arrow);
    }
  });
}

function normalizeStructureSectionName(section) {
  const s = String(section || "").trim();
  if (!s) return "";
  return s
    .replace(/^\[/, "")
    .replace(/\]$/, "")
    .replace(/\s*\d+$/, "")
    .trim();
}

function populateStructureTags(analysis) {
  const container = $("v81-structure-container") || $("structure-tag-container");
  if (!container) return;

  container.querySelectorAll(".tag-btn, .genre-chip").forEach((btn) => {
    btn.classList.remove("active");
    btn.classList.remove("selected");
  });

  let structureList = [];
  if (Array.isArray(analysis.song_structure) && analysis.song_structure.length > 0) {
    const uniqueTypes = new Set();
    analysis.song_structure.forEach((section) => {
      const normalized = normalizeStructureSectionName(section);
      if (normalized) uniqueTypes.add(normalized);
    });
    structureList = Array.from(uniqueTypes);
  } else {
    const genre = String(analysis.genre || "").toLowerCase();
    if (genre.includes("k-pop") || genre.includes("pop")) {
      structureList = ["Intro", "Verse", "Pre-Chorus", "Chorus", "Post-Chorus", "Bridge", "Outro"];
    } else if (genre.includes("ballad")) {
      structureList = ["Intro", "Verse", "Chorus", "Bridge", "Outro"];
    } else if (genre.includes("edm") || genre.includes("electronic")) {
      structureList = ["Intro", "Build-Up", "Drop", "Breakdown", "Drop", "Outro"];
    } else if (genre.includes("hip-hop") || genre.includes("rap")) {
      structureList = ["Intro", "Verse", "Hook", "Chorus", "Bridge", "Outro"];
    } else {
      structureList = ["Intro", "Verse", "Chorus", "Bridge", "Outro"];
    }
    if (analysis.has_rap) structureList.push("Hook");
  }

  const allTags = container.querySelectorAll(".tag-btn, .genre-chip");
  allTags.forEach((btn) => {
    const btnText = String(btn.textContent || "").replace(/[\[\]]/g, "").trim().toLowerCase();
    if (structureList.some((s) => normalizeStructureSectionName(s).toLowerCase() === btnText)) {
      btn.classList.add("active");
      btn.classList.add("selected");
    }
  });

  showStructureOrder(
    Array.isArray(analysis.song_structure) && analysis.song_structure.length > 0
      ? analysis.song_structure
      : structureList
  );
}

function filterChips(containerId, query) {
  const c = document.getElementById(containerId);
  if (!c) return;
  const q = (query || "").trim().toLowerCase();
  c.querySelectorAll(".genre-chip").forEach((chip) => {
    const t = (chip.dataset.value || chip.textContent || "").toLowerCase();
    chip.style.display = !q || t.includes(q) ? "" : "none";
  });
}

function parseIntSafe(id, def) {
  const raw = document.getElementById(id)?.value;
  const n = parseInt(String(raw ?? def), 10);
  return Number.isFinite(n) ? n : def;
}

function clamp(n, lo, hi) {
  return Math.min(hi, Math.max(lo, n));
}

function getLyricRatio() {
  const enabled = $("lyric-ratio-toggle")?.checked !== false;
  if (!enabled) {
    return { main: 100, sub: 0 };
  }
  let main = parseInt($("lyric-main-ratio")?.value ?? "100", 10);
  let sub = parseInt($("lyric-sub-ratio")?.value ?? "0", 10);
  if (!Number.isFinite(main)) main = 100;
  if (!Number.isFinite(sub)) sub = 0;
  main = clamp(main, 0, 100);
  sub = clamp(sub, 0, 100);
  return { main, sub };
}

function syncLyricRatioFromSlider() {
  const sliderVal = clamp(parseInt($("lyric-ratio-slider")?.value ?? "100", 10) || 100, 0, 100);
  const sub = 100 - sliderVal;
  if ($("lyric-main-ratio")) $("lyric-main-ratio").value = String(sliderVal);
  if ($("lyric-sub-ratio")) $("lyric-sub-ratio").value = String(sub);
  updateLyricRatioDisplay();
}

function syncSliderFromInputs() {
  const main = clamp(parseInt($("lyric-main-ratio")?.value ?? "100", 10) || 0, 0, 100);
  const sub = clamp(parseInt($("lyric-sub-ratio")?.value ?? "0", 10) || 0, 0, 100);
  if ($("lyric-ratio-slider")) $("lyric-ratio-slider").value = String(main);
  updateLyricRatioDisplay();
}

function updateLyricRatioDisplay() {
  const { main, sub } = getLyricRatio();
  const el = $("lyric-ratio-display");
  if (el) el.textContent = `메인 언어 ${main}% / 보조 언어 ${sub}%`;
}

function setLyricRatioEnabled(on) {
  const box = $("lyric-ratio-controls");
  if (box) box.classList.toggle("is-disabled", !on);
  ["lyric-main-ratio", "lyric-sub-ratio", "lyric-ratio-slider"].forEach((id) => {
    const inp = $(id);
    if (inp) inp.disabled = !on;
  });
}

function updateVocalDashboard() {
  const m = parseIntSafe("male-vocal-count", 0);
  const f = parseIntSafe("female-vocal-count", 0);
  const mr = parseIntSafe("male-rap-count", 0);
  const fr = parseIntSafe("female-rap-count", 0);
  const total = parseIntSafe("group-total-count", 0);
  const parts = [];
  if (f > 0) parts.push(`여성 보컬 ${f}명`);
  if (m > 0) parts.push(`남성 보컬 ${m}명`);
  if (fr > 0) parts.push(`여성 랩 ${fr}명`);
  if (mr > 0) parts.push(`남성 랩 ${mr}명`);
  let dashText = parts.length > 0 ? parts.join(" · ") : "보컬 미설정";
  if (total > 1) {
    dashText += ` (총 ${total}명)`;
  } else if (total === 1) {
    dashText += " (솔로)";
  }
  const dashboard = $("vocal-dashboard-text") || $("vocal-dashboard");
  if (dashboard) dashboard.textContent = dashText;
}

function updateGroupTypeDisplay() {
  const total = parseIntSafe("group-total-count", 0);
  const display = $("group-type-display");
  if (!display) return;

  if (total === 0) {
    display.textContent = "";
  } else if (total === 1) {
    display.textContent = "👤 솔로 아티스트";
  } else if (total === 2) {
    display.textContent = "👥 듀오";
  } else if (total === 3) {
    display.textContent = "👥 트리오";
  } else if (total <= 5) {
    display.textContent = `👥 ${total}인조 그룹`;
  } else if (total <= 9) {
    display.textContent = `👥 ${total}인조 대형 그룹`;
  } else {
    display.textContent = `👥 ${total}인 앙상블/밴드`;
  }
}

function normalizeMatchStr(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function chipLabelMatchesBlob(chipLabel, blob) {
  const a = normalizeMatchStr(chipLabel);
  const b = normalizeMatchStr(blob);
  if (!a || !b) return false;
  return b.includes(a) || a.includes(b);
}

function genreTokens(s) {
  return String(s || "")
    .split(/[/,|]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

function clearChipActive(containerId) {
  $(containerId)?.querySelectorAll(".genre-chip.active, .tag-btn.selected").forEach((ch) => {
    ch.classList.remove("active");
    ch.classList.remove("selected");
  });
}

function activateChipsMatchingBlob(containerId, blob) {
  if (!blob) return;
  const tokens = genreTokens(blob);
  const fullBlob = normalizeMatchStr(blob);
  $(containerId)?.querySelectorAll(".genre-chip").forEach((tag) => {
    const label = tag.dataset.value || tag.textContent || "";
    const hitToken = tokens.some((t) => chipLabelMatchesBlob(label, t));
    const hitFull = chipLabelMatchesBlob(label, fullBlob);
    if (hitToken || hitFull) {
      tag.classList.add("active");
      tag.classList.add("selected");
    }
  });
}

function addTagIfNotExists(containerId, tagText) {
  if (!tagText || !tagText.trim()) return null;
  const container = document.getElementById(containerId);
  if (!container) return null;

  const normalized = tagText.trim();
  const existing = Array.from(container.querySelectorAll(".tag-btn, .genre-chip"));
  const alreadyExists = existing.find(
    (btn) => (btn.textContent || "").trim().toLowerCase() === normalized.toLowerCase()
  );
  if (alreadyExists) {
    alreadyExists.classList.add("active");
    alreadyExists.classList.add("selected");
    return alreadyExists;
  }

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "genre-chip tag-btn active selected";
  btn.textContent = normalized;
  btn.dataset.value = normalized;
  btn.setAttribute("data-auto-generated", "true");
  btn.title = "AI 분석으로 자동 추가된 태그";
  btn.addEventListener("click", () => {
    btn.classList.toggle("active");
    btn.classList.toggle("selected");
  });
  container.appendChild(btn);
  return btn;
}

function clearAutoGeneratedTags() {
  document
    .querySelectorAll('.tag-btn[data-auto-generated="true"], .genre-chip[data-auto-generated="true"]')
    .forEach((tag) => tag.remove());
  showToast("자동 생성 태그가 삭제되었습니다");
}

function analysisInstrumentsList(analysis) {
  const raw = analysis?.instruments;
  if (Array.isArray(raw)) return raw.map((x) => String(x).trim()).filter(Boolean);
  if (typeof raw === "string" && raw.trim())
    return raw.split(/[,;]+/).map((x) => x.trim()).filter(Boolean);
  return [];
}

function processInstrumentList(instruments, containerId) {
  const allInstruments = [];
  (instruments || []).forEach((instr) => {
    const parts = String(instr || "")
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    allInstruments.push(...parts);
  });

  allInstruments.forEach((instr) => {
    if (!instr) return;
    const instrLower = instr.toLowerCase();
    const container = document.getElementById(containerId);
    if (!container) return;

    const existingTags = Array.from(container.querySelectorAll(".tag-btn, .genre-chip"));
    const matched = existingTags.find((tag) => {
      const t = (tag.textContent || "").trim().toLowerCase();
      return instrLower.includes(t) || t.includes(instrLower);
    });

    if (matched) {
      matched.classList.add("active");
      matched.classList.add("selected");
    } else {
      const formatted = instr
        .trim()
        .split(" ")
        .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : w))
        .join(" ");
      addTagIfNotExists(containerId, formatted);
    }
  });
}

function buildVocalMembers(analysis) {
  if (analysis && analysis.vocal_members && typeof analysis.vocal_members === "object") {
    return analysis.vocal_members;
  }

  const gender = String(analysis?.vocal_gender || "").toLowerCase();
  const count = parseInt(analysis?.vocal_count, 10) || 1;
  const hasRap =
    analysis?.has_rap === true ||
    analysis?.has_rap === "true" ||
    analysis?.has_rap === 1 ||
    analysis?.has_rap === "1";
  const hasSpoken =
    analysis?.has_spoken_word === true ||
    analysis?.has_spoken_word === "true" ||
    analysis?.has_spoken_word === 1 ||
    analysis?.has_spoken_word === "1";
  const isGroup = count > 1;

  let maleVocal = 0;
  let femaleVocal = 0;
  let maleRap = 0;
  let femaleRap = 0;

  if (gender === "male") {
    if (hasRap && count > 1) {
      maleRap = Math.floor(count / 3) || 1;
      maleVocal = count - maleRap;
    } else {
      maleVocal = count;
    }
  } else if (gender === "female") {
    if (hasRap && count > 1) {
      femaleRap = 1;
      femaleVocal = count - 1;
    } else {
      femaleVocal = count;
    }
  } else if (gender === "mixed") {
    femaleVocal = Math.ceil(count / 2);
    maleVocal = Math.floor(count / 2);
  }

  return {
    male_vocal: maleVocal,
    female_vocal: femaleVocal,
    male_rap: maleRap,
    female_rap: femaleRap,
    is_group: isGroup,
    group_size: count,
    has_harmonies: count > 2,
    has_ad_libs: hasSpoken,
    has_spoken_word: hasSpoken,
  };
}

function pulseChip(tag) {
  if (tag && typeof tag.animate === "function") {
    tag.animate(
      [
        { boxShadow: "0 0 0 0 rgba(139, 92, 246, 0.45)" },
        { boxShadow: "0 0 0 10px rgba(139, 92, 246, 0)" },
      ],
      { duration: 500, easing: "ease-out" }
    );
  }
}

/** After /analyze: mirror analysis into Step 2 (and related) controls. */
function populateFromAnalysis(analysis) {
  if (!analysis || typeof analysis !== "object") return;

  // 1. BPM
  const bpmInput = $("bpm-value");
  if (bpmInput && analysis.bpm !== undefined && analysis.bpm !== null && String(analysis.bpm).trim() !== "") {
    bpmInput.value = String(analysis.bpm);
  }

  clearChipActive("main-genre-container");
  clearChipActive("sub-genre-container");
  clearChipActive("instrument-container");
  clearChipActive("v81-structure-container");
  clearChipActive("structure-tag-container");

  // 2-3. Main/Sub genre with dynamic tag creation
  [analysis.genre, analysis.subgenre].filter(Boolean).forEach((g, index) => {
    const containerId = index === 0 ? "main-genre-container" : "sub-genre-container";
    const container = $(containerId);
    if (!container) return;
    const gLower = String(g).trim().toLowerCase();
    const existingTags = Array.from(container.querySelectorAll(".tag-btn, .genre-chip"));
    const matched = existingTags.find((tag) => {
      const t = (tag.textContent || "").trim().toLowerCase();
      return gLower.includes(t) || t.includes(gLower);
    });
    if (matched) {
      matched.classList.add("active");
      matched.classList.add("selected");
    } else {
      const formatted = String(g)
        .trim()
        .split(" ")
        .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : w))
        .join(" ");
      addTagIfNotExists(containerId, formatted);
    }
  });

  // 3-2. Additional genre tags (analysis.genre_tags), with fallback
  if (!analysis.genre_tags || !Array.isArray(analysis.genre_tags) || analysis.genre_tags.length === 0) {
    analysis.genre_tags = [];
    if (analysis.genre) analysis.genre_tags.push(analysis.genre);
    if (analysis.subgenre) {
      const subParts = String(analysis.subgenre)
        .split("/")
        .map((s) => s.trim())
        .filter(Boolean);
      analysis.genre_tags.push(...subParts);
    }
    if (analysis.era) analysis.genre_tags.push(analysis.era);
  }

  if (Array.isArray(analysis.genre_tags)) {
    if (analysis.genre_tags[0]) {
      addTagIfNotExists("main-genre-container", String(analysis.genre_tags[0]).trim());
    }
    analysis.genre_tags.slice(1).forEach((tag) => {
      if (!tag) return;
      addTagIfNotExists("sub-genre-container", String(tag).trim());
    });
  }

  // 4. Vocal configuration (use buildVocalMembers fallback)
  ["male-vocal-count", "female-vocal-count", "male-rap-count", "female-rap-count"].forEach((id) => {
    const el = $(id);
    if (el) el.value = "0";
  });

  const vocalMembers = buildVocalMembers(analysis);
  const femaleVocalEl = $("female-vocal-count");
  const maleVocalEl = $("male-vocal-count");
  const maleRapEl = $("male-rap-count");
  const femaleRapEl = $("female-rap-count");
  const groupTotalEl = $("group-total-count");
  if (femaleVocalEl) femaleVocalEl.value = String(vocalMembers.female_vocal || 0);
  if (maleVocalEl) maleVocalEl.value = String(vocalMembers.male_vocal || 0);
  if (maleRapEl) maleRapEl.value = String(vocalMembers.male_rap || 0);
  if (femaleRapEl) femaleRapEl.value = String(vocalMembers.female_rap || 0);
  if (groupTotalEl) {
    if (analysis?.vocal_members?.group_size) {
      groupTotalEl.value = String(analysis.vocal_members.group_size);
    } else if (analysis.vocal_count) {
      groupTotalEl.value = String(parseInt(analysis.vocal_count, 10) || 0);
    } else {
      groupTotalEl.value = "0";
    }
    updateGroupTypeDisplay();
  }

  const parts = [];
  if ((vocalMembers.female_vocal || 0) > 0) parts.push(`여성 보컬 ${vocalMembers.female_vocal}명`);
  if ((vocalMembers.male_vocal || 0) > 0) parts.push(`남성 보컬 ${vocalMembers.male_vocal}명`);
  if ((vocalMembers.female_rap || 0) > 0) parts.push(`여성 랩 ${vocalMembers.female_rap}명`);
  if ((vocalMembers.male_rap || 0) > 0) parts.push(`남성 랩 ${vocalMembers.male_rap}명`);
  if (vocalMembers.is_group && (vocalMembers.group_size || 0) > 0) {
    parts.push(`(총 ${vocalMembers.group_size}인 그룹)`);
  }
  if (vocalMembers.has_harmonies) parts.push("하모니 있음");
  const dashboard = $("vocal-dashboard-text") || $("vocal-dashboard");
  if (dashboard) dashboard.textContent = parts.length ? parts.join(" · ") : "보컬 미설정";

  // 5. Instruments (split compound names before matching)
  if (analysis.instruments && Array.isArray(analysis.instruments)) {
    processInstrumentList(analysis.instruments, "instrument-container");
  } else {
    processInstrumentList(analysisInstrumentsList(analysis), "instrument-container");
  }

  // 6. Song structure tags from analysis
  populateStructureTags(analysis);

  // 7. Language
  const langSelect = $("language");
  if (langSelect && analysis.language) {
    const langMap = {
      korean: "Korean",
      english: "English",
      japanese: "Japanese",
      chinese: "Chinese",
      cantonese: "Cantonese",
      spanish: "Spanish",
      french: "French",
      german: "German",
      italian: "Italian",
      portuguese: "Portuguese",
      russian: "Russian",
      vietnamese: "Vietnamese",
      thai: "Thai",
      indonesian: "Indonesian",
      hindi: "Hindi",
      arabic: "Arabic",
      latin: "Latin",
      greek: "Greek",
      turkish: "Turkish",
      instrumental: "Instrumental",
    };
    const lower = String(analysis.language).trim().toLowerCase();
    const mapped = langMap[lower];
    if (mapped) {
      langSelect.value = mapped;
    } else {
      const opt = Array.from(langSelect.options).find(
        (o) => o.value.toLowerCase() === lower
      );
      if (opt) langSelect.value = opt.value;
    }
  }

  // 7-2. Secondary language + lyric ratio auto-fill
  const secLangSelect = $("secondary-language");
  const mainRatioInput = $("main-ratio-input") || $("lyric-main-ratio");
  const subRatioInput = $("sub-ratio-input") || $("lyric-sub-ratio");
  const ratioSlider = $("lyric-ratio-slider");
  const ratioToggle = $("lyric-ratio-toggle");
  const ratioDisplay = document.querySelector(".ratio-display") || $("lyric-ratio-display");

  const detectedLang = String(analysis.language || "").toLowerCase();
  const detectedGenre = String(analysis.genre || "").toLowerCase();

  let mainRatio = 100;
  let subRatio = 0;
  let secLang = "None";

  if (
    detectedLang.includes("korean") ||
    detectedGenre.includes("k-pop") ||
    detectedGenre.includes("kpop")
  ) {
    // K-Pop often mixes in English hooks.
    secLang = "English";
    mainRatio = 75;
    subRatio = 25;
  } else if (
    detectedLang.includes("japanese") ||
    detectedGenre.includes("j-pop") ||
    detectedGenre.includes("jpop")
  ) {
    secLang = "None";
    mainRatio = 100;
    subRatio = 0;
  } else if (detectedLang.includes("english")) {
    secLang = "None";
    mainRatio = 100;
    subRatio = 0;
  }

  if (secLangSelect) {
    const options = Array.from(secLangSelect.options);
    const match = options.find(
      (o) =>
        o.value.toLowerCase().includes(secLang.toLowerCase()) ||
        o.text.toLowerCase().includes(secLang.toLowerCase())
    );
    if (match) secLangSelect.value = match.value;
  }

  if (ratioToggle) ratioToggle.checked = true;
  if (mainRatioInput) mainRatioInput.value = String(mainRatio);
  if (subRatioInput) subRatioInput.value = String(subRatio);
  if (ratioSlider) ratioSlider.value = String(mainRatio);
  setLyricRatioEnabled(true);
  updateLyricRatioDisplay();
  if (ratioDisplay) {
    ratioDisplay.textContent = `메인 언어 ${mainRatio}% / 보조 언어 ${subRatio}%`;
  }

  // 7-3. Concept auto-fill (only if empty)
  const conceptTextarea = $("theme");
  if (conceptTextarea && !conceptTextarea.value.trim()) {
    const theme = String(analysis.lyrics_theme || "").trim();
    const moodJoined = Array.isArray(analysis.mood)
      ? analysis.mood.join(", ")
      : String(analysis.mood || "");
    const similarArtists = Array.isArray(analysis.similar_artists)
      ? analysis.similar_artists.slice(0, 2).join(", ")
      : "";

    let autoConcept = "";
    if (theme) {
      autoConcept = theme;
    } else {
      const moodConceptMap = {
        romantic: "사랑하는 사람에 대한 설렘과 행복",
        sad: "이별 후 그리움과 아픔",
        melancholic: "지나간 시간에 대한 그리움",
        upbeat: "자유롭고 신나는 일상의 기쁨",
        dark: "혼란스러운 감정과 내면의 갈등",
        hopeful: "힘든 시간을 버티며 나아가는 희망",
        energetic: "열정적으로 꿈을 향해 달려가는 이야기",
        chill: "여유로운 일상과 소소한 행복",
        groovy: "자신감 넘치는 매력과 끌림",
        emotional: "깊은 감정과 진심 어린 고백",
        confident: "자신을 믿고 나아가는 강인함",
        smooth: "부드럽고 감성적인 사랑 이야기",
      };

      const moodList = moodJoined
        .toLowerCase()
        .split(",")
        .map((m) => m.trim())
        .filter(Boolean);
      for (const m of moodList) {
        const matched = Object.keys(moodConceptMap).find((k) => m.includes(k));
        if (matched) {
          autoConcept = moodConceptMap[matched];
          break;
        }
      }
      if (!autoConcept) autoConcept = "일상 속 감정과 진솔한 이야기";
    }

    if (similarArtists) {
      autoConcept += `\n(${similarArtists} 스타일 참고)`;
    }

    conceptTextarea.value = autoConcept;
    conceptTextarea.style.borderColor = "#6c63ff";
    conceptTextarea.style.transition = "border-color 0.5s";
    setTimeout(() => {
      conceptTextarea.style.borderColor = "";
    }, 2000);
  }

  // 8. Notes (only if empty)
  const notesInput = $("notes-input");
  if (notesInput && !notesInput.value.trim()) {
    const noteLines = [];
    if (analysis.tempo_feel) noteLines.push(`${analysis.tempo_feel} tempo feel`);
    if (analysis.energy) noteLines.push(`energy: ${analysis.energy}`);
    if (analysis.production_style) noteLines.push(analysis.production_style);
    if (noteLines.length > 0) notesInput.value = noteLines.join("\n");
  }
  if (analysis.production_style) {
    const notes = $("notes-input");
    if (notes) {
      const existing = notes.value;
      const prodNote = String(analysis.production_style);
      if (!existing.includes(prodNote)) {
        notes.value = existing ? `${existing}\n${prodNote}` : prodNote;
      }
    }
  }
  if (analysis.era && notesInput) {
    const eraNote = `${analysis.era} style`;
    if (!notesInput.value.includes(String(analysis.era))) {
      notesInput.value = notesInput.value ? `${notesInput.value}\n${eraNote}` : eraNote;
    }
  }

  const autoTags = document.querySelectorAll('.tag-btn[data-auto-generated="true"], .genre-chip[data-auto-generated="true"]');
  const autoCount = autoTags.length;
  if (autoCount > 0) {
    showToast(`✅ 자동 입력 완료 · 새 태그 ${autoCount}개 자동 생성됨 (✦ 표시)`);
  } else {
    showToast("✅ 분석 결과가 모든 설정에 자동 반영되었습니다");
  }

  ["main-genre-container", "sub-genre-container", "instrument-container", "v81-structure-container", "structure-tag-container"].forEach((cid) => {
    $(cid)?.querySelectorAll(".genre-chip.active").forEach(pulseChip);
  });

  $("panel-step2")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function applyBpmLockFromAnalysis(bpm) {
  const inp = $("bpm-value");
  if (!inp) return;
  if (bpm !== undefined && bpm !== null && String(bpm).trim() !== "") {
    inp.value = String(bpm);
    inp.readOnly = true;
    bpmLockedFromAnalysis = true;
    $("bpm-lock-note")?.classList.remove("hidden");
    $("bpm-unlock-btn")?.classList.remove("hidden");
  }
}

function unlockBpmField() {
  const inp = $("bpm-value");
  if (inp) inp.readOnly = false;
  bpmLockedFromAnalysis = false;
  $("bpm-lock-note")?.classList.add("hidden");
  $("bpm-unlock-btn")?.classList.add("hidden");
}

function buildMoreOptionsCopyText() {
  const vg = $("more-vocal-gender")?.textContent?.trim() || "—";
  const lm = $("more-lyrics-mode")?.textContent?.trim() || "—";
  const w = $("more-weirdness")?.textContent?.trim() || "—";
  const si = $("more-style-influence")?.textContent?.trim() || "—";
  return [
    `Vocal Gender: ${vg}`,
    `Lyrics Mode: ${lm}`,
    `Weirdness: ${w}`,
    `Style Influence: ${si}`,
  ].join("\n");
}

function getTextToCopy(copyFrom) {
  if (copyFrom === "result-more-options-field") {
    return buildMoreOptionsCopyText();
  }
  const el = $(copyFrom);
  if (!el) return "";
  return el.innerText || el.textContent || "";
}

function flashCopyButton(btn) {
  const orig = btn.dataset.copyLabelDefault || btn.textContent;
  btn.dataset.copyLabelDefault = orig;
  btn.textContent = "✓ 복사됨";
  btn.disabled = true;
  setTimeout(() => {
    btn.textContent = btn.dataset.copyLabelDefault || "Copy";
    btn.disabled = false;
  }, 2000);
}

function flashGeminiCopyButton(btn) {
  if (!btn) return;
  const orig = btn.dataset.copyLabelDefault || btn.textContent;
  btn.dataset.copyLabelDefault = orig;
  btn.textContent = "✓ 복사됨!";
  btn.disabled = true;
  setTimeout(() => {
    btn.textContent = btn.dataset.copyLabelDefault || "💬 Gemini 챗용 복사";
    if (btn.id === "btn-copy-generate-chat" && !lastAnalysis) {
      btn.disabled = true;
    } else {
      btn.disabled = false;
    }
  }, 2000);
}

function asJoined(v) {
  if (Array.isArray(v)) return v.join(", ");
  return String(v || "");
}

function buildAnalyzeChatPrompt() {
  const ytUrl = ($("youtube-url")?.value || "").trim();
  return `아래 유튜브 영상의 음악을 분석해줘.

YouTube URL: ${ytUrl || "(URL을 입력하세요)"}

다음 항목을 정확하게 분석해서 JSON 형식으로 답해줘.
절대 추측하거나 지어내지 말고, 실제로 들리는 것만 써줘:

악기는 최소 8개 이상 매우 상세하게 적어줘.
장르 태그도 4개 이상 다양하게 적어줘.

{
  "title": "영상 제목 그대로",
  "artist": "아티스트명 또는 Unknown",
  "bpm": 숫자,
  "key": "조성 (예: A minor, C major)",
  "genre": "메인 장르 하나",
  "subgenre": "서브 장르 (구체적으로)",
  "genre_tags": ["장르태그1", "장르태그2", "장르태그3", "장르태그4", "장르태그5"],
  "mood": ["무드1", "무드2", "무드3"],
  "energy": "low/medium/medium-high/high",
  "instruments": [
    "kick drum", "snare", "hi-hat", "bass guitar",
    "electric guitar", "piano", "synthesizer pad",
    "brass section", "trumpet", "saxophone",
    "tambourine", "claps", "backing vocals"
  ],
  "vocal_gender": "female/male/mixed/none",
  "vocal_style": "보컬 스타일 상세 설명",
  "has_rap": true,
  "has_spoken_word": false,
  "vocal_count": 7,
  "vocal_members": {
    "male_vocal": 4,
    "female_vocal": 0,
    "male_rap": 3,
    "female_rap": 0,
    "is_group": true,
    "group_size": 7,
    "has_harmonies": true,
    "has_ad_libs": true,
    "has_spoken_word": false
  },
  "time_signature": "4/4",
  "production_style": "프로덕션 스타일 설명",
  "language": "가사 언어",
  "era": "연대 느낌 (예: 70s retro, modern, 2010s)",
  "similar_artists": ["유사 아티스트1", "유사 아티스트2"],
  "lyrics_theme": "가사 주제"
}`;
}

function buildVocalConfigString() {
  const m = parseIntSafe("male-vocal-count", 0);
  const f = parseIntSafe("female-vocal-count", 0);
  const mr = parseIntSafe("male-rap-count", 0);
  const fr = parseIntSafe("female-rap-count", 0);
  const parts = [];
  if (f > 0) parts.push(`여성 보컬 ${f}명`);
  if (m > 0) parts.push(`남성 보컬 ${m}명`);
  if (fr > 0) parts.push(`여성 랩 ${fr}명`);
  if (mr > 0) parts.push(`남성 랩 ${mr}명`);
  return parts.length ? parts.join(", ") : "미설정";
}

function buildGenerateChatPrompt() {
  const a = lastAnalysis || {};
  const bpm = a.bpm ?? "";
  const key = a.key ?? "";
  const genre = a.genre ?? "";
  const mood = asJoined(a.mood);
  const instruments = asJoined(a.instruments);
  const vocalStyle = a.vocal_style ?? "";
  const vocalGender = a.vocal_gender ?? "";
  const energy = a.energy ?? "";
  const language = $("language")?.value || "Korean";
  const concept = ($("theme")?.value || "").trim() || "없음 - 분위기에 맞게 자동 생성";
  const notes = ($("notes-input")?.value || "").trim() || "없음";
  const vocalConfig = buildVocalConfigString();

  return `아래 분석 데이터를 기반으로 Suno AI 프롬프트를 만들어줘.

## 분석 데이터 (절대 변경 금지):
- BPM: ${bpm} ← 이 값 그대로 사용
- Key: ${key} ← 이 값 그대로 사용
- 장르: ${genre}
- 무드: ${mood}
- 악기: ${instruments}
- 보컬: ${vocalStyle}
- 보컬 성별: ${vocalGender}
- 에너지: ${energy}

## 사용자 설정:
- 가사 언어: ${language}
- 보컬 구성: ${vocalConfig}
- 가사 주제/컨셉: ${concept}
- Notes: ${notes}

## 출력 형식 (반드시 이 구조로):

**Title:** 제목

**Style of Music:**
장르, 무드, 악기, 보컬스타일, BPM ${bpm}, Key ${key}
(BPM과 Key는 위 분석 데이터 값 그대로 사용)

**Lyrics:**
[Verse 1]
(보컬 지시사항)
가사 내용...

[Chorus]
(보컬 지시사항)
가사 내용...

[Verse 2]
...

[Bridge]
...

[Outro]
...

**More Options:**
- Vocal Gender: ${vocalGender}
- Lyrics Mode: Custom
- Weirdness: [장르에 맞게 계산]%
- Style Influence: 50%

**Vocal Direction (한국어):**
각 섹션별 보컬 디렉션 상세 설명`;
}

function applyJsonAnalysis() {
  const textarea = $("json-paste-input");
  const statusEl = $("json-apply-status");
  const raw = (textarea?.value || "").trim();

  if (!statusEl) return;

  if (!raw) {
    statusEl.textContent = "❌ JSON을 먼저 붙여넣어 주세요.";
    statusEl.className = "json-apply-status error";
    return;
  }

  let analysis;
  try {
    const cleaned = raw
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
    analysis = JSON.parse(cleaned);
  } catch (_) {
    statusEl.textContent = "❌ JSON 형식이 올바르지 않습니다. Gemini 응답을 그대로 붙여넣어 주세요.";
    statusEl.className = "json-apply-status error";
    return;
  }

  const required = ["bpm", "key", "genre"];
  const missing = required.filter((f) => !analysis[f]);
  if (missing.length > 0) {
    statusEl.textContent = `❌ 필수 항목 누락: ${missing.join(", ")}`;
    statusEl.className = "json-apply-status error";
    return;
  }

  window.currentAnalysis = analysis;
  lastAnalysis = analysis;

  displayAnalysisResult(analysis, analysis.video_title || "");
  populateFromAnalysis(analysis);
  applyBpmLockFromAnalysis(analysis.bpm);

  $("btn-generate").disabled = false;
  if ($("btn-copy-generate-chat")) $("btn-copy-generate-chat").disabled = false;
  setActiveSteps(2);

  statusEl.textContent = "✅ 분석 결과가 적용되었습니다!";
  statusEl.className = "json-apply-status success";

  setTimeout(() => {
    if (textarea) textarea.value = "";
    statusEl.textContent = "";
    statusEl.className = "json-apply-status";
  }, 3000);

  showToast("✅ Gemini 분석 결과가 모든 설정에 자동 반영되었습니다");
  const resultCard = $("analysis-result-card");
  if (resultCard) {
    resultCard.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function bindResultCopyButtons() {
  const stack = $("result-body");
  if (!stack || stack.dataset.copyBound) return;
  stack.dataset.copyBound = "1";
  stack.addEventListener("click", async (e) => {
    const btn = e.target.closest(".result-out-copy");
    if (!btn || !stack.contains(btn)) return;
    const copyFrom = btn.getAttribute("data-copy-from");
    if (!copyFrom) return;
    const text = getTextToCopy(copyFrom);
    try {
      await navigator.clipboard.writeText(text);
      flashCopyButton(btn);
      showToast("복사되었습니다!");
    } catch (_) {
      showToast("복사에 실패했습니다.");
    }
  });
}

function buildGeneratePayload() {
  const ratio = getLyricRatio();
  const bpmRaw = ($("bpm-value")?.value || "").trim();
  const current = window.currentAnalysis || lastAnalysis || {};
  const payload = {
    gemini_api_key: getGeminiKey(),
    analysis: lastAnalysis,
    concept: ($("theme")?.value || "").trim(),
    language: $("language")?.value || "Korean",
    secondary_language: $("secondary-language")?.value || "None",
    lyric_ratio: { main: ratio.main, sub: ratio.sub },
    main_genre: getSelectedTags("main-genre-container"),
    sub_genre: getSelectedTags("sub-genre-container"),
    male_vocal: parseIntSafe("male-vocal-count", 0),
    female_vocal: parseIntSafe("female-vocal-count", 0),
    male_rap: parseIntSafe("male-rap-count", 0),
    female_rap: parseIntSafe("female-rap-count", 0),
    group_total: parseIntSafe("group-total-count", 0),
    time_signature: current.time_signature || "4/4",
    production_style: current.production_style || "",
    bpm_override: bpmRaw === "" ? null : bpmRaw,
    notes: ($("notes-input")?.value || "").trim(),
    instruments: getSelectedTags("instrument-container"),
    structure_tags: getSelectedTags("v81-structure-container").length
      ? getSelectedTags("v81-structure-container")
      : getSelectedTags("structure-tag-container"),
    song_structure: (window.currentAnalysis?.song_structure || []).slice(),
    song_structure_preset: $("song-structure")?.value || "AI자동",
    vocal_timbre: $("vocal-timbre")?.value || "AI자동",
    track_count: parseIntSafe("track-count", 1),
  };
  return payload;
}

function populateResultCards(r) {
  const title = displayOrDash(r.title);
  const style = displayOrDash(r.style_of_music);
  const lyrics = displayOrDash(r.lyrics);
  const vocalDir = displayOrDash(r.vocal_direction);
  const exclude = displayOrDash(r.exclude);

  $("result-title").textContent = title === "—" ? "(없음)" : title;
  $("result-style").textContent = style === "—" ? "(없음)" : style;
  $("result-lyrics").textContent = lyrics === "—" ? "(없음)" : lyrics;
  $("result-exclude-field").textContent = exclude === "—" ? "(없음)" : exclude;
  $("result-vocal-direction").textContent = vocalDir === "—" ? "(없음)" : vocalDir;

  const vg = displayOrDash(r.vocal_gender);
  const lm = displayOrDash(r.lyrics_mode);
  $("more-vocal-gender").textContent = vg;
  $("more-lyrics-mode").textContent = lm;
  $("more-weirdness").textContent = formatPercent(r.weirdness);
  $("more-style-influence").textContent = formatPercent(r.style_influence ?? 50);
}

function buildCopyAllSunoText() {
  const lines = [
    `Title\n${$("result-title")?.innerText?.trim() || ""}`,
    `Style of Music\n${$("result-style")?.innerText?.trim() || ""}`,
    `Lyrics\n${$("result-lyrics")?.innerText?.trim() || ""}`,
    `Exclude\n${$("result-exclude-field")?.innerText?.trim() || ""}`,
    `More Options\n${buildMoreOptionsCopyText()}`,
    `Vocal Direction\n${$("result-vocal-direction")?.innerText?.trim() || ""}`,
  ];
  return lines.join("\n\n");
}

function init() {
  migrateLocalStorage();

  renderChips("main-genre-container", POPULAR_GENRES);
  renderChips("sub-genre-container", POPULAR_GENRES);
  renderChips("instrument-container", INSTRUMENT_TAGS);
  initStructureTags();

  const gemInput = $("api-key-gemini");
  if (gemInput) gemInput.value = getGeminiKey();
  const bpmKeyInput = $("api-key-getsongbpm");
  if (bpmKeyInput) bpmKeyInput.value = getGetSongBpmKey();

  bindResultCopyButtons();

  $("main-genre-search")?.addEventListener("input", (e) => {
    filterChips("main-genre-container", e.target.value);
  });
  $("sub-genre-search")?.addEventListener("input", (e) => {
    filterChips("sub-genre-container", e.target.value);
  });

  $("lyric-ratio-slider")?.addEventListener("input", syncLyricRatioFromSlider);
  $("lyric-main-ratio")?.addEventListener("input", syncSliderFromInputs);
  $("lyric-sub-ratio")?.addEventListener("input", syncSliderFromInputs);
  $("lyric-ratio-toggle")?.addEventListener("change", (e) => {
    setLyricRatioEnabled(e.target.checked);
    updateLyricRatioDisplay();
  });
  setLyricRatioEnabled($("lyric-ratio-toggle")?.checked !== false);
  syncLyricRatioFromSlider();

  ["male-vocal-count", "female-vocal-count", "male-rap-count", "female-rap-count"].forEach((id) => {
    $(id)?.addEventListener("input", updateVocalDashboard);
  });
  $("group-total-count")?.addEventListener("input", () => {
    updateGroupTypeDisplay();
    updateVocalDashboard();
  });
  updateVocalDashboard();
  updateGroupTypeDisplay();

  document.querySelectorAll("[data-bpm-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-bpm-preset");
      const v = BPM_PRESETS[key];
      if (v && $("bpm-value")) {
        $("bpm-value").value = String(v);
        $("bpm-value").readOnly = false;
        unlockBpmField();
      }
    });
  });

  $("bpm-unlock-btn")?.addEventListener("click", () => unlockBpmField());

  const toggle = $("api-settings-toggle");
  const drawer = $("api-drawer");
  if (toggle && drawer) {
    toggle.addEventListener("click", () => {
      drawer.classList.toggle("hidden");
    });
  }

  $("save-settings-btn")?.addEventListener("click", () => {
    const gv = ($("api-key-gemini")?.value || "").trim();
    const bv = ($("api-key-getsongbpm")?.value || "").trim();
    localStorage.setItem(LS_GEMINI, gv);
    localStorage.setItem(LS_GETSONGBPM, bv);
    drawer?.classList.add("hidden");
    showToast("저장되었습니다.");
  });

  $("btn-step2-scroll")?.addEventListener("click", () => {
    $("panel-step2")?.scrollIntoView({ behavior: "smooth", block: "start" });
    setActiveSteps(2);
  });

  $("btn-copy-all-suno")?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(buildCopyAllSunoText());
      showToast("Suno용 전체가 복사되었습니다!");
    } catch (_) {
      showToast("복사에 실패했습니다.");
    }
  });

  $("btn-copy-analyze-chat")?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(buildAnalyzeChatPrompt());
      flashGeminiCopyButton($("btn-copy-analyze-chat"));
      showToast("Gemini 챗창에 붙여넣기 하세요 → gemini.google.com");
    } catch (_) {
      showToast("복사에 실패했습니다.");
    }
  });

  $("btn-copy-generate-chat")?.addEventListener("click", async () => {
    if (!lastAnalysis) return;
    try {
      await navigator.clipboard.writeText(buildGenerateChatPrompt());
      flashGeminiCopyButton($("btn-copy-generate-chat"));
      showToast("Gemini 챗창에 붙여넣기 하세요 → gemini.google.com");
    } catch (_) {
      showToast("복사에 실패했습니다.");
    }
  });

  let statusTimer = null;
  $("btn-analyze")?.addEventListener("click", async () => {
    const url = ($("youtube-url")?.value || "").trim();
    const isYt =
      /^https?:\/\//i.test(url) &&
      (/youtu\.be\//i.test(url) || /youtube\.com\//i.test(url));
    if (!isYt) {
      alert("올바른 유튜브 URL을 입력해주세요");
      return;
    }
    const gemini_api_key = getGeminiKey();
    if (!gemini_api_key) {
      alert("Gemini API 키를 설정에서 입력해 주세요.");
      drawer?.classList.remove("hidden");
      return;
    }

    const statusEl = $("analyze-status");
    const statusText = $("analyze-status-text");
    statusEl?.classList.remove("hidden");
    if (statusText) statusText.textContent = "오디오 다운로드 중...";
    let phase = 0;
    statusTimer = setInterval(() => {
      phase += 1;
      if (statusText && phase >= 3) statusText.textContent = "AI 분석 중...";
    }, 1500);

    $("btn-analyze").disabled = true;
    lastAnalysis = null;
    $("btn-generate").disabled = true;
    if ($("btn-copy-generate-chat")) $("btn-copy-generate-chat").disabled = true;

    try {
      const { ok, status, data } = await postJsonFixed("/analyze", {
        youtube_url: url,
        gemini_api_key,
      });
      if (!ok || data.ok === false) {
        const errMsg =
          data.error ||
          data.message ||
          (status ? `요청 실패 (HTTP ${status})` : null) ||
          "AI 분석 중 오류가 발생했습니다.";
        showError(errMsg);
        return;
      }
      if (!data.analysis) {
        showError("분석 결과가 비어 있습니다. 서버 로그를 확인해 주세요.");
        return;
      }
      lastAnalysis = data.analysis;
      window.currentAnalysis = data.analysis;
      renderAnalysisCard(lastAnalysis, data.video_title);
      applyBpmLockFromAnalysis(lastAnalysis.bpm);
      populateFromAnalysis(data.analysis);
      if (data.duration_warning) {
        setTimeout(() => showToast(data.duration_warning), 2600);
      }
      $("btn-generate").disabled = false;
      if ($("btn-copy-generate-chat")) $("btn-copy-generate-chat").disabled = false;
      setActiveSteps(2);
    } catch (e) {
      console.error("Analyze error:", e);
      showError(
        "서버에 연결할 수 없습니다. app.py가 실행 중인지 확인하세요."
      );
    } finally {
      clearInterval(statusTimer);
      statusEl?.classList.add("hidden");
      $("btn-analyze").disabled = false;
    }
  });

  $("btn-generate")?.addEventListener("click", async () => {
    const gemini_api_key = getGeminiKey();
    if (!gemini_api_key) {
      alert("Gemini API 키를 설정에서 입력해 주세요.");
      return;
    }
    if (!lastAnalysis) {
      alert("먼저 유튜브 영상을 분석해 주세요.");
      return;
    }
    const payload = buildGeneratePayload();
    $("generate-status")?.classList.remove("hidden");
    $("btn-generate").disabled = true;
    try {
      const { ok, data } = await postJsonFixed("/generate", payload);
      if (!ok || !data.ok) {
        alert(data.error || "생성에 실패했습니다.");
        return;
      }
      const r = data.result || {};
      $("result-placeholder")?.classList.add("hidden");
      $("result-body")?.classList.remove("hidden");
      populateResultCards(r);
      setActiveSteps(2);
      $("result-section")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } catch (e) {
      alert("서버에 연결할 수 없습니다.");
    } finally {
      $("generate-status")?.classList.add("hidden");
      $("btn-generate").disabled = false;
    }
  });
}

document.addEventListener("DOMContentLoaded", init);
