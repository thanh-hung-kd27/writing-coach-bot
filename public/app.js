/* ============================================================================
 * IELTS Writing Examiner — Client Application
 * Features:
 * 1. Animated SVG Radial Band Gauges (exact band / 9.0 math + reduced-motion support)
 * 2. Custom Theme Engine & IndexedDB Personal Wallpaper with WCAG scrim/blur controls
 * 3. Exact Verbatim User-Written Text Export (Copy / .txt / .md / .docx / Print)
 * 4. Side-by-side Inline 3-Layer Annotation & Band 0.0–9.0 Examiner Report
 * ============================================================================ */

const THEME_STORAGE_KEY = 'ielts_examiner_theme_v2';
const LEGACY_THEME_STORAGE_KEY = 'ielts_examiner_theme_v1';
const HISTORY_STORAGE_KEY = 'ielts_examiner_history_v1';
const EVAL_CACHE_STORAGE_KEY = 'ielts_examiner_eval_cache_v3';
const WALLPAPER_DB_NAME = 'ielts_examiner_media';
const WALLPAPER_STORE = 'wallpapers';
const WALLPAPER_KEY = 'active_wallpaper';

const DEFAULT_THEME = {
  mode: 'light', // 'light' | 'dark' | 'auto'
  accent: '#1d4ed8',
  radius: 8,
  density: 'comfortable', // 'compact' | 'comfortable' | 'spacious'
  wallpaperFit: 'auto',   // 'auto' | 'cover' | 'contain' | 'fill'
  wallpaperPosX: 50,      // 0..100 (%)
  wallpaperPosY: 50,      // 0..100 (%)
  scrimOpacity: 28,       // 0..90 (%)
  blurPx: 0,              // 0..24 (px)
  cleanPaper: true,
  wallpaperName: ''
};

const state = {
  taskType: 'task2',
  task1Types: [],
  task1Prompts: [],
  task2Prompts: [],
  samples: [],

  currentPromptId: '',
  currentPrompt: '',
  currentTask1SubType: '',
  currentEssay: '',
  evaluatedEssaySnapshot: '',
  isSampleText: false,
  visualCollapsed: false,

  activeReportView: 'details',     // 'annotations' | 'details'
  criterionFilter: 'all',          // 'all' | 'task' | 'cohesion' | 'lexical' | 'grammar'
  severities: { systemic: true, slip: true, style: true },
  hideHighlights: false,
  editMode: true,
  dirty: false,

  activeAnnotationId: null,
  evaluation: null,

  theme: { ...DEFAULT_THEME },
  wallpaperObjectUrl: null,
  wallpaperNaturalWidth: 0,
  wallpaperNaturalHeight: 0,
  wallpaperAutoStatus: ''
};

const els = {
  wallpaperStage: document.getElementById('wallpaperStage'),
  wallpaperBackdrop: document.getElementById('wallpaperBackdrop'),
  wallpaperImg: document.getElementById('wallpaperImg'),
  wallpaperScrim: document.getElementById('wallpaperScrim'),

  switchTask1Btn: document.getElementById('switchTask1Btn'),
  switchTask2Btn: document.getElementById('switchTask2Btn'),
  themeBtn: document.getElementById('themeBtn'),
  historyBtn: document.getElementById('historyBtn'),
  exportBtn: document.getElementById('exportBtn'),

  promptTaskLabel: document.getElementById('promptTaskLabel'),
  promptSelect: document.getElementById('promptSelect'),
  toggleVisualBtn: document.getElementById('toggleVisualBtn'),
  editPromptToggle: document.getElementById('editPromptToggle'),
  loadSampleBtn: document.getElementById('loadSampleBtn'),
  clearEssayBtn: document.getElementById('clearEssayBtn'),
  promptDisplay: document.getElementById('promptDisplay'),
  promptInput: document.getElementById('promptInput'),
  task1VisualBox: document.getElementById('task1VisualBox'),
  task1VisualTitle: document.getElementById('task1VisualTitle'),
  task1VisualContent: document.getElementById('task1VisualContent'),

  viewEditBtn: document.getElementById('viewEditBtn'),
  viewAnnotatedBtn: document.getElementById('viewAnnotatedBtn'),
  annotationFilters: document.getElementById('annotationFilters'),
  countSystemic: document.getElementById('countSystemic'),
  countSlip: document.getElementById('countSlip'),
  countStyle: document.getElementById('countStyle'),
  hideHighlightsToggle: document.getElementById('hideHighlightsToggle'),

  annotatedContainer: document.getElementById('annotatedContainer'),
  annotatedEssay: document.getElementById('annotatedEssay'),
  editorContainer: document.getElementById('editorContainer'),
  essayInput: document.getElementById('essayInput'),

  wordStatusDot: document.getElementById('wordStatusDot'),
  wordStatusText: document.getElementById('wordStatusText'),
  dirtyNotice: document.getElementById('dirtyNotice'),
  gradeNowBtn: document.getElementById('gradeNowBtn'),

  overallGaugeArc: document.getElementById('overallGaugeArc'),
  overallBandValue: document.getElementById('overallBandValue'),
  overallPercentLabel: document.getElementById('overallPercentLabel'),
  overviewSummaryBody: document.getElementById('overviewSummaryBody'),
  ceilingCapBanner: document.getElementById('ceilingCapBanner'),

  labelScoreTask: document.getElementById('labelScoreTask'),
  gaugeArcTask: document.getElementById('gaugeArcTask'),
  scoreTask: document.getElementById('scoreTask'),
  gaugeArcCohesion: document.getElementById('gaugeArcCohesion'),
  scoreCohesion: document.getElementById('scoreCohesion'),
  gaugeArcLexical: document.getElementById('gaugeArcLexical'),
  scoreLexical: document.getElementById('scoreLexical'),
  gaugeArcGrammar: document.getElementById('gaugeArcGrammar'),
  scoreGrammar: document.getElementById('scoreGrammar'),

  tabCountAnnotations: document.getElementById('tabCountAnnotations'),
  reportBody: document.getElementById('reportBody'),
  agentWorkspace: document.getElementById('agentWorkspace'),

  inlinePopover: document.getElementById('inlinePopover'),
  popSeverityDot: document.getElementById('popSeverityDot'),
  popClassification: document.getElementById('popClassification'),
  closePopoverBtn: document.getElementById('closePopoverBtn'),
  popOriginalSpan: document.getElementById('popOriginalSpan'),
  popReason: document.getElementById('popReason'),
  popSuggestion: document.getElementById('popSuggestion'),
  popApplyBtn: document.getElementById('popApplyBtn'),
  popJumpCardBtn: document.getElementById('popJumpCardBtn'),

  overlayBackdrop: document.getElementById('overlayBackdrop'),
  themeDrawer: document.getElementById('themeDrawer'),
  closeThemeBtn: document.getElementById('closeThemeBtn'),
  themeModeGroup: document.getElementById('themeModeGroup'),
  customAccentInput: document.getElementById('customAccentInput'),
  radiusGroup: document.getElementById('radiusGroup'),
  densityGroup: document.getElementById('densityGroup'),
  wallpaperFileInput: document.getElementById('wallpaperFileInput'),
  removeWallpaperBtn: document.getElementById('removeWallpaperBtn'),
  wallpaperStatusText: document.getElementById('wallpaperStatusText'),
  wallpaperControls: document.getElementById('wallpaperControls'),
  wallpaperFitGroup: document.getElementById('wallpaperFitGroup'),
  wallpaperFitHint: document.getElementById('wallpaperFitHint'),
  wpPosXSlider: document.getElementById('wpPosXSlider'),
  wpPosXLabel: document.getElementById('wpPosXLabel'),
  wpPosYSlider: document.getElementById('wpPosYSlider'),
  wpPosYLabel: document.getElementById('wpPosYLabel'),
  scrimSlider: document.getElementById('scrimSlider'),
  scrimValueLabel: document.getElementById('scrimValueLabel'),
  blurSlider: document.getElementById('blurSlider'),
  blurValueLabel: document.getElementById('blurValueLabel'),
  cleanPaperToggle: document.getElementById('cleanPaperToggle'),
  resetThemeBtn: document.getElementById('resetThemeBtn'),

  historyDrawer: document.getElementById('historyDrawer'),
  historyList: document.getElementById('historyList'),
  closeHistoryBtn: document.getElementById('closeHistoryBtn'),

  exportModal: document.getElementById('exportModal'),
  closeExportBtn: document.getElementById('closeExportBtn'),
  exportMetaSummary: document.getElementById('exportMetaSummary'),
  exportTextPreview: document.getElementById('exportTextPreview'),
  includeAnalysisRow: document.getElementById('includeAnalysisRow'),
  exportIncludeAnalysis: document.getElementById('exportIncludeAnalysis'),
  exportStaleWarning: document.getElementById('exportStaleWarning'),
  exportCopyBtn: document.getElementById('exportCopyBtn'),
  exportTxtBtn: document.getElementById('exportTxtBtn'),
  exportMdBtn: document.getElementById('exportMdBtn'),
  exportDocxBtn: document.getElementById('exportDocxBtn'),
  exportPrintBtn: document.getElementById('exportPrintBtn'),
  exportFeedback: document.getElementById('exportFeedback'),

  loadingToast: document.getElementById('loadingToast')
};

/* ============================================================================
 * PURE HELPERS & RADIAL BAND GAUGE MATH
 * ============================================================================ */

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function countWords(text) {
  const m = String(text || '').trim().match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g);
  return m ? m.length : 0;
}

function getMinWords(taskType) {
  return taskType === 'task1' ? 150 : 250;
}

/**
 * Exact IELTS Band progress ratio on scale 0.0 -> 9.0:
 * 9.0 -> 1.0 (100%), 4.5 -> 0.5 (50%), 4.0 -> 4/9 (~44.4%), 0.0 -> 0.0 (0%).
 */
function calcBandProgress(band) {
  const n = Number(band);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n / 9.0));
}

