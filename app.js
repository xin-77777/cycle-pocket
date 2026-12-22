/**
 * 月曆小管家 (Cycle Pocket) — Local-First PWA Core Application
 * Storage Key: cycle_pocket_data_v1
 */
(() => {
  'use strict';

  const STORAGE_KEY = 'cycle_pocket_data_v1';
  const RING_CIRCUMFERENCE = 2 * Math.PI * 94; // r = 94 => 590.62

  const FLOW_OPTIONS = [
    { level: 0, short: '無', label: '無（0 滴）' },
    { level: 1, short: '1 滴', label: '極少（1 滴）' },
    { level: 2, short: '2 滴', label: '少（2 滴）' },
    { level: 3, short: '3 滴', label: '適中（3 滴）' },
    { level: 4, short: '4 滴', label: '偏多（4 滴）' },
    { level: 5, short: '5 滴', label: '大量（5 滴）' }
  ];

  const MOOD_OPTIONS = [
    { id: 'happy', emoji: '😊', label: '開心' },
    { id: 'calm', emoji: '🌿', label: '平靜' },
    { id: 'irritable', emoji: '😤', label: '煩躁' },
    { id: 'sad', emoji: '🌧️', label: '低落' },
    { id: 'tired', emoji: '😴', label: '疲憊' }
  ];

  const SYMPTOM_OPTIONS = [
    { id: 'cramps', label: '經痛' },
    { id: 'backache', label: '腰痠' },
    { id: 'headache', label: '頭痛' },
    { id: 'tender_breasts', label: '胸脹' },
    { id: 'acne', label: '長痘' },
    { id: 'cravings', label: '食慾大增' }
  ];

  const WEEKDAYS_ZH = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];

  /* ========================================================================
     Date Utilities (Local Calendar Safe — Noon Anchor to Avoid DST Shifts)
     ======================================================================== */

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function toDateKey(date) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }

  function parseDateKey(key) {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d, 12, 0, 0, 0);
  }

  function getTodayKey() {
    return toDateKey(new Date());
  }

  function addDays(dateKey, days) {
    const d = parseDateKey(dateKey);
    d.setDate(d.getDate() + days);
    return toDateKey(d);
  }

  function diffDays(startKey, endKey) {
    const a = parseDateKey(startKey);
    const b = parseDateKey(endKey);
    return Math.round((b.getTime() - a.getTime()) / 86400000);
  }

  function formatDateZh(dateKey, includeYear = false) {
    const d = parseDateKey(dateKey);
    const weekday = WEEKDAYS_ZH[d.getDay()];
    if (includeYear) {
      return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日 (${weekday})`;
    }
    return `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${weekday}`;
  }

  function formatShortMD(dateKey) {
    const d = parseDateKey(dateKey);
    return `${d.getMonth() + 1}/${d.getDate()}`;
  }

  function formatSlashDate(dateKey) {
    const [y, m, d] = dateKey.split('-');
    return `${y}/${m}/${d}`;
  }

  /* ========================================================================
     State & Persistence (cycle_pocket_data_v1)
     ======================================================================== */

  function createDefaultState() {
    return {
      version: 1,
      settings: {
        theme: 'light',
        defaultCycleLength: 28,
        defaultPeriodLength: 5,
        discreetReminderTitle: '記得帶傘'
      },
      logs: {},
      updatedAt: new Date().toISOString()
    };
  }

  function sanitizeLog(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const flow = Number.isInteger(raw.flow) ? Math.max(0, Math.min(5, raw.flow)) : 0;
    const isPeriod = Boolean(raw.isPeriod) || flow > 0;
    const validMoods = new Set(MOOD_OPTIONS.map((m) => m.id));
    const validSymptoms = new Set(SYMPTOM_OPTIONS.map((s) => s.id));
    const mood = typeof raw.mood === 'string' && validMoods.has(raw.mood) ? raw.mood : '';
    const symptoms = Array.isArray(raw.symptoms)
      ? [...new Set(raw.symptoms.filter((s) => validSymptoms.has(s)))]
      : [];

    let bbt = null;
    if (raw.bbt !== null && raw.bbt !== undefined && raw.bbt !== '') {
      const num = Number(raw.bbt);
      if (Number.isFinite(num) && num >= 35.0 && num <= 40.0) {
        bbt = Math.round(num * 100) / 100;
      }
    }

    const note = typeof raw.note === 'string' ? raw.note.trim().slice(0, 500) : '';

    if (!isPeriod && flow === 0 && !mood && symptoms.length === 0 && bbt === null && !note) {
      return null;
    }

    return { isPeriod, flow, mood, symptoms, bbt, note };
  }

  function sanitizeState(raw) {
    const base = createDefaultState();
    if (!raw || typeof raw !== 'object') return base;

    const s = raw.settings || {};
    base.settings.theme = s.theme === 'dark' ? 'dark' : 'light';

    const cycleLen = Number(s.defaultCycleLength);
    if (Number.isFinite(cycleLen)) {
      base.settings.defaultCycleLength = Math.max(21, Math.min(45, Math.round(cycleLen)));
    }

    const periodLen = Number(s.defaultPeriodLength);
    if (Number.isFinite(periodLen)) {
      base.settings.defaultPeriodLength = Math.max(2, Math.min(10, Math.round(periodLen)));
    }

    if (typeof s.discreetReminderTitle === 'string' && s.discreetReminderTitle.trim()) {
      base.settings.discreetReminderTitle = s.discreetReminderTitle.trim().slice(0, 40);
    }

    if (raw.logs && typeof raw.logs === 'object') {
      Object.entries(raw.logs).forEach(([key, val]) => {
        if (/^\d{4}-\d{2}-\d{2}$/.test(key)) {
          const clean = sanitizeLog(val);
          if (clean) base.logs[key] = clean;
        }
      });
    }

    base.updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString();
    return base;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      return sanitizeState(JSON.parse(raw));
    } catch (err) {
      console.warn('無法解析本機紀錄，已還原預設狀態：', err);
      return createDefaultState();
    }
  }

  function saveState() {
    state.updatedAt = new Date().toISOString();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      showToast('儲存失敗：瀏覽器儲存空間不足');
      console.error(err);
    }
  }

  function getLog(dateKey) {
    return (
      state.logs[dateKey] || {
        isPeriod: false,
        flow: 0,
        mood: '',
        symptoms: [],
        bbt: null,
        note: ''
      }
    );
  }

  function setLog(dateKey, draft) {
    const clean = sanitizeLog(draft);
    if (clean) {
      state.logs[dateKey] = clean;
    } else {
      delete state.logs[dateKey];
    }
    saveState();
  }

  function linkPeriodDays(startKey, numDays, firstDayDraft = null) {
    const days = Math.max(1, Math.min(14, Math.round(numDays || state.settings.defaultPeriodLength || 5)));
    for (let i = 0; i < days; i++) {
      const key = addDays(startKey, i);
      const existing = getLog(key);
      const draft =
        i === 0 && firstDayDraft
          ? { ...firstDayDraft, isPeriod: true, flow: firstDayDraft.flow || 2 }
          : { ...existing, isPeriod: true, flow: existing.flow || 2 };
      const clean = sanitizeLog(draft);
      if (clean) {
        state.logs[key] = clean;
      }
    }
    saveState();
    return addDays(startKey, days - 1);
  }

  function clearPeriodEpisode(startDate, endDate) {
    const totalDays = Math.max(0, diffDays(startDate, endDate));
    for (let i = 0; i <= totalDays; i++) {
      const key = addDays(startDate, i);
      const existing = state.logs[key];
      if (!existing) continue;
      const clean = sanitizeLog({ ...existing, isPeriod: false, flow: 0 });
      if (clean) {
        state.logs[key] = clean;
      } else {
        delete state.logs[key];
      }
    }
    saveState();
  }

  function findEpisodeForDate(dateKey, episodes) {
    return episodes.find((ep) => ep.startDate <= dateKey && dateKey <= ep.endDate) || null;
  }

  /* ========================================================================
     Prediction & Cycle Analytics Engine
     ======================================================================== */

  function computeCycleModel() {
    const todayKey = getTodayKey();
    const { defaultCycleLength, defaultPeriodLength } = state.settings;

    const loggedPeriodDates = Object.entries(state.logs)
      .filter(([, log]) => log && (log.isPeriod || log.flow > 0))
      .map(([dateKey]) => dateKey)
      .sort();

    const loggedPeriodSet = new Set(loggedPeriodDates);

    // Group contiguous period days (allowing <= 2-day gap within the same episode)
    const episodes = [];
    for (const dateKey of loggedPeriodDates) {
      const last = episodes[episodes.length - 1];
      if (!last || diffDays(last.endDate, dateKey) > 2) {
        episodes.push({ startDate: dateKey, endDate: dateKey, length: 1 });
      } else {
        last.endDate = dateKey;
        last.length = diffDays(last.startDate, dateKey) + 1;
      }
    }

    // Completed cycle intervals between consecutive period starts
    const completedCycles = [];
    for (let i = 0; i < episodes.length - 1; i++) {
      const len = diffDays(episodes[i].startDate, episodes[i + 1].startDate);
      if (len >= 15 && len <= 65) {
        completedCycles.push({
          startDate: episodes[i].startDate,
          nextStartDate: episodes[i + 1].startDate,
          length: len,
          label: formatShortMD(episodes[i].startDate)
        });
      }
    }

    // Rule: >= 2 episodes => historical average (up to recent 6); otherwise defaultCycleLength
    const recent6Cycles = completedCycles.slice(-6);
    let predictedCycleLength = defaultCycleLength;
    let avgCycleLength = null;
    let usedHistoricalAverage = false;

    if (episodes.length >= 2 && recent6Cycles.length >= 1) {
      const sum = recent6Cycles.reduce((acc, c) => acc + c.length, 0);
      avgCycleLength = Math.round((sum / recent6Cycles.length) * 10) / 10;
      predictedCycleLength = Math.round(sum / recent6Cycles.length);
      usedHistoricalAverage = true;
    }

    const avgPeriodLength =
      episodes.length > 0
        ? Math.round((episodes.reduce((acc, ep) => acc + ep.length, 0) / episodes.length) * 10) / 10
        : null;

    const predictedPeriodLength =
      episodes.length >= 2 && avgPeriodLength >= 2
        ? Math.round(avgPeriodLength)
        : defaultPeriodLength;

    // Choose anchor episode (latest episode starting on or before today; fallback to latest)
    const pastOrTodayEpisodes = episodes.filter((ep) => ep.startDate <= todayKey);
    const anchorEpisode =
      pastOrTodayEpisodes.length > 0
        ? pastOrTodayEpisodes[pastOrTodayEpisodes.length - 1]
        : episodes[episodes.length - 1] || null;

    const predictedPeriodSet = new Set();
    const ovulationSet = new Set();
    const fertileSet = new Set();
    const upcomingPeriodStarts = [];

    let dashboard = {
      hasData: false,
      daysUntilNext: null,
      nextPeriodStart: null,
      cycleDay: null,
      phase: '等待紀錄',
      phaseTone: 'neutral',
      fertility: '--',
      fertilityTone: 'neutral',
      progress: 0,
      predictedCycleLength,
      usedHistoricalAverage
    };

    if (anchorEpisode) {
      const nextPeriodStart = addDays(anchorEpisode.startDate, predictedCycleLength);
      const currentOvulation = addDays(nextPeriodStart, -14);

      // Project current cycle + next 6 cycles for calendar & .ics export
      for (let k = 0; k < 7; k++) {
        const start = addDays(nextPeriodStart, k * predictedCycleLength);
        const ovDate = addDays(start, -14);

        if (k < 6) {
          for (let d = 0; d < predictedPeriodLength; d++) {
            const pDay = addDays(start, d);
            if (!loggedPeriodSet.has(pDay)) {
              predictedPeriodSet.add(pDay);
            }
          }
        }

        ovulationSet.add(ovDate);
        for (let offset = -5; offset <= 1; offset++) {
          const fDay = addDays(ovDate, offset);
          if (!loggedPeriodSet.has(fDay)) {
            fertileSet.add(fDay);
          }
        }

        if (start >= todayKey && upcomingPeriodStarts.length < 3) {
          upcomingPeriodStarts.push(start);
        }
      }

      // Ensure we always have 3 future starts even if current cycle is significantly delayed
      if (upcomingPeriodStarts.length < 3) {
        let cursor = nextPeriodStart;
        while (cursor < todayKey) {
          cursor = addDays(cursor, predictedCycleLength);
        }
        while (upcomingPeriodStarts.length < 3) {
          if (!upcomingPeriodStarts.includes(cursor)) {
            upcomingPeriodStarts.push(cursor);
          }
          cursor = addDays(cursor, predictedCycleLength);
        }
      }

      const cycleDay = diffDays(anchorEpisode.startDate, todayKey) + 1;
      const daysUntilNext = diffDays(todayKey, nextPeriodStart);
      const ovOffset = diffDays(currentOvulation, todayKey); // 0 = ovulation day

      let phase = '濾泡期';
      let phaseTone = 'sand';
      let fertility = '低';
      let fertilityTone = 'neutral';

      if (loggedPeriodSet.has(todayKey)) {
        phase = '經期';
        phaseTone = 'rose';
        fertility = '低';
        fertilityTone = 'neutral';
      } else if (ovOffset >= -1 && ovOffset <= 1) {
        phase = '排卵期';
        phaseTone = 'sage';
        fertility = '高';
        fertilityTone = 'sage';
      } else if (ovOffset >= -5 && ovOffset <= -2) {
        phase = '排卵期';
        phaseTone = 'sage';
        fertility = '中';
        fertilityTone = 'sand';
      } else if (ovOffset < -5) {
        phase = '濾泡期';
        phaseTone = 'sand';
        fertility = '低';
        fertilityTone = 'neutral';
      } else {
        phase = '黃體期';
        phaseTone = 'sand';
        fertility = '低';
        fertilityTone = 'neutral';
      }

      const rawProgress = daysUntilNext <= 0 ? 1 : (cycleDay - 1) / predictedCycleLength;
      const progress = Math.max(0.05, Math.min(1, rawProgress));

      dashboard = {
        hasData: true,
        daysUntilNext,
        nextPeriodStart,
        cycleDay: Math.max(1, cycleDay),
        phase,
        phaseTone,
        fertility,
        fertilityTone,
        progress,
        predictedCycleLength,
        usedHistoricalAverage
      };
    }

    // BBT series sorted chronologically
    const bbtSeries = Object.entries(state.logs)
      .filter(([, log]) => log && typeof log.bbt === 'number')
      .map(([dateKey, log]) => ({ dateKey, label: formatShortMD(dateKey), value: log.bbt }))
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey));

    return {
      todayKey,
      episodes,
      completedCycles,
      recent6Cycles,
      avgCycleLength,
      avgPeriodLength,
      predictedCycleLength,
      predictedPeriodLength,
      loggedPeriodSet,
      predictedPeriodSet,
      ovulationSet,
      fertileSet,
      upcomingPeriodStarts,
      bbtSeries,
      totalLogs: Object.keys(state.logs).length,
      dashboard
    };
  }

  /* ========================================================================
     UI State & DOM Cache
     ======================================================================== */

  let state = loadState();
  let activeTab = 'dashboard';
  let calendarCursor = (() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  })();
  let selectedDateKey = getTodayKey();
  let sheetDateKey = null;
  let sheetDraft = null;
  let sheetLinkDays = 1;
  let sheetExistingEpisode = null;
  let editingEpisode = null;
  let episodeDraftLen = 5;
  let cycleChartInstance = null;
  let bbtChartInstance = null;
  let toastTimer = null;
  let confirmCallback = null;

  const $ = (id) => document.getElementById(id);

  /* ========================================================================
     Theme Management
     ======================================================================== */

  function applyTheme(theme) {
    const resolved = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', resolved);

    const metaTheme = $('meta-theme-color');
    if (metaTheme) {
      metaTheme.setAttribute('content', resolved === 'dark' ? '#12151E' : '#C97B84');
    }

    const sun = $('theme-icon-sun');
    const moon = $('theme-icon-moon');
    if (sun && moon) {
      sun.classList.toggle('hidden', resolved !== 'dark');
      moon.classList.toggle('hidden', resolved === 'dark');
    }

    const lightBtn = $('theme-btn-light');
    const darkBtn = $('theme-btn-dark');
    if (lightBtn && darkBtn) {
      lightBtn.classList.toggle('active', resolved === 'light');
      darkBtn.classList.toggle('active', resolved === 'dark');
    }
  }

  function setTheme(theme) {
    state.settings.theme = theme === 'dark' ? 'dark' : 'light';
    saveState();
    applyTheme(state.settings.theme);
    if (activeTab === 'analytics') {
      renderAnalytics(computeCycleModel());
    }
  }

  /* ========================================================================
     Toast & Confirmation Modal
     ======================================================================== */

  function showToast(message) {
    const el = $('app-toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove('show');
    }, 2400);
  }

  function openConfirm({ title, message, okLabel = '確定', danger = false, onConfirm }) {
    $('confirm-title').textContent = title;
    $('confirm-message').textContent = message;
    const okBtn = $('confirm-ok-btn');
    okBtn.textContent = okLabel;
    okBtn.className = danger
      ? 'btn-danger-soft flex-1 py-2.5 text-[13px]'
      : 'btn-primary flex-1 py-2.5 text-[13px]';
    confirmCallback = onConfirm;
    const backdrop = $('confirm-modal-backdrop');
    backdrop.classList.add('open');
    backdrop.setAttribute('aria-hidden', 'false');
  }

  function closeConfirm() {
    const backdrop = $('confirm-modal-backdrop');
    backdrop.classList.remove('open');
    backdrop.setAttribute('aria-hidden', 'true');
    confirmCallback = null;
  }

  /* ========================================================================
     Reusable Control Builders (Flow Drops / Moods / Symptoms)
     ======================================================================== */

  function renderDropSvg(level) {
    if (level === 0) {
      return `<svg class="w-4 h-4 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"></path><line x1="5" y1="5" x2="19" y2="19"></line></svg>`;
    }
    const opacity = (0.38 + level * 0.124).toFixed(2);
    return `<svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" style="opacity:${opacity}" aria-hidden="true"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"></path></svg>`;
  }

  function buildFlowButtons(container, activeLevel, onSelect) {
    container.innerHTML = '';
    FLOW_OPTIONS.forEach((opt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `flow-btn${activeLevel === opt.level ? ' selected' : ''}`;
      btn.dataset.flow = String(opt.level);
      btn.setAttribute('aria-pressed', String(activeLevel === opt.level));
      btn.innerHTML = `${renderDropSvg(opt.level)}<span>${opt.short}</span>`;
      btn.addEventListener('click', () => onSelect(opt.level));
      container.appendChild(btn);
    });
  }

  function buildMoodChips(container, activeMood, onSelect) {
    container.innerHTML = '';
    MOOD_OPTIONS.forEach((opt) => {
      const selected = activeMood === opt.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `chip-btn${selected ? ' mood-selected' : ''}`;
      btn.dataset.mood = opt.id;
      btn.setAttribute('aria-pressed', String(selected));
      btn.innerHTML = `<span>${opt.emoji}</span><span>${opt.label}</span>`;
      btn.addEventListener('click', () => onSelect(selected ? '' : opt.id));
      container.appendChild(btn);
    });
  }

  function buildSymptomChips(container, activeSymptoms, onToggle) {
    container.innerHTML = '';
    const activeSet = new Set(activeSymptoms || []);
    SYMPTOM_OPTIONS.forEach((opt) => {
      const selected = activeSet.has(opt.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `chip-btn${selected ? ' selected' : ''}`;
      btn.dataset.symptom = opt.id;
      btn.setAttribute('aria-pressed', String(selected));
      btn.textContent = opt.label;
      btn.addEventListener('click', () => onToggle(opt.id));
      container.appendChild(btn);
    });
  }

  /* ========================================================================
     Tab 1: Dashboard Renderer
     ======================================================================== */

  function renderDashboard(model) {
    const { todayKey, dashboard } = model;
    $('header-today-date').textContent = formatDateZh(todayKey, false);

    const ringEl = $('cycle-ring-progress');
    const topLabel = $('ring-top-label');
    const daysVal = $('ring-days-value');
    const daysUnit = $('ring-days-unit');
    const subNote = $('ring-sub-note');

    const cycleDayEl = $('dash-cycle-day');
    const phaseBadge = $('dash-phase-badge');
    const fertilityBadge = $('dash-fertility-badge');

    if (!dashboard.hasData) {
      ringEl.style.strokeDasharray = `${RING_CIRCUMFERENCE}`;
      ringEl.style.strokeDashoffset = `${RING_CIRCUMFERENCE}`;
      ringEl.style.stroke = 'var(--rose)';
      topLabel.textContent = '距離下次經期還有';
      daysVal.textContent = '--';
      daysUnit.textContent = '天';
      subNote.textContent = `預設週期 ${state.settings.defaultCycleLength} 天 · 尚未紀錄`;
      cycleDayEl.textContent = '--';
      phaseBadge.textContent = '等待紀錄';
      phaseBadge.className = 'status-pill pill-neutral text-[11px] py-0.5 px-2';
      fertilityBadge.textContent = '--';
      fertilityBadge.className = 'status-pill pill-neutral text-[11px] py-0.5 px-2';
    } else {
      const offset = RING_CIRCUMFERENCE * (1 - dashboard.progress);
      ringEl.style.strokeDasharray = `${RING_CIRCUMFERENCE}`;
      ringEl.style.strokeDashoffset = `${offset.toFixed(2)}`;
      ringEl.style.stroke = dashboard.phaseTone === 'sage' ? 'var(--sage)' : 'var(--rose)';

      if (dashboard.daysUntilNext > 0) {
        topLabel.textContent = '距離下次經期還有';
        daysVal.textContent = String(dashboard.daysUntilNext);
        daysUnit.textContent = '天';
        subNote.textContent = `預計 ${formatShortMD(dashboard.nextPeriodStart)} · ${dashboard.usedHistoricalAverage ? '平均' : '預設'} ${dashboard.predictedCycleLength} 天`;
      } else if (dashboard.daysUntilNext === 0) {
        topLabel.textContent = '預測經期開始日';
        daysVal.textContent = '今天';
        daysUnit.textContent = '';
        subNote.textContent = `週期第 ${dashboard.cycleDay} 天 · 記得準備生理用品`;
      } else {
        topLabel.textContent = '預計經期已延遲';
        daysVal.textContent = String(Math.abs(dashboard.daysUntilNext));
        daysUnit.textContent = '天';
        subNote.textContent = `原預計 ${formatShortMD(dashboard.nextPeriodStart)} 開始`;
      }

      cycleDayEl.textContent = `第 ${dashboard.cycleDay} 天`;
      phaseBadge.textContent = dashboard.phase;
      phaseBadge.className = `status-pill pill-${dashboard.phaseTone} text-[11px] py-0.5 px-2`;
      fertilityBadge.textContent = dashboard.fertility;
      fertilityBadge.className = `status-pill pill-${dashboard.fertilityTone} text-[11px] py-0.5 px-2`;
    }

    // Today's quick log controls
    const todayLog = getLog(todayKey);
    const hasTodayLog = Boolean(state.logs[todayKey]);

    const togglePeriodBtn = $('dash-toggle-period-btn');
    const togglePeriodLabel = $('dash-toggle-period-label');
    const yesterdayIsPeriod = getLog(addDays(todayKey, -1)).isPeriod;
    const defaultDays = state.settings.defaultPeriodLength || 5;
    if (todayLog.isPeriod) {
      togglePeriodLabel.textContent = '今日已標記為經期（點擊取消）';
      togglePeriodBtn.className =
        'btn-soft flex-1 py-3 px-4 text-[13px] flex items-center justify-center gap-2';
    } else if (yesterdayIsPeriod) {
      togglePeriodLabel.textContent = '延續今日經期';
      togglePeriodBtn.className =
        'btn-primary flex-1 py-3 px-4 text-[14px] flex items-center justify-center gap-2';
    } else {
      togglePeriodLabel.textContent = `記錄經期第 1 天（連結 ${defaultDays} 天）`;
      togglePeriodBtn.className =
        'btn-primary flex-1 py-3 px-4 text-[13.5px] flex items-center justify-center gap-2';
    }

    const savedHint = $('dash-today-saved-hint');
    savedHint.textContent = hasTodayLog ? '今日已紀錄' : '尚未紀錄';
    savedHint.className = `text-[11px] font-semibold status-pill ${hasTodayLog ? 'pill-sage' : 'pill-neutral'}`;

    const flowOpt = FLOW_OPTIONS[todayLog.flow] || FLOW_OPTIONS[0];
    $('dash-flow-label').textContent = flowOpt.label;
    buildFlowButtons($('dash-flow-group'), todayLog.flow, (level) => {
      const next = { ...getLog(todayKey), flow: level, isPeriod: level > 0 };
      setLog(todayKey, next);
      renderAll();
      showToast(level > 0 ? `已記錄今日經血量：${FLOW_OPTIONS[level].label}` : '已清除今日經血量');
    });

    const moodOpt = MOOD_OPTIONS.find((m) => m.id === todayLog.mood);
    $('dash-mood-label').textContent = moodOpt ? `${moodOpt.emoji} ${moodOpt.label}` : '未選擇';
    buildMoodChips($('dash-mood-group'), todayLog.mood, (moodId) => {
      const next = { ...getLog(todayKey), mood: moodId };
      setLog(todayKey, next);
      renderAll();
      if (moodId) {
        const picked = MOOD_OPTIONS.find((m) => m.id === moodId);
        showToast(`今日心情：${picked.label}`);
      }
    });

    const symptomCount = todayLog.symptoms.length;
    $('dash-symptom-count').textContent = symptomCount > 0 ? `已選 ${symptomCount} 項` : '可複選';
    buildSymptomChips($('dash-symptom-group'), todayLog.symptoms, (symptomId) => {
      const current = getLog(todayKey);
      const set = new Set(current.symptoms);
      if (set.has(symptomId)) set.delete(symptomId);
      else set.add(symptomId);
      setLog(todayKey, { ...current, symptoms: [...set] });
      renderAll();
    });
  }

  /* ========================================================================
     Tab 2: Interactive Calendar Renderer
     ======================================================================== */

  function getDayStatusMeta(dateKey, model) {
    if (model.loggedPeriodSet.has(dateKey)) {
      return { text: '已紀錄經期', tone: 'rose' };
    }
    if (model.predictedPeriodSet.has(dateKey)) {
      return { text: '預測經期', tone: 'rose' };
    }
    if (model.ovulationSet.has(dateKey)) {
      return { text: '預測排卵日', tone: 'sage' };
    }
    if (model.fertileSet.has(dateKey)) {
      return { text: '預測易孕期', tone: 'sage' };
    }
    return null;
  }

  function renderCalendar(model) {
    const { year, month } = calendarCursor;
    $('cal-month-title').textContent = `${year} 年 ${month + 1} 月`;

    const grid = $('calendar-grid');
    grid.innerHTML = '';

    const firstDay = new Date(year, month, 1, 12, 0, 0);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthLastDay = new Date(year, month, 0).getDate();

    const totalCells = Math.ceil((startWeekday + daysInMonth) / 7) * 7;

    for (let cellIdx = 0; cellIdx < totalCells; cellIdx++) {
      let cellYear = year;
      let cellMonth = month;
      let dayNum;
      let isOutside = false;

      if (cellIdx < startWeekday) {
        dayNum = prevMonthLastDay - startWeekday + cellIdx + 1;
        cellMonth = month - 1;
        if (cellMonth < 0) {
          cellMonth = 11;
          cellYear -= 1;
        }
        isOutside = true;
      } else if (cellIdx >= startWeekday + daysInMonth) {
        dayNum = cellIdx - (startWeekday + daysInMonth) + 1;
        cellMonth = month + 1;
        if (cellMonth > 11) {
          cellMonth = 0;
          cellYear += 1;
        }
        isOutside = true;
      } else {
        dayNum = cellIdx - startWeekday + 1;
      }

      const dateKey = `${cellYear}-${pad2(cellMonth + 1)}-${pad2(dayNum)}`;
      const log = state.logs[dateKey];

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cal-day tabular-nums';
      btn.dataset.date = dateKey;
      btn.setAttribute('aria-label', formatDateZh(dateKey, true));

      if (isOutside) btn.classList.add('is-outside');
      if (dateKey === model.todayKey) btn.classList.add('is-today');
      if (dateKey === selectedDateKey) btn.classList.add('is-selected');

      // Visual priority: Logged Period > Predicted Period > Ovulation > Fertile
      if (model.loggedPeriodSet.has(dateKey)) {
        btn.classList.add('is-period');
      } else if (model.predictedPeriodSet.has(dateKey)) {
        btn.classList.add('is-predicted-period');
      } else if (model.ovulationSet.has(dateKey)) {
        btn.classList.add('is-ovulation');
      } else if (model.fertileSet.has(dateKey)) {
        btn.classList.add('is-fertile');
      }

      const numSpan = document.createElement('span');
      numSpan.textContent = String(dayNum);
      btn.appendChild(numSpan);

      const hasExtraMeta =
        log && (log.mood || log.symptoms.length > 0 || log.bbt !== null || log.note);
      if (hasExtraMeta) {
        const dot = document.createElement('span');
        dot.className = 'cal-meta-dot';
        dot.setAttribute('aria-hidden', 'true');
        btn.appendChild(dot);
      }

      btn.addEventListener('click', () => {
        selectedDateKey = dateKey;
        if (isOutside) {
          calendarCursor = { year: cellYear, month: cellMonth };
        }
        renderCalendar(computeCycleModel());
        openDaySheet(dateKey);
      });

      grid.appendChild(btn);
    }

    renderCalendarPreview(model);
  }

  function renderCalendarPreview(model) {
    const dateKey = selectedDateKey || model.todayKey;
    const log = state.logs[dateKey];
    const statusMeta = getDayStatusMeta(dateKey, model);

    $('cal-preview-date').textContent = formatDateZh(dateKey, false);

    const badge = $('cal-preview-badge');
    if (statusMeta) {
      badge.textContent = statusMeta.text;
      badge.className = `status-pill pill-${statusMeta.tone} text-[11px] py-0.5 px-2`;
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }

    const parts = [];
    if (log) {
      if (log.isPeriod) {
        parts.push(`經血量：${FLOW_OPTIONS[log.flow]?.short || '已標記'}`);
      }
      if (log.mood) {
        const m = MOOD_OPTIONS.find((item) => item.id === log.mood);
        if (m) parts.push(`${m.emoji}${m.label}`);
      }
      if (log.symptoms.length > 0) {
        const names = log.symptoms
          .map((id) => SYMPTOM_OPTIONS.find((s) => s.id === id)?.label)
          .filter(Boolean);
        parts.push(names.slice(0, 2).join('、') + (names.length > 2 ? '…' : ''));
      }
      if (log.bbt !== null) {
        parts.push(`${log.bbt.toFixed(2)}°C`);
      }
      if (log.note) {
        parts.push(`「${log.note}」`);
      }
    }

    $('cal-preview-summary').textContent =
      parts.length > 0 ? parts.join(' · ') : '此日尚無詳細紀錄，點擊按鈕即可新增。';
  }

  /* ========================================================================
     Bottom Sheet Day Editor
     ======================================================================== */

  function openDaySheet(dateKey) {
    sheetDateKey = dateKey;
    const existing = getLog(dateKey);
    sheetDraft = {
      isPeriod: existing.isPeriod,
      flow: existing.flow,
      mood: existing.mood,
      symptoms: [...existing.symptoms],
      bbt: existing.bbt,
      note: existing.note
    };

    const model = computeCycleModel();
    sheetExistingEpisode = findEpisodeForDate(dateKey, model.episodes);
    const prevDayIsPeriod = getLog(addDays(dateKey, -1)).isPeriod;
    const defaultLen = state.settings.defaultPeriodLength || 5;
    sheetLinkDays = !existing.isPeriod && !prevDayIsPeriod ? defaultLen : 1;

    $('sheet-date-title').textContent = formatDateZh(dateKey, true);

    const statusBadge = $('sheet-status-badge');
    const meta = getDayStatusMeta(dateKey, model);
    if (meta) {
      statusBadge.textContent = meta.text;
      statusBadge.className = `status-pill pill-${meta.tone} text-[11px] py-0.5 px-2 mt-1`;
      statusBadge.classList.remove('hidden');
    } else {
      statusBadge.classList.add('hidden');
    }

    syncSheetControls();

    const backdrop = $('day-sheet-backdrop');
    backdrop.classList.add('open');
    backdrop.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeDaySheet() {
    const backdrop = $('day-sheet-backdrop');
    backdrop.classList.remove('open');
    backdrop.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    sheetDateKey = null;
    sheetDraft = null;
    sheetExistingEpisode = null;
  }

  function syncSheetControls() {
    if (!sheetDraft || !sheetDateKey) return;

    const defaultLen = state.settings.defaultPeriodLength || 5;
    const quickLinkBtn = $('sheet-quick-link-btn');
    const quickLinkLabel = $('sheet-quick-link-label');
    const episodeBar = $('sheet-episode-bar');
    const episodeRange = $('sheet-episode-range');
    const linkPanel = $('sheet-link-days-panel');

    // Quick 1-tap 5-day link button when tapping a non-period date
    if (!sheetExistingEpisode) {
      const endPreview = addDays(sheetDateKey, defaultLen - 1);
      quickLinkLabel.textContent = `設為經期第 1 天（直接連結 ${defaultLen} 天：${formatShortMD(sheetDateKey)}–${formatShortMD(endPreview)}）`;
      quickLinkBtn.classList.remove('hidden');
      episodeBar.classList.add('hidden');
    } else {
      quickLinkBtn.classList.add('hidden');
      episodeRange.textContent = `${formatSlashDate(sheetExistingEpisode.startDate)} – ${formatSlashDate(sheetExistingEpisode.endDate)}（共 ${sheetExistingEpisode.length} 天）`;
      episodeBar.classList.remove('hidden');
    }

    $('sheet-is-period').checked = sheetDraft.isPeriod;

    // Show multi-day duration selector when toggling ON a new period start
    if (sheetDraft.isPeriod && !sheetExistingEpisode) {
      linkPanel.classList.remove('hidden');
      const endKey = addDays(sheetDateKey, sheetLinkDays - 1);
      $('sheet-link-range-preview').textContent =
        sheetLinkDays === 1
          ? `僅標記 ${formatShortMD(sheetDateKey)}`
          : `${formatShortMD(sheetDateKey)} – ${formatShortMD(endKey)}（共 ${sheetLinkDays} 天）`;

      const pillOptions = [...new Set([1, 3, 5, 7, defaultLen])].sort((a, b) => a - b);
      const pillsWrap = $('sheet-duration-pills');
      pillsWrap.innerHTML = '';
      pillOptions.forEach((days) => {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = `duration-pill${sheetLinkDays === days ? ' active' : ''}`;
        pill.textContent = days === 1 ? '僅單日' : `${days} 天`;
        pill.addEventListener('click', () => {
          sheetLinkDays = days;
          syncSheetControls();
        });
        pillsWrap.appendChild(pill);
      });
    } else {
      linkPanel.classList.add('hidden');
    }

    $('sheet-flow-label').textContent = (FLOW_OPTIONS[sheetDraft.flow] || FLOW_OPTIONS[0]).label;

    buildFlowButtons($('sheet-flow-group'), sheetDraft.flow, (level) => {
      sheetDraft.flow = level;
      sheetDraft.isPeriod = level > 0;
      syncSheetControls();
    });

    const moodOpt = MOOD_OPTIONS.find((m) => m.id === sheetDraft.mood);
    $('sheet-mood-label').textContent = moodOpt ? `${moodOpt.emoji} ${moodOpt.label}` : '未選擇';
    buildMoodChips($('sheet-mood-group'), sheetDraft.mood, (moodId) => {
      sheetDraft.mood = moodId;
      syncSheetControls();
    });

    buildSymptomChips($('sheet-symptom-group'), sheetDraft.symptoms, (symptomId) => {
      const set = new Set(sheetDraft.symptoms);
      if (set.has(symptomId)) set.delete(symptomId);
      else set.add(symptomId);
      sheetDraft.symptoms = [...set];
      syncSheetControls();
    });

    $('sheet-bbt-input').value = sheetDraft.bbt !== null ? sheetDraft.bbt.toFixed(2) : '';
    $('sheet-note-input').value = sheetDraft.note || '';
  }

  function saveSheetDraft() {
    if (!sheetDateKey || !sheetDraft) return;

    const rawBbt = $('sheet-bbt-input').value.trim();
    if (rawBbt === '') {
      sheetDraft.bbt = null;
    } else {
      const parsed = Number(rawBbt);
      if (!Number.isFinite(parsed) || parsed < 35.0 || parsed > 40.0) {
        showToast('基礎體溫請輸入 35.00 ~ 40.00 °C 之間的數值');
        return;
      }
      sheetDraft.bbt = Math.round(parsed * 100) / 100;
    }

    sheetDraft.note = $('sheet-note-input').value.trim();
    const savedKey = sheetDateKey;
    const shouldLinkMulti = sheetDraft.isPeriod && !sheetExistingEpisode && sheetLinkDays > 1;
    const linkCount = sheetLinkDays;

    if (shouldLinkMulti) {
      const endKey = linkPeriodDays(savedKey, linkCount, sheetDraft);
      selectedDateKey = savedKey;
      closeDaySheet();
      renderAll();
      showToast(`已連結 ${linkCount} 天經期（${formatShortMD(savedKey)} – ${formatShortMD(endKey)}）`);
    } else {
      setLog(savedKey, sheetDraft);
      selectedDateKey = savedKey;
      closeDaySheet();
      renderAll();
      showToast(`已儲存 ${formatShortMD(savedKey)} 紀錄`);
    }
  }

  /* ========================================================================
     Tab 3: Analytics — Monthly Period History Table, Episode Modal & Charts
     ======================================================================== */

  function renderPeriodHistoryTable(model) {
    const body = $('period-history-body');
    const emptyEl = $('period-history-empty');
    const countPill = $('history-count-pill');
    if (!body || !emptyEl || !countPill) return;

    const episodes = model.episodes || [];
    countPill.textContent = `共 ${episodes.length} 次`;
    body.innerHTML = '';

    if (episodes.length === 0) {
      emptyEl.classList.remove('hidden');
      return;
    }

    emptyEl.classList.add('hidden');

    // Display newest episode first; 週期 = days since previous episode start date
    for (let i = episodes.length - 1; i >= 0; i--) {
      const ep = episodes[i];
      const cycleDays = i > 0 ? diffDays(episodes[i - 1].startDate, ep.startDate) : null;

      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'period-table-row';
      row.setAttribute('role', 'row');
      row.setAttribute(
        'aria-label',
        `編輯經期紀錄：${formatSlashDate(ep.startDate)} 至 ${formatSlashDate(ep.endDate)}，期間 ${ep.length} 天`
      );
      row.innerHTML = `
        <span>${formatSlashDate(ep.startDate)}</span>
        <span>${formatSlashDate(ep.endDate)}</span>
        <span>${ep.length}</span>
        <span class="${cycleDays !== null ? 'period-table-cycle' : 'cp-text-muted'}">${cycleDays !== null ? cycleDays : '—'}</span>
      `;
      row.addEventListener('click', () => openEpisodeModal(ep));
      body.appendChild(row);
    }
  }

  function openEpisodeModal(episode = null) {
    editingEpisode = episode ? { ...episode } : null;
    const defaultLen = state.settings.defaultPeriodLength || 5;
    const startKey = episode ? episode.startDate : getTodayKey();
    episodeDraftLen = episode ? Math.max(1, Math.min(14, episode.length)) : defaultLen;

    $('episode-modal-title').textContent = episode ? '編輯經期紀錄' : '新增經期紀錄';
    $('episode-delete-btn').classList.toggle('hidden', !episode);
    $('episode-start-input').value = startKey;
    $('episode-len-value').textContent = `${episodeDraftLen} 天`;
    $('episode-end-input').value = addDays(startKey, episodeDraftLen - 1);

    const backdrop = $('episode-modal-backdrop');
    backdrop.classList.add('open');
    backdrop.setAttribute('aria-hidden', 'false');
  }

  function closeEpisodeModal() {
    const backdrop = $('episode-modal-backdrop');
    backdrop.classList.remove('open');
    backdrop.setAttribute('aria-hidden', 'true');
    editingEpisode = null;
  }

  function syncEpisodeModalByLength() {
    const startVal = $('episode-start-input').value;
    $('episode-len-value').textContent = `${episodeDraftLen} 天`;
    if (/^\d{4}-\d{2}-\d{2}$/.test(startVal)) {
      $('episode-end-input').value = addDays(startVal, episodeDraftLen - 1);
    }
  }

  function saveEpisodeModal() {
    const startVal = $('episode-start-input').value;
    const endVal = $('episode-end-input').value;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(startVal) || !/^\d{4}-\d{2}-\d{2}$/.test(endVal)) {
      showToast('請選擇有效的開始日與結束日');
      return;
    }

    const span = diffDays(startVal, endVal) + 1;
    if (span < 1 || span > 14) {
      showToast('經期天數請介於 1 至 14 天之間');
      return;
    }

    const wasEditing = Boolean(editingEpisode);
    if (editingEpisode) {
      clearPeriodEpisode(editingEpisode.startDate, editingEpisode.endDate);
    }

    const finalEnd = linkPeriodDays(startVal, span);
    selectedDateKey = startVal;
    closeEpisodeModal();
    renderAll();
    showToast(
      wasEditing
        ? `已更新經期：${formatSlashDate(startVal)} – ${formatSlashDate(finalEnd)}（${span} 天）`
        : `已新增經期：${formatSlashDate(startVal)} – ${formatSlashDate(finalEnd)}（${span} 天）`
    );
  }

  function getChartColors() {
    const styles = getComputedStyle(document.documentElement);
    const isDark = state.settings.theme === 'dark';
    return {
      rose: styles.getPropertyValue('--rose').trim() || '#C97B84',
      roseSoft: isDark ? 'rgba(220, 142, 152, 0.35)' : 'rgba(201, 123, 132, 0.78)',
      sage: styles.getPropertyValue('--sage').trim() || '#6D9580',
      sageFill: isDark ? 'rgba(132, 182, 157, 0.16)' : 'rgba(109, 149, 128, 0.16)',
      sand: styles.getPropertyValue('--sand').trim() || '#C39362',
      textSecondary: styles.getPropertyValue('--text-secondary').trim() || '#7B666A',
      grid: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(186, 134, 141, 0.16)',
      tooltipBg: isDark ? '#252B3B' : '#3B2C2F'
    };
  }

  function renderAnalytics(model) {
    $('stat-avg-cycle').textContent =
      model.avgCycleLength !== null
        ? String(model.avgCycleLength)
        : String(state.settings.defaultCycleLength);
    $('stat-avg-period').textContent =
      model.avgPeriodLength !== null
        ? String(model.avgPeriodLength)
        : String(state.settings.defaultPeriodLength);
    $('stat-total-logs').textContent = String(model.totalLogs);

    renderPeriodHistoryTable(model);

    const colors = getChartColors();

    // --- Chart 1: Recent 6 Cycle Lengths + Dashed Average Line ---
    const cycleContainer = $('cycle-chart-container');
    const cycleEmpty = $('cycle-chart-empty');
    const cyclePill = $('cycle-avg-pill');

    if (cycleChartInstance) {
      cycleChartInstance.destroy();
      cycleChartInstance = null;
    }

    if (model.recent6Cycles.length === 0) {
      cycleContainer.classList.add('hidden');
      cycleEmpty.classList.remove('hidden');
      cyclePill.textContent = `預設 ${state.settings.defaultCycleLength} 天`;
    } else {
      cycleContainer.classList.remove('hidden');
      cycleEmpty.classList.add('hidden');
      cyclePill.textContent = `平均 ${model.avgCycleLength} 天`;

      if (typeof window.Chart !== 'undefined') {
        const ctx = $('cycle-chart').getContext('2d');
        const labels = model.recent6Cycles.map((c) => `${c.label} 起`);
        const values = model.recent6Cycles.map((c) => c.length);
        const avgLine = model.recent6Cycles.map(() => model.avgCycleLength);
        const minY = Math.max(15, Math.min(...values) - 4);
        const maxY = Math.max(...values) + 4;

        cycleChartInstance = new window.Chart(ctx, {
          type: 'bar',
          data: {
            labels,
            datasets: [
              {
                type: 'bar',
                label: '週期天數',
                data: values,
                backgroundColor: colors.roseSoft,
                borderColor: colors.rose,
                borderWidth: 1.5,
                borderRadius: 10,
                maxBarThickness: 32,
                order: 2
              },
              {
                type: 'line',
                label: `平均 (${model.avgCycleLength} 天)`,
                data: avgLine,
                borderColor: colors.sand,
                borderWidth: 2,
                borderDash: [6, 4],
                pointRadius: 0,
                fill: false,
                order: 1
              }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
              legend: {
                display: true,
                position: 'bottom',
                labels: {
                  color: colors.textSecondary,
                  boxWidth: 12,
                  font: { size: 11, family: 'Plus Jakarta Sans, Noto Sans TC, sans-serif' }
                }
              },
              tooltip: {
                backgroundColor: colors.tooltipBg,
                padding: 10,
                cornerRadius: 10,
                callbacks: {
                  label: (ctxItem) => `${ctxItem.dataset.label}：${ctxItem.parsed.y} 天`
                }
              }
            },
            scales: {
              x: {
                grid: { display: false },
                ticks: { color: colors.textSecondary, font: { size: 11 } }
              },
              y: {
                min: minY,
                max: maxY,
                grid: { color: colors.grid },
                ticks: {
                  color: colors.textSecondary,
                  stepSize: 2,
                  font: { size: 11 },
                  callback: (v) => `${v}天`
                }
              }
            }
          }
        });
      }
    }

    // --- Chart 2: BBT Line Chart ---
    const bbtContainer = $('bbt-chart-container');
    const bbtEmpty = $('bbt-chart-empty');
    const bbtPill = $('bbt-range-pill');

    if (bbtChartInstance) {
      bbtChartInstance.destroy();
      bbtChartInstance = null;
    }

    const recentBbt = model.bbtSeries.slice(-30);
    if (recentBbt.length === 0) {
      bbtContainer.classList.add('hidden');
      bbtEmpty.classList.remove('hidden');
      bbtPill.textContent = '尚無體溫';
    } else {
      bbtContainer.classList.remove('hidden');
      bbtEmpty.classList.add('hidden');

      const temps = recentBbt.map((p) => p.value);
      const minT = Math.min(...temps);
      const maxT = Math.max(...temps);
      bbtPill.textContent = `${minT.toFixed(2)}–${maxT.toFixed(2)}°C`;

      if (typeof window.Chart !== 'undefined') {
        const ctx = $('bbt-chart').getContext('2d');
        const yMin = Math.floor((minT - 0.15) * 10) / 10;
        const yMax = Math.ceil((maxT + 0.15) * 10) / 10;

        bbtChartInstance = new window.Chart(ctx, {
          type: 'line',
          data: {
            labels: recentBbt.map((p) => p.label),
            datasets: [
              {
                label: '基礎體溫 (°C)',
                data: temps,
                borderColor: colors.sage,
                backgroundColor: colors.sageFill,
                borderWidth: 2.5,
                tension: 0.32,
                fill: true,
                pointRadius: recentBbt.length > 18 ? 2.5 : 3.8,
                pointHoverRadius: 5.5,
                pointBackgroundColor: colors.sage
              }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
              legend: { display: false },
              tooltip: {
                backgroundColor: colors.tooltipBg,
                padding: 10,
                cornerRadius: 10,
                callbacks: {
                  label: (ctxItem) => `基礎體溫：${Number(ctxItem.parsed.y).toFixed(2)} °C`
                }
              }
            },
            scales: {
              x: {
                grid: { display: false },
                ticks: {
                  color: colors.textSecondary,
                  maxTicksLimit: 7,
                  font: { size: 11 }
                }
              },
              y: {
                min: yMin,
                max: yMax,
                grid: { color: colors.grid },
                ticks: {
                  color: colors.textSecondary,
                  font: { size: 11 },
                  callback: (v) => `${Number(v).toFixed(1)}°`
                }
              }
            }
          }
        });
      }
    }
  }

  /* ========================================================================
     Tab 4: Settings Renderer & Tools (.ics / JSON / Demo / Cache Clear)
     ======================================================================== */

  function renderSettings() {
    applyTheme(state.settings.theme);
    $('setting-cycle-value').textContent = `${state.settings.defaultCycleLength} 天`;
    $('setting-period-value').textContent = `${state.settings.defaultPeriodLength} 天`;

    const titleInput = $('setting-reminder-title');
    if (document.activeElement !== titleInput) {
      titleInput.value = state.settings.discreetReminderTitle;
    }
  }

  function escapeIcsText(text) {
    return String(text || '')
      .replace(/\\/g, '\\\\')
      .replace(/\n/g, '\\n')
      .replace(/,/g, '\\,')
      .replace(/;/g, '\\;');
  }

  function exportDiscreetIcs() {
    const model = computeCycleModel();
    const title = (state.settings.discreetReminderTitle || '記得帶傘').trim() || '記得帶傘';
    const cycleLen = model.predictedCycleLength;

    let starts = [...model.upcomingPeriodStarts];
    if (starts.length < 3) {
      const base = addDays(model.todayKey, cycleLen);
      starts = [base, addDays(base, cycleLen), addDays(base, cycleLen * 2)];
    }
    starts = starts.slice(0, 3);

    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Cycle Pocket//Local First PWA//ZH',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH'
    ];

    starts.forEach((dateKey, idx) => {
      const dtStart = dateKey.replace(/-/g, '');
      const dtEnd = addDays(dateKey, 1).replace(/-/g, '');
      lines.push(
        'BEGIN:VEVENT',
        `UID:cycle-pocket-${dtStart}-${idx + 1}@local`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${dtStart}`,
        `DTEND;VALUE=DATE:${dtEnd}`,
        `SUMMARY:${escapeIcsText(title)}`,
        `DESCRIPTION:${escapeIcsText('月曆小管家隱蔽行程提醒（依據您的本機週期推算）')}`,
        'BEGIN:VALARM',
        'TRIGGER:-P1D',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escapeIcsText(title)}`,
        'END:VALARM',
        'END:VEVENT'
      );
    });

    lines.push('END:VCALENDAR');
    const icsContent = lines.join('\r\n');
    triggerDownload(icsContent, 'cycle-pocket-reminders.ics', 'text/calendar;charset=utf-8');
    showToast(`已匯出未來 3 次「${title}」.ics 行事曆`);
  }

  function exportJsonBackup() {
    const filename = `cycle-pocket-backup-${getTodayKey().replace(/-/g, '')}.json`;
    const content = JSON.stringify(state, null, 2);
    triggerDownload(content, filename, 'application/json;charset=utf-8');
    showToast('已匯出 JSON 備份檔');
  }

  function handleJsonImport(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        if (!parsed || typeof parsed !== 'object' || !parsed.logs || typeof parsed.logs !== 'object') {
          showToast('匯入失敗：檔案格式不符');
          return;
        }
        state = sanitizeState(parsed);
        saveState();
        renderAll();
        showToast(`還原成功！已載入 ${Object.keys(state.logs).length} 筆紀錄`);
      } catch (err) {
        console.error(err);
        showToast('匯入失敗：JSON 解析錯誤');
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  function triggerDownload(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  function loadThreeMonthDemoData() {
    const todayKey = getTodayKey();
    const demoLogs = {};

    // 4 period episodes spanning ~3 months (cycles: 28, 29, 27 days; current cycle day 13)
    const episodeSpecs = [
      { startOffset: -96, flows: [2, 4, 4, 3, 1] },
      { startOffset: -68, flows: [2, 5, 4, 2, 1] },
      { startOffset: -39, flows: [3, 4, 3, 1] },
      { startOffset: -12, flows: [2, 4, 4, 2, 1] }
    ];

    episodeSpecs.forEach((ep, epIdx) => {
      ep.flows.forEach((flow, dayIdx) => {
        const key = addDays(todayKey, ep.startOffset + dayIdx);
        demoLogs[key] = {
          isPeriod: true,
          flow,
          mood: dayIdx === 1 ? 'tired' : dayIdx === 0 ? 'irritable' : 'calm',
          symptoms:
            dayIdx === 0
              ? ['cramps', 'backache']
              : dayIdx === 1
                ? ['cramps', 'tender_breasts']
                : dayIdx === 3
                  ? ['acne']
                  : [],
          bbt: null,
          note: dayIdx === 0 && epIdx === 3 ? '記得多喝溫開水與熱敷' : ''
        };
      });
    });

    // Realistic biphasic BBT readings across the last ~32 days
    const bbtOffsets = [
      [-32, 36.36],
      [-30, 36.31],
      [-28, 36.28],
      [-26, 36.42],
      [-24, 36.68],
      [-22, 36.75],
      [-20, 36.82],
      [-18, 36.79],
      [-16, 36.71],
      [-14, 36.52],
      [-12, 36.38],
      [-10, 36.33],
      [-8, 36.29],
      [-6, 36.34],
      [-4, 36.26],
      [-2, 36.24],
      [-1, 36.31],
      [0, 36.35]
    ];

    bbtOffsets.forEach(([offset, temp]) => {
      const key = addDays(todayKey, offset);
      const existing = demoLogs[key] || {
        isPeriod: false,
        flow: 0,
        mood: '',
        symptoms: [],
        bbt: null,
        note: ''
      };
      existing.bbt = temp;
      if (offset === -18) {
        existing.mood = 'happy';
        existing.symptoms = ['cravings'];
      }
      if (offset === -4) {
        existing.mood = 'calm';
      }
      if (offset === 0) {
        existing.mood = 'happy';
        existing.note = '精神不錯，散步 30 分鐘';
      }
      demoLogs[key] = existing;
    });

    state.logs = demoLogs;
    saveState();
    const now = new Date();
    calendarCursor = { year: now.getFullYear(), month: now.getMonth() };
    selectedDateKey = todayKey;
    renderAll();
    showToast('已載入 3 個月測試假資料');
  }

  async function clearCacheAndRefreshUI() {
    showToast('正在清除介面快取（保留本機紀錄）...');
    try {
      // 1. Unregister all Service Workers (never touch localStorage!)
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map((reg) => reg.unregister()));
      }

      // 2. Delete all Cache Storage buckets
      if ('caches' in window) {
        const cacheNames = await caches.keys();
        await Promise.all(cacheNames.map((name) => caches.delete(name)));
      }

      // 3. Re-register Service Worker cleanly before reload
      if ('serviceWorker' in navigator) {
        try {
          await navigator.serviceWorker.register('./service-worker.js');
        } catch (swErr) {
          console.warn('重新註冊 Service Worker 略過：', swErr);
        }
      }

      showToast('快取已清除，本機資料完好，正在重新載入...');
      setTimeout(() => {
        window.location.reload();
      }, 650);
    } catch (err) {
      console.error('清除快取失敗：', err);
      showToast('清除快取時發生錯誤，將直接重新整理');
      setTimeout(() => {
        window.location.reload();
      }, 700);
    }
  }

  /* ========================================================================
     Navigation & Master Render
     ======================================================================== */

  function switchTab(tabName) {
    activeTab = tabName;

    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === `tab-${tabName}`);
    });

    document.querySelectorAll('#bottom-nav .nav-item').forEach((btn) => {
      const isCurrent = btn.dataset.tab === tabName;
      btn.classList.toggle('active', isCurrent);
      if (isCurrent) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });

    const fab = $('analytics-add-period-fab');
    if (fab) {
      fab.classList.toggle('hidden', tabName !== 'analytics');
    }

    const model = computeCycleModel();
    if (tabName === 'analytics') {
      // Wait a frame so canvas container is visible with real layout width
      requestAnimationFrame(() => renderAnalytics(model));
    } else if (tabName === 'calendar') {
      renderCalendar(model);
    } else if (tabName === 'dashboard') {
      renderDashboard(model);
    } else if (tabName === 'settings') {
      renderSettings();
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderAll() {
    const model = computeCycleModel();
    renderDashboard(model);
    renderCalendar(model);
    renderSettings();
    renderPeriodHistoryTable(model);
    if (activeTab === 'analytics') {
      requestAnimationFrame(() => renderAnalytics(model));
    } else {
      // Keep summary stats fresh even while off-tab
      $('stat-avg-cycle').textContent =
        model.avgCycleLength !== null
          ? String(model.avgCycleLength)
          : String(state.settings.defaultCycleLength);
      $('stat-avg-period').textContent =
        model.avgPeriodLength !== null
          ? String(model.avgPeriodLength)
          : String(state.settings.defaultPeriodLength);
      $('stat-total-logs').textContent = String(model.totalLogs);
    }
  }

  /* ========================================================================
     Event Binding & Initialization
     ======================================================================== */

  function bindEvents() {
    // Bottom navigation
    document.querySelectorAll('#bottom-nav .nav-item').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Quick theme toggle in header
    $('quick-theme-btn').addEventListener('click', () => {
      setTheme(state.settings.theme === 'dark' ? 'light' : 'dark');
      showToast(state.settings.theme === 'dark' ? '已切換為午夜深色模式' : '已切換為莫蘭迪粉淺色模式');
    });

    // Dashboard: One-tap today period start (auto-links default period length, e.g. 5 days)
    $('dash-toggle-period-btn').addEventListener('click', () => {
      const todayKey = getTodayKey();
      const current = getLog(todayKey);
      if (current.isPeriod) {
        setLog(todayKey, { ...current, isPeriod: false, flow: 0 });
        renderAll();
        showToast('已取消今日經期標記');
      } else {
        const yesterdayIsPeriod = getLog(addDays(todayKey, -1)).isPeriod;
        if (yesterdayIsPeriod) {
          setLog(todayKey, { ...current, isPeriod: true, flow: current.flow || 2 });
          renderAll();
          showToast('已延續今日經期紀錄');
        } else {
          const days = state.settings.defaultPeriodLength || 5;
          const endKey = linkPeriodDays(todayKey, days);
          renderAll();
          showToast(`已記錄經期並自動連結 ${days} 天（${formatShortMD(todayKey)} – ${formatShortMD(endKey)}）`);
        }
      }
    });

    // Dashboard: Open today's full Bottom Sheet
    $('dash-open-today-sheet-btn').addEventListener('click', () => {
      openDaySheet(getTodayKey());
    });

    // Calendar navigation
    $('cal-prev-month').addEventListener('click', () => {
      calendarCursor.month -= 1;
      if (calendarCursor.month < 0) {
        calendarCursor.month = 11;
        calendarCursor.year -= 1;
      }
      renderCalendar(computeCycleModel());
    });

    $('cal-next-month').addEventListener('click', () => {
      calendarCursor.month += 1;
      if (calendarCursor.month > 11) {
        calendarCursor.month = 0;
        calendarCursor.year += 1;
      }
      renderCalendar(computeCycleModel());
    });

    $('cal-today-btn').addEventListener('click', () => {
      const now = new Date();
      calendarCursor = { year: now.getFullYear(), month: now.getMonth() };
      selectedDateKey = getTodayKey();
      renderCalendar(computeCycleModel());
    });

    $('cal-preview-edit-btn').addEventListener('click', () => {
      openDaySheet(selectedDateKey || getTodayKey());
    });

    // Bottom Sheet interactions
    $('sheet-close-btn').addEventListener('click', closeDaySheet);
    $('day-sheet-backdrop').addEventListener('click', (e) => {
      if (e.target === $('day-sheet-backdrop')) closeDaySheet();
    });

    // One-tap 5-day period link from first day in Bottom Sheet
    $('sheet-quick-link-btn').addEventListener('click', () => {
      if (!sheetDateKey) return;
      const startKey = sheetDateKey;
      const days = state.settings.defaultPeriodLength || 5;
      const endKey = linkPeriodDays(startKey, days);
      selectedDateKey = startKey;
      closeDaySheet();
      renderAll();
      showToast(`已連結 ${days} 天經期（${formatShortMD(startKey)} – ${formatShortMD(endKey)}）`);
    });

    // Delete entire period episode from Bottom Sheet
    $('sheet-delete-episode-btn').addEventListener('click', () => {
      if (!sheetExistingEpisode) return;
      const { startDate, endDate, length } = sheetExistingEpisode;
      clearPeriodEpisode(startDate, endDate);
      closeDaySheet();
      renderAll();
      showToast(`已刪除 ${formatShortMD(startDate)} – ${formatShortMD(endDate)}（${length} 天）經期`);
    });

    $('sheet-is-period').addEventListener('change', (e) => {
      if (!sheetDraft) return;
      sheetDraft.isPeriod = e.target.checked;
      if (!sheetDraft.isPeriod) {
        sheetDraft.flow = 0;
      } else if (sheetDraft.flow === 0) {
        sheetDraft.flow = 2;
      }
      syncSheetControls();
    });

    $('sheet-bbt-minus').addEventListener('click', () => {
      const input = $('sheet-bbt-input');
      const cur = parseFloat(input.value);
      const base = Number.isFinite(cur) ? cur : 36.5;
      const next = Math.max(35.0, Math.round((base - 0.05) * 100) / 100);
      input.value = next.toFixed(2);
      if (sheetDraft) sheetDraft.bbt = next;
    });

    $('sheet-bbt-plus').addEventListener('click', () => {
      const input = $('sheet-bbt-input');
      const cur = parseFloat(input.value);
      const base = Number.isFinite(cur) ? cur : 36.5;
      const next = Math.min(40.0, Math.round((base + 0.05) * 100) / 100);
      input.value = next.toFixed(2);
      if (sheetDraft) sheetDraft.bbt = next;
    });

    $('sheet-save-btn').addEventListener('click', saveSheetDraft);

    $('sheet-clear-day-btn').addEventListener('click', () => {
      if (!sheetDateKey) return;
      const targetKey = sheetDateKey;
      setLog(targetKey, null);
      closeDaySheet();
      renderAll();
      showToast(`已清除 ${formatShortMD(targetKey)} 紀錄`);
    });

    // Analytics: Floating + button, empty-state add button & demo shortcut
    $('analytics-add-period-fab').addEventListener('click', () => openEpisodeModal(null));
    $('history-add-first-btn').addEventListener('click', () => openEpisodeModal(null));
    $('analytics-load-demo-btn').addEventListener('click', () => {
      loadThreeMonthDemoData();
    });

    // Period Episode Add/Edit Modal interactions
    $('episode-close-btn').addEventListener('click', closeEpisodeModal);
    $('episode-cancel-btn').addEventListener('click', closeEpisodeModal);
    $('episode-modal-backdrop').addEventListener('click', (e) => {
      if (e.target === $('episode-modal-backdrop')) closeEpisodeModal();
    });

    $('episode-start-input').addEventListener('change', syncEpisodeModalByLength);

    $('episode-len-minus').addEventListener('click', () => {
      episodeDraftLen = Math.max(1, episodeDraftLen - 1);
      syncEpisodeModalByLength();
    });

    $('episode-len-plus').addEventListener('click', () => {
      episodeDraftLen = Math.min(14, episodeDraftLen + 1);
      syncEpisodeModalByLength();
    });

    $('episode-end-input').addEventListener('change', () => {
      const startVal = $('episode-start-input').value;
      const endVal = $('episode-end-input').value;
      if (/^\d{4}-\d{2}-\d{2}$/.test(startVal) && /^\d{4}-\d{2}-\d{2}$/.test(endVal)) {
        const span = diffDays(startVal, endVal) + 1;
        if (span >= 1 && span <= 14) {
          episodeDraftLen = span;
          $('episode-len-value').textContent = `${episodeDraftLen} 天`;
        }
      }
    });

    $('episode-save-btn').addEventListener('click', saveEpisodeModal);

    $('episode-delete-btn').addEventListener('click', () => {
      if (!editingEpisode) return;
      const { startDate, endDate, length } = editingEpisode;
      clearPeriodEpisode(startDate, endDate);
      closeEpisodeModal();
      renderAll();
      showToast(`已刪除 ${formatSlashDate(startDate)} – ${formatSlashDate(endDate)}（${length} 天）`);
    });

    // Settings: Theme segmented buttons
    $('theme-btn-light').addEventListener('click', () => {
      setTheme('light');
      showToast('已套用莫蘭迪粉（淺色）主題');
    });

    $('theme-btn-dark').addEventListener('click', () => {
      setTheme('dark');
      showToast('已套用午夜深色模式');
    });

    // Settings: Default cycle & period length steppers
    $('setting-cycle-minus').addEventListener('click', () => {
      state.settings.defaultCycleLength = Math.max(21, state.settings.defaultCycleLength - 1);
      saveState();
      renderAll();
    });

    $('setting-cycle-plus').addEventListener('click', () => {
      state.settings.defaultCycleLength = Math.min(45, state.settings.defaultCycleLength + 1);
      saveState();
      renderAll();
    });

    $('setting-period-minus').addEventListener('click', () => {
      state.settings.defaultPeriodLength = Math.max(2, state.settings.defaultPeriodLength - 1);
      saveState();
      renderAll();
    });

    $('setting-period-plus').addEventListener('click', () => {
      state.settings.defaultPeriodLength = Math.min(10, state.settings.defaultPeriodLength + 1);
      saveState();
      renderAll();
    });

    // Settings: Discreet reminder title
    $('setting-reminder-title').addEventListener('input', (e) => {
      const val = e.target.value.trim();
      state.settings.discreetReminderTitle = val || '記得帶傘';
      saveState();
    });

    $('btn-export-ics').addEventListener('click', exportDiscreetIcs);

    // Settings: JSON Export & Import
    $('btn-export-json').addEventListener('click', exportJsonBackup);
    $('btn-import-json').addEventListener('click', () => $('input-import-json').click());
    $('input-import-json').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      handleJsonImport(file);
      e.target.value = '';
    });

    // Settings: Load 3-month demo data
    $('btn-load-demo').addEventListener('click', () => {
      const hasExisting = Object.keys(state.logs).length > 0;
      if (!hasExisting) {
        loadThreeMonthDemoData();
        return;
      }
      openConfirm({
        title: '載入 3 個月測試假資料？',
        message: '載入測試資料將會覆蓋目前本機的紀錄（建議先匯出 JSON 備份）。確定要繼續嗎？',
        okLabel: '載入測試資料',
        danger: false,
        onConfirm: () => loadThreeMonthDemoData()
      });
    });

    // Settings: Clear all data with double confirmation
    $('btn-clear-data').addEventListener('click', () => {
      openConfirm({
        title: '確定要清空所有資料嗎？',
        message: '此操作將永久刪除 cycle_pocket_data_v1 中的所有經期、體溫與備註紀錄且無法復原。',
        okLabel: '確認清空',
        danger: true,
        onConfirm: () => {
          const currentTheme = state.settings.theme;
          state = createDefaultState();
          state.settings.theme = currentTheme;
          saveState();
          renderAll();
          showToast('已清空所有生理期紀錄');
        }
      });
    });

    // Settings: Painless UI cache clear
    $('btn-refresh-ui').addEventListener('click', clearCacheAndRefreshUI);

    // Confirmation modal buttons
    $('confirm-cancel-btn').addEventListener('click', closeConfirm);
    $('confirm-modal-backdrop').addEventListener('click', (e) => {
      if (e.target === $('confirm-modal-backdrop')) closeConfirm();
    });
    $('confirm-ok-btn').addEventListener('click', () => {
      const cb = confirmCallback;
      closeConfirm();
      if (typeof cb === 'function') cb();
    });

    // Keyboard Escape to close drawers/modals
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if ($('confirm-modal-backdrop').classList.contains('open')) closeConfirm();
        else if ($('episode-modal-backdrop').classList.contains('open')) closeEpisodeModal();
        else if ($('day-sheet-backdrop').classList.contains('open')) closeDaySheet();
      }
    });
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./service-worker.js').catch((err) => {
          console.warn('Service Worker 註冊失敗：', err);
        });
      });
    }
  }

  function init() {
    applyTheme(state.settings.theme);
    bindEvents();
    renderAll();
    registerServiceWorker();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