function prefersReducedMotion() {
  return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

/**
 * Smoothly animates an SVG radial gauge circle from 0 to its exact IELTS Band proportion.
 */
function animateRadialGauge(circleEl, band, radius) {
  if (!circleEl) return;
  const circumference = 2 * Math.PI * radius;
  const progress = band === null || band === undefined ? 0 : calcBandProgress(band);
  const targetOffset = circumference * (1 - progress);

  circleEl.style.strokeDasharray = `${circumference.toFixed(3)}`;

  if (prefersReducedMotion() || band === null || band === undefined) {
    circleEl.style.transition = 'none';
    circleEl.style.strokeDashoffset = `${targetOffset.toFixed(3)}`;
    return;
  }

  // Start cleanly at 0 (full dashoffset), force layout, then ease into target value
  circleEl.style.transition = 'none';
  circleEl.style.strokeDashoffset = `${circumference.toFixed(3)}`;
  void circleEl.getBoundingClientRect();

  requestAnimationFrame(() => {
    circleEl.style.transition = '';
    circleEl.style.strokeDashoffset = `${targetOffset.toFixed(3)}`;
  });
}

function criterionShortName(crit) {
  if (crit === 'task') return state.taskType === 'task1' ? 'Task Achievement' : 'Task Response';
  if (crit === 'cohesion') return 'Coherence & Cohesion';
  if (crit === 'lexical') return 'Lexical Resource';
  return 'Grammatical Range';
}

function toneDotClass(tone) {
  if (tone === 'success') return 'dot-ok';
  if (tone === 'danger') return 'dot-err';
  return 'dot-warn';
}

/* ============================================================================
 * CUSTOM THEME ENGINE & INDEXEDDB WALLPAPER STORAGE
 * ============================================================================ */

function hexToRgb(hex) {
  const clean = String(hex || '#1d4ed8').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (!Number.isFinite(num)) return { r: 29, g: 78, b: 216 };
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function darkenHex(hex, factor = 0.85) {
  const { r, g, b } = hexToRgb(hex);
  const toHex = (v) => Math.max(0, Math.min(255, Math.round(v * factor))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function resolveColorMode(mode) {
  if (mode === 'dark') return 'dark';
  if (mode === 'auto') {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

function clampNum(val, min, max, fallback) {
  if (val === '' || val === null || val === undefined) return fallback;
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function normalizeWallpaperFit(fit) {
  return ['auto', 'cover', 'contain', 'fill'].includes(fit) ? fit : 'auto';
}

/**
 * Computes exact effective object-fit & ambient edge fill based on image natural dimensions
 * vs live workspace frame dimensions.
 * - Close aspect ratios (delta <= 1.28): edge-to-edge 'cover' with negligible crop & zero distortion.
 * - Divergent ratios (e.g. landscape image on narrow half-screen, or portrait photo on wide desktop):
 *   'contain' + soft ambient color backdrop so 100% of the photo fits inside the frame uncropped!
 */
function computeEffectiveWallpaperFit(mode, imgW, imgH, stageW, stageH) {
  if (mode === 'cover') {
    return { effectiveFit: 'cover', useBackdrop: false, label: 'Lấp đầy toàn khung' };
  }
  if (mode === 'contain') {
    return { effectiveFit: 'contain', useBackdrop: true, label: 'Hiển thị trọn ảnh kèm viền hòa nền' };
  }
  if (mode === 'fill') {
    return { effectiveFit: 'fill', useBackdrop: false, label: 'Khớp sát 4 góc khung' };
  }

  if (!imgW || !imgH || !stageW || !stageH) {
    return { effectiveFit: 'cover', useBackdrop: false, label: 'Tự động khớp khung' };
  }

  const imgRatio = imgW / imgH;
  const stageRatio = stageW / stageH;
  const ratioDelta = Math.max(imgRatio / stageRatio, stageRatio / imgRatio);

  if (ratioDelta <= 1.28) {
    return {
      effectiveFit: 'cover',
      useBackdrop: false,
      label: 'Tự động lấp đầy (tỷ lệ ảnh khớp sát khung)'
    };
  }
  return {
    effectiveFit: 'contain',
    useBackdrop: true,
    label: 'Tự động căn trọn ảnh theo khung (không bị cắt mép)'
  };
}

function updateWallpaperAutoFit() {
  if (!state.wallpaperObjectUrl || !els.wallpaperStage) return;
  const safeFit = normalizeWallpaperFit(state.theme.wallpaperFit);
  const stageRect = els.wallpaperStage.getBoundingClientRect();
  const stageW = stageRect.width || window.innerWidth;
  const stageH = stageRect.height || window.innerHeight;

  const { effectiveFit, useBackdrop, label } = computeEffectiveWallpaperFit(
    safeFit,
    state.wallpaperNaturalWidth,
    state.wallpaperNaturalHeight,
    stageW,
    stageH
  );

  document.documentElement.style.setProperty('--wallpaper-fit', effectiveFit);
  els.wallpaperStage.setAttribute('data-effective-fit', effectiveFit);
  if (els.wallpaperBackdrop) {
    els.wallpaperBackdrop.classList.toggle('hidden', !useBackdrop);
  }
  state.wallpaperAutoStatus = label;

  if (els.wallpaperFitHint) {
    const dimText =
      state.wallpaperNaturalWidth && state.wallpaperNaturalHeight
        ? `Ảnh ${state.wallpaperNaturalWidth}×${state.wallpaperNaturalHeight} · Khung ${Math.round(stageW)}×${Math.round(stageH)} — `
        : '';
    els.wallpaperFitHint.textContent = `${dimText}${label}.`;
  }
  if (els.wpPosXSlider) {
    els.wpPosXSlider.closest('.setting-group')?.classList.toggle('is-disabled', effectiveFit === 'fill');
  }
  if (els.wpPosYSlider) {
    els.wpPosYSlider.closest('.setting-group')?.classList.toggle('is-disabled', effectiveFit === 'fill');
  }
}

function applyThemeToDocument() {
  const t = state.theme;
  const effectiveMode = resolveColorMode(t.mode);
  const root = document.documentElement;

  const safeFit = normalizeWallpaperFit(t.wallpaperFit);
  const safePosX = clampNum(t.wallpaperPosX, 0, 100, DEFAULT_THEME.wallpaperPosX);
  const safePosY = clampNum(t.wallpaperPosY, 0, 100, DEFAULT_THEME.wallpaperPosY);
  const safeScrim = clampNum(t.scrimOpacity, 0, 90, DEFAULT_THEME.scrimOpacity);
  const safeBlur = clampNum(t.blurPx, 0, 24, DEFAULT_THEME.blurPx);

  root.setAttribute('data-theme', effectiveMode);
  root.setAttribute('data-density', t.density || 'comfortable');
  root.setAttribute('data-clean-paper', t.cleanPaper ? 'true' : 'false');
  root.setAttribute('data-has-wallpaper', state.wallpaperObjectUrl ? 'true' : 'false');
  root.setAttribute('data-wallpaper-fit', safeFit);

  // Dynamic accent tokens (accessible high-contrast tints in both light & dark modes)
  const { r, g, b } = hexToRgb(t.accent);
  root.style.setProperty('--accent', t.accent);
  root.style.setProperty('--accent-hover', darkenHex(t.accent, effectiveMode === 'dark' ? 1.12 : 0.86));
  root.style.setProperty('--accent-soft', `rgba(${r}, ${g}, ${b}, ${effectiveMode === 'dark' ? 0.18 : 0.08})`);
  root.style.setProperty('--accent-border', `rgba(${r}, ${g}, ${b}, ${effectiveMode === 'dark' ? 0.42 : 0.28})`);

  const rad = clampNum(t.radius, 0, 20, DEFAULT_THEME.radius);
  root.style.setProperty('--radius', `${rad}px`);
  root.style.setProperty('--radius-sm', `${Math.max(4, rad - 2)}px`);

  // Wallpaper framing + scrim contrast protection
  root.style.setProperty('--wallpaper-pos-x', `${safePosX}%`);
  root.style.setProperty('--wallpaper-pos-y', `${safePosY}%`);
  root.style.setProperty('--wallpaper-scrim-opacity', (safeScrim / 100).toFixed(2));
  root.style.setProperty('--wallpaper-blur', `${safeBlur}px`);

  if (state.wallpaperObjectUrl) {
    if (els.wallpaperImg.getAttribute('src') !== state.wallpaperObjectUrl) {
      els.wallpaperImg.src = state.wallpaperObjectUrl;
    }
    if (els.wallpaperBackdrop && els.wallpaperBackdrop.getAttribute('src') !== state.wallpaperObjectUrl) {
      els.wallpaperBackdrop.src = state.wallpaperObjectUrl;
    }
    if (els.wallpaperImg.complete && els.wallpaperImg.naturalWidth > 0) {
      state.wallpaperNaturalWidth = els.wallpaperImg.naturalWidth;
      state.wallpaperNaturalHeight = els.wallpaperImg.naturalHeight;
    }
    els.wallpaperStage.classList.remove('hidden');
    updateWallpaperAutoFit();
  } else {
    els.wallpaperImg.removeAttribute('src');
    if (els.wallpaperBackdrop) {
      els.wallpaperBackdrop.removeAttribute('src');
      els.wallpaperBackdrop.classList.add('hidden');
    }
    state.wallpaperNaturalWidth = 0;
    state.wallpaperNaturalHeight = 0;
    state.wallpaperAutoStatus = '';
    els.wallpaperStage.classList.add('hidden');
  }

  syncThemeControlsUI();
}

function syncThemeControlsUI() {
  const t = state.theme;
  const safeFit = normalizeWallpaperFit(t.wallpaperFit);
  const safePosX = clampNum(t.wallpaperPosX, 0, 100, DEFAULT_THEME.wallpaperPosX);
  const safePosY = clampNum(t.wallpaperPosY, 0, 100, DEFAULT_THEME.wallpaperPosY);
  const safeScrim = clampNum(t.scrimOpacity, 0, 90, DEFAULT_THEME.scrimOpacity);
  const safeBlur = clampNum(t.blurPx, 0, 24, DEFAULT_THEME.blurPx);

  els.themeModeGroup.querySelectorAll('[data-theme-mode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.themeMode === t.mode);
  });
  document.querySelectorAll('.accent-swatch').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.accent.toLowerCase() === t.accent.toLowerCase());
  });
  els.customAccentInput.value = t.accent;

  els.radiusGroup.querySelectorAll('[data-radius]').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.radius) === Number(t.radius));
  });
  els.densityGroup.querySelectorAll('[data-density]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.density === t.density);
  });

  if (els.wallpaperFitGroup) {
    els.wallpaperFitGroup.querySelectorAll('[data-wp-fit]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.wpFit === safeFit);
    });
  }

  if (els.wpPosXSlider && els.wpPosXLabel) {
    els.wpPosXSlider.value = String(safePosX);
    els.wpPosXLabel.textContent = `${safePosX}%`;
  }
  if (els.wpPosYSlider && els.wpPosYLabel) {
    els.wpPosYSlider.value = String(safePosY);
    els.wpPosYLabel.textContent = `${safePosY}%`;
  }

  els.scrimSlider.value = String(safeScrim);
  els.scrimValueLabel.textContent = `${safeScrim}%`;
  els.blurSlider.value = String(safeBlur);
  els.blurValueLabel.textContent = `${safeBlur}px`;
  els.cleanPaperToggle.checked = Boolean(t.cleanPaper);

  const hasWall = Boolean(state.wallpaperObjectUrl);
  els.wallpaperControls.classList.toggle('hidden', !hasWall);
  els.removeWallpaperBtn.classList.toggle('hidden', !hasWall);
  els.wallpaperStatusText.textContent = hasWall
    ? `Đang dùng ảnh: ${t.wallpaperName || 'Ảnh cá nhân'}`
    : 'Chưa sử dụng ảnh nền.';
}

function saveThemeConfig() {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(state.theme));
  } catch {
    // Ignore storage quota errors safely
  }
}

function loadThemeConfig() {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        state.theme = {
          ...DEFAULT_THEME,
          ...parsed,
          wallpaperFit: normalizeWallpaperFit(parsed.wallpaperFit),
          wallpaperPosX: clampNum(parsed.wallpaperPosX, 0, 100, DEFAULT_THEME.wallpaperPosX),
          wallpaperPosY: clampNum(parsed.wallpaperPosY, 0, 100, DEFAULT_THEME.wallpaperPosY),
          scrimOpacity: clampNum(parsed.scrimOpacity, 0, 90, DEFAULT_THEME.scrimOpacity),
          blurPx: clampNum(parsed.blurPx, 0, 24, DEFAULT_THEME.blurPx)
        };
        return;
      }
    }
    // Migrate v1 user preferences while upgrading wallpaper framing cleanly to smart Auto-Fit
    const legacyRaw = localStorage.getItem(LEGACY_THEME_STORAGE_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw);
      if (legacy && typeof legacy === 'object') {
        state.theme = {
          ...DEFAULT_THEME,
          mode: legacy.mode || DEFAULT_THEME.mode,
          accent: legacy.accent || DEFAULT_THEME.accent,
          radius: clampNum(legacy.radius, 0, 20, DEFAULT_THEME.radius),
          density: legacy.density || DEFAULT_THEME.density,
          cleanPaper: legacy.cleanPaper !== undefined ? Boolean(legacy.cleanPaper) : true,
          wallpaperName: legacy.wallpaperName || '',
          wallpaperFit: 'auto',
          wallpaperPosX: 50,
          wallpaperPosY: 50,
          scrimOpacity: DEFAULT_THEME.scrimOpacity,
          blurPx: DEFAULT_THEME.blurPx
        };
        saveThemeConfig();
      }
    }
  } catch {
    state.theme = { ...DEFAULT_THEME };
  }
}

function openWallpaperDb() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) return reject(new Error('IndexedDB unavailable'));
    const req = indexedDB.open(WALLPAPER_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(WALLPAPER_STORE)) {
        db.createObjectStore(WALLPAPER_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveWallpaperBlob(blob) {
  const db = await openWallpaperDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(WALLPAPER_STORE, 'readwrite');
    tx.objectStore(WALLPAPER_STORE).put(blob, WALLPAPER_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function loadWallpaperBlob() {
  try {
    const db = await openWallpaperDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(WALLPAPER_STORE, 'readonly');
      const req = tx.objectStore(WALLPAPER_STORE).get(WALLPAPER_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function deleteWallpaperBlob() {
  try {
    const db = await openWallpaperDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(WALLPAPER_STORE, 'readwrite');
      tx.objectStore(WALLPAPER_STORE).delete(WALLPAPER_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore cleanup errors
  }
}

function setActiveWallpaperUrl(blob) {
  if (state.wallpaperObjectUrl) {
    URL.revokeObjectURL(state.wallpaperObjectUrl);
    state.wallpaperObjectUrl = null;
  }
  if (blob) {
    state.wallpaperObjectUrl = URL.createObjectURL(blob);
  }
}

async function handleWallpaperUpload(file) {
  if (!file) return;
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowedTypes.includes(file.type)) {
    els.wallpaperStatusText.textContent = 'Chỉ hỗ trợ ảnh định dạng JPG, PNG hoặc WebP.';
    return;
  }
  if (file.size > 15 * 1024 * 1024) {
    els.wallpaperStatusText.textContent = 'Ảnh vượt quá giới hạn 15 MB. Vui lòng chọn ảnh nhẹ hơn.';
    return;
  }

  try {
    await saveWallpaperBlob(file);
  } catch {
    // Still preview in current session even if IndexedDB is restricted
  }
  setActiveWallpaperUrl(file);
  state.wallpaperNaturalWidth = 0;
  state.wallpaperNaturalHeight = 0;
  state.theme.wallpaperName = file.name;
  // Always auto-fit and center cleanly whenever a new wallpaper is uploaded
  state.theme.wallpaperFit = 'auto';
  state.theme.wallpaperPosX = 50;
  state.theme.wallpaperPosY = 50;
  saveThemeConfig();
  applyThemeToDocument();
}

async function clearWallpaper() {
  await deleteWallpaperBlob();
  setActiveWallpaperUrl(null);
  state.theme.wallpaperName = '';
  els.wallpaperFileInput.value = '';
  saveThemeConfig();
  applyThemeToDocument();
}

async function resetAllTheme() {
  await deleteWallpaperBlob();
  setActiveWallpaperUrl(null);
  state.theme = { ...DEFAULT_THEME };
  els.wallpaperFileInput.value = '';
  saveThemeConfig();
  applyThemeToDocument();
}

/* ============================================================================
 * EXACT VERBATIM USER-WRITTEN TEXT EXPORT ENGINE
 * ============================================================================ */

function getLiveExportSnapshot() {
  // Always source live user-authored text directly from the editor DOM synced with state
  const liveEssay = els.essayInput.value;
  const livePrompt = state.currentPrompt.trim();
  const wordCount = countWords(liveEssay);
  const taskLabel = state.taskType === 'task1' ? 'IELTS Writing Task 1' : 'IELTS Writing Task 2';
  const exportedAt = new Date().toLocaleString('vi-VN');

  // Strict stale-state guard: analysis can ONLY be attached if it matches the exact live text 1-to-1
  const hasFreshEvaluation = Boolean(
    state.evaluation &&
    !state.dirty &&
    state.evaluatedEssaySnapshot === liveEssay
  );

  return {
    taskLabel,
    taskType: state.taskType,
    prompt: livePrompt,
    userEssay: liveEssay,
    wordCount,
    exportedAt,
    hasFreshEvaluation,
    evaluation: hasFreshEvaluation ? state.evaluation : null
  };
}

function buildExportPlainText(snapshot, includeAnalysis) {
  const lines = [
    snapshot.taskLabel,
    snapshot.prompt ? `Đề bài: ${snapshot.prompt}` : '',
    `Số từ bài viết gốc: ${snapshot.wordCount} từ`,
    `Thời điểm xuất: ${snapshot.exportedAt}`,
    '',
    '=== BÀI VIẾT GỐC CỦA NGƯỜI DÙNG ===',
    '',
    snapshot.userEssay
  ].filter((l) => l !== '');

  if (includeAnalysis && snapshot.hasFreshEvaluation && snapshot.evaluation) {
    const ev = snapshot.evaluation;
    const taskCrit = ev.meta.taskType === 'task1' ? 'Task Achievement' : 'Task Response';
    const refinedPlain = (ev.refinedVersion?.paragraphs || [])
      .map((p) => (p.segments || []).map((s) => s.text).join(''))
      .join('\n\n');

    lines.push(
      '',
      '====================================================================',
      'PHẦN THAM KHẢO: NHẬN XÉT KHẢO THÍ & GỢI Ý SỬA (TÁCH RIÊNG KHỎI BÀI GỐC)',
      '====================================================================',
      `Overall Band: ${Number(ev.scores.overall).toFixed(1)} / 9.0`,
      `- ${taskCrit}: ${Number(ev.scores.taskAchievement).toFixed(1)}`,
      `- Coherence & Cohesion: ${Number(ev.scores.coherenceCohesion).toFixed(1)}`,
      `- Lexical Resource: ${Number(ev.scores.lexicalResource).toFixed(1)}`,
      `- Grammatical Range & Accuracy: ${Number(ev.scores.grammaticalRange).toFixed(1)}`,
      ev.scores.ceilingCapApplied ? `Lưu ý khống chế trần: ${ev.scores.ceilingCapReason}` : '',
      '',
      'Điểm mạnh thực sự:',
      ...(ev.executiveSummary.strengths.length ? ev.executiveSummary.strengths.map((s) => `- ${s}`) : ['- Chưa ghi nhận điểm mạnh nổi bật.']),
      '',
      'Điểm yếu:',
      ...ev.executiveSummary.weaknesses.map((w) => `- ${w}`),
      ...((ev.executiveSummary.improvements || []).length
        ? [
            '',
            'Nên cải thiện (liên quan đến điểm yếu):',
            ...ev.executiveSummary.improvements.map((im) => `- [${im.relatedTo}] ${im.action}`)
          ]
        : []),
      '',
      `Chi tiết lỗi (${ev.annotations.length}):`,
      ...ev.annotations.map(
        (a, i) => `${i + 1}. [${a.categoryLabel}] "${a.spanText}" -> "${a.suggestion}" | ${a.reason}`
      ),
      '',
      'Bài chỉnh đã qua chỉnh sửa (PhD Academic Style — chỉ để tham khảo):',
      refinedPlain
    );
  }

  return lines.join('\n');
}

function buildExportMarkdown(snapshot, includeAnalysis) {
  const lines = [
    `# ${snapshot.taskLabel}`,
    snapshot.prompt ? `- **Đề bài:** ${snapshot.prompt}` : '',
    `- **Số từ bài viết gốc:** ${snapshot.wordCount} từ`,
    `- **Thời điểm xuất:** ${snapshot.exportedAt}`,
    '',
    '## Bài viết gốc của người dùng',
    '',
    snapshot.userEssay
  ].filter((l) => l !== '');

  if (includeAnalysis && snapshot.hasFreshEvaluation && snapshot.evaluation) {
    const ev = snapshot.evaluation;
    const taskCrit = ev.meta.taskType === 'task1' ? 'Task Achievement' : 'Task Response';
    const refinedMd = (ev.refinedVersion?.paragraphs || [])
      .map((p) => (p.segments || []).map((s) => (s.changed ? `**${s.text}**` : s.text)).join(''))
      .join('\n\n');

    lines.push(
      '',
      '---',
      '',
      '## Phần tham khảo: Nhận xét khảo thí & Gợi ý sửa (Tách riêng khỏi bài gốc)',
      '',
      `- **Overall Band:** ${Number(ev.scores.overall).toFixed(1)} / 9.0`,
      `  - ${taskCrit}: ${Number(ev.scores.taskAchievement).toFixed(1)}`,
      `  - Coherence & Cohesion: ${Number(ev.scores.coherenceCohesion).toFixed(1)}`,
      `  - Lexical Resource: ${Number(ev.scores.lexicalResource).toFixed(1)}`,
      `  - Grammatical Range & Accuracy: ${Number(ev.scores.grammaticalRange).toFixed(1)}`,
      ev.scores.ceilingCapApplied ? `- **Khống chế trần:** ${ev.scores.ceilingCapReason}` : '',
      '',
      '### Điểm mạnh thực sự',
      ...(ev.executiveSummary.strengths.length ? ev.executiveSummary.strengths.map((s) => `- ${s}`) : ['- Chưa ghi nhận điểm mạnh nổi bật.']),
      '',
      '### Điểm yếu',
      ...ev.executiveSummary.weaknesses.map((w) => `- ${w}`),
      ...((ev.executiveSummary.improvements || []).length
        ? [
            '',
            '### Nên cải thiện (liên quan đến điểm yếu)',
            ...ev.executiveSummary.improvements.map((im) => `- **${im.relatedTo}:** ${im.action}`)
          ]
        : []),
      '',
      `### Chi tiết lỗi (${ev.annotations.length})`,
      ...ev.annotations.map(
        (a, i) => `${i + 1}. **[${a.categoryLabel}]** \`${a.spanText}\` → \`${a.suggestion}\`\n   - ${a.reason}`
      ),
      '',
      '### Bài chỉnh đã qua chỉnh sửa (PhD Academic Style — chỉ để tham khảo)',
      '',
      refinedMd
    );
  }

  return lines.join('\n');
}

function makeExportFilename(ext) {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
  return `ielts-writing-${state.taskType}-${stamp}.${ext}`;
}

function triggerFileDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function showExportMessage(msg, isError = false) {
  els.exportFeedback.textContent = msg;
  els.exportFeedback.style.color = isError ? 'var(--err)' : 'var(--ok)';
  els.exportFeedback.classList.remove('hidden');
}

function openExportModal() {
  const snap = getLiveExportSnapshot();
  els.exportFeedback.classList.add('hidden');

  els.exportMetaSummary.innerHTML = `
    <div><strong>${escapeHtml(snap.taskLabel)}</strong> · ${snap.wordCount} từ gốc · ${escapeHtml(snap.exportedAt)}</div>
    ${snap.prompt ? `<div>Đề bài: ${escapeHtml(snap.prompt)}</div>` : ''}
  `;

  els.exportTextPreview.textContent = snap.userEssay || '(Trình soạn thảo đang trống)';

  if (snap.hasFreshEvaluation) {
    els.exportIncludeAnalysis.disabled = false;
    els.exportIncludeAnalysis.checked = false;
    els.includeAnalysisRow.classList.remove('disabled');
    els.exportStaleWarning.classList.add('hidden');
  } else {
    els.exportIncludeAnalysis.checked = false;
    els.exportIncludeAnalysis.disabled = true;
    els.includeAnalysisRow.classList.add('disabled');
    els.exportStaleWarning.textContent = state.evaluation
      ? 'Bài viết đã được chỉnh sửa sau lần chấm gần nhất. Để tránh trộn lẫn dữ liệu bản nháp cũ, tùy chọn xuất kèm nhận xét đang bị khóa cho đến khi bạn nhấn Chấm bài lại.'
      : 'Bài viết chưa được chấm nên chỉ xuất phần văn bản gốc bạn đã nhập.';
    els.exportStaleWarning.classList.remove('hidden');
  }

  const hasText = Boolean(snap.userEssay.trim());
  [els.exportCopyBtn, els.exportTxtBtn, els.exportMdBtn, els.exportDocxBtn, els.exportPrintBtn].forEach((b) => {
    b.disabled = !hasText;
  });

  openOverlayPanel(els.exportModal);
}

async function copyExportText() {
  const snap = getLiveExportSnapshot();
  if (!snap.userEssay.trim()) return;
  const includeAnalysis = els.exportIncludeAnalysis.checked && snap.hasFreshEvaluation;
  const content = buildExportPlainText(snap, includeAnalysis);

  try {
    await navigator.clipboard.writeText(content);
    showExportMessage('Đã sao chép đúng nguyên văn bài viết vào bộ nhớ tạm.');
  } catch {
    const temp = document.createElement('textarea');
    temp.value = content;
    document.body.appendChild(temp);
    temp.select();
    document.execCommand('copy');
    document.body.removeChild(temp);
    showExportMessage('Đã sao chép văn bản vào bộ nhớ tạm.');
  }
}

function downloadTxtExport() {
  const snap = getLiveExportSnapshot();
  if (!snap.userEssay.trim()) return;
  const includeAnalysis = els.exportIncludeAnalysis.checked && snap.hasFreshEvaluation;
  const content = buildExportPlainText(snap, includeAnalysis);
  triggerFileDownload(new Blob([content], { type: 'text/plain;charset=utf-8' }), makeExportFilename('txt'));
  showExportMessage('Đã tải tệp .txt chứa nguyên văn bài viết của bạn.');
}

function downloadMdExport() {
  const snap = getLiveExportSnapshot();
  if (!snap.userEssay.trim()) return;
  const includeAnalysis = els.exportIncludeAnalysis.checked && snap.hasFreshEvaluation;
  const content = buildExportMarkdown(snap, includeAnalysis);
  triggerFileDownload(new Blob([content], { type: 'text/markdown;charset=utf-8' }), makeExportFilename('md'));
  showExportMessage('Đã tải tệp .md chứa nguyên văn bài viết của bạn.');
}

async function downloadDocxExport() {
  const snap = getLiveExportSnapshot();
  if (!snap.userEssay.trim()) return;
  const includeAnalysis = els.exportIncludeAnalysis.checked && snap.hasFreshEvaluation;

  try {
    const res = await fetch('/api/export/docx', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        taskLabel: snap.taskLabel,
        prompt: snap.prompt,
        wordCount: snap.wordCount,
        exportedAt: snap.exportedAt,
        userEssay: snap.userEssay,
        includeAnalysis,
        evaluation: includeAnalysis ? snap.evaluation : null
      })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Không thể tạo tệp Word (.docx).');
    }
    const blob = await res.blob();
    triggerFileDownload(blob, makeExportFilename('docx'));
    showExportMessage('Đã tải tệp .docx chứa đúng nguyên văn bài viết của bạn.');
  } catch (err) {
    showExportMessage(err.message, true);
  }
}

function printExportDocument() {
  const snap = getLiveExportSnapshot();
  if (!snap.userEssay.trim()) return;
  const includeAnalysis = els.exportIncludeAnalysis.checked && snap.hasFreshEvaluation;

  const userParasHtml = snap.userEssay
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => (line.trim() ? `<p>${escapeHtml(line)}</p>` : '<p>&nbsp;</p>'))
    .join('');

  let analysisHtml = '';
  if (includeAnalysis && snap.evaluation) {
    const ev = snap.evaluation;
    const taskCrit = ev.meta.taskType === 'task1' ? 'Task Achievement' : 'Task Response';
    const refinedHtml = (ev.refinedVersion?.paragraphs || [])
      .map(
        (p) =>
          `<p>${(p.segments || [])
            .map((s) => (s.changed ? `<strong>${escapeHtml(s.text)}</strong>` : escapeHtml(s.text)))
            .join('')}</p>`
      )
      .join('');

    analysisHtml = `
      <hr />
      <h2>Phần tham khảo: Nhận xét khảo thí &amp; Gợi ý sửa (Tách riêng khỏi bài gốc)</h2>
      <p><strong>Overall Band: ${Number(ev.scores.overall).toFixed(1)} / 9.0</strong> · ${taskCrit}: ${Number(ev.scores.taskAchievement).toFixed(1)} · CC: ${Number(ev.scores.coherenceCohesion).toFixed(1)} · LR: ${Number(ev.scores.lexicalResource).toFixed(1)} · GRA: ${Number(ev.scores.grammaticalRange).toFixed(1)}</p>
      <h3>Điểm yếu</h3>
      <ul>${ev.executiveSummary.weaknesses.map((w) => `<li>${escapeHtml(w)}</li>`).join('')}</ul>
      ${
        (ev.executiveSummary.improvements || []).length
          ? `<h3>Nên cải thiện (liên quan đến điểm yếu)</h3><ul>${ev.executiveSummary.improvements
              .map((im) => `<li><strong>${escapeHtml(im.relatedTo)}:</strong> ${escapeHtml(im.action)}</li>`)
              .join('')}</ul>`
          : ''
      }
      <h3>Bài chỉnh đã qua chỉnh sửa (PhD Academic Style — chỉ để tham khảo)</h3>
      ${refinedHtml}
    `;
  }

  const win = window.open('', '_blank', 'width=840,height=920');
  if (!win) {
    showExportMessage('Trình duyệt đang chặn cửa sổ in. Hãy cho phép pop-up để in trang.', true);
    return;
  }

  win.document.write(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(snap.taskLabel)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #111827; max-width: 720px; margin: 36px auto; padding: 0 24px; line-height: 1.7; font-size: 14px; }
    h1 { font-size: 20px; margin: 0 0 8px; }
    h2 { font-size: 15px; margin: 24px 0 8px; color: #1d4ed8; }
    h3 { font-size: 13.5px; margin: 16px 0 6px; }
    .meta { color: #4b5563; font-size: 12.5px; margin-bottom: 18px; border-bottom: 1px solid #e5e7eb; padding-bottom: 12px; }
    hr { border: none; border-top: 1px solid #d1d5db; margin: 28px 0; }
    p { margin: 0 0 12px; }
  </style>
</head>
<body>
  <h1>${escapeHtml(snap.taskLabel)}</h1>
  <div class="meta">
    ${snap.prompt ? `<div><strong>Đề bài:</strong> ${escapeHtml(snap.prompt)}</div>` : ''}
    <div><strong>Số từ gốc:</strong> ${snap.wordCount} từ · <strong>Thời điểm xuất:</strong> ${escapeHtml(snap.exportedAt)}</div>
  </div>
  <h2>Bài viết gốc của người dùng</h2>
  ${userParasHtml}
  ${analysisHtml}
</body>
</html>`);
  win.document.close();
  win.focus();
  win.print();
}

/* ============================================================================
 * OVERLAY PANELS MANAGEMENT
 * ============================================================================ */

function closeAllOverlays() {
  els.overlayBackdrop.classList.add('hidden');
  els.themeDrawer.classList.add('hidden');
  els.historyDrawer.classList.add('hidden');
  els.exportModal.classList.add('hidden');
}

function openOverlayPanel(panelEl) {
  closeAllOverlays();
  closePopover();
  els.overlayBackdrop.classList.remove('hidden');
  panelEl.classList.remove('hidden');
}

/* ============================================================================
 * CORE WRITING & EVALUATION WORKSPACE
 * ============================================================================ */

function setViewMode(edit) {
  state.editMode = edit;
  els.viewEditBtn.classList.toggle('active', edit);
  els.viewAnnotatedBtn.classList.toggle('active', !edit);
  els.editorContainer.classList.toggle('hidden', !edit);
  els.annotatedContainer.classList.toggle('hidden', edit);
  els.annotationFilters.classList.toggle('hidden', edit);
  if (edit) {
    closePopover();
    els.essayInput.focus();
  }
}

function markDirty(isDirty) {
  state.dirty = isDirty;
  els.dirtyNotice.classList.toggle('hidden', !isDirty);
  els.gradeNowBtn.textContent = state.evaluation && !isDirty ? 'Chấm lại' : 'Chấm bài';
  if (agentController) agentController.syncContext();
}

function updateWordStatus() {
  const wc = countWords(state.currentEssay);
  const minW = getMinWords(state.taskType);
  const copied = !state.dirty && state.evaluation ? state.evaluation.meta.copiedWordCount || 0 : 0;
  const effective = Math.max(0, wc - copied);
  const ok = effective >= minW;

  els.wordStatusDot.className = `status-dot ${ok ? 'dot-ok' : effective < minW * 0.6 ? 'dot-err' : 'dot-warn'}`;
  if (copied >= 8) {
    els.wordStatusText.textContent = `${effective} / ${minW} từ hợp lệ (loại ${copied} từ chép đề)`;
  } else if (ok) {
    els.wordStatusText.textContent = `${wc} từ · Đạt chuẩn tối thiểu ${minW} từ`;
  } else {
    els.wordStatusText.textContent = `${wc} / ${minW} từ · Dưới chuẩn tối thiểu`;
  }
  if (agentController) agentController.syncContext();
}

function renderPromptSelector() {
  if (state.taskType === 'task1') {
    const groups = state.task1Types
      .map((t) => {
        const items = state.task1Prompts.filter((p) => p.subType === t.id);
        if (!items.length) return '';
        return `<optgroup label="${escapeHtml(t.label)}">${items
          .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.title)}</option>`)
          .join('')}</optgroup>`;
      })
      .join('');
    els.promptSelect.innerHTML = groups + '<option value="__custom__">Tự nhập đề bài...</option>';
  } else {
    const options = state.task2Prompts
      .map(
        (p) =>
          `<option value="${escapeHtml(p.id)}">${escapeHtml(p.questionType)} — ${escapeHtml(p.title)}</option>`
      )
      .join('');
    els.promptSelect.innerHTML = options + '<option value="__custom__">Tự nhập đề bài...</option>';
  }

  els.promptSelect.value = state.currentPromptId || '__custom__';
}

function renderTask1Visual() {
  if (state.taskType !== 'task1') {
    els.task1VisualBox.classList.add('hidden');
    els.toggleVisualBtn.classList.add('hidden');
    return;
  }

  const found = state.task1Prompts.find((p) => p.id === state.currentPromptId);
  if (!found || !found.visualHtml) {
    els.task1VisualBox.classList.add('hidden');
    els.toggleVisualBtn.classList.add('hidden');
    return;
  }

  els.toggleVisualBtn.classList.remove('hidden');
  els.toggleVisualBtn.textContent = state.visualCollapsed ? 'Hiện biểu đồ' : 'Ẩn biểu đồ';
  els.task1VisualTitle.textContent = found.visualTitle || found.title;
  els.task1VisualContent.innerHTML = found.visualHtml;
  els.task1VisualBox.classList.toggle('hidden', state.visualCollapsed);
}

function syncTaskUI() {
  els.switchTask1Btn.classList.toggle('active', state.taskType === 'task1');
  els.switchTask2Btn.classList.toggle('active', state.taskType === 'task2');
  els.promptTaskLabel.textContent = state.taskType === 'task1' ? 'Đề bài · Task 1' : 'Đề bài · Task 2';
  els.labelScoreTask.textContent = state.taskType === 'task1' ? 'Task Achievement' : 'Task Response';
  renderPromptSelector();
  renderTask1Visual();
  updateWordStatus();
}

function selectPromptById(promptId) {
  if (promptId === '__custom__') {
    state.currentPromptId = '';
    state.currentTask1SubType = '';
    els.promptDisplay.classList.add('hidden');
    els.promptInput.classList.remove('hidden');
    els.editPromptToggle.textContent = 'Xong';
    els.promptInput.value = '';
    els.promptInput.focus();
    renderTask1Visual();
    return;
  }

  if (state.taskType === 'task1') {
    const p = state.task1Prompts.find((item) => item.id === promptId);
    if (!p) return;
    state.currentPromptId = p.id;
    state.currentPrompt = p.prompt;
    state.currentTask1SubType = p.subType;
  } else {
    const p = state.task2Prompts.find((item) => item.id === promptId);
    if (!p) return;
    state.currentPromptId = p.id;
    state.currentPrompt = p.prompt;
    state.currentTask1SubType = '';
  }

  els.promptDisplay.textContent = state.currentPrompt;
  els.promptInput.value = state.currentPrompt;
  els.promptDisplay.classList.remove('hidden');
  els.promptInput.classList.add('hidden');
  els.editPromptToggle.textContent = 'Sửa đề';
  state.visualCollapsed = false;
  renderTask1Visual();
  if (agentController) agentController.syncContext();
}

function loadSample(sampleObj) {
  if (!sampleObj) return;
  state.taskType = sampleObj.taskType;
  state.currentPromptId = sampleObj.promptId || '';
  state.currentPrompt = sampleObj.prompt;
  state.currentTask1SubType = sampleObj.task1SubType || '';
  state.currentEssay = sampleObj.essayText;
  state.isSampleText = true;

  els.promptDisplay.textContent = state.currentPrompt;
  els.promptInput.value = state.currentPrompt;
  els.essayInput.value = state.currentEssay;
  els.promptDisplay.classList.remove('hidden');
  els.promptInput.classList.add('hidden');
  els.editPromptToggle.textContent = 'Sửa đề';

  syncTaskUI();
  runEvaluate(false);
}

function cycleSampleForCurrentTask() {
  const matchingPrompt = state.samples.filter(
    (s) => s.taskType === state.taskType && s.promptId === state.currentPromptId
  );
  const pool = matchingPrompt.length > 0 ? matchingPrompt : state.samples.filter((s) => s.taskType === state.taskType);
  if (!pool.length) return;

  const currentIdx = pool.findIndex((s) => s.essayText === state.currentEssay);
  const nextSample = pool[(currentIdx + 1) % pool.length];
  loadSample(nextSample);
}

function clearEssay() {
  state.currentEssay = '';
  state.evaluatedEssaySnapshot = '';
  state.isSampleText = false;
  state.evaluation = null;
  state.activeAnnotationId = null;

  els.essayInput.value = '';
  closePopover();
  setViewMode(true);
  markDirty(false);
  updateWordStatus();
  renderEmptyReport();
}

function safeBand(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0.0;
}

/**
 * Normalizes API evaluation payload defensively so UI never displays NaN or empty analysis panels
 * even if an older server payload shape is received.
 */
function normalizeEvaluationPayload(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw.scores || {};
  const ta = safeBand(s.taskAchievement ?? s.taskResponse ?? 0);
  const cc = safeBand(s.coherenceCohesion ?? 0);
  const lr = safeBand(s.lexicalResource ?? 0);
  const gra = safeBand(s.grammaticalRange ?? 0);
  const overall = safeBand(s.overall ?? (ta + cc + lr + gra) / 4);
  const taskLabel = state.taskType === 'task1' ? 'Task Achievement' : 'Task Response';

  const fallbackCriteria = {
    task: {
      score: ta,
      label: taskLabel,
      descriptorBand: `Band ${ta.toFixed(1)}`,
      summary: raw.taskResponseAnalysis?.relevanceLabel || 'Đánh giá mức độ đáp ứng yêu cầu đề bài và triển khai lập luận.',
      metrics: [{ label: 'Số từ', value: `${raw.meta?.wordCount || countWords(state.currentEssay)}` }],
      issues: [],
      outline: raw.taskResponseAnalysis?.structureOutline || [],
      deepAnalysis: []
    },
    cohesion: {
      score: cc,
      label: 'Coherence & Cohesion',
      descriptorBand: `Band ${cc.toFixed(1)}`,
      summary: raw.cohesionAnalysis?.summaryCards?.[0]?.comment || 'Đánh giá bố cục đoạn văn và mức độ liên kết câu.',
      metrics: [],
      deepAnalysis: []
    },
    lexical: {
      score: lr,
      label: 'Lexical Resource',
      descriptorBand: `Band ${lr.toFixed(1)}`,
      summary: raw.lexicalAnalysis?.summaryCards?.[0]?.comment || 'Đánh giá vốn từ, collocation và văn phong học thuật.',
      metrics: [],
      deepAnalysis: [],
      wordUpgrades: []
    },
    grammar: {
      score: gra,
      label: 'Grammatical Range & Accuracy',
      descriptorBand: `Band ${gra.toFixed(1)}`,
      summary: raw.grammarAnalysis?.summaryCards?.[0]?.comment || 'Đánh giá độ đa dạng cấu trúc và độ chính xác ngữ pháp.',
      metrics: [],
      deepAnalysis: []
    }
  };

  const annotations = (Array.isArray(raw.annotations) ? raw.annotations : []).map((a) => ({
    ...a,
    severity: ['systemic', 'slip', 'style'].includes(a.severity)
      ? a.severity
      : a.severity === 'error'
        ? 'systemic'
        : a.severity === 'major'
          ? 'slip'
          : 'style'
  }));

  const refinedVersion = raw.refinedVersion || {
    paragraphs: (raw.lexicalAnalysis?.upgradedEssay || []).map((p) => ({
      paragraphIndex: p.paragraphIndex,
      segments: (p.htmlParts || []).map((part) => ({
        text: part.text,
        changed: Boolean(part.upgraded),
        original: part.original || '',
        reason: part.note || ''
      }))
    })),
    keyChanges: []
  };

  return {
    ...raw,
    meta: {
      ...(raw.meta || {}),
      counts: {
        systemic: annotations.filter((a) => a.severity === 'systemic').length,
        slip: annotations.filter((a) => a.severity === 'slip').length,
        style: annotations.filter((a) => a.severity === 'style').length,
        total: annotations.length
      }
    },
    scores: {
      overall,
      taskAchievement: ta,
      coherenceCohesion: cc,
      lexicalResource: lr,
      grammaticalRange: gra,
      ceilingCapApplied: Boolean(s.ceilingCapApplied),
      ceilingCapReason: s.ceilingCapReason || ''
    },
    executiveSummary: raw.executiveSummary || {
      strengths: ta >= 6.5 ? ['Bài viết bám sát yêu cầu đề bài và giữ được bố cục rõ ràng.'] : [],
      weaknesses: [],
      hardPenalties: []
    },
    annotations,
    criteria: raw.criteria || fallbackCriteria,
    refinedVersion
  };
}

let agentController = null;

function syncReportTabVisibility() {
  document.querySelectorAll('.report-tab').forEach((btn) => {
    const active = btn.dataset.view === state.activeReportView;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });

  const isAgent = state.activeReportView === 'agent';
  if (els.reportBody) els.reportBody.classList.toggle('hidden', isAgent);
  if (els.agentWorkspace) els.agentWorkspace.classList.toggle('hidden', !isAgent);
  if (isAgent && agentController) {
    agentController.syncContext();
  }
}

function renderEmptyReport() {
  els.overallBandValue.textContent = '—';
  els.overallPercentLabel.textContent = '0%';
  els.scoreTask.textContent = '—';
  els.scoreCohesion.textContent = '—';
  els.scoreLexical.textContent = '—';
  els.scoreGrammar.textContent = '—';

  animateRadialGauge(els.overallGaugeArc, null, 38);
  animateRadialGauge(els.gaugeArcTask, null, 17);
  animateRadialGauge(els.gaugeArcCohesion, null, 17);
  animateRadialGauge(els.gaugeArcLexical, null, 17);
  animateRadialGauge(els.gaugeArcGrammar, null, 17);

  els.ceilingCapBanner.classList.add('hidden');
  els.overviewSummaryBody.innerHTML =
    '<p class="muted-copy">1. Chọn Task 1 hoặc Task 2 và đề bài ở cột bên trái (hoặc tự nhập đề).<br/>2. Viết bài vào khung soạn thảo rồi nhấn <strong>Chấm bài</strong> để xem phân tích chi tiết 4 tiêu chí IELTS (0.0 – 9.0).</p>';
  els.tabCountAnnotations.textContent = '0';
  els.countSystemic.textContent = '0';
  els.countSlip.textContent = '0';
  els.countStyle.textContent = '0';

  els.annotatedEssay.innerHTML =
    '<p class="crit-summary">Chưa có bài viết được chấm. Hãy viết bài trong tab Viết bài rồi nhấn Chấm bài.</p>';
  els.reportBody.innerHTML = '';
  syncReportTabVisibility();
}

function renderAnnotatedEssay() {
  const ev = state.evaluation;
  els.annotatedContainer.classList.toggle('hide-highlights', state.hideHighlights);

  if (!ev || !ev.paragraphs || !ev.paragraphs.length) {
    if (state.currentEssay && state.currentEssay.trim()) {
      els.annotatedEssay.innerHTML = state.currentEssay
        .replace(/\r\n/g, '\n')
        .split(/\n+/)
        .filter((p) => p.trim())
        .map((p) => `<p class="essay-para">${escapeHtml(p)}</p>`)
        .join('');
      return;
    }
    els.annotatedEssay.innerHTML =
      '<p class="crit-summary">Chưa có nội dung bài viết. Chuyển sang tab Viết bài để nhập nội dung.</p>';
    return;
  }

  const activeSev = state.severities;
  const html = ev.paragraphs
    .map((para) => {
      const sentHtml = para.sentences
        .map((sent) => {
          const anns = (ev.annotations || []).filter(
            (a) => a.sentenceId === sent.id && activeSev[a.severity]
          );
          if (!anns.length) {
            return `<span data-sentence-id="${sent.id}">${escapeHtml(sent.text)}</span>`;
          }

          const spans = [];
          for (const ann of anns) {
            const idx = sent.text.indexOf(ann.spanText);
            if (idx === -1) continue;
            const overlaps = spans.some((s) => !(idx + ann.spanText.length <= s.start || idx >= s.end));
            if (!overlaps) {
              spans.push({ start: idx, end: idx + ann.spanText.length, ann });
            }
          }
          spans.sort((a, b) => a.start - b.start);

          let out = '';
          let cursor = 0;
          for (const sp of spans) {
            if (sp.start > cursor) out += escapeHtml(sent.text.slice(cursor, sp.start));
            const activeCls = state.activeAnnotationId === sp.ann.id ? 'active-hl' : '';
            out += `<span class="hl-span hl-${sp.ann.severity} ${activeCls}" data-ann-id="${sp.ann.id}">${escapeHtml(
              sent.text.slice(sp.start, sp.end)
            )}</span>`;
            cursor = sp.end;
          }
          if (cursor < sent.text.length) out += escapeHtml(sent.text.slice(cursor));
          return `<span data-sentence-id="${sent.id}">${out}</span>`;
        })
        .join(' ');

      return `<p class="essay-para">${sentHtml}</p>`;
    })
    .join('');

  els.annotatedEssay.innerHTML = html;

  els.annotatedEssay.querySelectorAll('.hl-span').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      openPopoverForAnnotation(el.getAttribute('data-ann-id'), el);
    });
  });
}

function closePopover() {
  state.activeAnnotationId = null;
  els.inlinePopover.classList.add('hidden');
  document.querySelectorAll('.hl-span.active-hl').forEach((el) => el.classList.remove('active-hl'));
}

function openPopoverForAnnotation(annId, anchorEl) {
  const ann = (state.evaluation?.annotations || []).find((a) => a.id === annId);
  if (!ann) return;

  state.activeAnnotationId = annId;
  renderAnnotatedEssay();

  els.popSeverityDot.className = `sev-dot sev-${ann.severity}`;
  els.popClassification.textContent = `${criterionShortName(ann.criterion)} · ${ann.categoryLabel}`;
  els.popOriginalSpan.textContent = ann.spanText;
  els.popReason.textContent = ann.reason;
  els.popSuggestion.textContent = ann.suggestion || ann.fixedSentence;

  const canApply = !ann.isInstruction && !ann.mergeWithPrevious && state.currentEssay.includes(ann.spanText);
  els.popApplyBtn.classList.toggle('hidden', !canApply);

  els.inlinePopover.classList.remove('hidden');

  if (anchorEl) {
    const rect = anchorEl.getBoundingClientRect();
    const popW = 372;
    const popH = els.inlinePopover.offsetHeight || 260;
    const left = Math.min(window.innerWidth - popW - 16, Math.max(12, rect.left));
    let top = rect.bottom + 8;
    if (top + popH > window.innerHeight - 12) {
      top = Math.max(60, rect.top - popH - 8);
    }
    els.inlinePopover.style.left = `${left}px`;
    els.inlinePopover.style.top = `${top}px`;
  }
}

function applyAnnotationFix(annId) {
  const ann = (state.evaluation?.annotations || []).find((a) => a.id === annId);
  if (!ann) return;

  if (!ann.isInstruction && !ann.mergeWithPrevious && ann.suggestion && state.currentEssay.includes(ann.spanText)) {
    state.currentEssay = state.currentEssay.replace(ann.spanText, ann.suggestion);
    state.isSampleText = false;
    els.essayInput.value = state.currentEssay;
    closePopover();
    updateWordStatus();
    runEvaluate(true);
    return;
  }

  closePopover();
  setViewMode(true);
}

function renderSentenceWithHighlight(sentenceText, spanText, severity) {
  const idx = sentenceText.indexOf(spanText);
  if (idx === -1) return escapeHtml(sentenceText);
  return (
    escapeHtml(sentenceText.slice(0, idx)) +
    `<span class="hl-span hl-${severity}">${escapeHtml(spanText)}</span>` +
    escapeHtml(sentenceText.slice(idx + spanText.length))
  );
}

function renderOverviewSummary(ev) {
  const exec = ev.executiveSummary || { strengths: [], weaknesses: [], improvements: [], hardPenalties: [] };
  const strengthsHtml = exec.strengths.length
    ? exec.strengths.map((s) => `<li>${escapeHtml(s)}</li>`).join('')
    : '<li style="color:var(--ink-muted)">Chưa ghi nhận điểm mạnh nổi bật.</li>';

  const weaknessesHtml = exec.weaknesses.length
    ? exec.weaknesses.map((w) => `<li>${escapeHtml(w)}</li>`).join('')
    : '<li style="color:var(--ink-muted)">Không có điểm yếu kéo tụt band đáng kể.</li>';

  const improvements = Array.isArray(exec.improvements) ? exec.improvements : [];
  const improvementsHtml = improvements.length
    ? `<div class="exec-improvements">
         <h4>Nên cải thiện (liên quan đến điểm yếu)</h4>
         <ul class="improvement-list">
           ${improvements
             .map(
               (im) =>
                 `<li>${im.relatedTo ? `<strong>${escapeHtml(im.relatedTo)}:</strong> ` : ''}${escapeHtml(im.action || im)}</li>`
             )
             .join('')}
         </ul>
       </div>`
    : '';

  const penaltiesHtml = exec.hardPenalties.length
    ? `<div class="exec-penalties">
         <h4>Phạt cứng &amp; giới hạn trần</h4>
         <ul class="penalty-list">
           ${exec.hardPenalties.map((p) => `<li>${escapeHtml(p)}</li>`).join('')}
         </ul>
       </div>`
    : '';

  const narrativeHtml = exec.overviewNarrative
    ? `<p class="exec-narrative">${escapeHtml(exec.overviewNarrative)}</p>`
    : '';

  els.overviewSummaryBody.innerHTML = `
    ${narrativeHtml}
    <div class="exec-grid">
      <div class="exec-col">
        <h4>Điểm mạnh (${exec.strengths.length}/2)</h4>
        <ul class="exec-list">${strengthsHtml}</ul>
      </div>
      <div class="exec-col">
        <h4>Điểm yếu (${exec.weaknesses.length}/3)</h4>
        <ul class="exec-list">${weaknessesHtml}</ul>
      </div>
    </div>
    ${improvementsHtml}
    ${penaltiesHtml}
  `;
}

function renderAnnotationsView(ev) {
  const all = ev.annotations || [];
  const taskIssues = ev.criteria?.task?.issues || [];
  const taskInlineCount = all.filter((a) => a.criterion === 'task').length;

  const filters = [
    { id: 'all', label: `Tất cả (${all.length})` },
    { id: 'task', label: `${state.taskType === 'task1' ? 'TA' : 'TR'} (${taskInlineCount + (taskInlineCount === 0 ? taskIssues.length : 0)})` },
    { id: 'cohesion', label: `CC (${all.filter((a) => a.criterion === 'cohesion').length})` },
    { id: 'lexical', label: `LR (${all.filter((a) => a.criterion === 'lexical').length})` },
    { id: 'grammar', label: `GRA (${all.filter((a) => a.criterion === 'grammar').length})` }
  ];

  const list =
    state.criterionFilter === 'all'
      ? all
      : all.filter((a) => a.criterion === state.criterionFilter);

  const taskIssuesCard =
    state.criterionFilter === 'task' && taskIssues.length
      ? `<div class="card task-issues-card">
           <h4 class="section-title">${state.taskType === 'task1' ? 'Chẩn đoán Task Achievement' : 'Chẩn đoán Task Response'} (${taskIssues.length})</h4>
           <ul class="task-issues-list">
             ${taskIssues.map((iss) => `<li>${escapeHtml(iss)}</li>`).join('')}
           </ul>
           <div style="margin-top:8px">
             <button class="btn-text jump-task-detail-btn" type="button">Xem đầy đủ bố cục &amp; tiêu chí trong mục Chi tiết →</button>
           </div>
         </div>`
      : '';

  const cardsHtml = list.length
    ? list
        .map((ann) => {
          const activeCls = state.activeAnnotationId === ann.id ? 'active-card' : '';
          const canApply = !ann.isInstruction && !ann.mergeWithPrevious && state.currentEssay.includes(ann.spanText);
          return `
            <div class="ann-card ${activeCls}" data-card-ann="${ann.id}">
              <div class="ann-card-head">
                <span class="ann-meta">
                  <span class="sev-dot sev-${ann.severity}"></span>
                  <span>${escapeHtml(ann.categoryLabel)}</span>
                </span>
                <span class="ann-crit">${escapeHtml(criterionShortName(ann.criterion))}</span>
              </div>
              <p class="ann-quote">${renderSentenceWithHighlight(ann.sentenceText, ann.spanText, ann.severity)}</p>
              <p class="ann-reason"><strong>Lý do mất điểm:</strong> ${escapeHtml(ann.reason)}</p>
              <div class="ann-fix-row">
                <span><strong>Gợi ý sửa:</strong> ${escapeHtml(ann.suggestion)}</span>
                ${
                  canApply
                    ? `<button class="btn btn-primary btn-sm apply-from-card-btn" data-ann-id="${ann.id}" type="button">Áp dụng</button>`
                    : ''
                }
              </div>
            </div>
          `;
        })
        .join('')
    : taskIssuesCard
      ? ''
      : `<div class="empty-state">
           <div>Không phát hiện lỗi câu/từ trực tiếp nào trong nhóm tiêu chí này.</div>
           <div style="margin-top:8px">
             <button class="btn-text jump-details-tab-btn" type="button">Mở tab Chi tiết để xem phân tích 4 tiêu chí &amp; Bài chỉnh đã qua chỉnh sửa →</button>
           </div>
         </div>`;

  return `
    <div class="subfilter-row">
      ${filters
        .map(
          (f) =>
            `<button class="subpill ${state.criterionFilter === f.id ? 'active' : ''}" data-crit-filter="${f.id}" type="button">${escapeHtml(f.label)}</button>`
        )
        .join('')}
    </div>
    ${taskIssuesCard}
    ${cardsHtml}
  `;
}

function renderTextWithMark(text, markText, tone = 'accent') {
  const full = String(text || '');
  const target = String(markText || '').trim();
  if (!target) return escapeHtml(full);
  const idx = full.toLowerCase().indexOf(target.toLowerCase());
  if (idx === -1) return escapeHtml(full);
  const matched = full.slice(idx, idx + target.length);
  return (
    escapeHtml(full.slice(0, idx)) +
    `<mark class="ev-mark ev-mark-${tone}">${escapeHtml(matched)}</mark>` +
    escapeHtml(full.slice(idx + target.length))
  );
}

function applyWordUpgradeFix(originalText, replacementText) {
  if (!originalText || !replacementText || !state.currentEssay.includes(originalText)) return;
  state.currentEssay = state.currentEssay.replace(originalText, replacementText);
  state.isSampleText = false;
  els.essayInput.value = state.currentEssay;
  updateWordStatus();
  runEvaluate(true);
}

function renderDeepAnalysisList(deepItems) {
  if (!Array.isArray(deepItems) || !deepItems.length) return '';
  return `
    <div class="deep-section">
      <div class="deep-section-title">Phân tích chuyên sâu &amp; Bằng chứng từ bài viết</div>
      <div class="deep-list">
        ${deepItems
          .map((item) => {
            const tone = item.tone || 'warning';
            const markTone = tone === 'danger' ? 'err' : tone === 'success' ? 'ok' : 'accent';
            const evHtml = Array.isArray(item.evidence) && item.evidence.length
              ? `<div class="evidence-stack">
                  ${item.evidence
                    .map(
                      (ev) => `
                    <div class="evidence-quote-box ev-tone-${tone}">
                      <div class="evidence-meta">Bằng chứng · ${escapeHtml(ev.location || 'Trích từ bài viết')}</div>
                      <p class="evidence-quote">“${renderTextWithMark(ev.quote, ev.highlight, markTone)}”</p>
                      ${ev.note ? `<p class="evidence-note">${escapeHtml(ev.note)}</p>` : ''}
                    </div>
                  `
                    )
                    .join('')}
                </div>`
              : '';

            return `
              <div class="deep-item">
                <div class="deep-item-head">
                  <span class="deep-aspect">${escapeHtml(item.aspect)}</span>
                  <span class="inline-status">
                    <span class="status-dot ${toneDotClass(tone)}"></span>
                    <span>${escapeHtml(item.status || '')}</span>
                  </span>
                </div>
                ${evHtml}
                <p class="deep-analysis-text"><strong>Phân tích:</strong> ${escapeHtml(item.analysis || '')}</p>
                ${
                  item.whyOrAction
                    ? `<p class="deep-action-text"><strong>Định hướng nâng Band:</strong> ${escapeHtml(item.whyOrAction)}</p>`
                    : ''
                }
              </div>
            `;
          })
          .join('')}
      </div>
    </div>
  `;
}

function renderWordUpgradesSection(wordUpgrades) {
  if (!Array.isArray(wordUpgrades) || !wordUpgrades.length) return '';
  return `
    <div class="deep-section">
      <div class="deep-section-title">Gợi ý nâng cấp từ vựng &amp; Lý do nên dùng từ này (${wordUpgrades.length})</div>
      <div class="upgrade-list">
        ${wordUpgrades
          .map((u, idx) => {
            const firstChoice = u.isMultiOption ? String(u.upgrade).split('/')[0].trim() : u.upgrade;
            const canApply = !u.isMultiOption && u.original && state.currentEssay.includes(u.original);
            return `
              <div class="upgrade-card">
                <div class="upgrade-head">
                  <div class="upgrade-pair">
                    <span class="upg-old">${escapeHtml(u.original)}</span>
                    <span class="upg-arrow" aria-hidden="true">→</span>
                    <strong class="upg-new">${escapeHtml(u.upgrade)}</strong>
                  </div>
                  <span class="upgrade-meta">${escapeHtml(u.location || '')}${u.bandImpact ? ` · ${escapeHtml(u.bandImpact)}` : ''}</span>
                </div>

                <div class="evidence-quote-box ev-tone-warning">
                  <div class="evidence-meta">Bằng chứng gốc trong bài</div>
                  <p class="evidence-quote">“${renderTextWithMark(u.sentence, u.original, 'err')}”</p>
                </div>

                <p class="upgrade-why"><strong>Lý do nên dùng từ này:</strong> ${escapeHtml(u.whyUse || '')}</p>

                <div class="upgrade-applied-row">
                  <div class="upgrade-rewritten">
                    <span class="upgrade-rewritten-label">Câu sau nâng cấp:</span>
                    <span>${renderTextWithMark(u.rewrittenSentence, firstChoice, 'ok')}</span>
                  </div>
                  ${
                    canApply
                      ? `<button class="btn btn-secondary btn-sm apply-upgrade-btn" data-upg-idx="${idx}" type="button">Áp dụng</button>`
                      : ''
                  }
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    </div>
  `;
}

function renderCriteriaSection(ev) {
  const order = ['task', 'cohesion', 'lexical', 'grammar'];
  return order
    .map((key) => {
      const c = ev.criteria?.[key];
      if (!c) return '';

      const metricsHtml = (c.metrics || []).length
        ? `<div class="metrics-grid">
            ${c.metrics
              .map(
                (m) => `
              <div class="metric-cell">
                <span class="metric-label">${escapeHtml(m.label)}</span>
                <span class="metric-val">${escapeHtml(m.value)}</span>
              </div>
            `
              )
              .join('')}
          </div>`
        : '';

      const issuesHtml =
        Array.isArray(c.issues) && c.issues.length
          ? `<div class="crit-issues-box">
               <span class="crit-issues-title">Điểm cần khắc phục (${c.issues.length})</span>
               <ul class="task-issues-list">
                 ${c.issues.map((iss) => `<li>${escapeHtml(iss)}</li>`).join('')}
               </ul>
             </div>`
          : '';

      const outlineHtml =
        Array.isArray(c.outline) && c.outline.length
          ? `<div class="outline-list">
              ${c.outline
                .map(
                  (row) => `
                <div>
                  <div class="outline-item-head">
                    <span class="outline-title">${escapeHtml(row.section)}</span>
                    <span class="inline-status">
                      <span class="status-dot ${toneDotClass(row.tone)}"></span>
                      <span>${escapeHtml(row.status)}</span>
                    </span>
                  </div>
                  <p class="outline-detail">${escapeHtml(row.detail)}</p>
                </div>
              `
                )
                .join('')}
            </div>`
          : '';

      const factsHtml = c.factsSummary
        ? `<div class="facts-ref"><strong>Dữ liệu chuẩn đối chiếu:</strong> ${escapeHtml(c.factsSummary)}</div>`
        : '';

      const deepHtml = renderDeepAnalysisList(c.deepAnalysis);
      const upgradesHtml = key === 'lexical' ? renderWordUpgradesSection(c.wordUpgrades) : '';

      return `
        <div class="card detail-anchor" id="crit-section-${key}">
          <div class="crit-card-head">
            <div class="crit-card-title-wrap">
              <h3 class="crit-card-title">${escapeHtml(c.label)}</h3>
              <p class="crit-descriptor">${escapeHtml(c.descriptorBand || '')}</p>
            </div>
            <div class="radial-gauge radial-gauge-md">
              <svg viewBox="0 0 52 52" class="gauge-svg">
                <circle class="gauge-track" cx="26" cy="26" r="20" />
                <circle class="gauge-progress detail-crit-arc" data-band="${Number(c.score)}" cx="26" cy="26" r="20" />
              </svg>
              <div class="gauge-center">
                <strong class="gauge-val-md">${Number(c.score).toFixed(1)}</strong>
              </div>
            </div>
          </div>
          <p class="crit-summary">${escapeHtml(c.summary || '')}</p>
          ${metricsHtml}
          ${issuesHtml}
          ${factsHtml}
          ${deepHtml}
          ${upgradesHtml}
          ${outlineHtml}
        </div>
      `;
    })
    .join('');
}

function renderRefinedSection(ev) {
  const rv = ev.refinedVersion || { paragraphs: [], keyChanges: [] };
  if (!rv.paragraphs || !rv.paragraphs.length) {
    return '<div class="empty-state detail-anchor" id="refined-section">Chưa đủ nội dung hợp lệ để tạo Bài chỉnh đã qua chỉnh sửa.</div>';
  }

  const proseHtml = rv.paragraphs
    .map(
      (p) =>
        `<p class="essay-para">${(p.segments || [])
          .map((seg) =>
            seg.changed
              ? `<strong class="refined-strong" title="Gốc: ${escapeHtml(seg.original || '')} — ${escapeHtml(seg.reason || '')}">${escapeHtml(seg.text)}</strong>`
              : escapeHtml(seg.text)
          )
          .join('')}</p>`
    )
    .join('');

  const changesHtml = (rv.keyChanges || []).length
    ? `<div class="card">
         <h3 class="section-title">Đối chiếu thay đổi &amp; Lý do nên dùng từ/cách diễn đạt này (${rv.keyChanges.length})</h3>
         <table class="diff-table">
           <thead><tr><th style="width:24%">Bản gốc</th><th style="width:26%">Diễn đạt PhD Style</th><th>Lý do nên dùng từ / cách diễn đạt này</th></tr></thead>
           <tbody>
             ${rv.keyChanges
               .map(
                 (ch) => `
               <tr>
                 <td class="diff-old">${escapeHtml(ch.original)}</td>
                 <td class="diff-new">${escapeHtml(ch.replacement)}</td>
                 <td class="diff-why">
                   <div>${escapeHtml(ch.whyUse || ch.reason || '')}</div>
                   ${ch.whyUse && ch.reason && ch.whyUse !== ch.reason ? `<div class="diff-cat">${escapeHtml(ch.reason)}</div>` : ''}
                 </td>
               </tr>
             `
               )
               .join('')}
           </tbody>
         </table>
       </div>`
    : '';

  return `
    <div class="card detail-anchor" id="refined-section">
      <div class="crit-card-head" style="margin-bottom:6px">
        <div class="crit-card-title-wrap">
          <h3 class="section-title" style="margin:0">Bài chỉnh đã qua chỉnh sửa</h3>
          <p class="crit-descriptor">PhD Academic Writing Style · Giữ nguyên lập luận &amp; số liệu gốc của bài viết</p>
        </div>
      </div>
      <p class="crit-descriptor" style="margin-bottom:12px">Biên tập lại trực tiếp trên ý tưởng gốc theo văn phong nghiên cứu học thuật bậc tiến sĩ (danh từ hóa, collocation chuyên sâu, cấu trúc đa tầng mạch lạc và ngôn ngữ khách quan/hedging). Các điểm được chỉnh sửa in đậm để dễ đối chiếu.</p>
      <div class="refined-prose">${proseHtml}</div>
    </div>
    ${changesHtml}
  `;
}

function renderUnifiedDetailsView(ev) {
  const taskShort = state.taskType === 'task1' ? 'Task Achievement' : 'Task Response';

  return `
    <div class="subfilter-row detail-jump-bar" aria-label="Điều hướng nhanh mục Chi tiết">
      <button class="subpill detail-jump-btn" data-jump-target="crit-section-task" type="button">${taskShort}</button>
      <button class="subpill detail-jump-btn" data-jump-target="crit-section-cohesion" type="button">Coherence &amp; Cohesion</button>
      <button class="subpill detail-jump-btn" data-jump-target="crit-section-lexical" type="button">Lexical Resource</button>
      <button class="subpill detail-jump-btn" data-jump-target="crit-section-grammar" type="button">Grammatical Range</button>
      <button class="subpill detail-jump-btn" data-jump-target="refined-section" type="button">Bài chỉnh đã qua chỉnh sửa</button>
    </div>

    <div class="details-group-label">Phân tích chuyên sâu 4 tiêu chí IELTS (kèm bằng chứng &amp; lý do chọn từ)</div>
    ${renderCriteriaSection(ev)}

    <div class="details-group-label">Bài chỉnh đã qua chỉnh sửa (PhD Academic Style) &amp; Lý do từng thay đổi</div>
    ${renderRefinedSection(ev)}
  `;
}

function renderReport(animateTopGauges = false) {
  const ev = state.evaluation;
  if (!ev) {
    renderEmptyReport();
    return;
  }

  const overall = Number(ev.scores.overall);
  const ta = Number(ev.scores.taskAchievement);
  const cc = Number(ev.scores.coherenceCohesion);
  const lr = Number(ev.scores.lexicalResource);
  const gra = Number(ev.scores.grammaticalRange);

  els.overallBandValue.textContent = overall.toFixed(1);
  els.overallPercentLabel.textContent = `${(calcBandProgress(overall) * 100).toFixed(1)}% thang 9.0`;
  els.scoreTask.textContent = ta.toFixed(1);
  els.scoreCohesion.textContent = cc.toFixed(1);
  els.scoreLexical.textContent = lr.toFixed(1);
  els.scoreGrammar.textContent = gra.toFixed(1);

  if (animateTopGauges) {
    animateRadialGauge(els.overallGaugeArc, overall, 38);
    animateRadialGauge(els.gaugeArcTask, ta, 17);
    animateRadialGauge(els.gaugeArcCohesion, cc, 17);
    animateRadialGauge(els.gaugeArcLexical, lr, 17);
    animateRadialGauge(els.gaugeArcGrammar, gra, 17);
  }

  renderOverviewSummary(ev);

  if (ev.scores.ceilingCapApplied && ev.scores.ceilingCapReason) {
    els.ceilingCapBanner.textContent = ev.scores.ceilingCapReason;
    els.ceilingCapBanner.classList.remove('hidden');
  } else {
    els.ceilingCapBanner.classList.add('hidden');
  }

  els.countSystemic.textContent = ev.meta.counts.systemic;
  els.countSlip.textContent = ev.meta.counts.slip;
  els.countStyle.textContent = ev.meta.counts.style;
  els.tabCountAnnotations.textContent = ev.meta.counts.total;

  syncReportTabVisibility();
  if (state.activeReportView === 'agent') {
    return;
  }

  let viewHtml = '';
  if (state.activeReportView === 'annotations') {
    viewHtml = renderAnnotationsView(ev);
  } else {
    viewHtml = renderUnifiedDetailsView(ev);
  }

  els.reportBody.innerHTML = viewHtml;

  if (state.activeReportView === 'details') {
    els.reportBody.querySelectorAll('.detail-crit-arc').forEach((arc) => {
      animateRadialGauge(arc, Number(arc.dataset.band), 20);
    });

    els.reportBody.querySelectorAll('.detail-jump-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = document.getElementById(btn.dataset.jumpTarget);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    const upgradesList = ev.criteria?.lexical?.wordUpgrades || [];
    els.reportBody.querySelectorAll('.apply-upgrade-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const u = upgradesList[Number(btn.dataset.upgIdx)];
        if (u && u.original && u.upgrade) {
          applyWordUpgradeFix(u.original, u.upgrade);
        }
      });
    });
  }

  const jumpTaskDetailBtn = els.reportBody.querySelector('.jump-task-detail-btn');
  if (jumpTaskDetailBtn) {
    jumpTaskDetailBtn.addEventListener('click', () => {
      state.activeReportView = 'details';
      renderReport(false);
      const target = document.getElementById('crit-section-task');
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  const jumpDetailsTabBtn = els.reportBody.querySelector('.jump-details-tab-btn');
  if (jumpDetailsTabBtn) {
    jumpDetailsTabBtn.addEventListener('click', () => {
      state.activeReportView = 'details';
      renderReport(false);
    });
  }

  els.reportBody.querySelectorAll('[data-crit-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.criterionFilter = btn.dataset.critFilter;
      renderReport(false);
    });
  });

  els.reportBody.querySelectorAll('.ann-card').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      const annId = card.dataset.cardAnn;
      const span = els.annotatedEssay.querySelector(`[data-ann-id="${annId}"]`);
      if (span) {
        span.scrollIntoView({ behavior: 'smooth', block: 'center' });
        openPopoverForAnnotation(annId, span);
      }
    });
  });

  els.reportBody.querySelectorAll('.apply-from-card-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      applyAnnotationFix(btn.dataset.annId);
    });
  });
}

function buildClientEvalCacheKey({ taskType, task1PromptId, prompt, essayText }) {
  const normPrompt = String(prompt || '').replace(/\r\n/g, '\n').trim();
  const normEssay = String(essayText || '').replace(/\r\n/g, '\n').trim();
  return `${taskType === 'task1' ? 'task1' : 'task2'}::${String(task1PromptId || '').trim()}::${normPrompt}::${normEssay}`;
}

function readCachedEvaluation(cacheKey) {
  try {
    const raw = localStorage.getItem(EVAL_CACHE_STORAGE_KEY);
    if (!raw) return null;
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return null;
    const hit = list.find((item) => item && item.key === cacheKey && item.data?.meta?.engine === 'examiner-api');
    return hit ? hit.data : null;
  } catch {
    return null;
  }
}

function writeCachedEvaluation(cacheKey, evaluation) {
  if (!evaluation || evaluation.meta?.engine !== 'examiner-api') return;
  try {
    const raw = localStorage.getItem(EVAL_CACHE_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const filtered = Array.isArray(list) ? list.filter((item) => item && item.key !== cacheKey) : [];
    filtered.unshift({ key: cacheKey, savedAt: Date.now(), data: evaluation });
    localStorage.setItem(EVAL_CACHE_STORAGE_KEY, JSON.stringify(filtered.slice(0, 15)));
  } catch {
    // Ignore storage quota issues
  }
}

function getLatestEvaluationSummary() {
  if (state.dirty || !state.evaluation || !state.evaluation.scores) return null;
  const ev = state.evaluation;
  return {
    scores: ev.scores,
    wordCount: ev.meta?.wordCount || countWords(els.essayInput.value),
    effectiveWordCount: ev.meta?.effectiveWordCount || countWords(els.essayInput.value),
    overviewNarrative: ev.executiveSummary?.overviewNarrative || '',
    strengths: ev.executiveSummary?.strengths || [],
    weaknesses: ev.executiveSummary?.weaknesses || [],
    improvements: ev.executiveSummary?.improvements || [],
    topErrors: (ev.annotations || []).slice(0, 10).map((a) => ({
      criterion: a.criterion,
      severity: a.severity,
      categoryLabel: a.categoryLabel,
      spanText: a.spanText,
      reason: a.reason,
      suggestion: a.suggestion
    })),
    evaluatedAt: ev.meta?.evaluatedAt || ''
  };
}

async function runEvaluate(saveHistory = true, options = {}) {
  const { historyIdToBackfill = null, preserveEditMode = false } = options;
  const liveText = els.essayInput.value;
  state.currentEssay = liveText;

  if (!liveText.trim()) {
    setViewMode(true);
    els.wordStatusDot.className = 'status-dot dot-err';
    els.wordStatusText.textContent = 'Nhập bài viết tiếng Anh trước khi chấm';
    els.essayInput.focus();
    return;
  }

  els.loadingToast.classList.remove('hidden');
  try {
    const task1PromptId = state.taskType === 'task1' ? state.currentPromptId : '';
    const cacheKey = buildClientEvalCacheKey({
      taskType: state.taskType,
      task1PromptId,
      prompt: state.currentPrompt,
      essayText: liveText
    });

    // Return exact identical evaluation when grading the exact same essay & prompt again
    let data = readCachedEvaluation(cacheKey);
    if (!data) {
      try {
        const res = await fetch('/api/evaluate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: state.currentPrompt,
            essayText: liveText,
            taskType: state.taskType,
            task1PromptId,
            task1SubType: state.currentTask1SubType,
            saveHistory
          })
        });
        const json = await res.json();
        if (res.ok && Number(json?.schemaVersion || 0) >= 4) {
          data = json;
          writeCachedEvaluation(cacheKey, data);
        }
      } catch {
        data = null;
      }
    }

    // Seamlessly evaluate via the shared single-source v4 engine if server returned a legacy payload or is unreachable
    if (!data && window.IeltsEvaluator && typeof window.IeltsEvaluator.evaluateEssay === 'function') {
      data = window.IeltsEvaluator.evaluateEssay({
        prompt: state.currentPrompt,
        essayText: liveText,
        taskType: state.taskType,
        task1PromptId,
        task1SubType: state.currentTask1SubType
      });
    }
    if (!data) throw new Error('Không thể chấm bài.');

    const normalized = normalizeEvaluationPayload(data);
    state.evaluation = normalized;
    state.evaluatedEssaySnapshot = liveText;
    state.criterionFilter = 'all';
    if (saveHistory) {
      saveHistoryItemLocal({
        id: `eval_${Date.now()}`,
        createdAt: normalized.meta?.evaluatedAt || new Date().toISOString(),
        taskType: state.taskType,
        task1PromptId,
        task1SubType: state.currentTask1SubType,
        prompt: normalized.meta?.prompt || state.currentPrompt,
        essayText: liveText,
        wordCount: normalized.meta?.wordCount || countWords(liveText),
        scores: normalized.scores,
        evaluation: normalized
      });
    } else if (historyIdToBackfill) {
      backfillHistoryEvaluationLocal(historyIdToBackfill, normalized);
    }
    // If essay has 0 inline errors, open unified "Chi tiết" immediately so full 4-criteria analysis is visible right away
    state.activeReportView = normalized.annotations.length > 0 ? 'annotations' : 'details';
    closePopover();
    markDirty(false);
    setViewMode(Boolean(preserveEditMode));
    renderAnnotatedEssay();
    renderReport(true);
    updateWordStatus();
    if (agentController) agentController.notifyEvaluationUpdated(normalized);
  } catch (err) {
    els.wordStatusDot.className = 'status-dot dot-err';
    els.wordStatusText.textContent = err.message;
  } finally {
    els.loadingToast.classList.add('hidden');
  }
}

function readLocalHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalHistory(items) {
  const trimmed = (items || []).slice(0, 25);
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(trimmed));
    return;
  } catch {
    // Quota fallback 1: keep full evaluation snapshot only on the 8 most recent entries
  }
  try {
    const compact = trimmed.map((item, idx) =>
      idx < 8 ? item : { ...item, evaluation: undefined }
    );
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(compact));
    return;
  } catch {
    // Quota fallback 2: keep lightweight metadata + full essayText for up to 15 entries
  }
  try {
    const minimal = trimmed.slice(0, 15).map((item) => ({ ...item, evaluation: undefined }));
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(minimal));
  } catch {
    // Ignore if storage is completely unavailable
  }
}

function saveHistoryItemLocal(entry) {
  const list = readLocalHistory();
  const normEssay = String(entry.essayText || '').trim();
  const normPrompt = String(entry.prompt || '').trim();
  const deduped = list.filter(
    (item) =>
      !(
        item &&
        item.taskType === entry.taskType &&
        String(item.prompt || '').trim() === normPrompt &&
        String(item.essayText || '').trim() === normEssay
      )
  );
  deduped.unshift(entry);
  writeLocalHistory(deduped.slice(0, 25));
}

function backfillHistoryEvaluationLocal(id, evaluation) {
  if (!id || !evaluation) return;
  const list = readLocalHistory();
  let changed = false;
  const updated = list.map((item) => {
    if (String(item.id) === String(id)) {
      changed = true;
      return { ...item, scores: evaluation.scores || item.scores, evaluation };
    }
    return item;
  });
  if (changed) writeLocalHistory(updated);
}

function deleteHistoryItemLocal(id) {
  const list = readLocalHistory().filter((item) => String(item.id) !== String(id));
  writeLocalHistory(list);
}

function formatHistoryDateTime(iso) {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const datePart = d.toLocaleDateString('vi-VN');
    const timePart = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    return `${timePart} · ${datePart}`;
  } catch {
    return '';
  }
}

function getHistoryEssayText(item) {
  return String(item?.essayText ?? item?.essay ?? item?.text ?? '');
}

function restoreHistoryItem(item) {
  if (!item) return;
  const essayText = getHistoryEssayText(item);
  state.taskType = item.taskType === 'task1' ? 'task1' : 'task2';
  state.currentPrompt = String(item.prompt || '').trim();
  state.currentTask1SubType = item.task1SubType || '';

  const matchPrompt =
    state.taskType === 'task1'
      ? state.task1Prompts.find((p) => p.id === item.task1PromptId || p.prompt === state.currentPrompt)
      : state.task2Prompts.find((p) => p.prompt === state.currentPrompt);
  state.currentPromptId = matchPrompt ? matchPrompt.id : '';

  state.currentEssay = essayText;
  state.isSampleText = false;
  state.visualCollapsed = false;

  els.promptDisplay.textContent = state.currentPrompt;
  els.promptInput.value = state.currentPrompt;
  els.promptDisplay.classList.remove('hidden');
  els.promptInput.classList.add('hidden');
  els.editPromptToggle.textContent = 'Sửa đề';
  els.essayInput.value = state.currentEssay;

  syncTaskUI();
  closePopover();
  closeAllOverlays();

  if (!essayText.trim()) {
    state.evaluation = null;
    state.evaluatedEssaySnapshot = '';
    markDirty(false);
    setViewMode(true);
    renderEmptyReport();
    updateWordStatus();
    els.wordStatusDot.className = 'status-dot dot-warn';
    els.wordStatusText.textContent = 'Bản lưu lịch sử này không có nội dung bài viết.';
    return;
  }

  // Instant 0ms restore if full evaluation snapshot is saved on the history item or in client cache
  const cacheKey = buildClientEvalCacheKey({
    taskType: state.taskType,
    task1PromptId: state.taskType === 'task1' ? state.currentPromptId : '',
    prompt: state.currentPrompt,
    essayText
  });
  const savedEval =
    (item.evaluation && Number(item.evaluation.schemaVersion || 0) >= 4 ? item.evaluation : null) ||
    readCachedEvaluation(cacheKey);

  if (savedEval) {
    const normalized = normalizeEvaluationPayload(savedEval);
    state.evaluation = normalized;
    state.evaluatedEssaySnapshot = essayText;
    state.criterionFilter = 'all';
    state.activeReportView = normalized.annotations.length > 0 ? 'annotations' : 'details';
    markDirty(false);
    setViewMode(true);
    renderAnnotatedEssay();
    renderReport(true);
    updateWordStatus();
    if (agentController) agentController.notifyEvaluationUpdated(normalized);
    return;
  }

  // Legacy history entry without saved snapshot: show restored essay immediately in editor while re-evaluating
  state.evaluation = null;
  state.evaluatedEssaySnapshot = '';
  setViewMode(true);
  renderEmptyReport();
  updateWordStatus();
  runEvaluate(false, { historyIdToBackfill: item.id, preserveEditMode: true });
}

async function openHistoryDrawer() {
  openOverlayPanel(els.historyDrawer);

  let list = readLocalHistory();
  // Graceful fallback for existing local server history when browser storage is still empty
  if (!list.length && (location.hostname === '127.0.0.1' || location.hostname === 'localhost')) {
    try {
      const res = await fetch('/api/history');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.evaluations) && data.evaluations.length) {
          list = data.evaluations;
          writeLocalHistory(list);
        }
      }
    } catch {
      // Ignore if running in static/serverless mode without /api/history
    }
  }

  if (!list.length) {
    els.historyList.innerHTML = '<p class="crit-summary">Chưa có bài chấm nào được lưu trên trình duyệt này.</p>';
    return;
  }

  els.historyList.innerHTML = list
    .map((item) => {
      const text = getHistoryEssayText(item).trim();
      const wc = Number(item.wordCount) || countWords(text);
      const excerpt = text
        ? text.replace(/\s+/g, ' ').slice(0, 140) + (text.replace(/\s+/g, ' ').length > 140 ? '...' : '')
        : '(Không có nội dung bài viết)';
      return `
      <div class="history-item">
        <div class="history-top">
          <span class="history-band">${item.taskType === 'task1' ? 'Task 1' : 'Task 2'} · Band ${Number(item.scores?.overall || 0).toFixed(1)} · ${wc} từ</span>
          <span class="history-date">${escapeHtml(formatHistoryDateTime(item.createdAt))}</span>
        </div>
        <p class="history-prompt">${escapeHtml(item.prompt || 'Chưa nhập đề bài')}</p>
        <p class="history-excerpt">${escapeHtml(excerpt)}</p>
        <div class="history-actions">
          <button class="btn btn-secondary btn-sm load-hist-btn" data-id="${escapeHtml(item.id)}" type="button">Mở lại</button>
          <button class="btn-text del-hist-btn" data-id="${escapeHtml(item.id)}" type="button">Xóa</button>
        </div>
      </div>
    `;
    })
    .join('');

  els.historyList.querySelectorAll('.load-hist-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = list.find((x) => String(x.id) === String(btn.dataset.id));
      restoreHistoryItem(item);
    });
  });

  els.historyList.querySelectorAll('.del-hist-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      deleteHistoryItemLocal(btn.dataset.id);
      if (location.hostname === '127.0.0.1' || location.hostname === 'localhost') {
        try {
          await fetch(`/api/history/${btn.dataset.id}`, { method: 'DELETE' });
        } catch {
          // Ignore when serverless
        }
      }
      openHistoryDrawer();
    });
  });
}

function switchTask(nextTask) {
  if (state.taskType === nextTask) return;
  state.taskType = nextTask;
  state.visualCollapsed = false;

  const firstPrompt = nextTask === 'task1' ? state.task1Prompts[0] : state.task2Prompts[0];
  if (firstPrompt) {
    state.currentPromptId = firstPrompt.id;
    state.currentPrompt = firstPrompt.prompt;
    state.currentTask1SubType = firstPrompt.subType || '';
  }

  els.promptDisplay.textContent = state.currentPrompt;
  els.promptInput.value = state.currentPrompt;
  els.promptDisplay.classList.remove('hidden');
  els.promptInput.classList.add('hidden');
  els.editPromptToggle.textContent = 'Sửa đề';
  syncTaskUI();

  if (state.isSampleText || !state.currentEssay.trim()) {
    clearEssay();
  } else {
    markDirty(true);
  }
}

function bindEvents() {
  // Task switching & header actions
  els.switchTask1Btn.addEventListener('click', () => switchTask('task1'));
  els.switchTask2Btn.addEventListener('click', () => switchTask('task2'));
  els.themeBtn.addEventListener('click', () => openOverlayPanel(els.themeDrawer));
  els.historyBtn.addEventListener('click', openHistoryDrawer);
  els.exportBtn.addEventListener('click', openExportModal);

  // Overlays close
  els.overlayBackdrop.addEventListener('click', closeAllOverlays);
  els.closeThemeBtn.addEventListener('click', closeAllOverlays);
  els.closeHistoryBtn.addEventListener('click', closeAllOverlays);
  els.closeExportBtn.addEventListener('click', closeAllOverlays);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAllOverlays();
      closePopover();
    }
  });

  // Theme Customizer events
  els.themeModeGroup.querySelectorAll('[data-theme-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.theme.mode = btn.dataset.themeMode;
      saveThemeConfig();
      applyThemeToDocument();
    });
  });

  document.querySelectorAll('.accent-swatch').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.theme.accent = btn.dataset.accent;
      saveThemeConfig();
      applyThemeToDocument();
    });
  });

  els.customAccentInput.addEventListener('input', () => {
    state.theme.accent = els.customAccentInput.value;
    saveThemeConfig();
    applyThemeToDocument();
  });

  els.radiusGroup.querySelectorAll('[data-radius]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.theme.radius = Number(btn.dataset.radius);
      saveThemeConfig();
      applyThemeToDocument();
    });
  });

  els.densityGroup.querySelectorAll('[data-density]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.theme.density = btn.dataset.density;
      saveThemeConfig();
      applyThemeToDocument();
    });
  });

  els.wallpaperFileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) handleWallpaperUpload(file);
  });

  els.removeWallpaperBtn.addEventListener('click', clearWallpaper);

  if (els.wallpaperFitGroup) {
    els.wallpaperFitGroup.querySelectorAll('[data-wp-fit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.theme.wallpaperFit = normalizeWallpaperFit(btn.dataset.wpFit);
        saveThemeConfig();
        applyThemeToDocument();
      });
    });
  }

  if (els.wpPosXSlider) {
    els.wpPosXSlider.addEventListener('input', () => {
      state.theme.wallpaperPosX = clampNum(els.wpPosXSlider.value, 0, 100, 50);
      saveThemeConfig();
      applyThemeToDocument();
    });
  }

  if (els.wpPosYSlider) {
    els.wpPosYSlider.addEventListener('input', () => {
      state.theme.wallpaperPosY = clampNum(els.wpPosYSlider.value, 0, 100, 50);
      saveThemeConfig();
      applyThemeToDocument();
    });
  }

  els.scrimSlider.addEventListener('input', () => {
    state.theme.scrimOpacity = clampNum(els.scrimSlider.value, 0, 90, DEFAULT_THEME.scrimOpacity);
    saveThemeConfig();
    applyThemeToDocument();
  });

  if (els.wallpaperImg) {
    const syncLoadedImg = () => {
      state.wallpaperNaturalWidth = els.wallpaperImg.naturalWidth || 0;
      state.wallpaperNaturalHeight = els.wallpaperImg.naturalHeight || 0;
      updateWallpaperAutoFit();
    };
    els.wallpaperImg.addEventListener('load', syncLoadedImg);
    if (els.wallpaperImg.complete && els.wallpaperImg.naturalWidth > 0) {
      syncLoadedImg();
    }
  }

  window.addEventListener('resize', () => {
    if (state.wallpaperObjectUrl) updateWallpaperAutoFit();
  });

  if (typeof ResizeObserver === 'function' && els.wallpaperStage) {
    const wpResizeObserver = new ResizeObserver(() => {
      if (state.wallpaperObjectUrl) updateWallpaperAutoFit();
    });
    wpResizeObserver.observe(els.wallpaperStage);
  }

  els.blurSlider.addEventListener('input', () => {
    state.theme.blurPx = clampNum(els.blurSlider.value, 0, 24, DEFAULT_THEME.blurPx);
    saveThemeConfig();
    applyThemeToDocument();
  });

  els.cleanPaperToggle.addEventListener('change', () => {
    state.theme.cleanPaper = els.cleanPaperToggle.checked;
    saveThemeConfig();
    applyThemeToDocument();
  });

  els.resetThemeBtn.addEventListener('click', resetAllTheme);

  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (state.theme.mode === 'auto') applyThemeToDocument();
    });
  }

  // Export Modal events
  els.exportCopyBtn.addEventListener('click', copyExportText);
  els.exportTxtBtn.addEventListener('click', downloadTxtExport);
  els.exportMdBtn.addEventListener('click', downloadMdExport);
  els.exportDocxBtn.addEventListener('click', downloadDocxExport);
  els.exportPrintBtn.addEventListener('click', printExportDocument);

  // Prompt & Essay workspace events
  els.promptSelect.addEventListener('change', () => {
    const selectedId = els.promptSelect.value;
    selectPromptById(selectedId);
    if (state.isSampleText) {
      clearEssay();
    } else if (state.currentEssay.trim()) {
      markDirty(true);
    }
  });

  els.toggleVisualBtn.addEventListener('click', () => {
    state.visualCollapsed = !state.visualCollapsed;
    renderTask1Visual();
  });

  els.editPromptToggle.addEventListener('click', () => {
    const editing = els.promptInput.classList.contains('hidden');
    els.promptInput.classList.toggle('hidden', !editing);
    els.promptDisplay.classList.toggle('hidden', editing);
    els.editPromptToggle.textContent = editing ? 'Xong' : 'Sửa đề';
    if (editing) {
      els.promptInput.value = state.currentPrompt;
      els.promptInput.focus();
    } else {
      state.currentPrompt = els.promptInput.value.trim() || 'Chưa nhập đề bài';
      els.promptDisplay.textContent = state.currentPrompt;
    }
  });

  els.promptInput.addEventListener('input', () => {
    state.currentPrompt = els.promptInput.value;
    els.promptDisplay.textContent = state.currentPrompt || 'Chưa nhập đề bài';
    markDirty(true);
  });

  els.loadSampleBtn.addEventListener('click', cycleSampleForCurrentTask);
  els.clearEssayBtn.addEventListener('click', clearEssay);

  els.essayInput.addEventListener('input', () => {
    state.currentEssay = els.essayInput.value;
    state.isSampleText = false;
    updateWordStatus();
    markDirty(true);
  });

  els.viewEditBtn.addEventListener('click', () => setViewMode(true));
  els.viewAnnotatedBtn.addEventListener('click', () => setViewMode(false));

  els.hideHighlightsToggle.addEventListener('change', () => {
    state.hideHighlights = els.hideHighlightsToggle.checked;
    renderAnnotatedEssay();
  });

  document.querySelectorAll('.filter-toggle').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sev = btn.dataset.severity;
      state.severities[sev] = !state.severities[sev];
      btn.classList.toggle('active', state.severities[sev]);
      renderAnnotatedEssay();
    });
  });

  document.querySelectorAll('.report-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeReportView = btn.dataset.view;
      syncReportTabVisibility();
      if (state.activeReportView === 'agent') {
        agentController?.focusComposer();
      } else {
        renderReport(false);
      }
    });
  });

  document.querySelectorAll('.crit-mini').forEach((btn) => {
    btn.addEventListener('click', () => {
      const crit = btn.dataset.jumpCrit;
      state.activeReportView = 'details';
      renderReport(false);
      requestAnimationFrame(() => {
        const target = document.getElementById(`crit-section-${crit}`);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  });

  els.gradeNowBtn.addEventListener('click', () => runEvaluate(true));

  // Inline Popover events
  els.closePopoverBtn.addEventListener('click', closePopover);
  document.addEventListener('click', (e) => {
    if (
      !els.inlinePopover.classList.contains('hidden') &&
      !els.inlinePopover.contains(e.target) &&
      !e.target.closest('.hl-span')
    ) {
      closePopover();
    }
  });

  els.popApplyBtn.addEventListener('click', () => {
    if (state.activeAnnotationId) applyAnnotationFix(state.activeAnnotationId);
  });

  els.popJumpCardBtn.addEventListener('click', () => {
    const ann = (state.evaluation?.annotations || []).find((a) => a.id === state.activeAnnotationId);
    if (!ann) return;
    state.activeReportView = 'annotations';
    state.criterionFilter = ann.criterion;
    renderReport(false);
    const card = els.reportBody.querySelector(`[data-card-ann="${ann.id}"]`);
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
}

function applyAgentProposalToEditor(proposal) {
  if (!proposal || !proposal.newText) return false;
  const current = els.essayInput.value;
  let updated = current;

  if (proposal.mode === 'replace_snippet' && proposal.targetText && current.includes(proposal.targetText)) {
    updated = current.replace(proposal.targetText, proposal.newText);
  } else if (proposal.mode === 'append_paragraph') {
    updated = current.trim() ? `${current.trim()}\n\n${proposal.newText}` : proposal.newText;
  } else if (proposal.mode === 'replace_essay' || !current.trim()) {
    updated = proposal.newText;
  } else {
    updated = `${current.trim()}\n\n${proposal.newText}`;
  }

  state.currentEssay = updated;
  state.isSampleText = false;
  els.essayInput.value = updated;
  setViewMode(true);
  updateWordStatus();
  markDirty(true);
  return true;
}

function handleAgentEvaluationSync(rawEval) {
  if (!rawEval) return;
  const normalized = normalizeEvaluationPayload(rawEval);
  if (!normalized) return;
  const liveText = els.essayInput.value;
  state.evaluation = normalized;
  state.evaluatedEssaySnapshot = liveText;
  const task1PromptId = state.taskType === 'task1' ? state.currentPromptId : '';
  const cacheKey = buildClientEvalCacheKey({
    taskType: state.taskType,
    task1PromptId,
    prompt: state.currentPrompt,
    essayText: liveText
  });
  writeCachedEvaluation(cacheKey, normalized);
  if (liveText.trim()) {
    saveHistoryItemLocal({
      id: `eval_${Date.now()}`,
      createdAt: normalized.meta?.evaluatedAt || new Date().toISOString(),
      taskType: state.taskType,
      task1PromptId,
      task1SubType: state.currentTask1SubType,
      prompt: normalized.meta?.prompt || state.currentPrompt,
      essayText: liveText,
      wordCount: normalized.meta?.wordCount || countWords(liveText),
      scores: normalized.scores,
      evaluation: normalized
    });
  }
  markDirty(false);
  renderAnnotatedEssay();
  renderReport(true);
  updateWordStatus();
  if (agentController) agentController.notifyEvaluationUpdated(normalized);
}

async function init() {
  // Initialize radial gauges cleanly at 0% before first evaluation renders
  animateRadialGauge(els.overallGaugeArc, null, 38);
  animateRadialGauge(els.gaugeArcTask, null, 17);
  animateRadialGauge(els.gaugeArcCohesion, null, 17);
  animateRadialGauge(els.gaugeArcLexical, null, 17);
  animateRadialGauge(els.gaugeArcGrammar, null, 17);

  loadThemeConfig();
  const savedWallpaper = await loadWallpaperBlob();
  if (savedWallpaper) setActiveWallpaperUrl(savedWallpaper);
  applyThemeToDocument();

  bindEvents();

  if (window.IeltsAgentUI && typeof window.IeltsAgentUI.createAgentController === 'function') {
    agentController = window.IeltsAgentUI.createAgentController({
      getContext: () => ({
        taskType: state.taskType,
        promptId: state.currentPromptId,
        task1SubType: state.currentTask1SubType,
        prompt: state.currentPrompt,
        essayText: els.essayInput.value,
        wordCount: countWords(els.essayInput.value),
        latestScores: !state.dirty && state.evaluation ? state.evaluation.scores : null,
        latestEvaluation: getLatestEvaluationSummary()
      }),
      applyEditorProposal: applyAgentProposalToEditor,
      onAgentEvaluation: handleAgentEvaluationSync
    });
  }

  const pb = window.IeltsPromptBank;
  const evMod = window.IeltsEvaluator;
  try {
    let data = {};
    try {
      const res = await fetch('/api/prompts');
      if (res.ok) data = await res.json();
    } catch {
      data = {};
    }

    state.task1Types = Array.isArray(data.task1Types) && data.task1Types.length === 7 ? data.task1Types : (pb?.TASK1_TYPES || []);
    state.task1Prompts =
      Array.isArray(data.task1Prompts) && data.task1Prompts.length >= 7 && data.task1Prompts[0]?.groundTruth
        ? data.task1Prompts
        : (pb?.TASK1_PROMPTS || []);
    state.task2Prompts = Array.isArray(data.task2Prompts) && data.task2Prompts.length >= 5 ? data.task2Prompts : (pb?.TASK2_PROMPTS || []);
    state.samples = Array.isArray(data.samples) && data.samples.length >= 5 ? data.samples : (evMod?.SAMPLE_ESSAYS || []);

    // Start cleanly on prompt selection + blank editor so user chooses topic and writes directly
    state.taskType = 'task2';
    const firstTask2 = state.task2Prompts[0];
    if (firstTask2) {
      state.currentPromptId = firstTask2.id;
      state.currentPrompt = firstTask2.prompt;
      els.promptDisplay.textContent = state.currentPrompt;
      els.promptInput.value = state.currentPrompt;
    }
    syncTaskUI();
    clearEssay();

    // Support direct deep links from Website Playbook (e.g. /?tab=agent&agent=builtin-coach-c)
    try {
      const qs = new URLSearchParams(window.location.search);
      const reqTab = qs.get('tab');
      const reqAgent = qs.get('agent');
      if (reqTab === 'agent') {
        state.activeReportView = 'agent';
        syncReportTabVisibility();
        if (reqAgent && agentController && typeof agentController.selectAgentById === 'function') {
          agentController.selectAgentById(reqAgent);
        }
        agentController?.focusComposer();
      }
    } catch {
      // Ignore invalid query string
    }
  } catch (err) {
    console.error(err);
    renderEmptyReport();
  }
}

init();
