(function () {
  'use strict';

  var STORAGE_KEY = 'cap-ingenieur-ia.data';
  var SCHEMA_VERSION = 1;
  var DEFAULT_ROUTE = 'aujourdhui';
  var WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  var ROUTES = {
    aujourdhui: { screen: 'today', title: "Aujourd'hui" },
    planning: { screen: 'schedule', title: 'Emploi du temps' },
    focus: { screen: 'focus', title: 'Focus' },
    'feuille-de-route': { screen: 'roadmap', title: 'Feuille de route IA' },
    progres: { screen: 'progress', title: 'Progrès' }
  };
  var TASK_CATEGORIES = {
    study: { label: 'Étude', className: 'category-study' },
    learn: { label: 'À apprendre', className: 'category-learn' },
    project: { label: 'Projet', className: 'category-project' },
    other: { label: 'Autre', className: 'category-other' }
  };
  var MAX_TASKS = 6;
  var MAX_PRIORITIES = 3;

  var refs = {};
  var state = null;
  var storageAvailable = false;
  var currentDayKey = '';
  var currentRoute = '';
  var editingTaskId = null;
  var selectedWeekday = null;
  var editingBlockId = null;
  var blockFormOpen = false;
  var lastScheduleSignature = '';
  var selectedFocusTaskId = null;
  var audioContext = null;
  var focusOverlayIsOpen = false;
  var lastFocusBeforeOverlay = null;
  var focusStrictAlertBlockId = null;
  var lastFocusBeforeStrictAlert = null;
  var whySaveTimer = null;
  var midnightTimer = null;
  var pendingToast = null;
  var mediaQuery = null;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  function init() {
    cacheRefs();
    detectStorage();
    state = loadState();
    currentDayKey = dateKey(new Date());
    var strictDisabledNow = applyStrictModeState(false);
    selectedWeekday = new Date().getDay();
    mediaQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

    setupTheme();
    setupWhyField();
    setupTasks();
    setupSchedule();
    setupFocus();
    setupStrictMode();
    setupReview();
    setupRoadmap();
    setupProgressScreen();
    setupNavigation();
    setupDayWatcher();
    setupStorageSync();
    renderDate();
    renderToday();
    renderTodaySchedule();
    renderPlanning();
    renderFocus();
    renderStrictUI();
    renderReview();
    renderRoadmap();
    renderProgressScreen();
    syncFocusTimer(true);

    if (!storageAvailable) {
      if (refs.storageWarning) refs.storageWarning.hidden = false;
      setSaveStatus('memory');
      showToast('Le stockage local est indisponible : les données ne seront pas conservées.', 'error');
    } else {
      setSaveStatus('idle');
      if (pendingToast) {
        showToast(pendingToast.message, pendingToast.type);
        pendingToast = null;
      }
    }

    if (strictDisabledNow) {
      showToast('Mode strict désactivé, comme demandé la veille.', 'info');
    }

    var initialRoute = getRouteFromHash();
    setHash(initialRoute, true);
    renderRoute(initialRoute, { focus: false, scroll: false });

    window.addEventListener('pagehide', flushPendingSave);
  }

  function cacheRefs() {
    refs.themeToggle = document.getElementById('theme-toggle');
    refs.todayDate = document.getElementById('today-date');
    refs.weekChip = document.getElementById('week-chip');
    refs.todayStrictChip = document.getElementById('today-strict-chip');
    refs.todayBlocksSummary = document.getElementById('today-blocks-summary');
    refs.todayBlockList = document.getElementById('today-block-list');
    refs.todayBlockEmpty = document.getElementById('today-block-empty');
    refs.topbarDate = document.getElementById('topbar-date');
    refs.whyInput = document.getElementById('why-input');
    refs.whyCount = document.getElementById('why-count');
    refs.saveIndicator = document.getElementById('save-indicator');
    refs.saveStatus = document.getElementById('save-status');
    refs.storageWarning = document.getElementById('storage-warning');
    refs.toastRegion = document.getElementById('toast-region');
    refs.screens = Array.prototype.slice.call(document.querySelectorAll('[data-screen]'));
    refs.navLinks = Array.prototype.slice.call(document.querySelectorAll('[data-nav]'));

    refs.prioritySlots = document.getElementById('priority-slots');
    refs.prioritiesCount = document.getElementById('priorities-count');
    refs.priorityHint = document.getElementById('priority-hint');
    refs.tasksCount = document.getElementById('tasks-count');
    refs.taskForm = document.getElementById('task-form');
    refs.taskFormHeading = document.getElementById('task-form-heading');
    refs.taskFormError = document.getElementById('task-form-error');
    refs.taskSubmit = document.getElementById('task-submit');
    refs.taskCancelEdit = document.getElementById('task-cancel-edit');
    refs.taskTitle = document.getElementById('task-title');
    refs.taskCategory = document.getElementById('task-category');
    refs.taskDuration = document.getElementById('task-duration');
    refs.taskFirstAction = document.getElementById('task-first-action');
    refs.taskPriority = document.getElementById('task-priority');
    refs.taskPriorityHint = document.getElementById('task-priority-hint');
    refs.taskFormCount = document.getElementById('task-form-count');
    refs.taskLimitBanner = document.getElementById('task-limit-banner');
    refs.strictTaskBanner = document.getElementById('strict-task-banner');
    refs.taskList = document.getElementById('task-list');
    refs.taskEmpty = document.getElementById('task-empty');
    refs.taskLiveStatus = document.getElementById('task-live-status');
    refs.taskRowTemplate = document.getElementById('task-row-template');
    refs.progressBar = document.getElementById('day-progress');
    refs.progressFill = document.getElementById('day-progress-fill');
    refs.progressPercent = document.getElementById('day-progress-percent');
    refs.summaryTasks = document.getElementById('summary-tasks');
    refs.summaryPriorities = document.getElementById('summary-priorities');
    refs.summaryRemaining = document.getElementById('summary-remaining');

    refs.nowStatus = document.getElementById('now-status');
    refs.nowSubject = document.getElementById('now-subject');
    refs.nowTime = document.getElementById('now-time');
    refs.nowCountdown = document.getElementById('now-countdown');
    refs.nowCountdownValue = document.getElementById('now-countdown-value');
    refs.nowNote = document.getElementById('now-note');
    refs.nowActions = document.getElementById('now-actions');
    refs.nextSubject = document.getElementById('next-subject');
    refs.nextTime = document.getElementById('next-time');
    refs.nextCountdown = document.getElementById('next-countdown');
    refs.todayOpenPlanning = document.getElementById('today-open-planning');

    refs.weekTabs = document.getElementById('week-tabs');
    refs.planningDayTitle = document.getElementById('planning-day-title');
    refs.planningDayDate = document.getElementById('planning-day-date');
    refs.planningDayCount = document.getElementById('planning-day-count');
    refs.planningTodayChip = document.getElementById('planning-today-chip');
    refs.planningStrictBanner = document.getElementById('planning-strict-banner');
    refs.planningAddButton = document.getElementById('planning-add-button');
    refs.planningBlocks = document.getElementById('planning-blocks');
    refs.planningEmpty = document.getElementById('planning-empty');
    refs.blockFormWrap = document.getElementById('block-form-wrap');
    refs.blockForm = document.getElementById('block-form');
    refs.blockFormHeading = document.getElementById('block-form-heading');
    refs.blockFormDay = document.getElementById('block-form-day');
    refs.blockSubmit = document.getElementById('block-submit');
    refs.blockCancel = document.getElementById('block-cancel');
    refs.blockSubject = document.getElementById('block-subject');
    refs.blockStart = document.getElementById('block-start');
    refs.blockEnd = document.getElementById('block-end');
    refs.blockFormError = document.getElementById('block-form-error');
    refs.planningExport = document.getElementById('planning-export');
    refs.exportHint = document.getElementById('export-hint');

    refs.focusPill = document.getElementById('focus-pill');
    refs.focusPillTime = document.getElementById('focus-pill-time');
    refs.focusSetup = document.getElementById('focus-setup');
    refs.focusModeChip = document.getElementById('focus-mode-chip');
    refs.focusModeInputs = Array.prototype.slice.call(document.querySelectorAll('input[name="focus-mode"]'));
    refs.focusTaskSelect = document.getElementById('focus-task-select');
    refs.focusTaskHint = document.getElementById('focus-task-hint');
    refs.focusAddTask = document.getElementById('focus-add-task');
    refs.focusStart = document.getElementById('focus-start');
    refs.focusSession = document.getElementById('focus-session');
    refs.focusPhaseBadge = document.getElementById('focus-phase-badge');
    refs.focusSessionMode = document.getElementById('focus-session-mode');
    refs.focusTaskTitle = document.getElementById('focus-task-title');
    refs.focusTaskCategory = document.getElementById('focus-task-category');
    refs.focusTaskDuration = document.getElementById('focus-task-duration');
    refs.focusFirstAction = document.getElementById('focus-first-action');
    refs.focusTime = document.getElementById('focus-time');
    refs.focusProgressFill = document.getElementById('focus-progress-fill');
    refs.focusStatus = document.getElementById('focus-status');
    refs.focusControls = document.getElementById('focus-controls');
    refs.focusSound = document.getElementById('focus-sound');
    refs.focusTodayTotal = document.getElementById('focus-today-total');
    refs.focusSessionCount = document.getElementById('focus-session-count');
    refs.focusCategoryStats = document.getElementById('focus-category-stats');
    refs.focusStatsEmpty = document.getElementById('focus-stats-empty');
    refs.parkingForm = document.getElementById('parking-form');
    refs.parkingInput = document.getElementById('parking-input');
    refs.parkingError = document.getElementById('parking-error');
    refs.parkingCount = document.getElementById('parking-count');
    refs.distractionList = document.getElementById('distraction-list');
    refs.distractionEmpty = document.getElementById('distraction-empty');

    refs.focusOverlay = document.getElementById('focus-overlay');
    refs.focusOverlayTitle = document.getElementById('focus-overlay-title');
    refs.focusOverlayClose = document.getElementById('focus-overlay-close');
    refs.overlayPhase = document.getElementById('overlay-phase');
    refs.overlayTask = document.getElementById('overlay-task');
    refs.overlayCategory = document.getElementById('overlay-category');
    refs.overlayDuration = document.getElementById('overlay-duration');
    refs.overlayFirst = document.getElementById('overlay-first');
    refs.overlayTime = document.getElementById('overlay-time');
    refs.overlayProgressFill = document.getElementById('overlay-progress-fill');
    refs.overlayStatus = document.getElementById('overlay-status');
    refs.overlayActions = document.getElementById('overlay-actions');
    refs.overlayParkingForm = document.getElementById('overlay-parking-form');
    refs.overlayParkingInput = document.getElementById('overlay-parking-input');
    refs.overlayParkingCount = document.getElementById('overlay-parking-count');
    refs.overlayLive = document.getElementById('overlay-live');

    refs.strictStatusBadge = document.getElementById('strict-status-badge');
    refs.strictDescription = document.getElementById('strict-description');
    refs.strictPending = document.getElementById('strict-pending');
    refs.strictPendingDate = document.getElementById('strict-pending-date');
    refs.strictPendingReason = document.getElementById('strict-pending-reason');
    refs.strictCancelDisable = document.getElementById('strict-cancel-disable');
    refs.strictEnable = document.getElementById('strict-enable');
    refs.strictDisable = document.getElementById('strict-disable');

    refs.strictAlert = document.getElementById('strict-alert');
    refs.strictAlertSubject = document.getElementById('strict-alert-subject');
    refs.strictAlertTime = document.getElementById('strict-alert-time');
    refs.strictAlertElapsed = document.getElementById('strict-alert-elapsed');
    refs.strictAlertStart = document.getElementById('strict-alert-start');
    refs.strictAlertExcuse = document.getElementById('strict-alert-excuse');

    refs.yesterdayPriorities = document.getElementById('yesterday-priorities');
    refs.reviewForm = document.getElementById('review-form');
    refs.reviewLearned = document.getElementById('review-learned');
    refs.reviewBlocked = document.getElementById('review-blocked');
    refs.reviewPriority1 = document.getElementById('review-priority-1');
    refs.reviewPriority2 = document.getElementById('review-priority-2');
    refs.reviewPriority3 = document.getElementById('review-priority-3');
    refs.reviewStatusChip = document.getElementById('review-status-chip');
    refs.reviewSavedHint = document.getElementById('review-saved-hint');

    refs.roadmapProgressCount = document.getElementById('roadmap-progress-count');
    refs.roadmapProgress = document.getElementById('roadmap-progress');
    refs.roadmapProgressFill = document.getElementById('roadmap-progress-fill');
    refs.roadmapList = document.getElementById('roadmap-list');
    refs.roadmapEmpty = document.getElementById('roadmap-empty');

    refs.statStreak = document.getElementById('stat-streak');
    refs.statFocus = document.getElementById('stat-focus');
    refs.statTaskRate = document.getElementById('stat-task-rate');
    refs.statTaskDetail = document.getElementById('stat-task-detail');
    refs.statMissed = document.getElementById('stat-missed');
    refs.weekRange = document.getElementById('week-range');
    refs.weekGrid = document.getElementById('week-grid');
    refs.progressTrackingNote = document.getElementById('progress-tracking-note');
    refs.reportCount = document.getElementById('report-count');
    refs.reportMostFrequent = document.getElementById('report-most-frequent');
    refs.reportHistory = document.getElementById('report-history');
    refs.reportEmpty = document.getElementById('report-empty');
    refs.restDaySelect = document.getElementById('rest-day-select');
    refs.dataExportButton = document.getElementById('data-export-button');
    refs.dataImportButton = document.getElementById('data-import-button');
    refs.dataImportInput = document.getElementById('data-import-input');
  }

  function detectStorage() {
    try {
      var testKey = '__cap_ingenieur_ia_test__';
      window.localStorage.setItem(testKey, '1');
      window.localStorage.removeItem(testKey);
      storageAvailable = true;
    } catch (error) {
      storageAvailable = false;
    }
  }

  function defaultState() {
    var now = Date.now();
    return {
      schemaVersion: SCHEMA_VERSION,
      createdAt: now,
      updatedAt: now,
      settings: {
        theme: null,
        soundEnabled: false,
        strictMode: false,
        strictDisableAt: null,
        strictDisableReason: '',
        restDay: 0,
        focusMode: '25',
        focusSound: true
      },
      why: '',
      days: {},
      schedule: createExampleSchedule(),
      focusTimer: null,
      roadmap: createDefaultRoadmap(),
      focusSessions: [],
      distractions: [],
      reportReasons: []
    };
  }

  function isObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function makeBlockId() {
    return 'block_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function makeLocalId(prefix) {
    return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function isDateKey(value) {
    return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
  }

  function normalizeFocusTimer(raw) {
    if (!isObject(raw)) return null;

    var status = raw.status;
    if (status !== 'running' && status !== 'paused' && status !== 'completed') {
      return null;
    }

    var phase = raw.phase === 'break' ? 'break' : 'focus';
    var mode = raw.mode === '50' ? '50' : '25';
    var focusMinutes = mode === '50' ? 50 : 25;
    var breakMinutes = mode === '50' ? 10 : 5;
    var now = Date.now();
    var timer = Object.assign({}, raw);

    timer.id = typeof raw.id === 'string' && raw.id ? raw.id : makeLocalId('focus');
    timer.source = raw.source === 'juste5' ? 'juste5' : 'focus';
    timer.mode = mode;
    timer.focusMinutes = focusMinutes;
    timer.breakMinutes = breakMinutes;
    timer.phase = phase;
    timer.status = status;
    timer.taskId = typeof raw.taskId === 'string' ? raw.taskId : '';
    timer.taskTitle = typeof raw.taskTitle === 'string' ? raw.taskTitle : '';
    timer.category = TASK_CATEGORIES[raw.category] ? raw.category : 'other';
    timer.firstAction = typeof raw.firstAction === 'string' ? raw.firstAction : '';
    timer.startedAt = typeof raw.startedAt === 'number' && isFinite(raw.startedAt) ? raw.startedAt : now;
    timer.dayKey = isDateKey(raw.dayKey) ? raw.dayKey : dateKey(new Date(timer.startedAt));
    timer.completedAt = typeof raw.completedAt === 'number' && isFinite(raw.completedAt)
      ? raw.completedAt
      : null;

    var phaseMinutes = phase === 'focus' ? focusMinutes : breakMinutes;
    var defaultDuration = timer.source === 'juste5' ? 5 * 60000 : phaseMinutes * 60000;
    var duration = Number(raw.phaseDurationMs);
    timer.phaseDurationMs = isFinite(duration) && duration > 0
      ? duration
      : defaultDuration;

    var remaining = Number(raw.remainingMs);
    timer.remainingMs = isFinite(remaining) && remaining >= 0
      ? Math.min(remaining, timer.phaseDurationMs)
      : timer.phaseDurationMs;

    var endsAt = Number(raw.endsAt);
    if (status === 'running') {
      timer.endsAt = isFinite(endsAt) && endsAt > 0 ? endsAt : now + timer.remainingMs;
      timer.remainingMs = Math.max(0, timer.endsAt - now);
    } else {
      timer.endsAt = null;
      if (status === 'completed') {
        timer.remainingMs = 0;
      }
    }

    timer.logged = raw.logged === true;
    return timer;
  }

  function createDefaultRoadmap() {
    var definitions = [
      ['Python', 'Bases, structures, fonctions, fichiers et environnements.', 'study'],
      ['Git', 'Commits, branches, dépôts distants et résolution de conflits.', 'study'],
      ['Algèbre linéaire', 'Vecteurs, matrices, espaces vectoriels et valeurs propres.', 'study'],
      ['Probabilités', 'Variables aléatoires, distributions, espérance et variance.', 'study'],
      ['Statistiques', 'Statistiques descriptives, estimation, tests et régression.', 'study'],
      ['Calcul', 'Dérivées, intégrales, règle de chaîne et optimisation.', 'study'],
      ['Manipulation de données', 'NumPy, pandas, nettoyage et visualisation.', 'study'],
      ['Machine learning', 'Modèles, entraînement, validation et évaluation.', 'study'],
      ['Deep learning', 'Réseaux de neurones, PyTorch, CNN, RNN et régularisation.', 'study'],
      ['LLM et RAG', 'Transformers, embeddings, recherche et génération augmentée.', 'study'],
      ['Déploiement et MLOps', 'API, conteneurs, suivi, monitoring et mise en production.', 'study'],
      ['Projets de portfolio', 'Projets complets, documentation et mise en ligne.', 'project']
    ];
    var now = Date.now();

    return definitions.map(function (definition, index) {
      return {
        id: makeLocalId('roadmap'),
        title: definition[0],
        description: definition[1],
        category: definition[2],
        done: false,
        doneAt: null,
        order: index,
        createdAt: now + index,
        updatedAt: now + index
      };
    });
  }

  function normalizeRoadmapStep(raw, index) {
    var step = isObject(raw) ? Object.assign({}, raw) : {};
    var now = Date.now();

    step.id = typeof step.id === 'string' && step.id ? step.id : makeLocalId('roadmap');
    step.title = typeof step.title === 'string' && step.title.trim() ? step.title : 'Étape ' + (index + 1);
    step.description = typeof step.description === 'string' ? step.description : '';
    step.category = TASK_CATEGORIES[step.category] ? step.category : 'study';
    step.done = step.done === true;
    step.doneAt = step.done && typeof step.doneAt === 'number' && isFinite(step.doneAt)
      ? step.doneAt
      : null;
    step.order = typeof step.order === 'number' && isFinite(step.order) ? step.order : index;
    step.createdAt = typeof step.createdAt === 'number' && isFinite(step.createdAt)
      ? step.createdAt
      : now + index;
    step.updatedAt = typeof step.updatedAt === 'number' && isFinite(step.updatedAt)
      ? step.updatedAt
      : step.createdAt;

    if (step.done && !step.doneAt) {
      step.doneAt = step.updatedAt;
    }

    return step;
  }

  function normalizeRoadmap(raw) {
    if (!Array.isArray(raw) || raw.length === 0) {
      return createDefaultRoadmap();
    }

    return raw.filter(isObject).map(normalizeRoadmapStep).sort(function (a, b) {
      return a.order - b.order;
    });
  }

  function normalizeReview(raw) {
    var review = isObject(raw) ? Object.assign({}, raw) : {};
    var priorities = Array.isArray(review.tomorrowPriorities)
      ? review.tomorrowPriorities.slice(0, 3)
      : [];

    while (priorities.length < 3) {
      priorities.push('');
    }

    review.learned = typeof review.learned === 'string' ? review.learned : '';
    review.blocked = typeof review.blocked === 'string' ? review.blocked : '';
    review.tomorrowPriorities = priorities.map(function (priority) {
      return typeof priority === 'string' ? priority : '';
    });
    review.updatedAt = typeof review.updatedAt === 'number' && isFinite(review.updatedAt)
      ? review.updatedAt
      : null;

    return review;
  }

  function normalizeReportReason(raw) {
    var report = isObject(raw) ? Object.assign({}, raw) : {};
    var now = Date.now();

    report.id = typeof report.id === 'string' && report.id ? report.id : makeLocalId('report');
    report.taskId = typeof report.taskId === 'string' ? report.taskId : '';
    report.taskTitle = typeof report.taskTitle === 'string' ? report.taskTitle : '';
    report.category = TASK_CATEGORIES[report.category] ? report.category : 'other';
    report.reason = typeof report.reason === 'string' ? report.reason : '';
    report.fromDayKey = isDateKey(report.fromDayKey) ? report.fromDayKey : null;
    report.toDayKey = isDateKey(report.toDayKey) ? report.toDayKey : null;
    report.createdAt = typeof report.createdAt === 'number' && isFinite(report.createdAt)
      ? report.createdAt
      : now;

    return report;
  }

  function normalizeFocusSession(raw) {
    var session = isObject(raw) ? Object.assign({}, raw) : {};
    var now = Date.now();
    var duration = Number(session.durationSeconds);

    session.id = typeof session.id === 'string' && session.id ? session.id : makeLocalId('session');
    session.timerId = typeof session.timerId === 'string' ? session.timerId : '';
    session.taskId = typeof session.taskId === 'string' ? session.taskId : '';
    session.taskTitle = typeof session.taskTitle === 'string' ? session.taskTitle : '';
    session.category = TASK_CATEGORIES[session.category] ? session.category : 'other';
    session.mode = session.mode === '50' ? '50' : '25';
    session.durationSeconds = isFinite(duration) && duration >= 0 ? Math.round(duration) : 0;
    session.startedAt = typeof session.startedAt === 'number' && isFinite(session.startedAt)
      ? session.startedAt
      : null;
    session.endedAt = typeof session.endedAt === 'number' && isFinite(session.endedAt)
      ? session.endedAt
      : null;
    session.dayKey = isDateKey(session.dayKey)
      ? session.dayKey
      : (session.startedAt ? dateKey(new Date(session.startedAt)) : dateKey(new Date(now)));
    session.completed = session.completed === true;

    return session;
  }

  function normalizeDistraction(raw, index) {
    var distraction = isObject(raw) ? Object.assign({}, raw) : {};
    var now = Date.now();

    distraction.id = typeof distraction.id === 'string' && distraction.id
      ? distraction.id
      : makeLocalId('idea');
    distraction.text = typeof distraction.text === 'string' ? distraction.text : '';
    distraction.createdAt = typeof distraction.createdAt === 'number' && isFinite(distraction.createdAt)
      ? distraction.createdAt
      : now + (index || 0);
    distraction.done = distraction.done === true;
    distraction.doneAt = distraction.done && typeof distraction.doneAt === 'number' && isFinite(distraction.doneAt)
      ? distraction.doneAt
      : null;
    distraction.updatedAt = typeof distraction.updatedAt === 'number' && isFinite(distraction.updatedAt)
      ? distraction.updatedAt
      : distraction.createdAt;

    return distraction;
  }

  function normalizeTimeString(value) {
    if (typeof value !== 'string') return null;
    var match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
    if (!match) return null;
    return match[1].padStart(2, '0') + ':' + match[2];
  }

  function timeToMinutes(value) {
    var time = normalizeTimeString(value);
    if (!time) return null;
    var parts = time.split(':');
    return Number(parts[0]) * 60 + Number(parts[1]);
  }

  function minutesToTime(totalMinutes) {
    var value = Math.max(0, Math.min(24 * 60, Math.round(totalMinutes)));
    return pad2(Math.floor(value / 60)) + ':' + pad2(value % 60);
  }

  function makeBlock(subject, start, end) {
    var now = Date.now();
    return {
      id: makeBlockId(),
      subject: subject,
      start: start,
      end: end,
      createdAt: now,
      updatedAt: now
    };
  }

  function createExampleSchedule() {
    var schedule = [[], [], [], [], [], [], []];
    var common = [
      { subject: 'Mathématiques', start: '06:30', end: '07:30' },
      { subject: 'Python et machine learning', start: '18:00', end: '19:30' },
      { subject: 'Révision', start: '21:00', end: '21:30' }
    ];

    for (var day = 1; day <= 5; day += 1) {
      schedule[day] = common.map(function (item) {
        return makeBlock(item.subject, item.start, item.end);
      });
    }

    schedule[6] = [makeBlock('Projet pratique', '09:00', '12:00')];
    schedule[0] = [makeBlock('Bilan et préparation de la semaine', '17:00', '18:00')];
    return schedule;
  }

  function normalizeBlock(raw) {
    var block = isObject(raw) ? Object.assign({}, raw) : {};
    var start = normalizeTimeString(block.start);
    var end = normalizeTimeString(block.end);
    var startMinutes = start ? timeToMinutes(start) : null;
    var endMinutes = end ? timeToMinutes(end) : null;

    if (startMinutes === null || endMinutes === null || startMinutes >= endMinutes || endMinutes > 22 * 60) {
      return null;
    }

    var now = Date.now();
    block.id = typeof block.id === 'string' && block.id.trim() ? block.id : makeBlockId();
    block.subject = typeof block.subject === 'string' ? block.subject : '';
    block.start = start;
    block.end = end;
    block.createdAt = typeof block.createdAt === 'number' && isFinite(block.createdAt)
      ? block.createdAt
      : now;
    block.updatedAt = typeof block.updatedAt === 'number' && isFinite(block.updatedAt)
      ? block.updatedAt
      : block.createdAt;

    return block;
  }

  function normalizeSchedule(raw) {
    if (raw === null || typeof raw === 'undefined') {
      return createExampleSchedule();
    }

    var schedule = [[], [], [], [], [], [], []];

    if (Array.isArray(raw) || isObject(raw)) {
      for (var day = 0; day < 7; day += 1) {
        var blocks = Array.isArray(raw[day]) ? raw[day] : [];
        schedule[day] = blocks.map(normalizeBlock).filter(Boolean);
      }
      return schedule;
    }

    return createExampleSchedule();
  }

  function normalizeBlockRecord(raw) {
    var record = isObject(raw) ? Object.assign({}, raw) : {};
    record.done = record.done === true;
    record.doneAt = record.done && typeof record.doneAt === 'number' && isFinite(record.doneAt)
      ? record.doneAt
      : null;
    record.excused = record.excused === true;
    record.reason = typeof record.reason === 'string' ? record.reason : '';
    record.excusedAt = record.excused && typeof record.excusedAt === 'number' && isFinite(record.excusedAt)
      ? record.excusedAt
      : null;
    record.started = record.started === true;
    record.startedAt = record.started && typeof record.startedAt === 'number' && isFinite(record.startedAt)
      ? record.startedAt
      : null;
    record.updatedAt = typeof record.updatedAt === 'number' && isFinite(record.updatedAt)
      ? record.updatedAt
      : null;
    if (record.done && !record.doneAt) {
      record.doneAt = record.updatedAt || null;
    }
    if (record.started && !record.startedAt) {
      record.startedAt = record.updatedAt || null;
    }
    return record;
  }

  function normalizeTask(raw, index) {
    var task = isObject(raw) ? Object.assign({}, raw) : {};
    var now = Date.now();
    var duration = Number(task.duration);

    task.id = typeof task.id === 'string' && task.id.trim() ? task.id : createTaskId();
    task.title = typeof task.title === 'string' ? task.title : '';
    task.category = TASK_CATEGORIES[task.category] ? task.category : 'other';
    task.duration = isFinite(duration) && duration > 0 ? Math.round(duration) : 25;
    task.firstAction = typeof task.firstAction === 'string' ? task.firstAction : '';
    task.priority = task.priority === true;
    task.done = task.done === true;
    task.createdAt = typeof task.createdAt === 'number' && isFinite(task.createdAt)
      ? task.createdAt
      : now + (index || 0);
    task.updatedAt = typeof task.updatedAt === 'number' && isFinite(task.updatedAt)
      ? task.updatedAt
      : task.createdAt;
    task.completedAt = task.done
      ? (typeof task.completedAt === 'number' && isFinite(task.completedAt) ? task.completedAt : task.updatedAt)
      : null;
    task.reports = Array.isArray(task.reports) ? task.reports : [];
    task.subtasks = Array.isArray(task.subtasks) ? task.subtasks : [];
    task.roadmapId = typeof task.roadmapId === 'string' ? task.roadmapId : null;
    task.fromReviewDate = isDateKey(task.fromReviewDate) ? task.fromReviewDate : null;

    return task;
  }

  function normalizeDay(raw) {
    var source = isObject(raw) ? raw : {};
    var day = Object.assign({}, source);

    day.tasks = Array.isArray(source.tasks)
      ? source.tasks.filter(isObject).map(function (task, index) {
        return normalizeTask(task, index);
      })
      : [];

    var blocks = isObject(source.blocks) ? source.blocks : {};
    var normalizedBlocks = {};
    Object.keys(blocks).forEach(function (blockId) {
      normalizedBlocks[blockId] = normalizeBlockRecord(blocks[blockId]);
    });
    day.blocks = normalizedBlocks;
    day.scheduleSnapshot = Array.isArray(source.scheduleSnapshot)
      ? source.scheduleSnapshot.filter(isObject).map(normalizeBlock).filter(Boolean)
      : null;
    day.review = normalizeReview(source.review);

    return day;
  }

  function normalizeState(raw) {
    var base = defaultState();
    var source = isObject(raw) ? raw : {};
    var data = Object.assign({}, base, source);
    var settings = isObject(source.settings) ? source.settings : {};

    data.settings = Object.assign({}, base.settings, settings);
    data.why = typeof source.why === 'string' ? source.why : '';

    var sourceDays = isObject(source.days) ? source.days : {};
    var normalizedDays = {};
    Object.keys(sourceDays).forEach(function (dayKey) {
      normalizedDays[dayKey] = normalizeDay(sourceDays[dayKey]);
    });
    data.days = normalizedDays;

    data.schedule = normalizeSchedule(source.schedule);
    data.roadmap = normalizeRoadmap(source.roadmap);
    data.focusSessions = Array.isArray(source.focusSessions)
      ? source.focusSessions.filter(isObject).map(normalizeFocusSession)
      : [];
    data.distractions = Array.isArray(source.distractions)
      ? source.distractions.filter(isObject).map(normalizeDistraction)
      : [];
    data.focusTimer = normalizeFocusTimer(source.focusTimer);
    data.reportReasons = Array.isArray(source.reportReasons)
      ? source.reportReasons.filter(isObject).map(normalizeReportReason)
      : [];
    data.createdAt = typeof source.createdAt === 'number' && isFinite(source.createdAt) ? source.createdAt : base.createdAt;
    data.updatedAt = typeof source.updatedAt === 'number' && isFinite(source.updatedAt) ? source.updatedAt : base.updatedAt;

    if (data.settings.theme !== 'light' && data.settings.theme !== 'dark') {
      data.settings.theme = null;
    }
    if (typeof data.settings.soundEnabled !== 'boolean') {
      data.settings.soundEnabled = false;
    }
    if (typeof data.settings.strictMode !== 'boolean') {
      data.settings.strictMode = false;
    }
    if (typeof data.settings.strictDisableReason !== 'string') {
      data.settings.strictDisableReason = '';
    }
    if (data.settings.strictDisableAt !== null && !isDateKey(data.settings.strictDisableAt)) {
      data.settings.strictDisableAt = null;
    }

    var restDay = Number(data.settings.restDay);
    data.settings.restDay = restDay >= 0 && restDay <= 6 ? Math.floor(restDay) : 0;
    data.settings.focusMode = data.settings.focusMode === '50' ? '50' : '25';
    if (typeof data.settings.focusSound !== 'boolean') {
      data.settings.focusSound = true;
    }
    data.schemaVersion = SCHEMA_VERSION;

    return data;
  }

  function loadState() {
    if (!storageAvailable) {
      return defaultState();
    }

    var raw;
    try {
      raw = window.localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      storageAvailable = false;
      return defaultState();
    }

    if (!raw) {
      var fresh = defaultState();
      writeState(fresh, { touch: false, quiet: true });
      return fresh;
    }

    try {
      var parsed = JSON.parse(raw);
      if (!isObject(parsed)) {
        throw new Error('Format inattendu');
      }
      var normalized = normalizeState(parsed);
      var serialized = JSON.stringify(normalized);
      if (serialized !== raw) {
        writeState(normalized, { touch: false, quiet: true });
      }
      return normalized;
    } catch (error) {
      try {
        window.localStorage.setItem(STORAGE_KEY + '.corrupt.' + Date.now(), raw);
      } catch (backupError) {}

      var replacement = defaultState();
      writeState(replacement, { touch: false, quiet: true });
      pendingToast = {
        message: 'Les données enregistrées étaient illisibles. Une sauvegarde de secours a été créée.',
        type: 'error'
      };
      return replacement;
    }
  }

  function writeState(data, options) {
    options = options || {};
    if (options.touch !== false) {
      data.updatedAt = Date.now();
    }

    if (!storageAvailable) {
      if (!options.quiet) setSaveStatus('memory');
      return false;
    }

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      if (!options.quiet) setSaveStatus('saved');
      return true;
    } catch (error) {
      setSaveStatus('error');
      if (!options.quiet) {
        showToast("Impossible d'enregistrer : le stockage du navigateur est plein ou bloqué.", 'error');
      }
      return false;
    }
  }

  function saveState(options) {
    if (!state) return false;
    return writeState(state, options || {});
  }

  function setSaveStatus(kind) {
    if (!refs.saveIndicator || !refs.saveStatus) return;

    refs.saveIndicator.classList.remove('is-saving', 'is-error', 'is-memory');

    if (kind === 'memory' || !storageAvailable) {
      refs.saveIndicator.classList.add('is-memory');
      refs.saveStatus.textContent = 'Mode mémoire — non sauvegardé';
      return;
    }

    if (kind === 'saving') {
      refs.saveIndicator.classList.add('is-saving');
      refs.saveStatus.textContent = 'Enregistrement…';
      return;
    }

    if (kind === 'error') {
      refs.saveIndicator.classList.add('is-error');
      refs.saveStatus.textContent = 'Sauvegarde impossible';
      return;
    }

    if (kind === 'saved') {
      refs.saveStatus.textContent = 'Enregistré à ' + formatTime(new Date());
      return;
    }

    refs.saveStatus.textContent = 'Données chargées';
  }

  function getPreferredTheme() {
    if (state && state.settings && (state.settings.theme === 'light' || state.settings.theme === 'dark')) {
      return state.settings.theme;
    }
    return mediaQuery && mediaQuery.matches ? 'dark' : 'light';
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);

    var meta = document.getElementById('theme-color');
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#0b110e' : '#f1f4f0');
    }

    if (refs.themeToggle) {
      var label = theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre';
      refs.themeToggle.setAttribute('aria-label', label);
      refs.themeToggle.setAttribute('title', label);
    }
  }

  function setupTheme() {
    applyTheme(getPreferredTheme());

    if (!refs.themeToggle) return;

    refs.themeToggle.addEventListener('click', function () {
      var next = getPreferredTheme() === 'dark' ? 'light' : 'dark';
      state.settings.theme = next;
      applyTheme(next);
      saveState();
    });

    if (mediaQuery) {
      var onSystemThemeChange = function () {
        if (state && state.settings.theme === null) {
          applyTheme(getPreferredTheme());
        }
      };

      if (typeof mediaQuery.addEventListener === 'function') {
        mediaQuery.addEventListener('change', onSystemThemeChange);
      } else if (typeof mediaQuery.addListener === 'function') {
        mediaQuery.addListener(onSystemThemeChange);
      }
    }
  }

  function setupWhyField() {
    if (!refs.whyInput) return;

    refs.whyInput.value = state.why;
    updateWhyCount();

    refs.whyInput.addEventListener('input', function () {
      state.why = refs.whyInput.value;
      updateWhyCount();
      setSaveStatus('saving');
      window.clearTimeout(whySaveTimer);
      whySaveTimer = window.setTimeout(function () {
        whySaveTimer = null;
        saveState();
      }, 500);
    });

    refs.whyInput.addEventListener('blur', function () {
      window.clearTimeout(whySaveTimer);
      whySaveTimer = null;
      saveState();
    });
  }

  function updateWhyCount() {
    if (refs.whyCount && refs.whyInput) {
      refs.whyCount.textContent = String(refs.whyInput.value.length);
    }
  }

  function renderWhy() {
    if (!refs.whyInput) return;
    if (document.activeElement !== refs.whyInput) {
      refs.whyInput.value = state.why;
      updateWhyCount();
    }
  }

  function flushPendingSave() {
    if (!state || !whySaveTimer) return;
    window.clearTimeout(whySaveTimer);
    whySaveTimer = null;
    saveState();
  }

  function createTaskId() {
    return 'task_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function getDayData(dayKey, create) {
    var day = state.days[dayKey];
    if (!isObject(day)) {
      if (!create) return null;
      day = normalizeDay({ tasks: [] });
      state.days[dayKey] = day;
    }
    if (!Array.isArray(day.tasks)) {
      day.tasks = [];
    }
    return day;
  }

  function getCurrentTasks() {
    var day = getDayData(currentDayKey, false);
    return day ? day.tasks : [];
  }

  function findTask(tasks, taskId) {
    for (var i = 0; i < tasks.length; i += 1) {
      if (tasks[i].id === taskId) return tasks[i];
    }
    return null;
  }

  function sortTasks(tasks) {
    return tasks.slice().sort(function (a, b) {
      if (a.priority !== b.priority) return a.priority ? -1 : 1;
      if (a.done !== b.done) return a.done ? 1 : -1;
      return (a.createdAt || 0) - (b.createdAt || 0);
    });
  }

  function formatDuration(minutes) {
    var value = Math.max(0, Math.round(Number(minutes) || 0));
    if (value < 60) return value + ' min';
    var hours = Math.floor(value / 60);
    var rest = value % 60;
    return hours + ' h' + (rest ? ' ' + pad2(rest) : '');
  }

  function createIcon(name, extraClass) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'icon' + (extraClass ? ' ' + extraClass : ''));
    svg.setAttribute('aria-hidden', 'true');
    var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#i-' + name);
    svg.appendChild(use);
    return svg;
  }

  function renderToday() {
    if (!state) return;
    var tasks = getCurrentTasks();

    if (editingTaskId && !findTask(tasks, editingTaskId)) {
      editingTaskId = null;
      resetTaskFormFields();
    }

    renderPriorities(tasks);
    renderTaskList(tasks);
    renderProgress(tasks);
    renderTaskFormState(tasks);
  }

  function renderPriorities(tasks) {
    if (!refs.prioritySlots) return;

    var priorities = tasks.filter(function (task) {
      return task.priority;
    });

    if (refs.prioritiesCount) {
      refs.prioritiesCount.textContent = priorities.length + ' / ' + MAX_PRIORITIES;
    }

    while (refs.prioritySlots.firstChild) {
      refs.prioritySlots.removeChild(refs.prioritySlots.firstChild);
    }

    for (var index = 0; index < MAX_PRIORITIES; index += 1) {
      var task = priorities[index];
      var slot = document.createElement('article');
      slot.className = 'priority-slot';

      if (!task) {
        slot.classList.add('is-empty');
        var emptyTop = document.createElement('div');
        emptyTop.className = 'priority-slot-top';
        var emptyRank = document.createElement('span');
        emptyRank.className = 'priority-rank';
        emptyRank.textContent = String(index + 1);
        var emptyLabel = document.createElement('span');
        emptyLabel.className = 'priority-empty-label';
        emptyLabel.textContent = 'Libre';
        emptyTop.appendChild(emptyRank);
        emptyTop.appendChild(emptyLabel);

        var emptyTitle = document.createElement('p');
        emptyTitle.className = 'priority-empty-title';
        emptyTitle.textContent = 'Priorité libre';
        var emptyNote = document.createElement('p');
        emptyNote.className = 'priority-empty-note';
        emptyNote.textContent = index === 0
          ? 'Coche l’étoile d’une tâche pour la placer ici.'
          : 'Emplacement disponible.';

        slot.appendChild(emptyTop);
        slot.appendChild(emptyTitle);
        slot.appendChild(emptyNote);
        refs.prioritySlots.appendChild(slot);
        continue;
      }

      slot.setAttribute('data-task-id', task.id);
      if (task.done) slot.classList.add('is-done');

      var top = document.createElement('div');
      top.className = 'priority-slot-top';
      var rank = document.createElement('span');
      rank.className = 'priority-rank';
      rank.textContent = String(index + 1);

      var actions = document.createElement('div');
      actions.className = 'priority-slot-actions';

      var check = document.createElement('button');
      check.type = 'button';
      check.className = 'task-check';
      check.setAttribute('data-action', 'toggle');
      check.setAttribute('aria-pressed', task.done ? 'true' : 'false');
      check.setAttribute('aria-label', (task.done ? 'Rouvrir' : 'Terminer') + ' la tâche ' + (task.title || 'sans titre'));
      var checkBox = document.createElement('span');
      checkBox.className = 'task-check-box';
      checkBox.appendChild(createIcon('check', 'check-icon'));
      check.appendChild(checkBox);

      var star = document.createElement('button');
      star.type = 'button';
      star.className = 'icon-button icon-button--small task-priority is-active';
      star.setAttribute('data-action', 'priority');
      star.setAttribute('aria-pressed', 'true');
      star.setAttribute('aria-label', 'Retirer la tâche ' + (task.title || 'sans titre') + ' des priorités');
      star.appendChild(createIcon('star'));

      actions.appendChild(check);
      actions.appendChild(star);
      top.appendChild(rank);
      top.appendChild(actions);

      var title = document.createElement('h3');
      title.className = 'priority-title';
      title.textContent = task.title || 'Tâche sans titre';

      var meta = document.createElement('p');
      meta.className = 'priority-meta';
      meta.appendChild(createCategoryChip(task.category));
      var duration = document.createElement('span');
      duration.textContent = formatDuration(task.duration);
      meta.appendChild(duration);

      if (task.done) {
        var completed = document.createElement('span');
        completed.textContent = task.completedAt
          ? 'Terminée à ' + formatTime(new Date(task.completedAt))
          : 'Terminée';
        meta.appendChild(completed);
      }

      slot.appendChild(top);
      slot.appendChild(title);
      slot.appendChild(meta);

      if (task.firstAction) {
        var first = document.createElement('p');
        first.className = 'priority-first';
        var firstLabel = document.createElement('span');
        firstLabel.className = 'priority-first-label';
        firstLabel.textContent = 'Démarrer : ';
        first.appendChild(firstLabel);
        first.appendChild(document.createTextNode(task.firstAction));
        slot.appendChild(first);
      }

      refs.prioritySlots.appendChild(slot);
    }

    if (refs.priorityHint) {
      if (priorities.length >= MAX_PRIORITIES) {
        refs.priorityHint.textContent = 'Trois priorités maximum. Retire une étoile avant d’en ajouter une autre.';
      } else if (!priorities.length) {
        refs.priorityHint.textContent = tasks.length
          ? 'Coche « Priorité du jour » dans le formulaire ou clique sur l’étoile d’une tâche.'
          : 'Ajoute une tâche puis coche « Priorité du jour » pour la placer ici.';
      } else {
        var free = MAX_PRIORITIES - priorities.length;
        refs.priorityHint.textContent = free + (free > 1 ? ' places disponibles dans tes priorités.' : ' place disponible dans tes priorités.');
      }
    }

    renderYesterdayPriorities(tasks);
  }

  function createCategoryChip(category) {
    var info = TASK_CATEGORIES[category] || TASK_CATEGORIES.other;
    var chip = document.createElement('span');
    chip.className = 'category-chip ' + info.className;
    chip.textContent = info.label;
    return chip;
  }

  function renderTaskList(tasks) {
    if (!refs.taskList || !refs.taskRowTemplate) return;

    if (refs.tasksCount) {
      refs.tasksCount.textContent = tasks.length + ' / ' + MAX_TASKS;
    }

    while (refs.taskList.firstChild) {
      refs.taskList.removeChild(refs.taskList.firstChild);
    }

    if (refs.taskEmpty) {
      refs.taskEmpty.hidden = tasks.length > 0;
    }

    var strict = isStrictModeActive();

    sortTasks(tasks).forEach(function (task) {
      var row = refs.taskRowTemplate.content.firstElementChild.cloneNode(true);
      var info = TASK_CATEGORIES[task.category] || TASK_CATEGORIES.other;
      var reportCount = Array.isArray(task.reports) ? task.reports.length : 0;

      row.setAttribute('data-task-id', task.id);
      if (task.done) row.classList.add('is-done');

      row.querySelector('.task-title').textContent = task.title || 'Tâche sans titre';
      row.querySelector('.task-priority-badge').hidden = !task.priority;

      var reportBadge = row.querySelector('.task-report-badge');
      if (reportBadge) {
        reportBadge.hidden = reportCount === 0;
        reportBadge.textContent = reportCount + (reportCount > 1 ? ' reports' : ' report');
        reportBadge.classList.toggle('is-limit', reportCount >= 2);
      }

      var chip = row.querySelector('.category-chip');
      chip.textContent = info.label;
      chip.classList.add(info.className);

      row.querySelector('.task-duration').textContent = formatDuration(task.duration);

      var completed = row.querySelector('.task-completed');
      if (task.done) {
        completed.hidden = false;
        completed.textContent = task.completedAt
          ? 'Terminée à ' + formatTime(new Date(task.completedAt))
          : 'Terminée';
      } else {
        completed.hidden = true;
        completed.textContent = '';
      }

      row.querySelector('.task-first-text').textContent = task.firstAction || 'Aucune première action définie.';

      var check = row.querySelector('[data-action="toggle"]');
      check.setAttribute('aria-pressed', task.done ? 'true' : 'false');
      check.setAttribute('aria-label', (task.done ? 'Rouvrir' : 'Terminer') + ' la tâche ' + (task.title || 'sans titre'));

      var priorityButton = row.querySelector('[data-action="priority"]');
      priorityButton.classList.toggle('is-active', task.priority);
      priorityButton.setAttribute('aria-pressed', task.priority ? 'true' : 'false');
      priorityButton.setAttribute('aria-label', task.priority
        ? 'Retirer la tâche ' + (task.title || 'sans titre') + ' des priorités'
        : 'Marquer la tâche ' + (task.title || 'sans titre') + ' comme priorité');

      row.querySelector('[data-action="edit"]').setAttribute('aria-label', 'Modifier la tâche ' + (task.title || 'sans titre'));

      var deleteButton = row.querySelector('[data-action="delete"]');
      deleteButton.hidden = strict;
      deleteButton.setAttribute('aria-label', 'Supprimer la tâche ' + (task.title || 'sans titre'));

      var reportButton = row.querySelector('[data-action="report"]');
      if (reportButton) {
        reportButton.hidden = !strict || task.done;
        reportButton.textContent = reportCount >= 2 ? 'Découper' : 'Reporter';
        reportButton.setAttribute('aria-label', reportCount >= 2
          ? 'Découper la tâche ' + (task.title || 'sans titre') + ' en sous-tâches de 25 minutes maximum'
          : 'Reporter la tâche ' + (task.title || 'sans titre') + ' avec une raison');
      }

      var justFive = row.querySelector('[data-action="juste5"]');
      if (justFive) {
        justFive.hidden = task.done;
        justFive.setAttribute('aria-label', 'Juste 5 minutes sur la tâche ' + (task.title || 'sans titre'));
      }

      refs.taskList.appendChild(row);
    });
  }

  function renderProgress(tasks) {
    var total = tasks.length;
    var done = tasks.filter(function (task) { return task.done; }).length;
    var priorities = tasks.filter(function (task) { return task.priority; });
    var prioritiesDone = priorities.filter(function (task) { return task.done; }).length;
    var remaining = tasks.reduce(function (sum, task) {
      return sum + (task.done ? 0 : (Number(task.duration) || 0));
    }, 0);
    var percent = total ? Math.round((done / total) * 100) : 0;

    if (refs.progressFill) refs.progressFill.style.width = percent + '%';
    if (refs.progressPercent) refs.progressPercent.textContent = percent + ' %';
    if (refs.summaryTasks) refs.summaryTasks.textContent = done + ' / ' + total;
    if (refs.summaryPriorities) refs.summaryPriorities.textContent = prioritiesDone + ' / ' + priorities.length;
    if (refs.summaryRemaining) refs.summaryRemaining.textContent = formatDuration(remaining);

    if (refs.progressBar) {
      refs.progressBar.setAttribute('aria-valuenow', String(percent));
      refs.progressBar.setAttribute('aria-valuetext', total
        ? 'Tâches terminées : ' + done + ' sur ' + total + ', ' + percent + ' %'
        : 'Aucune tâche pour le moment');
    }
  }

  function renderTaskFormState(tasks) {
    if (!refs.taskForm) return;

    var editingTask = editingTaskId ? findTask(tasks, editingTaskId) : null;
    if (editingTaskId && !editingTask) {
      editingTaskId = null;
      resetTaskFormFields();
    }

    var atLimit = !editingTaskId && tasks.length >= MAX_TASKS;
    refs.taskForm.hidden = atLimit;

    if (refs.taskLimitBanner) {
      refs.taskLimitBanner.hidden = !atLimit;
      var limitCopy = refs.taskLimitBanner.querySelector('p');
      if (limitCopy) {
        limitCopy.innerHTML = isStrictModeActive()
          ? '<strong>Limite de 6 tâches atteinte.</strong> Reporte une tâche avec une raison pour libérer une place.'
          : '<strong>Limite de 6 tâches atteinte.</strong> Concentre-toi sur ces tâches, ou supprime-en une pour la remplacer.';
      }
    }
    if (refs.taskFormHeading) refs.taskFormHeading.textContent = editingTaskId ? 'Modifier la tâche' : 'Ajouter une tâche';
    if (refs.taskSubmit) refs.taskSubmit.textContent = editingTaskId ? 'Enregistrer' : 'Ajouter la tâche';
    if (refs.taskCancelEdit) refs.taskCancelEdit.hidden = !editingTaskId;
    if (refs.taskFormCount) refs.taskFormCount.textContent = tasks.length + ' / ' + MAX_TASKS + ' tâches aujourd’hui';

    var priorityCount = tasks.filter(function (task) { return task.priority; }).length;
    if (refs.taskPriority) {
      var disablePriority = priorityCount >= MAX_PRIORITIES && !(editingTask && editingTask.priority);
      refs.taskPriority.disabled = disablePriority;
      if (disablePriority && refs.taskPriority.checked) {
        refs.taskPriority.checked = false;
      }
    }

    if (refs.taskPriorityHint) {
      refs.taskPriorityHint.textContent = priorityCount >= MAX_PRIORITIES && !(editingTask && editingTask.priority)
        ? '3 priorités déjà choisies aujourd’hui.'
        : priorityCount + ' / 3 priorités choisies.';
    }
  }

  function resetTaskFormFields() {
    editingTaskId = null;
    if (refs.taskForm) refs.taskForm.reset();
    if (refs.taskCategory) refs.taskCategory.value = 'study';
    if (refs.taskDuration) refs.taskDuration.value = '25';
    if (refs.taskPriority) refs.taskPriority.checked = false;
    clearTaskFormError();
  }

  function clearTaskFormError() {
    if (refs.taskFormError) {
      refs.taskFormError.hidden = true;
      refs.taskFormError.textContent = '';
    }

    [refs.taskTitle, refs.taskCategory, refs.taskDuration, refs.taskFirstAction, refs.taskPriority].forEach(function (field) {
      if (!field) return;
      field.classList.remove('is-invalid');
      field.removeAttribute('aria-invalid');
    });
  }

  function setTaskFormError(message, field) {
    if (refs.taskFormError) {
      refs.taskFormError.textContent = message;
      refs.taskFormError.hidden = false;
    }

    if (field) {
      field.setAttribute('aria-invalid', 'true');
      if (field.type !== 'checkbox') {
        field.classList.add('is-invalid');
      }
      field.focus();
    }
  }

  function setupTasks() {
    if (refs.taskForm) {
      refs.taskForm.addEventListener('submit', handleTaskSubmit);
      refs.taskForm.addEventListener('input', clearTaskFormError);
      refs.taskForm.addEventListener('change', clearTaskFormError);
    }

    if (refs.taskCancelEdit) {
      refs.taskCancelEdit.addEventListener('click', function () {
        resetTaskFormFields();
        renderTaskFormState(getCurrentTasks());
        if (refs.taskTitle && refs.taskForm && !refs.taskForm.hidden) {
          refs.taskTitle.focus();
        } else {
          focusNearestTask();
        }
      });
    }

    if (refs.taskList) {
      refs.taskList.addEventListener('click', handleTaskAction);
    }

    if (refs.prioritySlots) {
      refs.prioritySlots.addEventListener('click', handleTaskAction);
    }
  }

  function handleTaskSubmit(event) {
    event.preventDefault();

    var tasks = getCurrentTasks();
    var day = getDayData(currentDayKey, false);
    var editingTask = editingTaskId ? findTask(tasks, editingTaskId) : null;

    clearTaskFormError();

    if (editingTaskId && !editingTask) {
      resetTaskFormFields();
      renderToday();
      setTaskFormError('La tâche à modifier n’existe plus. Tu peux en ajouter une nouvelle.', refs.taskTitle);
      return;
    }

    if (!editingTask && tasks.length >= MAX_TASKS) {
      renderTaskFormState(tasks);
      setTaskFormError('Limite de 6 tâches atteinte pour aujourd’hui.', refs.taskTitle);
      return;
    }

    var title = refs.taskTitle.value.trim();
    var category = refs.taskCategory.value;
    var duration = Number(refs.taskDuration.value);
    var firstAction = refs.taskFirstAction.value.trim();
    var wantsPriority = refs.taskPriority.checked && !refs.taskPriority.disabled;

    if (!title) {
      setTaskFormError('Écris un titre pour la tâche.', refs.taskTitle);
      return;
    }

    if (title.length > 120) {
      setTaskFormError('Le titre ne peut pas dépasser 120 caractères.', refs.taskTitle);
      return;
    }

    if (!TASK_CATEGORIES[category]) {
      setTaskFormError('Choisis une catégorie valide.', refs.taskCategory);
      return;
    }

    if (!isFinite(duration) || duration < 5 || duration > 600 || Math.round(duration) !== duration) {
      setTaskFormError('La durée doit être un nombre entier entre 5 et 600 minutes.', refs.taskDuration);
      return;
    }

    if (!firstAction) {
      setTaskFormError('Indique une première petite action pour démarrer.', refs.taskFirstAction);
      return;
    }

    if (firstAction.length > 200) {
      setTaskFormError('La première action ne peut pas dépasser 200 caractères.', refs.taskFirstAction);
      return;
    }

    var otherPriorityCount = tasks.filter(function (task) {
      return task.priority && (!editingTask || task.id !== editingTask.id);
    }).length;

    if (wantsPriority && otherPriorityCount >= MAX_PRIORITIES) {
      setTaskFormError('Tu as déjà 3 priorités. Retire-en une avant d’en ajouter une autre.', refs.taskPriority);
      return;
    }

    if (!day) {
      day = getDayData(currentDayKey, true);
      tasks = day.tasks;
    }

    var now = Date.now();
    var savedTask;

    if (editingTask) {
      editingTask.title = title;
      editingTask.category = category;
      editingTask.duration = duration;
      editingTask.firstAction = firstAction;
      editingTask.priority = wantsPriority;
      editingTask.updatedAt = now;
      savedTask = editingTask;
    } else {
      savedTask = {
        id: createTaskId(),
        title: title,
        category: category,
        duration: duration,
        firstAction: firstAction,
        priority: wantsPriority,
        done: false,
        completedAt: null,
        createdAt: now,
        updatedAt: now,
        reports: [],
        subtasks: []
      };
      day.tasks.push(savedTask);
    }

    saveState();
    var wasEditing = !!editingTask;
    resetTaskFormFields();
    renderToday();

    if (wasEditing) {
      focusTaskAction(savedTask.id, 'edit', 'list');
      showToast('Tâche modifiée.', 'info');
    } else {
      if (!refs.taskForm.hidden) {
        refs.taskTitle.focus();
      } else {
        focusTaskAction(savedTask.id, 'toggle', 'list');
      }
      showToast('Tâche ajoutée.', 'info');
    }
  }

  function handleTaskAction(event) {
    var actionElement = event.target.closest ? event.target.closest('[data-action]') : null;
    if (!actionElement) return;

    var taskElement = actionElement.closest('[data-task-id]');
    if (!taskElement) return;

    var taskId = taskElement.getAttribute('data-task-id');
    var action = actionElement.getAttribute('data-action');
    var container = actionElement.closest('#priority-slots') ? 'priority' : 'list';
    var tasks = getCurrentTasks();
    var task = findTask(tasks, taskId);
    if (!task) return;

    if (action === 'toggle') {
      task.done = !task.done;
      task.completedAt = task.done ? Date.now() : null;
      task.updatedAt = Date.now();
      saveState();
      renderToday();
      focusTaskAction(task.id, 'toggle', container);
      setTaskLiveStatus(task.done
        ? 'Tâche terminée à ' + formatTime(new Date(task.completedAt)) + '.'
        : 'Tâche rouverte.');
      return;
    }

    if (action === 'priority') {
      if (!task.priority) {
        var priorityCount = tasks.filter(function (item) { return item.priority; }).length;
        if (priorityCount >= MAX_PRIORITIES) {
          showToast('Trois priorités maximum. Retire une étoile avant d’en ajouter une autre.', 'error');
          return;
        }
        task.priority = true;
        setTaskLiveStatus('Tâche ajoutée aux priorités.');
      } else {
        task.priority = false;
        setTaskLiveStatus('Tâche retirée des priorités.');
      }

      task.updatedAt = Date.now();
      saveState();
      renderToday();
      focusTaskAction(task.id, 'priority', container);
      return;
    }

    if (action === 'edit') {
      startEditingTask(task);
      return;
    }

    if (action === 'juste5') {
      startJusteCinq(task);
      return;
    }

    if (action === 'report') {
      if (!isStrictModeActive()) return;
      if (task.reports.length >= 2) {
        splitReportedTask(task);
      } else {
        var reportReason = window.prompt('Pourquoi reportes-tu la tâche « ' + (task.title || 'sans titre') + ' » ? La raison est obligatoire.');
        if (reportReason === null) return;
        reportReason = reportReason.trim();
        if (!reportReason) {
          showToast('Une raison écrite est obligatoire pour reporter une tâche.', 'error');
          return;
        }
        reportTaskToNextAvailableDay(task, reportReason);
      }
      return;
    }

    if (action === 'delete') {
      if (isStrictModeActive()) {
        showToast('Mode strict : termine la tâche ou reporte-la avec une raison.', 'error');
        return;
      }

      var label = task.title || 'cette tâche';
      if (!window.confirm('Supprimer définitivement la tâche « ' + label + ' » ?')) {
        return;
      }

      var day = getDayData(currentDayKey, false);
      if (day) {
        var taskIndex = day.tasks.indexOf(task);
        if (taskIndex !== -1) day.tasks.splice(taskIndex, 1);
      }

      if (editingTaskId === task.id) {
        resetTaskFormFields();
      }

      saveState();
      renderToday();
      focusNearestTask();
      showToast('Tâche supprimée.', 'info');
    }
  }

  function findReportDestination(fromDayKey) {
    var base = new Date(fromDayKey + 'T12:00:00');
    for (var offset = 1; offset <= 30; offset += 1) {
      var date = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset);
      var key = dateKey(date);
      var day = getDayData(key, false);
      var count = day && Array.isArray(day.tasks) ? day.tasks.length : 0;
      if (count < MAX_TASKS) {
        return { key: key, date: date };
      }
    }
    return null;
  }

  function reportTaskToNextAvailableDay(task, reason) {
    var destination = findReportDestination(currentDayKey);
    if (!destination) {
      showToast('Aucune journée avec assez de place dans les 30 prochains jours. Termine ou découpe une tâche.', 'error');
      return;
    }

    var currentDay = getDayData(currentDayKey, false);
    if (!currentDay) return;

    var taskIndex = currentDay.tasks.indexOf(task);
    if (taskIndex === -1) return;

    var now = Date.now();
    task.reports = Array.isArray(task.reports) ? task.reports : [];
    task.reports.push({
      dayKey: currentDayKey,
      reason: reason,
      createdAt: now,
      toDayKey: destination.key
    });
    task.priority = false;
    task.updatedAt = now;
    currentDay.tasks.splice(taskIndex, 1);

    if (!Array.isArray(state.reportReasons)) state.reportReasons = [];
    state.reportReasons.push({
      id: makeLocalId('report'),
      taskId: task.id,
      taskTitle: task.title,
      category: task.category,
      reason: reason,
      fromDayKey: currentDayKey,
      toDayKey: destination.key,
      createdAt: now
    });

    var destinationDay = getDayData(destination.key, true);
    destinationDay.tasks.push(task);

    if (editingTaskId === task.id) {
      resetTaskFormFields();
    }

    saveState();
    renderToday();
    renderFocus();
    focusNearestTask();

    var reportCount = task.reports.length;
    var destinationLabel = destination.key === getTomorrowKey()
      ? 'demain'
      : 'le ' + formatDayMonth(destination.date);
    showToast('Tâche reportée ' + destinationLabel + '. '
      + (reportCount >= 2
        ? 'Après 2 reports, elle devra être découpée en sous-tâches.'
        : 'La raison a été enregistrée.'), 'info');
  }

  function splitReportedTask(task) {
    var day = getDayData(currentDayKey, true);
    var taskCount = day.tasks.length;
    var pieceCount = Math.max(2, Math.ceil(task.duration / 25));
    var resultingCount = taskCount - 1 + pieceCount;

    if (resultingCount > MAX_TASKS) {
      var slotsNeeded = resultingCount - MAX_TASKS;
      showToast('Pas assez de place pour découper : libère ' + slotsNeeded
        + (slotsNeeded > 1 ? ' places' : ' place') + ' en reportant une autre tâche.', 'error');
      return;
    }

    var durations = [];
    var baseDuration = Math.floor(task.duration / pieceCount);
    var remainder = task.duration % pieceCount;
    for (var index = 0; index < pieceCount; index += 1) {
      durations.push(baseDuration + (index < remainder ? 1 : 0));
    }

    if (!window.confirm('Cette tâche a été reportée 2 fois. La découper en '
      + pieceCount + ' sous-tâches de ' + Math.max.apply(null, durations) + ' min maximum ?')) {
      return;
    }

    var now = Date.now();
    var newTasks = [];

    for (var part = 0; part < pieceCount; part += 1) {
      var suffix = ' — partie ' + (part + 1) + '/' + pieceCount;
      var baseTitle = task.title || 'Tâche';
      var maxTitleLength = Math.max(1, 120 - suffix.length);
      var title = baseTitle.slice(0, maxTitleLength) + suffix;
      var firstAction = part === 0
        ? (task.firstAction || 'Commencer la première partie.')
        : 'Reprendre la tâche à la partie ' + (part + 1) + ' et avancer 25 minutes maximum.';

      newTasks.push({
        id: createTaskId(),
        title: title,
        category: task.category,
        duration: durations[part],
        firstAction: firstAction.slice(0, 200),
        priority: task.priority === true && part === 0,
        done: false,
        completedAt: null,
        createdAt: now + part,
        updatedAt: now,
        reports: [],
        subtasks: []
      });
    }

    var taskIndex = day.tasks.indexOf(task);
    if (taskIndex !== -1) day.tasks.splice(taskIndex, 1);
    Array.prototype.push.apply(day.tasks, newTasks);

    if (editingTaskId === task.id) {
      resetTaskFormFields();
    }

    saveState();
    renderToday();
    renderFocus();
    focusTaskAction(newTasks[0].id, 'edit', 'list');
    showToast('Tâche découpée en ' + pieceCount + ' sous-tâches de 25 minutes maximum.', 'info');
  }

  function startEditingTask(task) {
    editingTaskId = task.id;
    clearTaskFormError();

    refs.taskTitle.value = task.title;
    refs.taskCategory.value = TASK_CATEGORIES[task.category] ? task.category : 'other';
    refs.taskDuration.value = String(task.duration);
    refs.taskFirstAction.value = task.firstAction;
    refs.taskPriority.checked = task.priority;

    renderTaskFormState(getCurrentTasks());

    if (refs.taskForm) {
      refs.taskForm.scrollIntoView({ block: 'center' });
    }

    window.setTimeout(function () {
      if (refs.taskTitle) refs.taskTitle.focus();
    }, 40);
  }

  function setTaskLiveStatus(message) {
    if (!refs.taskLiveStatus) return;
    refs.taskLiveStatus.textContent = '';
    window.setTimeout(function () {
      refs.taskLiveStatus.textContent = message;
    }, 30);
  }

  function focusTaskAction(taskId, action, container) {
    var roots = container === 'priority'
      ? [refs.prioritySlots, refs.taskList]
      : [refs.taskList, refs.prioritySlots];

    for (var rootIndex = 0; rootIndex < roots.length; rootIndex += 1) {
      var root = roots[rootIndex];
      if (!root) continue;
      var rows = root.querySelectorAll('[data-task-id]');

      for (var rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
        if (rows[rowIndex].getAttribute('data-task-id') === taskId) {
          var target = rows[rowIndex].querySelector('[data-action="' + action + '"]');
          if (target) {
            target.focus();
            return;
          }
        }
      }
    }
  }

  function focusNearestTask() {
    if (refs.taskList) {
      var firstCheck = refs.taskList.querySelector('.task-check');
      if (firstCheck) {
        firstCheck.focus();
        return;
      }
    }

    if (refs.taskForm && !refs.taskForm.hidden && refs.taskTitle) {
      refs.taskTitle.focus();
    }
  }

  function secondsSinceMidnight(date) {
    return date.getHours() * 3600 + date.getMinutes() * 60 + date.getSeconds();
  }

  function dateAtLocalTime(baseDate, time) {
    var normalized = normalizeTimeString(time);
    if (!normalized) return null;
    var parts = normalized.split(':');
    return new Date(
      baseDate.getFullYear(),
      baseDate.getMonth(),
      baseDate.getDate(),
      Number(parts[0]),
      Number(parts[1]),
      0,
      0
    );
  }

  function sortBlocks(blocks) {
    return blocks.slice().sort(function (a, b) {
      var aStart = timeToMinutes(a.start);
      var bStart = timeToMinutes(b.start);
      if (aStart !== bStart) return (aStart === null ? 0 : aStart) - (bStart === null ? 0 : bStart);
      var aEnd = timeToMinutes(a.end);
      var bEnd = timeToMinutes(b.end);
      return (aEnd === null ? 0 : aEnd) - (bEnd === null ? 0 : bEnd);
    });
  }

  function getScheduleBlocks(weekday) {
    var schedule = Array.isArray(state.schedule) ? state.schedule : [];
    var blocks = Array.isArray(schedule[weekday]) ? schedule[weekday] : [];
    return sortBlocks(blocks);
  }

  function getBlockById(weekday, blockId) {
    var blocks = getScheduleBlocks(weekday);
    for (var i = 0; i < blocks.length; i += 1) {
      if (blocks[i].id === blockId) return blocks[i];
    }
    return null;
  }

  function getBlockRecord(dayKey, blockId) {
    var day = getDayData(dayKey, false);
    if (!day || !isObject(day.blocks)) return null;
    return isObject(day.blocks[blockId]) ? day.blocks[blockId] : null;
  }

  function ensureBlockRecord(dayKey, blockId) {
    var day = getDayData(dayKey, true);
    if (!isObject(day.blocks)) day.blocks = {};
    var record = normalizeBlockRecord(day.blocks[blockId] || {});
    day.blocks[blockId] = record;
    return record;
  }

  function setBlockRecordDone(dayKey, blockId, done) {
    var record = ensureBlockRecord(dayKey, blockId);
    record.done = done;
    record.doneAt = done ? Date.now() : null;
    record.updatedAt = Date.now();
    saveState();
    return record;
  }

  function setBlockRecordStarted(dayKey, blockId) {
    var record = ensureBlockRecord(dayKey, blockId);
    record.started = true;
    record.startedAt = Date.now();
    record.updatedAt = Date.now();
    saveState();
    return record;
  }

  function setBlockRecordExcused(dayKey, blockId, reason) {
    var record = ensureBlockRecord(dayKey, blockId);
    record.excused = true;
    record.reason = reason;
    record.excusedAt = Date.now();
    record.updatedAt = Date.now();
    saveState();
    return record;
  }

  function getDateKeyOffset(offset) {
    var now = new Date();
    var date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    return dateKey(date);
  }

  function getTomorrowKey() {
    return getDateKeyOffset(1);
  }

  function isStrictModeActive() {
    if (!state || !state.settings || state.settings.strictMode !== true) return false;
    var disableAt = state.settings.strictDisableAt;
    return !disableAt || currentDayKey < disableAt;
  }

  function applyStrictModeState(announce) {
    if (!state || !state.settings) return false;
    var settings = state.settings;
    if (settings.strictMode && settings.strictDisableAt && currentDayKey >= settings.strictDisableAt) {
      settings.strictMode = false;
      settings.strictDisableAt = null;
      saveState();
      if (announce) {
        showToast('Mode strict désactivé, comme demandé la veille.', 'info');
      }
      return true;
    }
    if (!settings.strictMode && settings.strictDisableAt && currentDayKey >= settings.strictDisableAt) {
      settings.strictDisableAt = null;
      saveState();
    }
    return false;
  }

  function ensureTodayScheduleSnapshot() {
    var day = getDayData(currentDayKey, false);
    if (day && Array.isArray(day.scheduleSnapshot)) return false;

    var todayBlocks = getScheduleBlocks(new Date().getDay()).map(function (block) {
      return Object.assign({}, block);
    });
    var target = day || getDayData(currentDayKey, true);
    target.scheduleSnapshot = todayBlocks;
    return true;
  }

  function getEffectiveTodayBlocks() {
    var day = getDayData(currentDayKey, false);
    if (day && Array.isArray(day.scheduleSnapshot)) {
      return sortBlocks(day.scheduleSnapshot);
    }
    return getScheduleBlocks(new Date().getDay());
  }

  function getTodayBlockById(blockId) {
    var blocks = getEffectiveTodayBlocks();
    for (var i = 0; i < blocks.length; i += 1) {
      if (blocks[i].id === blockId) return blocks[i];
    }
    return null;
  }

  function parseDateKey(key) {
    if (!isDateKey(key)) return null;
    var parts = key.split('-');
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 12, 0, 0, 0);
  }

  function getPlanBlocksForDay(dayKey) {
    var day = getDayData(dayKey, false);
    if (day && Array.isArray(day.scheduleSnapshot)) {
      return sortBlocks(day.scheduleSnapshot);
    }

    var date = parseDateKey(dayKey);
    if (!date) return [];
    return getScheduleBlocks(date.getDay());
  }

  function freezePreviousDayPlan(previousDayKey) {
    var day = getDayData(previousDayKey, false);
    if (day && Array.isArray(day.scheduleSnapshot)) return false;

    var date = parseDateKey(previousDayKey);
    if (!date) return false;

    var blocks = getScheduleBlocks(date.getDay()).map(function (block) {
      return Object.assign({}, block);
    });
    var target = day || getDayData(previousDayKey, true);
    target.scheduleSnapshot = blocks;
    return true;
  }

  function isRestDayKey(dayKey) {
    var date = parseDateKey(dayKey);
    if (!date) return false;
    return date.getDay() === Number(state.settings.restDay);
  }

  function getTrackingStartKey() {
    var created = Number(state.createdAt);
    return dateKey(new Date(isFinite(created) ? created : Date.now()));
  }

  function isBeforeTracking(dayKey) {
    return dayKey < getTrackingStartKey();
  }

  function getDaySuccessInfo(dayKey) {
    var beforeTracking = isBeforeTracking(dayKey);
    var day = getDayData(dayKey, false);
    var tasks = day && Array.isArray(day.tasks) ? day.tasks : [];
    var priorities = tasks.filter(function (task) { return task.priority; });
    var prioritiesDone = priorities.filter(function (task) { return task.done; }).length;
    var allPrioritiesDone = priorities.length > 0 && prioritiesDone === priorities.length;
    var blocks = getPlanBlocksForDay(dayKey);
    var doneBlocks = 0;

    blocks.forEach(function (block) {
      var record = getBlockRecord(dayKey, block.id);
      if (record && record.done) doneBlocks += 1;
    });

    var blockRate = blocks.length > 0 ? doneBlocks / blocks.length : 1;
    var enoughBlocks = blocks.length === 0 || doneBlocks * 100 >= blocks.length * 80;
    var success = allPrioritiesDone && enoughBlocks;

    return {
      success: beforeTracking ? false : success,
      rest: beforeTracking ? false : isRestDayKey(dayKey),
      beforeTracking: beforeTracking,
      prioritiesCount: priorities.length,
      prioritiesDone: prioritiesDone,
      tasksCount: tasks.length,
      tasksDone: tasks.filter(function (task) { return task.done; }).length,
      blocksCount: blocks.length,
      blocksDone: doneBlocks,
      blockRate: blockRate
    };
  }

  function getCurrentStreak() {
    var todayKey = currentDayKey;
    var streak = 0;

    for (var offset = 0; offset <= 366; offset += 1) {
      var key = getDateKeyOffset(-offset);
      var info = getDaySuccessInfo(key);

      if (info.beforeTracking) break;
      if (info.rest) continue;
      if (info.success) {
        streak += 1;
        continue;
      }
      if (key === todayKey) continue;
      break;
    }

    return streak;
  }

  function hasAnyBlocks() {
    for (var day = 0; day < 7; day += 1) {
      if (getScheduleBlocks(day).length > 0) return true;
    }
    return false;
  }

  function getTodayTimeline(now) {
    var todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var nowSeconds = secondsSinceMidnight(now);
    var blocks = getEffectiveTodayBlocks();
    var current = null;
    var nextToday = null;
    var missed = [];

    blocks.forEach(function (block) {
      var startMinutes = timeToMinutes(block.start);
      var endMinutes = timeToMinutes(block.end);
      if (startMinutes === null || endMinutes === null) return;

      var startSeconds = startMinutes * 60;
      var endSeconds = endMinutes * 60;
      var record = getBlockRecord(currentDayKey, block.id);
      var done = record && record.done;
      var excused = record && record.excused;

      if (startSeconds <= nowSeconds && nowSeconds < endSeconds) {
        if (!current) {
          current = {
            block: block,
            record: record,
            startAt: dateAtLocalTime(todayStart, block.start),
            endAt: dateAtLocalTime(todayStart, block.end)
          };
        }
      } else if (startSeconds > nowSeconds && !nextToday && !done) {
        nextToday = {
          block: block,
          date: todayStart,
          startAt: dateAtLocalTime(todayStart, block.start),
          isToday: true,
          dayOffset: 0
        };
      }

      if (endSeconds <= nowSeconds && !done && !excused) {
        missed.push(block);
      }
    });

    var next = nextToday;

    if (!next) {
      for (var offset = 1; offset <= 7; offset += 1) {
        var futureDate = new Date(
          todayStart.getFullYear(),
          todayStart.getMonth(),
          todayStart.getDate() + offset
        );
        var futureBlocks = getScheduleBlocks(futureDate.getDay());
        if (futureBlocks.length > 0) {
          var futureBlock = futureBlocks[0];
          next = {
            block: futureBlock,
            date: futureDate,
            startAt: dateAtLocalTime(futureDate, futureBlock.start),
            isToday: false,
            dayOffset: offset
          };
          break;
        }
      }
    }

    return {
      current: current,
      next: next,
      missed: missed,
      blocks: blocks
    };
  }

  function getBlockStatusInfo(block, isToday, now) {
    if (!isToday) {
      return { key: 'planned', label: 'Planifié', className: 'status-planned', record: null };
    }

    var record = getBlockRecord(currentDayKey, block.id);
    if (record && record.done) {
      return { key: 'done', label: 'Fait', className: 'status-done', record: record };
    }
    if (record && record.excused) {
      return { key: 'excused', label: 'Imprévu', className: 'status-excused', record: record };
    }

    var startMinutes = timeToMinutes(block.start);
    var endMinutes = timeToMinutes(block.end);
    var nowSeconds = secondsSinceMidnight(now);

    if (startMinutes !== null && nowSeconds < startMinutes * 60) {
      return { key: 'upcoming', label: 'À venir', className: 'status-upcoming', record: record };
    }
    if (endMinutes !== null && nowSeconds < endMinutes * 60) {
      return { key: 'now', label: 'En cours', className: 'status-now', record: record };
    }
    return { key: 'missed', label: 'Manqué', className: 'status-missed', record: record };
  }

  function formatDayMonth(date) {
    try {
      return capitalize(new Intl.DateTimeFormat('fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long'
      }).format(date));
    } catch (error) {
      return capitalize(WEEKDAYS[date.getDay()]) + ' ' + date.getDate();
    }
  }

  function formatDateNoWeekday(date) {
    try {
      return capitalize(new Intl.DateTimeFormat('fr-FR', {
        day: 'numeric',
        month: 'long'
      }).format(date));
    } catch (error) {
      return date.getDate() + '/' + (date.getMonth() + 1);
    }
  }

  function formatCountdown(milliseconds) {
    var totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
    var hours = Math.floor(totalSeconds / 3600);
    var minutes = Math.floor((totalSeconds % 3600) / 60);
    var seconds = totalSeconds % 60;
    if (hours > 0) {
      return hours + ':' + pad2(minutes) + ':' + pad2(seconds);
    }
    return pad2(minutes) + ':' + pad2(seconds);
  }

  function formatNextCountdown(next, now) {
    if (!next) return '';
    var difference = next.startAt.getTime() - now.getTime();
    if (difference <= 0) return 'Commence maintenant';

    if (next.isToday) {
      var totalMinutes = Math.max(1, Math.ceil(difference / 60000));
      var hours = Math.floor(totalMinutes / 60);
      var minutes = totalMinutes % 60;
      if (hours > 0) {
        return 'Commence dans ' + hours + ' h' + (minutes ? ' ' + pad2(minutes) : '');
      }
      return 'Commence dans ' + totalMinutes + ' min';
    }

    if (next.dayOffset === 1) {
      return 'Demain à ' + next.block.start;
    }

    return 'Dans ' + next.dayOffset + ' jours';
  }

  function formatNextDayLabel(next) {
    if (next.isToday) return "Aujourd'hui";
    if (next.dayOffset === 1) return 'Demain';
    return formatDayMonth(next.date);
  }

  function buildScheduleSignature(now) {
    var timeline = getTodayTimeline(now);
    var currentKey = timeline.current
      ? timeline.current.block.id + ':' + (timeline.current.record && timeline.current.record.done ? '1' : '0')
      : '-';
    var nextKey = timeline.next
      ? dateKey(timeline.next.date) + ':' + timeline.next.block.id
      : '-';
    return currentKey + '|' + nextKey + '|' + timeline.missed.length;
  }

  function setStatusBadge(element, label, className) {
    if (!element) return;
    element.className = 'status-badge ' + className;
    element.textContent = label;
    element.hidden = false;
  }

  function hideStatusBadge(element) {
    if (!element) return;
    element.className = 'status-badge';
    element.textContent = '';
    element.hidden = true;
  }

  function renderTodaySchedule(now) {
    if (!refs.nowSubject || !refs.nextSubject) return;

    now = now || new Date();
    var timeline = getTodayTimeline(now);

    while (refs.nowActions.firstChild) {
      refs.nowActions.removeChild(refs.nowActions.firstChild);
    }

    var strict = isStrictModeActive();

    if (timeline.current) {
      var current = timeline.current;
      var currentInfo = getBlockStatusInfo(current.block, true, now);
      var currentRecord = currentInfo.record;
      var isDone = currentInfo.key === 'done';
      var isExcused = currentInfo.key === 'excused';
      var isStarted = !!(currentRecord && currentRecord.started);

      if (strict && !isDone && !isExcused && !isStarted) {
        currentInfo = { key: 'not-started', label: 'À démarrer', className: 'status-upcoming', record: currentRecord };
      }

      setStatusBadge(refs.nowStatus, currentInfo.label, currentInfo.className);
      refs.nowSubject.textContent = current.block.subject || 'Bloc sans titre';
      refs.nowTime.textContent = current.block.start + ' – ' + current.block.end
        + ' · ' + formatDuration((timeToMinutes(current.block.end) || 0) - (timeToMinutes(current.block.start) || 0));

      if (isDone || isExcused) {
        refs.nowCountdown.hidden = true;
      } else {
        refs.nowCountdown.hidden = false;
      }

      if (isDone) {
        refs.nowNote.textContent = currentRecord && currentRecord.doneAt
          ? 'Validé à ' + formatTime(new Date(currentRecord.doneAt)) + '.'
          : 'Bloc validé.';
      } else if (isExcused) {
        refs.nowNote.textContent = currentRecord && currentRecord.reason
          ? 'Imprévu : ' + currentRecord.reason
          : 'Bloc excusé aujourd’hui.';
      } else if (strict && isStarted && currentRecord && currentRecord.startedAt) {
        refs.nowNote.textContent = 'Commencé à ' + formatTime(new Date(currentRecord.startedAt))
          + '. Une seule chose à la fois.';
      } else if (strict) {
        refs.nowNote.textContent = 'Clique sur « Je commence » pour valider le début de ce bloc.';
      } else {
        refs.nowNote.textContent = 'Une seule chose à la fois : ce bloc.';
      }

      if (isDone) {
        var undoButton = document.createElement('button');
        undoButton.type = 'button';
        undoButton.className = 'btn btn--soft btn--small';
        undoButton.setAttribute('data-action', 'toggle-current');
        undoButton.setAttribute('data-block-id', current.block.id);
        undoButton.setAttribute('aria-label', 'Annuler le marquage fait du bloc ' + (current.block.subject || 'sans titre'));
        undoButton.textContent = 'Annuler le marquage';
        refs.nowActions.appendChild(undoButton);
      } else if (!isExcused) {
        if (strict && !isStarted) {
          var startButton = document.createElement('button');
          startButton.type = 'button';
          startButton.className = 'btn btn--primary btn--small';
          startButton.setAttribute('data-action', 'start-current');
          startButton.setAttribute('data-block-id', current.block.id);
          startButton.setAttribute('aria-label', 'Je commence le bloc ' + (current.block.subject || 'sans titre'));
          startButton.textContent = 'Je commence';
          refs.nowActions.appendChild(startButton);
        }

        var doneButton = document.createElement('button');
        doneButton.type = 'button';
        doneButton.className = 'btn ' + (strict && !isStarted ? 'btn--soft' : 'btn--primary') + ' btn--small';
        doneButton.setAttribute('data-action', 'toggle-current');
        doneButton.setAttribute('data-block-id', current.block.id);
        doneButton.setAttribute('aria-label', 'Marquer le bloc ' + (current.block.subject || 'sans titre') + ' comme fait');
        doneButton.appendChild(createIcon('check'));
        doneButton.appendChild(document.createTextNode('Marquer fait'));
        refs.nowActions.appendChild(doneButton);

        if (strict) {
          var excuseButton = document.createElement('button');
          excuseButton.type = 'button';
          excuseButton.className = 'btn btn--soft btn--small';
          excuseButton.setAttribute('data-action', 'excuse-current');
          excuseButton.setAttribute('data-block-id', current.block.id);
          excuseButton.setAttribute('aria-label', 'Marquer le bloc ' + (current.block.subject || 'sans titre') + ' comme imprévu');
          excuseButton.textContent = 'Imprévu';
          refs.nowActions.appendChild(excuseButton);
        }
      }
    } else {
      hideStatusBadge(refs.nowStatus);
      refs.nowSubject.textContent = 'Aucun bloc en cours';
      refs.nowTime.textContent = '';
      refs.nowCountdown.hidden = true;
      refs.nowNote.textContent = timeline.missed.length
        ? timeline.missed.length + (timeline.missed.length > 1 ? ' blocs manqués aujourd’hui.' : ' bloc manqué aujourd’hui.')
        : 'Pas de bloc en cours. Tu peux souffler ou préparer la suite.';
    }

    if (timeline.next) {
      refs.nextSubject.textContent = timeline.next.block.subject || 'Bloc sans titre';
      refs.nextTime.textContent = formatNextDayLabel(timeline.next)
        + ' · ' + timeline.next.block.start + ' – ' + timeline.next.block.end;
      refs.nextCountdown.textContent = formatNextCountdown(timeline.next, now);
    } else {
      refs.nextSubject.textContent = 'Aucun bloc planifié';
      refs.nextTime.textContent = 'Ajoute des créneaux dans l’emploi du temps.';
      refs.nextCountdown.textContent = '';
    }

    renderTodayBlockList(timeline, now);

    lastScheduleSignature = buildScheduleSignature(now);
    updateCountdowns(now);
  }

  function renderTodayBlockList(timeline, now) {
    if (!refs.todayBlockList) return;

    var blocks = timeline.blocks || [];
    var strict = isStrictModeActive();
    var missedCount = timeline.missed ? timeline.missed.length : 0;

    if (refs.todayBlocksSummary) {
      refs.todayBlocksSummary.textContent = blocks.length
        + (blocks.length > 1 ? ' blocs' : ' bloc')
        + (missedCount ? ' · ' + missedCount + (missedCount > 1 ? ' manqués' : ' manqué') : '');
    }
    if (refs.todayBlockEmpty) {
      refs.todayBlockEmpty.hidden = blocks.length > 0;
    }

    while (refs.todayBlockList.firstChild) {
      refs.todayBlockList.removeChild(refs.todayBlockList.firstChild);
    }

    blocks.forEach(function (block) {
      var info = getBlockStatusInfo(block, true, now);
      var record = info.record;
      var isDone = info.key === 'done';
      var isExcused = info.key === 'excused';
      var isStarted = !!(record && record.started);
      var isCurrent = timeline.current && timeline.current.block.id === block.id;

      if (strict && isCurrent && !isDone && !isExcused && !isStarted) {
        info = { key: 'not-started', label: 'À démarrer', className: 'status-upcoming', record: record };
      }

      var row = document.createElement('article');
      row.className = 'today-block-row';
      row.setAttribute('data-block-id', block.id);
      if (isCurrent) row.classList.add('is-current');
      if (isDone) row.classList.add('is-done');
      if (info.key === 'missed') row.classList.add('is-missed');
      if (isExcused) row.classList.add('is-excused');

      var time = document.createElement('div');
      time.className = 'today-block-time';
      var start = document.createElement('strong');
      start.textContent = block.start;
      var end = document.createElement('span');
      end.textContent = block.end;
      time.appendChild(start);
      time.appendChild(end);

      var main = document.createElement('div');
      main.className = 'today-block-main';
      var heading = document.createElement('div');
      heading.className = 'today-block-heading';
      var subject = document.createElement('strong');
      subject.className = 'today-block-subject';
      subject.textContent = block.subject || 'Bloc sans titre';
      var badge = document.createElement('span');
      badge.className = 'status-badge ' + info.className;
      badge.textContent = info.label;
      heading.appendChild(subject);
      heading.appendChild(badge);

      var meta = document.createElement('p');
      meta.className = 'today-block-meta';
      var duration = (timeToMinutes(block.end) || 0) - (timeToMinutes(block.start) || 0);
      var metaText = formatDuration(duration);
      if (isDone && record && record.doneAt) {
        metaText += ' · Fait à ' + formatTime(new Date(record.doneAt));
      } else if (isExcused && record && record.reason) {
        metaText += ' · Imprévu : ' + record.reason;
      } else if (isStarted && record && record.startedAt) {
        metaText += ' · Commencé à ' + formatTime(new Date(record.startedAt));
      } else if (info.key === 'missed') {
        metaText += ' · Non validé';
      }
      meta.textContent = metaText;

      main.appendChild(heading);
      main.appendChild(meta);

      var actions = document.createElement('div');
      actions.className = 'today-block-actions';

      if (strict && isCurrent && !isDone && !isExcused && !isStarted) {
        var startButton = document.createElement('button');
        startButton.type = 'button';
        startButton.className = 'btn btn--soft btn--tiny';
        startButton.setAttribute('data-action', 'today-block-start');
        startButton.setAttribute('data-block-id', block.id);
        startButton.textContent = 'Je commence';
        actions.appendChild(startButton);
      }

      var toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'btn btn--soft btn--tiny';
      toggle.setAttribute('data-action', 'today-block-toggle');
      toggle.setAttribute('data-block-id', block.id);
      toggle.textContent = isDone ? 'Annuler' : 'Fait';
      toggle.setAttribute('aria-label', isDone
        ? 'Annuler le marquage fait du bloc ' + (block.subject || 'sans titre')
        : 'Marquer le bloc ' + (block.subject || 'sans titre') + ' comme fait');
      actions.appendChild(toggle);

      if (strict && !isDone && !isExcused) {
        var excuse = document.createElement('button');
        excuse.type = 'button';
        excuse.className = 'btn btn--soft btn--tiny';
        excuse.setAttribute('data-action', 'today-block-excuse');
        excuse.setAttribute('data-block-id', block.id);
        excuse.textContent = 'Imprévu';
        excuse.setAttribute('aria-label', 'Marquer le bloc ' + (block.subject || 'sans titre') + ' comme imprévu');
        actions.appendChild(excuse);
      }

      row.appendChild(time);
      row.appendChild(main);
      row.appendChild(actions);
      refs.todayBlockList.appendChild(row);
    });
  }

  function updateCountdowns(now) {
    if (!refs.nowCountdownValue) return;

    now = now || new Date();
    var timeline = getTodayTimeline(now);

    if (timeline.current) {
      var record = timeline.current.record;
      var isDone = record && record.done;
      var isExcused = record && record.excused;
      if (!isDone && !isExcused) {
        refs.nowCountdown.hidden = false;
        refs.nowCountdownValue.textContent = formatCountdown(timeline.current.endAt.getTime() - now.getTime());
      } else {
        refs.nowCountdown.hidden = true;
      }
    } else {
      refs.nowCountdown.hidden = true;
    }

    refs.nextCountdown.textContent = timeline.next
      ? formatNextCountdown(timeline.next, now)
      : '';
  }

  function updateLiveSchedule(force) {
    if (!state) return;
    if (document.hidden && !force) return;

    var now = new Date();
    var signature = buildScheduleSignature(now);

    if (force || signature !== lastScheduleSignature) {
      renderTodaySchedule(now);
      if (selectedWeekday === now.getDay()) {
        renderPlanningBlocks();
      }
      if (currentRoute === 'progres') {
        renderProgressScreen();
      }
    } else {
      updateCountdowns(now);
    }
  }

  function renderWeekTabs() {
    if (!refs.weekTabs) return;

    var todayWeekday = new Date().getDay();
    var tabs = refs.weekTabs.querySelectorAll('.week-tab');

    Array.prototype.forEach.call(tabs, function (button) {
      var weekday = Number(button.getAttribute('data-weekday'));
      if (!isFinite(weekday) || weekday < 0 || weekday > 6) return;

      var count = getScheduleBlocks(weekday).length;
      var countElement = button.querySelector('.week-tab-count');
      if (countElement) countElement.textContent = String(count);
      button.setAttribute('aria-pressed', weekday === selectedWeekday ? 'true' : 'false');
      button.setAttribute('aria-label', capitalize(WEEKDAYS[weekday]) + ', '
        + count + (count > 1 ? ' blocs' : ' bloc'));
      button.classList.toggle('is-today', weekday === todayWeekday);
    });
  }

  function renderPlanning() {
    if (!refs.planningBlocks) return;

    if (selectedWeekday === null || selectedWeekday < 0 || selectedWeekday > 6) {
      selectedWeekday = new Date().getDay();
    }

    if (editingBlockId && !getBlockById(selectedWeekday, editingBlockId)) {
      resetBlockFormFields();
      editingBlockId = null;
      blockFormOpen = false;
    }

    renderWeekTabs();
    renderPlanningHeader();
    renderPlanningBlocks();
    renderBlockFormState();
    updateExportState();
  }

  function renderPlanningHeader() {
    var now = new Date();
    var blocks = getScheduleBlocks(selectedWeekday);
    var isToday = selectedWeekday === now.getDay();
    var date = getNextDateForWeekday(selectedWeekday, now);

    if (refs.planningDayTitle) {
      refs.planningDayTitle.textContent = capitalize(WEEKDAYS[selectedWeekday]);
    }
    if (refs.planningDayDate) {
      refs.planningDayDate.textContent = formatDateNoWeekday(date);
    }
    if (refs.planningTodayChip) {
      refs.planningTodayChip.hidden = !isToday;
    }
    if (refs.planningDayCount) {
      refs.planningDayCount.textContent = blocks.length + (blocks.length > 1 ? ' blocs' : ' bloc');
    }
    if (refs.planningAddButton) {
      refs.planningAddButton.hidden = blockFormOpen;
    }
  }

  function renderPlanningBlocks() {
    if (!refs.planningBlocks) return;

    var now = new Date();
    var blocks = getScheduleBlocks(selectedWeekday);
    var isToday = selectedWeekday === now.getDay();
    var strict = isStrictModeActive();
    var templateToday = isToday && strict;

    while (refs.planningBlocks.firstChild) {
      refs.planningBlocks.removeChild(refs.planningBlocks.firstChild);
    }

    if (refs.planningEmpty) {
      refs.planningEmpty.hidden = blocks.length > 0;
    }

    blocks.forEach(function (block) {
      var info = templateToday
        ? { key: 'planned', label: 'Planifié', className: 'status-planned', record: null }
        : getBlockStatusInfo(block, isToday, now);
      var row = document.createElement('article');
      row.className = 'schedule-block';
      row.setAttribute('data-block-id', block.id);

      if (info.key === 'now') row.classList.add('is-current');
      if (info.key === 'done') row.classList.add('is-done');
      if (info.key === 'missed') row.classList.add('is-missed');

      var time = document.createElement('div');
      time.className = 'block-time';
      var start = document.createElement('strong');
      start.textContent = block.start;
      var end = document.createElement('span');
      end.textContent = block.end;
      time.appendChild(start);
      time.appendChild(end);

      var main = document.createElement('div');
      main.className = 'block-main';

      var heading = document.createElement('div');
      heading.className = 'block-heading';
      var subject = document.createElement('h3');
      subject.className = 'block-subject';
      subject.textContent = block.subject || 'Bloc sans titre';
      var badge = document.createElement('span');
      badge.className = 'status-badge ' + info.className;
      badge.textContent = info.label;
      heading.appendChild(subject);
      heading.appendChild(badge);

      var duration = (timeToMinutes(block.end) || 0) - (timeToMinutes(block.start) || 0);
      var metaText = formatDuration(duration);
      if (templateToday) {
        metaText += ' · À partir de demain';
      } else {
        if (info.key === 'done' && info.record && info.record.doneAt) {
          metaText += ' · Fait à ' + formatTime(new Date(info.record.doneAt));
        } else if (info.key === 'missed') {
          metaText += ' · Non validé';
        } else if (info.key === 'excused' && info.record && info.record.reason) {
          metaText += ' · ' + info.record.reason;
        }
        if (!isToday) {
          metaText += ' · Chaque semaine';
        }
      }

      var meta = document.createElement('p');
      meta.className = 'block-meta';
      meta.textContent = metaText;

      main.appendChild(heading);
      main.appendChild(meta);

      var actions = document.createElement('div');
      actions.className = 'block-actions';

      var canToggle = isToday && !strict;
      if (canToggle) {
        var toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'btn btn--soft btn--small';
        toggle.setAttribute('data-action', 'toggle');
        toggle.setAttribute('data-block-id', block.id);
        if (info.key !== 'done') {
          toggle.appendChild(createIcon('check'));
        }
        toggle.appendChild(document.createTextNode(info.key === 'done' ? 'Annuler' : 'Marquer fait'));
        toggle.setAttribute('aria-label', info.key === 'done'
          ? 'Annuler le marquage fait du bloc ' + (block.subject || 'sans titre')
          : 'Marquer le bloc ' + (block.subject || 'sans titre') + ' comme fait');
        actions.appendChild(toggle);
      }

      var edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'icon-button icon-button--small';
      edit.setAttribute('data-action', 'edit');
      edit.setAttribute('data-block-id', block.id);
      edit.setAttribute('aria-label', 'Modifier le bloc ' + (block.subject || 'sans titre'));
      edit.appendChild(createIcon('edit'));
      actions.appendChild(edit);

      var remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'icon-button icon-button--small icon-button--danger';
      remove.setAttribute('data-action', 'delete');
      remove.setAttribute('data-block-id', block.id);
      remove.setAttribute('aria-label', 'Supprimer le bloc ' + (block.subject || 'sans titre'));
      remove.appendChild(createIcon('trash'));
      actions.appendChild(remove);

      row.appendChild(time);
      row.appendChild(main);
      row.appendChild(actions);
      refs.planningBlocks.appendChild(row);
    });
  }

  function renderBlockFormState() {
    if (!refs.blockFormWrap) return;

    refs.blockFormWrap.hidden = !blockFormOpen;
    if (refs.planningAddButton) {
      refs.planningAddButton.hidden = blockFormOpen;
    }

    if (!blockFormOpen) return;

    var date = getNextDateForWeekday(selectedWeekday, new Date());
    if (refs.blockFormHeading) {
      refs.blockFormHeading.textContent = editingBlockId ? 'Modifier le bloc' : 'Ajouter un bloc';
    }
    if (refs.blockSubmit) {
      refs.blockSubmit.textContent = editingBlockId ? 'Enregistrer' : 'Ajouter le bloc';
    }
    if (refs.blockFormDay) {
      refs.blockFormDay.textContent = 'Bloc du ' + WEEKDAYS[selectedWeekday] + ' · ' + formatDateNoWeekday(date);
    }
  }

  function resetBlockFormFields() {
    if (refs.blockForm) refs.blockForm.reset();
    if (refs.blockSubject) refs.blockSubject.value = '';
    if (refs.blockStart) refs.blockStart.value = '09:00';
    if (refs.blockEnd) refs.blockEnd.value = '10:00';
    clearBlockFormError();
  }

  function resetBlockForm() {
    blockFormOpen = false;
    editingBlockId = null;
    resetBlockFormFields();
  }

  function clearBlockFormError() {
    if (refs.blockFormError) {
      refs.blockFormError.hidden = true;
      refs.blockFormError.textContent = '';
    }

    [refs.blockSubject, refs.blockStart, refs.blockEnd].forEach(function (field) {
      if (!field) return;
      field.classList.remove('is-invalid');
      field.removeAttribute('aria-invalid');
    });
  }

  function setBlockFormError(message, field) {
    if (refs.blockFormError) {
      refs.blockFormError.textContent = message;
      refs.blockFormError.hidden = false;
    }

    if (field) {
      field.classList.add('is-invalid');
      field.setAttribute('aria-invalid', 'true');
      field.focus();
    }
  }

  function findFreeBlockTimes(blocks) {
    var duration = 60;

    for (var start = 6 * 60; start <= 22 * 60 - duration; start += 30) {
      var end = start + duration;
      var overlaps = blocks.some(function (block) {
        var blockStart = timeToMinutes(block.start);
        var blockEnd = timeToMinutes(block.end);
        if (blockStart === null || blockEnd === null) return false;
        return blockStart < end && blockEnd > start;
      });

      if (!overlaps) {
        return { start: minutesToTime(start), end: minutesToTime(end) };
      }
    }

    return { start: '09:00', end: '10:00' };
  }

  function getNextDateForWeekday(weekday, fromDate) {
    var base = fromDate || new Date();
    var date = new Date(base.getFullYear(), base.getMonth(), base.getDate());
    var offset = (weekday - date.getDay() + 7) % 7;
    date.setDate(date.getDate() + offset);
    return date;
  }

  function setupSchedule() {
    if (refs.weekTabs) {
      refs.weekTabs.addEventListener('click', function (event) {
        var button = event.target.closest ? event.target.closest('.week-tab') : null;
        if (!button) return;

        var weekday = Number(button.getAttribute('data-weekday'));
        if (!isFinite(weekday) || weekday < 0 || weekday > 6) return;

        if (weekday !== selectedWeekday) {
          selectedWeekday = weekday;
          resetBlockForm();
          renderPlanning();
        }
      });
    }

    if (refs.planningAddButton) {
      refs.planningAddButton.addEventListener('click', openAddBlockForm);
    }

    if (refs.blockForm) {
      refs.blockForm.addEventListener('submit', handleBlockSubmit);
      refs.blockForm.addEventListener('input', clearBlockFormError);
      refs.blockForm.addEventListener('change', clearBlockFormError);
      refs.blockForm.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && blockFormOpen) {
          event.preventDefault();
          closeBlockForm();
        }
      });
    }

    if (refs.blockCancel) {
      refs.blockCancel.addEventListener('click', closeBlockForm);
    }

    if (refs.planningBlocks) {
      refs.planningBlocks.addEventListener('click', handlePlanningBlockAction);
    }

    if (refs.planningExport) {
      refs.planningExport.addEventListener('click', exportScheduleIcs);
    }

    if (refs.nowActions) {
      refs.nowActions.addEventListener('click', handleNowAction);
    }

    if (refs.todayBlockList) {
      refs.todayBlockList.addEventListener('click', handleTodayBlockAction);
    }

    if (refs.todayOpenPlanning) {
      refs.todayOpenPlanning.addEventListener('click', function () {
        selectedWeekday = new Date().getDay();
        resetBlockForm();
        renderPlanning();
      });
    }

    window.setInterval(function () {
      updateLiveSchedule(false);
      updateStrictBlockAlert();
    }, 1000);
  }

  function openAddBlockForm() {
    resetBlockFormFields();
    editingBlockId = null;
    blockFormOpen = true;

    var free = findFreeBlockTimes(getScheduleBlocks(selectedWeekday));
    if (refs.blockSubject) refs.blockSubject.value = '';
    if (refs.blockStart) refs.blockStart.value = free.start;
    if (refs.blockEnd) refs.blockEnd.value = free.end;

    renderPlanning();

    if (refs.blockFormWrap) {
      refs.blockFormWrap.scrollIntoView({ block: 'center' });
    }
    window.setTimeout(function () {
      if (refs.blockSubject) refs.blockSubject.focus();
    }, 40);
  }

  function startEditingBlock(blockId) {
    var block = getBlockById(selectedWeekday, blockId);
    if (!block) return;

    editingBlockId = blockId;
    blockFormOpen = true;
    clearBlockFormError();

    refs.blockSubject.value = block.subject;
    refs.blockStart.value = block.start;
    refs.blockEnd.value = block.end;

    renderPlanning();

    if (refs.blockFormWrap) {
      refs.blockFormWrap.scrollIntoView({ block: 'center' });
    }
    window.setTimeout(function () {
      if (refs.blockSubject) refs.blockSubject.focus();
    }, 40);
  }

  function closeBlockForm() {
    resetBlockForm();
    renderPlanning();
    if (refs.planningAddButton) {
      refs.planningAddButton.focus();
    }
  }

  function handleBlockSubmit(event) {
    event.preventDefault();

    var blocks = getScheduleBlocks(selectedWeekday);
    var editingBlock = editingBlockId ? getBlockById(selectedWeekday, editingBlockId) : null;
    clearBlockFormError();

    if (editingBlockId && !editingBlock) {
      closeBlockForm();
      showToast('Ce bloc n’existe plus.', 'error');
      return;
    }

    var subject = refs.blockSubject.value.trim();
    var start = normalizeTimeString(refs.blockStart.value);
    var end = normalizeTimeString(refs.blockEnd.value);
    var startMinutes = start ? timeToMinutes(start) : null;
    var endMinutes = end ? timeToMinutes(end) : null;

    if (!subject) {
      setBlockFormError('Indique une matière ou une activité.', refs.blockSubject);
      return;
    }

    if (subject.length > 80) {
      setBlockFormError('Le nom du bloc ne peut pas dépasser 80 caractères.', refs.blockSubject);
      return;
    }

    if (startMinutes === null || endMinutes === null) {
      setBlockFormError('Choisis une heure de début et une heure de fin.', refs.blockStart);
      return;
    }

    if (startMinutes >= endMinutes) {
      setBlockFormError('L’heure de fin doit être après l’heure de début.', refs.blockEnd);
      return;
    }

    if (endMinutes > 22 * 60) {
      setBlockFormError('Aucun bloc ne peut se terminer après 22:00.', refs.blockEnd);
      return;
    }

    var conflict = null;
    blocks.forEach(function (block) {
      if (editingBlock && block.id === editingBlock.id) return;
      var blockStart = timeToMinutes(block.start);
      var blockEnd = timeToMinutes(block.end);
      if (blockStart === null || blockEnd === null) return;
      if (blockStart < endMinutes && blockEnd > startMinutes) {
        conflict = block;
      }
    });

    if (conflict) {
      setBlockFormError('Ce bloc chevauche « ' + (conflict.subject || 'un bloc existant')
        + ' » (' + conflict.start + ' – ' + conflict.end + ').', refs.blockStart);
      return;
    }

    var strictToday = isStrictModeActive() && selectedWeekday === new Date().getDay();
    if (strictToday) {
      ensureTodayScheduleSnapshot();
    }

    var now = Date.now();
    var savedBlock;

    if (editingBlock) {
      editingBlock.subject = subject;
      editingBlock.start = start;
      editingBlock.end = end;
      editingBlock.updatedAt = now;
      savedBlock = editingBlock;
    } else {
      savedBlock = makeBlock(subject, start, end);
      if (!Array.isArray(state.schedule[selectedWeekday])) {
        state.schedule[selectedWeekday] = [];
      }
      state.schedule[selectedWeekday].push(savedBlock);
    }

    saveState();
    blockFormOpen = false;
    editingBlockId = null;
    resetBlockFormFields();
    renderScheduleAll();
    showToast(strictToday
      ? 'Bloc enregistré. Le planning d’aujourd’hui reste inchangé.'
      : (editingBlock ? 'Bloc modifié.' : 'Bloc ajouté.'), 'info');
    focusPlanningBlockAction(savedBlock.id, 'edit');
  }

  function toggleBlockDone(dayKey, blockId) {
    var record = getBlockRecord(dayKey, blockId);
    var nextDone = !(record && record.done);
    setBlockRecordDone(dayKey, blockId, nextDone);
    return nextDone;
  }

  function handlePlanningBlockAction(event) {
    var actionElement = event.target.closest ? event.target.closest('[data-action]') : null;
    if (!actionElement) return;

    var row = actionElement.closest('[data-block-id]');
    if (!row) return;

    var blockId = row.getAttribute('data-block-id');
    var action = actionElement.getAttribute('data-action');
    var block = getBlockById(selectedWeekday, blockId);
    if (!block) return;

    if (action === 'toggle') {
      if (selectedWeekday !== new Date().getDay()) return;
      var nowDone = toggleBlockDone(currentDayKey, blockId);
      renderScheduleAll();
      focusPlanningBlockAction(blockId, 'toggle');
      showToast(nowDone
        ? 'Bloc marqué fait à ' + formatTime(new Date()) + '.'
        : 'Marquage du bloc annulé.', 'info');
      return;
    }

    if (action === 'edit') {
      startEditingBlock(blockId);
      return;
    }

    if (action === 'delete') {
      if (!window.confirm('Supprimer le bloc « ' + (block.subject || 'sans titre') + ' » ?')) {
        return;
      }

      var strictToday = isStrictModeActive() && selectedWeekday === new Date().getDay();
      if (strictToday) {
        ensureTodayScheduleSnapshot();
      }

      var dayBlocks = Array.isArray(state.schedule[selectedWeekday]) ? state.schedule[selectedWeekday] : [];
      var blockIndex = dayBlocks.indexOf(block);
      if (blockIndex !== -1) dayBlocks.splice(blockIndex, 1);
      if (editingBlockId === blockId) {
        resetBlockForm();
      }

      saveState();
      renderScheduleAll();
      showToast(strictToday
        ? 'Bloc supprimé. Le planning d’aujourd’hui reste inchangé.'
        : 'Bloc supprimé.', 'info');
      if (refs.planningAddButton) refs.planningAddButton.focus();
    }
  }

  function handleNowAction(event) {
    var actionElement = event.target.closest ? event.target.closest('[data-action]') : null;
    if (!actionElement) return;

    var action = actionElement.getAttribute('data-action');
    if (action !== 'toggle-current' && action !== 'start-current' && action !== 'excuse-current') {
      return;
    }

    var blockId = actionElement.getAttribute('data-block-id');
    var block = getTodayBlockById(blockId);
    if (!block) return;

    if (action === 'start-current') {
      startBlockNow(currentDayKey, blockId);
      return;
    }

    if (action === 'excuse-current') {
      requestBlockExcuse(blockId);
      return;
    }

    var nowDone = toggleBlockDone(currentDayKey, blockId);
    renderScheduleAll();
    focusCurrentAction();
    showToast(nowDone
      ? 'Bloc marqué fait à ' + formatTime(new Date()) + '.'
      : 'Marquage du bloc annulé.', 'info');
  }

  function handleTodayBlockAction(event) {
    var actionElement = event.target.closest ? event.target.closest('[data-action]') : null;
    if (!actionElement) return;

    var row = actionElement.closest('[data-block-id]');
    if (!row) return;

    var blockId = row.getAttribute('data-block-id');
    var action = actionElement.getAttribute('data-action');

    if (action === 'today-block-start') {
      startBlockNow(currentDayKey, blockId);
      return;
    }

    if (action === 'today-block-excuse') {
      requestBlockExcuse(blockId);
      return;
    }

    if (action === 'today-block-toggle') {
      var nowDone = toggleBlockDone(currentDayKey, blockId);
      renderScheduleAll();
      var refreshed = refs.todayBlockList.querySelector(
        '[data-block-id="' + blockId + '"] [data-action="today-block-toggle"]'
      );
      if (refreshed) refreshed.focus();
      showToast(nowDone
        ? 'Bloc marqué fait à ' + formatTime(new Date()) + '.'
        : 'Marquage du bloc annulé.', 'info');
    }
  }

  function focusPlanningBlockAction(blockId, action) {
    if (!refs.planningBlocks) return;
    var rows = refs.planningBlocks.querySelectorAll('[data-block-id]');
    for (var i = 0; i < rows.length; i += 1) {
      if (rows[i].getAttribute('data-block-id') === blockId) {
        var target = rows[i].querySelector('[data-action="' + action + '"]');
        if (target) target.focus();
        return;
      }
    }
  }

  function focusCurrentAction() {
    if (!refs.nowActions) return;
    var target = refs.nowActions.querySelector('[data-action="toggle-current"]');
    if (target) target.focus();
  }

  function renderScheduleAll() {
    lastScheduleSignature = '';
    renderTodaySchedule();
    renderPlanning();
    updateStrictBlockAlert();
  }

  function updateExportState() {
    if (!refs.planningExport) return;

    var hasBlocks = hasAnyBlocks();
    refs.planningExport.disabled = !hasBlocks;
    if (refs.exportHint) {
      refs.exportHint.textContent = hasBlocks
        ? 'Rappel 10 minutes avant, répété chaque semaine.'
        : 'Ajoute au moins un bloc pour activer l’export.';
    }
  }

  function exportScheduleIcs() {
    if (!hasAnyBlocks()) {
      showToast('Ajoute au moins un bloc avant d’exporter.', 'error');
      return;
    }

    try {
      var content = buildIcsContent(new Date());
      downloadTextFile(content, 'cap-ingenieur-ia-planning.ics', 'text/calendar;charset=utf-8');
      showToast('Planning exporté. Importe le fichier .ics dans Google Agenda.', 'info');
    } catch (error) {
      showToast('L’export du planning a échoué.', 'error');
    }
  }

  function buildIcsContent(now) {
    var lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Cap Ingenieur IA//Planning//FR',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'X-WR-CALNAME:Cap Ingénieur IA'
    ];
    var order = [1, 2, 3, 4, 5, 6, 0];

    order.forEach(function (weekday) {
      getScheduleBlocks(weekday).forEach(function (block) {
        var startAt = getNextOccurrenceDate(weekday, block.start, now);
        if (!startAt) return;

        var duration = (timeToMinutes(block.end) || 0) - (timeToMinutes(block.start) || 0);
        var endAt = new Date(startAt.getTime() + duration * 60000);
        var subject = block.subject || 'Bloc sans titre';

        lines.push('BEGIN:VEVENT');
        lines.push('UID:' + block.id + '@cap-ingenieur-ia.local');
        lines.push('DTSTAMP:' + formatIcsUtcDateTime(now));
        lines.push('DTSTART:' + formatIcsLocalDateTime(startAt));
        lines.push('DTEND:' + formatIcsLocalDateTime(endAt));
        lines.push('RRULE:FREQ=WEEKLY');
        lines.push('SUMMARY:' + escapeIcsText(subject));
        lines.push('DESCRIPTION:' + escapeIcsText('Bloc planifié dans Cap Ingénieur IA.'));
        lines.push('BEGIN:VALARM');
        lines.push('ACTION:DISPLAY');
        lines.push('DESCRIPTION:' + escapeIcsText('Rappel : ' + subject));
        lines.push('TRIGGER:-PT10M');
        lines.push('END:VALARM');
        lines.push('END:VEVENT');
        lines.push('');
      });
    });

    lines.push('END:VCALENDAR');
    return lines.map(foldIcsLine).join('\r\n') + '\r\n';
  }

  function getNextOccurrenceDate(weekday, startTime, now) {
    var time = normalizeTimeString(startTime);
    if (!time) return null;

    var date = getNextDateForWeekday(weekday, now);
    var parts = time.split(':');
    date.setHours(Number(parts[0]), Number(parts[1]), 0, 0);

    if (date.getTime() <= now.getTime()) {
      date.setDate(date.getDate() + 7);
    }

    return date;
  }

  function formatIcsLocalDateTime(date) {
    return date.getFullYear()
      + pad2(date.getMonth() + 1)
      + pad2(date.getDate())
      + 'T'
      + pad2(date.getHours())
      + pad2(date.getMinutes())
      + '00';
  }

  function formatIcsUtcDateTime(date) {
    return date.getUTCFullYear()
      + pad2(date.getUTCMonth() + 1)
      + pad2(date.getUTCDate())
      + 'T'
      + pad2(date.getUTCHours())
      + pad2(date.getUTCMinutes())
      + pad2(date.getUTCSeconds())
      + 'Z';
  }

  function escapeIcsText(text) {
    return String(text)
      .replace(/\\/g, '\\\\')
      .replace(/\r?\n/g, '\\n')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,');
  }

  function foldIcsLine(line) {
    var encoder = new TextEncoder();
    var characters = Array.from(line);
    var result = '';
    var current = '';
    var byteCount = 0;

    characters.forEach(function (character) {
      var size = encoder.encode(character).length;
      if (byteCount + size > 75) {
        result += current + '\r\n ';
        current = character;
        byteCount = 1 + size;
      } else {
        current += character;
        byteCount += size;
      }
    });

    return result + current;
  }

  function downloadTextFile(content, fileName, mimeType) {
    var blob = new Blob([content], { type: mimeType });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    window.setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1500);
  }

  function playStrictAlertSound() {
    var context = ensureAudioContext();
    if (!context) return;

    function schedule() {
      try {
        var start = context.currentTime + 0.03;
        [392, 392].forEach(function (frequency, index) {
          var noteStart = start + index * 0.32;
          var oscillator = context.createOscillator();
          var gain = context.createGain();
          oscillator.type = 'triangle';
          oscillator.frequency.setValueAtTime(frequency, noteStart);
          gain.gain.setValueAtTime(0.0001, noteStart);
          gain.gain.exponentialRampToValueAtTime(0.16, noteStart + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, noteStart + 0.24);
          oscillator.connect(gain);
          gain.connect(context.destination);
          oscillator.start(noteStart);
          oscillator.stop(noteStart + 0.28);
          oscillator.onended = function () {
            try {
              oscillator.disconnect();
              gain.disconnect();
            } catch (error) {}
          };
        });
      } catch (error) {}
    }

    if (context.state === 'suspended' && context.resume) {
      context.resume().then(schedule).catch(function () {});
    } else {
      schedule();
    }
  }

  function showStrictAlert(block, record, now) {
    if (!refs.strictAlert) return;

    focusStrictAlertBlockId = block.id;
    lastFocusBeforeStrictAlert = document.activeElement;

    if (refs.strictAlertSubject) {
      refs.strictAlertSubject.textContent = block.subject || 'Bloc sans titre';
    }
    if (refs.strictAlertTime) {
      refs.strictAlertTime.textContent = block.start + ' – ' + block.end;
    }
    if (refs.strictAlertElapsed) {
      var startMinutes = timeToMinutes(block.start);
      var elapsedMinutes = startMinutes === null
        ? 5
        : Math.max(5, Math.floor((secondsSinceMidnight(now) - startMinutes * 60) / 60));
      refs.strictAlertElapsed.textContent = 'Il est ' + formatTime(now)
        + '. Ce bloc a commencé il y a ' + elapsedMinutes + ' min.';
    }

    if (refs.toastRegion) {
      while (refs.toastRegion.firstChild) {
        refs.toastRegion.removeChild(refs.toastRegion.firstChild);
      }
    }

    refs.strictAlert.hidden = false;
    document.body.classList.add('strict-alert-open');
    if (!focusOverlayIsOpen) setAppInert(true);
    playStrictAlertSound();

    window.setTimeout(function () {
      if (refs.strictAlertStart) refs.strictAlertStart.focus();
    }, 30);
  }

  function hideStrictAlert() {
    if (!refs.strictAlert) return;

    var wasOpen = !refs.strictAlert.hidden;
    refs.strictAlert.hidden = true;
    document.body.classList.remove('strict-alert-open');
    focusStrictAlertBlockId = null;
    if (!focusOverlayIsOpen) setAppInert(false);

    if (wasOpen
      && lastFocusBeforeStrictAlert
      && lastFocusBeforeStrictAlert.isConnected
      && lastFocusBeforeStrictAlert.offsetParent !== null) {
      lastFocusBeforeStrictAlert.focus();
    }
    lastFocusBeforeStrictAlert = null;
  }

  function updateStrictBlockAlert() {
    if (!refs.strictAlert) return;

    if (!isStrictModeActive()
      || focusOverlayIsOpen
      || (state.focusTimer && state.focusTimer.status === 'running')) {
      if (!refs.strictAlert.hidden) hideStrictAlert();
      return;
    }

    var now = new Date();
    var timeline = getTodayTimeline(now);
    var current = timeline.current;

    if (!current) {
      if (!refs.strictAlert.hidden) hideStrictAlert();
      return;
    }

    var record = current.record;
    if (record && (record.done || record.excused || record.started)) {
      if (!refs.strictAlert.hidden) hideStrictAlert();
      return;
    }

    var startMinutes = timeToMinutes(current.block.start);
    if (startMinutes === null) {
      if (!refs.strictAlert.hidden) hideStrictAlert();
      return;
    }

    var nowSeconds = secondsSinceMidnight(now);
    if (nowSeconds < startMinutes * 60 + 5 * 60) {
      if (!refs.strictAlert.hidden) hideStrictAlert();
      return;
    }

    if (refs.strictAlert.hidden || focusStrictAlertBlockId !== current.block.id) {
      showStrictAlert(current.block, record, now);
    } else if (refs.strictAlertElapsed) {
      var elapsedMinutes = Math.max(5, Math.floor((nowSeconds - startMinutes * 60) / 60));
      refs.strictAlertElapsed.textContent = 'Il est ' + formatTime(now)
        + '. Ce bloc a commencé il y a ' + elapsedMinutes + ' min.';
    }
  }

  function focusAfterBlockAction() {
    var todayScreen = document.getElementById('screen-today');
    if (todayScreen && !todayScreen.hidden) {
      var currentAction = refs.nowActions
        ? refs.nowActions.querySelector('[data-action="toggle-current"]')
        : null;
      if (currentAction) {
        currentAction.focus();
        return;
      }

      var details = document.getElementById('today-blocks-details');
      var summary = details ? details.querySelector('summary') : null;
      if (summary) {
        summary.focus();
        return;
      }
    }

    var activeScreen = refs.screens.filter(function (screen) {
      return !screen.hidden;
    })[0];
    var heading = activeScreen ? activeScreen.querySelector('h1') : null;
    if (heading) heading.focus({ preventScroll: true });
  }

  function startBlockNow(dayKey, blockId) {
    if (!isStrictModeActive()) return;

    var record = getBlockRecord(dayKey, blockId);
    if (!record || !record.done) {
      setBlockRecordStarted(dayKey, blockId);
    }

    hideStrictAlert();
    renderScheduleAll();
    showToast('Bloc commencé à ' + formatTime(new Date()) + '.', 'info');

    window.setTimeout(focusAfterBlockAction, 30);
  }

  function requestBlockExcuse(blockId) {
    var reason = window.prompt('Pourquoi ce bloc est-il imprévu ? La raison est obligatoire.');
    if (reason === null) return;
    reason = reason.trim();
    if (!reason) {
      showToast('Une raison écrite est obligatoire pour excuser un bloc.', 'error');
      return;
    }

    setBlockRecordExcused(currentDayKey, blockId, reason);
    hideStrictAlert();
    renderScheduleAll();
    showToast('Bloc marqué imprévu. Il ne comptera pas comme manqué.', 'info');

    window.setTimeout(focusAfterBlockAction, 30);
  }

  function handleStrictAlertKeydown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      return;
    }
    if (event.key !== 'Tab') return;

    var focusable = [refs.strictAlertStart, refs.strictAlertExcuse].filter(Boolean);
    if (!focusable.length) return;
    var first = focusable[0];
    var last = focusable[focusable.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function setupStrictMode() {
    if (refs.strictEnable) {
      refs.strictEnable.addEventListener('click', function () {
        state.settings.strictMode = true;
        state.settings.strictDisableAt = null;
        state.settings.strictDisableReason = '';
        saveState();
        showToast('Mode strict activé.', 'info');
        renderAllStrictViews();
      });
    }

    if (refs.strictDisable) {
      refs.strictDisable.addEventListener('click', function () {
        var reason = window.prompt('Pourquoi veux-tu désactiver le mode strict ? La raison est obligatoire.');
        if (reason === null) return;
        reason = reason.trim();
        if (!reason) {
          showToast('Une raison écrite est obligatoire pour désactiver le mode strict.', 'error');
          return;
        }

        state.settings.strictDisableAt = getTomorrowKey();
        state.settings.strictDisableReason = reason;
        saveState();
        renderStrictUI();
        showToast('Le mode strict reste actif aujourd’hui. Désactivation prévue demain.', 'info');
      });
    }

    if (refs.strictCancelDisable) {
      refs.strictCancelDisable.addEventListener('click', function () {
        state.settings.strictDisableAt = null;
        state.settings.strictDisableReason = '';
        saveState();
        renderStrictUI();
        showToast('Demande annulée. Le mode strict reste actif.', 'info');
      });
    }

    if (refs.strictAlertStart) {
      refs.strictAlertStart.addEventListener('click', function () {
        if (focusStrictAlertBlockId) {
          startBlockNow(currentDayKey, focusStrictAlertBlockId);
        }
      });
    }

    if (refs.strictAlertExcuse) {
      refs.strictAlertExcuse.addEventListener('click', function () {
        if (focusStrictAlertBlockId) {
          requestBlockExcuse(focusStrictAlertBlockId);
        }
      });
    }

    if (refs.strictAlert) {
      refs.strictAlert.addEventListener('keydown', handleStrictAlertKeydown);
    }
  }

  function renderStrictUI() {
    var active = isStrictModeActive();
    var pending = active && !!state.settings.strictDisableAt;

    if (refs.todayStrictChip) refs.todayStrictChip.hidden = !active;
    if (refs.strictTaskBanner) refs.strictTaskBanner.hidden = !active;
    if (refs.planningStrictBanner) refs.planningStrictBanner.hidden = !active;

    if (refs.strictStatusBadge) {
      refs.strictStatusBadge.className = 'status-badge ' + (pending
        ? 'status-upcoming'
        : (active ? 'status-done' : 'status-planned'));
      refs.strictStatusBadge.textContent = pending
        ? 'Désactivation demain'
        : (active ? 'Actif' : 'Désactivé');
    }

    if (refs.strictDescription) {
      refs.strictDescription.textContent = active
        ? 'Mode strict actif : une tâche ne peut plus être supprimée. Termine-la ou reporte-la avec une raison. Le planning du jour reste figé.'
        : 'Le mode strict ajoute un cadre ferme : les tâches ne peuvent plus être supprimées, les reports demandent une raison et le planning du jour ne change plus.';
    }

    if (refs.strictEnable) refs.strictEnable.hidden = active;
    if (refs.strictDisable) refs.strictDisable.hidden = !active || pending;

    if (refs.strictPending) refs.strictPending.hidden = !pending;
    if (pending) {
      var pendingDate = new Date(state.settings.strictDisableAt + 'T12:00:00');
      if (refs.strictPendingDate) {
        refs.strictPendingDate.textContent = state.settings.strictDisableAt === getTomorrowKey()
          ? 'demain'
          : formatDayMonth(pendingDate);
      }
      if (refs.strictPendingReason) {
        refs.strictPendingReason.textContent = 'Raison écrite : ' + state.settings.strictDisableReason;
      }
    }

    if (!active && focusStrictAlertBlockId) {
      hideStrictAlert();
    }
  }

  function renderAllStrictViews() {
    renderStrictUI();
    renderToday();
    renderTodaySchedule();
    renderPlanning();
    updateStrictBlockAlert();
  }

  function setupFocus() {
    refs.focusModeInputs.forEach(function (input) {
      input.addEventListener('change', function () {
        if (state.focusTimer) return;
        state.settings.focusMode = input.value === '50' ? '50' : '25';
        saveState();
        updateFocusModeUI();
      });
    });

    if (refs.focusTaskSelect) {
      refs.focusTaskSelect.addEventListener('change', function () {
        selectedFocusTaskId = refs.focusTaskSelect.value || null;
      });
    }

    if (refs.focusStart) {
      refs.focusStart.addEventListener('click', startFocusSession);
    }

    if (refs.focusSound) {
      refs.focusSound.addEventListener('change', function () {
        state.settings.focusSound = refs.focusSound.checked;
        saveState();
        if (refs.focusSound.checked) ensureAudioContext();
      });
    }

    if (refs.focusControls) {
      refs.focusControls.addEventListener('click', handleFocusAction);
    }

    if (refs.overlayActions) {
      refs.overlayActions.addEventListener('click', handleFocusAction);
    }

    if (refs.focusOverlayClose) {
      refs.focusOverlayClose.addEventListener('click', function () {
        closeFocusOverlay();
      });
    }

    if (refs.focusOverlay) {
      refs.focusOverlay.addEventListener('keydown', handleFocusOverlayKeydown);
    }

    if (refs.parkingForm) {
      refs.parkingForm.addEventListener('submit', handleParkingSubmit);
      refs.parkingForm.addEventListener('input', clearParkingError);
    }

    if (refs.overlayParkingForm) {
      refs.overlayParkingForm.addEventListener('submit', handleOverlayParkingSubmit);
    }

    if (refs.distractionList) {
      refs.distractionList.addEventListener('click', handleDistractionAction);
    }

    document.addEventListener('click', function () {
      ensureAudioContext();
    }, { once: true });

    window.setInterval(updateFocusTimer, 1000);
  }

  function ensureAudioContext() {
    try {
      var AudioConstructor = window.AudioContext || window.webkitAudioContext;
      if (!AudioConstructor) return null;
      if (!audioContext) audioContext = new AudioConstructor();
      if (audioContext.state === 'suspended' && audioContext.resume) {
        var promise = audioContext.resume();
        if (promise && promise.catch) promise.catch(function () {});
      }
      return audioContext;
    } catch (error) {
      return null;
    }
  }

  function playFocusChime() {
    if (!state || state.settings.focusSound === false) return;

    var context = ensureAudioContext();
    if (!context) return;

    function schedule() {
      try {
        var base = context.currentTime + 0.03;
        [523.25, 659.25, 783.99].forEach(function (frequency, index) {
          var start = base + index * 0.18;
          var oscillator = context.createOscillator();
          var gain = context.createGain();
          oscillator.type = 'sine';
          oscillator.frequency.setValueAtTime(frequency, start);
          gain.gain.setValueAtTime(0.0001, start);
          gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.32);
          oscillator.connect(gain);
          gain.connect(context.destination);
          oscillator.start(start);
          oscillator.stop(start + 0.36);
          oscillator.onended = function () {
            try {
              oscillator.disconnect();
              gain.disconnect();
            } catch (error) {}
          };
        });
      } catch (error) {}
    }

    if (context.state === 'suspended' && context.resume) {
      context.resume().then(schedule).catch(function () {});
    } else {
      schedule();
    }
  }

  function getFocusMode() {
    return state.settings.focusMode === '50' ? '50' : '25';
  }

  function getFocusDurations(mode) {
    return mode === '50'
      ? { focus: 50, break: 10 }
      : { focus: 25, break: 5 };
  }

  function getFocusTasks() {
    return sortTasks(getCurrentTasks().filter(function (task) {
      return !task.done;
    }));
  }

  function getFocusRemainingMs(timer, now) {
    if (!timer) return 0;
    if (timer.status === 'running' && timer.endsAt) {
      return Math.max(0, timer.endsAt - now);
    }
    if (timer.status === 'paused') {
      return Math.max(0, Number(timer.remainingMs) || 0);
    }
    return 0;
  }

  function getFocusElapsedMs(timer, now) {
    if (!timer) return 0;
    if (timer.status === 'completed') return timer.phaseDurationMs;
    if (timer.status === 'paused') {
      return Math.max(0, timer.phaseDurationMs - (Number(timer.remainingMs) || 0));
    }
    if (timer.status === 'running' && timer.endsAt) {
      return Math.max(0, timer.phaseDurationMs - getFocusRemainingMs(timer, now));
    }
    return 0;
  }

  function formatFocusTimer(milliseconds) {
    var totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
    return pad2(Math.floor(totalSeconds / 60)) + ':' + pad2(totalSeconds % 60);
  }

  function formatFocusSeconds(seconds) {
    var value = Math.max(0, Math.round(Number(seconds) || 0));
    if (value === 0) return '0 min';
    if (value < 60) return '< 1 min';
    return formatDuration(Math.round(value / 60));
  }

  function updateFocusModeUI() {
    var timer = state.focusTimer;
    var mode = timer ? timer.mode : getFocusMode();
    var durations = getFocusDurations(mode);

    if (refs.focusModeChip) {
      refs.focusModeChip.textContent = timer && timer.source === 'juste5'
        ? '5 min'
        : durations.focus + ' / ' + durations.break;
    }
    if (refs.focusStart && !timer) {
      refs.focusStart.textContent = 'Démarrer ' + durations.focus + ' min';
    }
    if (!timer) {
      refs.focusModeInputs.forEach(function (input) {
        input.checked = input.value === mode;
        input.disabled = false;
      });
    }
    if (refs.focusSound) {
      refs.focusSound.checked = state.settings.focusSound !== false;
    }
  }

  function renderFocus() {
    if (!refs.focusSetup || !refs.focusSession) return;

    var timer = state.focusTimer;

    if (!timer) {
      refs.focusSetup.hidden = false;
      refs.focusSession.hidden = true;
      if (focusOverlayIsOpen) {
        closeFocusOverlay({ silent: true });
      }
      renderFocusSetup();
    } else {
      refs.focusSetup.hidden = true;
      refs.focusSession.hidden = false;
      renderFocusSession();
    }

    updateFocusModeUI();
    renderFocusStats();
    renderParking();
    updateFocusDisplays();
    updateFocusPill();
  }

  function renderFocusSetup() {
    if (!refs.focusTaskSelect) return;

    var tasks = getFocusTasks();
    var selectedExists = false;

    while (refs.focusTaskSelect.firstChild) {
      refs.focusTaskSelect.removeChild(refs.focusTaskSelect.firstChild);
    }

    if (!tasks.length) {
      var emptyOption = document.createElement('option');
      emptyOption.value = '';
      emptyOption.textContent = 'Aucune tâche disponible';
      refs.focusTaskSelect.appendChild(emptyOption);
      refs.focusTaskSelect.disabled = true;
      selectedFocusTaskId = null;
      if (refs.focusStart) refs.focusStart.disabled = true;
      if (refs.focusAddTask) refs.focusAddTask.hidden = false;
      if (refs.focusTaskHint) refs.focusTaskHint.textContent = 'Ajoute une tâche pour lancer une session.';
    } else {
      refs.focusTaskSelect.disabled = false;
      tasks.forEach(function (task) {
        var category = TASK_CATEGORIES[task.category] || TASK_CATEGORIES.other;
        var option = document.createElement('option');
        option.value = task.id;
        option.textContent = task.title + ' — ' + category.label + ' (' + formatDuration(task.duration) + ')';
        refs.focusTaskSelect.appendChild(option);
        if (task.id === selectedFocusTaskId) selectedExists = true;
      });

      if (!selectedExists) selectedFocusTaskId = tasks[0].id;
      refs.focusTaskSelect.value = selectedFocusTaskId;
      if (refs.focusStart) refs.focusStart.disabled = false;
      if (refs.focusAddTask) refs.focusAddTask.hidden = true;
      if (refs.focusTaskHint) {
        refs.focusTaskHint.textContent = tasks.length
          + (tasks.length > 1 ? ' tâches disponibles aujourd’hui.' : ' tâche disponible aujourd’hui.');
      }
    }

    var mode = getFocusMode();
    refs.focusModeInputs.forEach(function (input) {
      input.checked = input.value === mode;
      input.disabled = false;
    });

    updateFocusModeUI();
  }

  function getFocusStatusText(timer) {
    if (timer.source === 'juste5') {
      if (timer.status === 'completed') {
        return '5 minutes terminées. Continue avec une session de ' + timer.focusMinutes + ' min ou arrête ici.';
      }
      if (timer.status === 'paused') {
        return 'Juste 5 minutes en pause.';
      }
      return 'Juste 5 minutes. Commence, tu verras ensuite.';
    }

    if (timer.phase === 'focus') {
      if (timer.status === 'completed') {
        return 'Concentration terminée. Prends une pause de ' + timer.breakMinutes + ' min.';
      }
      if (timer.status === 'paused') {
        return 'Concentration en pause. Reprends quand tu es prête.';
      }
      return 'Concentration en cours. Une seule chose à la fois.';
    }

    if (timer.status === 'completed') {
      return 'Pause terminée. Tu peux reprendre une concentration de ' + timer.focusMinutes + ' min.';
    }
    if (timer.status === 'paused') {
      return 'Pause suspendue. Reprends quand tu veux.';
    }
    return 'Pause en cours. Éloigne-toi de l’écran quelques minutes.';
  }

  function addFocusButton(container, action, label, className) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn ' + className;
    button.setAttribute('data-action', action);
    button.textContent = label;
    container.appendChild(button);
  }

  function buildFocusControls(container, timer, isOverlay) {
    if (!container) return;
    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }

    if (!isOverlay) {
      addFocusButton(container, 'focus-overlay-open', 'Ouvrir l’écran focus', 'btn--soft');
    }

    if (timer.status === 'running') {
      addFocusButton(container, 'focus-pause', 'Mettre en pause', 'btn--primary');
      addFocusButton(container, 'focus-stop', 'Terminer', 'btn--soft');
    } else if (timer.status === 'paused') {
      addFocusButton(container, 'focus-resume', 'Reprendre', 'btn--primary');
      addFocusButton(container, 'focus-stop', 'Terminer', 'btn--soft');
    } else if (timer.source === 'juste5') {
      addFocusButton(container, 'focus-continue', 'Continuer ' + timer.focusMinutes + ' min', 'btn--primary');
      addFocusButton(container, 'focus-stop', 'Terminer la session', 'btn--soft');
    } else if (timer.phase === 'focus') {
      addFocusButton(container, 'focus-break', 'Démarrer la pause de ' + timer.breakMinutes + ' min', 'btn--primary');
      addFocusButton(container, 'focus-stop', 'Terminer la session', 'btn--soft');
    } else {
      addFocusButton(container, 'focus-next', 'Reprendre ' + timer.focusMinutes + ' min', 'btn--primary');
      addFocusButton(container, 'focus-stop', 'Terminer la session', 'btn--soft');
    }
  }

  function renderFocusSession() {
    var timer = state.focusTimer;
    if (!timer || !refs.focusSession) return;

    var isMicro = timer.source === 'juste5';
    var isFocus = timer.phase === 'focus';
    var phaseLabel = isMicro ? 'Juste 5 minutes' : (isFocus ? 'Concentration' : 'Pause');
    var phaseClass = timer.status === 'completed'
      ? 'status-done'
      : (isFocus && timer.status === 'running' ? 'status-now' : 'status-upcoming');
    var category = TASK_CATEGORIES[timer.category] || TASK_CATEGORIES.other;
    var statusText = getFocusStatusText(timer);

    setStatusBadge(refs.focusPhaseBadge, phaseLabel, phaseClass);
    refs.focusTaskTitle.textContent = timer.taskTitle || 'Tâche sans titre';
    refs.focusTaskCategory.className = 'category-chip ' + category.className;
    refs.focusTaskCategory.textContent = category.label;
    refs.focusTaskDuration.textContent = isMicro
      ? '5 min de concentration'
      : (isFocus ? timer.focusMinutes + ' min de concentration' : timer.breakMinutes + ' min de pause');
    refs.focusFirstAction.textContent = timer.firstAction
      ? 'Première action : ' + timer.firstAction
      : '';
    refs.focusSessionMode.textContent = isMicro
      ? '5 min'
      : timer.focusMinutes + ' / ' + timer.breakMinutes;
    refs.focusStatus.textContent = statusText;

    if (refs.focusOverlayTitle) refs.focusOverlayTitle.textContent = phaseLabel;
    if (refs.overlayPhase) {
      refs.overlayPhase.className = 'status-badge ' + phaseClass;
      refs.overlayPhase.textContent = phaseLabel;
    }
    if (refs.overlayTask) refs.overlayTask.textContent = timer.taskTitle || 'Tâche sans titre';
    if (refs.overlayCategory) {
      refs.overlayCategory.className = 'category-chip ' + category.className;
      refs.overlayCategory.textContent = category.label;
    }
    if (refs.overlayDuration) {
      refs.overlayDuration.textContent = isMicro
        ? '5 min de concentration'
        : (isFocus ? timer.focusMinutes + ' min de concentration' : timer.breakMinutes + ' min de pause');
    }
    if (refs.overlayFirst) {
      refs.overlayFirst.textContent = timer.firstAction
        ? 'Première action : ' + timer.firstAction
        : '';
    }
    if (refs.overlayStatus) refs.overlayStatus.textContent = statusText;

    buildFocusControls(refs.focusControls, timer, false);
    buildFocusControls(refs.overlayActions, timer, true);
    updateFocusDisplays();
  }

  function updateFocusDisplays() {
    var timer = state.focusTimer;

    if (!timer) {
      if (refs.focusTime) refs.focusTime.textContent = '00:00';
      if (refs.overlayTime) refs.overlayTime.textContent = '00:00';
      if (refs.focusProgressFill) refs.focusProgressFill.style.width = '0%';
      if (refs.overlayProgressFill) refs.overlayProgressFill.style.width = '0%';
      updateFocusPill();
      return;
    }

    var remaining = getFocusRemainingMs(timer, Date.now());
    var timeText = formatFocusTimer(remaining);
    var duration = timer.phaseDurationMs || 1;
    var progress = Math.min(100, Math.max(0, ((duration - remaining) / duration) * 100));

    if (refs.focusTime) refs.focusTime.textContent = timeText;
    if (refs.overlayTime) refs.overlayTime.textContent = timeText;
    if (refs.focusProgressFill) refs.focusProgressFill.style.width = progress.toFixed(2) + '%';
    if (refs.overlayProgressFill) refs.overlayProgressFill.style.width = progress.toFixed(2) + '%';

    updateFocusPill();
  }

  function updateFocusPill() {
    if (!refs.focusPill || !refs.focusPillTime) return;

    var timer = state.focusTimer;
    if (!timer) {
      refs.focusPill.hidden = true;
      refs.focusPillTime.textContent = '';
      return;
    }

    var remaining = getFocusRemainingMs(timer, Date.now());
    var timeText = formatFocusTimer(remaining);
    var text = timeText;
    var label = '';

    if (timer.status === 'paused') {
      text = 'Pause ' + timeText;
      label = 'Session de focus en pause. ' + timeText + ' restantes. Ouvrir Focus.';
    } else if (timer.status === 'completed') {
      if (timer.source === 'juste5') {
        text = 'Continuer';
        label = 'Juste 5 minutes terminées. Ouvrir Focus pour continuer.';
      } else {
        text = timer.phase === 'focus' ? 'Terminé' : 'Reprendre';
        label = timer.phase === 'focus'
          ? 'Concentration terminée. Ouvrir Focus pour démarrer la pause.'
          : 'Pause terminée. Ouvrir Focus pour reprendre.';
      }
    } else if (timer.phase === 'break') {
      text = 'Pause ' + timeText;
      label = 'Pause en cours. ' + timeText + ' restantes. Ouvrir Focus.';
    } else {
      label = 'Concentration en cours. ' + timeText + ' restantes. Ouvrir Focus.';
    }

    refs.focusPill.hidden = false;
    refs.focusPillTime.textContent = text;
    refs.focusPill.setAttribute('aria-label', label);
  }

  function renderFocusStats() {
    var sessions = Array.isArray(state.focusSessions)
      ? state.focusSessions.filter(function (session) {
        return session.dayKey === currentDayKey;
      })
      : [];
    var totalSeconds = sessions.reduce(function (sum, session) {
      return sum + (Number(session.durationSeconds) || 0);
    }, 0);

    if (refs.focusTodayTotal) {
      refs.focusTodayTotal.textContent = formatFocusSeconds(totalSeconds);
    }
    if (refs.focusSessionCount) {
      refs.focusSessionCount.textContent = sessions.length
        + (sessions.length > 1 ? ' sessions' : ' session');
    }

    if (refs.focusCategoryStats) {
      while (refs.focusCategoryStats.firstChild) {
        refs.focusCategoryStats.removeChild(refs.focusCategoryStats.firstChild);
      }

      Object.keys(TASK_CATEGORIES).forEach(function (categoryKey) {
        var seconds = sessions.reduce(function (sum, session) {
          return sum + (session.category === categoryKey ? (Number(session.durationSeconds) || 0) : 0);
        }, 0);
        if (seconds <= 0) return;

        var row = document.createElement('div');
        row.className = 'focus-category-row';
        var head = document.createElement('div');
        head.className = 'focus-category-head';
        head.appendChild(createCategoryChip(categoryKey));
        var value = document.createElement('strong');
        value.textContent = formatFocusSeconds(seconds);
        head.appendChild(value);

        var bar = document.createElement('div');
        bar.className = 'focus-category-bar';
        var fill = document.createElement('span');
        fill.style.width = Math.max(4, Math.round((seconds / totalSeconds) * 100)) + '%';
        bar.appendChild(fill);

        row.appendChild(head);
        row.appendChild(bar);
        refs.focusCategoryStats.appendChild(row);
      });

      refs.focusCategoryStats.hidden = totalSeconds === 0;
    }

    if (refs.focusStatsEmpty) {
      refs.focusStatsEmpty.hidden = totalSeconds > 0;
    }
  }

  function renderParking() {
    var ideas = Array.isArray(state.distractions) ? state.distractions.slice() : [];
    ideas.sort(function (a, b) {
      if (a.done !== b.done) return a.done ? 1 : -1;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });

    var activeCount = ideas.filter(function (idea) { return !idea.done; }).length;
    if (refs.parkingCount) {
      refs.parkingCount.textContent = activeCount + (activeCount === 1 ? ' idée' : ' idées');
    }
    if (refs.overlayParkingCount) {
      refs.overlayParkingCount.textContent = activeCount
        + (activeCount === 1 ? ' idée garée' : ' idées garées')
        + ' pour plus tard';
    }
    if (refs.distractionEmpty) {
      refs.distractionEmpty.hidden = ideas.length > 0;
    }
    if (!refs.distractionList) return;

    while (refs.distractionList.firstChild) {
      refs.distractionList.removeChild(refs.distractionList.firstChild);
    }

    ideas.forEach(function (idea) {
      var row = document.createElement('article');
      row.className = 'distraction' + (idea.done ? ' is-done' : '');
      row.setAttribute('data-distraction-id', idea.id);

      var check = document.createElement('button');
      check.type = 'button';
      check.className = 'task-check';
      check.setAttribute('data-action', 'distraction-toggle');
      check.setAttribute('aria-pressed', idea.done ? 'true' : 'false');
      check.setAttribute('aria-label', idea.done
        ? 'Rouvrir l’idée : ' + idea.text
        : 'Marquer l’idée comme traitée : ' + idea.text);
      var checkBox = document.createElement('span');
      checkBox.className = 'task-check-box';
      checkBox.appendChild(createIcon('check', 'check-icon'));
      check.appendChild(checkBox);

      var main = document.createElement('div');
      main.className = 'distraction-main';
      var text = document.createElement('p');
      text.className = 'distraction-text';
      text.textContent = idea.text;
      var meta = document.createElement('p');
      meta.className = 'distraction-meta';
      meta.textContent = 'Ajoutée à ' + formatTime(new Date(idea.createdAt))
        + (idea.done && idea.doneAt ? ' · Traitée à ' + formatTime(new Date(idea.doneAt)) : '');
      main.appendChild(text);
      main.appendChild(meta);

      var actions = document.createElement('div');
      actions.className = 'distraction-actions';
      var remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'icon-button icon-button--small icon-button--danger';
      remove.setAttribute('data-action', 'distraction-delete');
      remove.setAttribute('aria-label', 'Supprimer l’idée : ' + idea.text);
      remove.appendChild(createIcon('trash'));
      actions.appendChild(remove);

      row.appendChild(check);
      row.appendChild(main);
      row.appendChild(actions);
      refs.distractionList.appendChild(row);
    });
  }

  function startJusteCinq(task) {
    if (!task) return;
    if (state.focusTimer) {
      showToast('Une session de focus est déjà en cours. Termine-la avant d’en lancer une autre.', 'error');
      return;
    }

    ensureAudioContext();

    var mode = getFocusMode();
    var durations = getFocusDurations(mode);
    var now = Date.now();
    var duration = 5 * 60000;

    selectedFocusTaskId = task.id;
    state.settings.focusMode = mode;
    state.focusTimer = {
      id: makeLocalId('focus'),
      source: 'juste5',
      status: 'running',
      phase: 'focus',
      mode: mode,
      focusMinutes: durations.focus,
      breakMinutes: durations.break,
      taskId: task.id,
      taskTitle: task.title,
      category: task.category,
      firstAction: task.firstAction,
      dayKey: currentDayKey,
      phaseDurationMs: duration,
      remainingMs: duration,
      endsAt: now + duration,
      startedAt: now,
      completedAt: null,
      logged: false
    };

    saveState();
    renderFocus();
    openFocusOverlay({ requestFullscreen: true });
    setOverlayLive('Juste 5 minutes pour démarrer.');
  }

  function continueFromJusteCinq() {
    var timer = state.focusTimer;
    if (!timer || timer.source !== 'juste5' || timer.status !== 'completed') return;

    var now = Date.now();
    var duration = timer.focusMinutes * 60000;

    timer.id = makeLocalId('focus');
    timer.source = 'focus';
    timer.phase = 'focus';
    timer.status = 'running';
    timer.phaseDurationMs = duration;
    timer.remainingMs = duration;
    timer.endsAt = now + duration;
    timer.startedAt = now;
    timer.completedAt = null;
    timer.logged = false;
    timer.dayKey = currentDayKey;

    saveState();
    renderFocus();
    openFocusOverlay({ requestFullscreen: true });
    focusFocusAction('focus-pause');
    setOverlayLive('Concentration de ' + timer.focusMinutes + ' minutes lancée.');
  }

  function startFocusSession() {
    if (state.focusTimer) return;

    var tasks = getFocusTasks();
    if (!tasks.length) {
      showToast('Ajoute une tâche avant de lancer une session.', 'error');
      return;
    }

    var task = findTask(tasks, selectedFocusTaskId) || tasks[0];
    if (!task) return;

    ensureAudioContext();

    var mode = getFocusMode();
    var durations = getFocusDurations(mode);
    var now = Date.now();
    var duration = durations.focus * 60000;

    selectedFocusTaskId = task.id;
    state.settings.focusMode = mode;
    state.focusTimer = {
      id: makeLocalId('focus'),
      source: 'focus',
      status: 'running',
      phase: 'focus',
      mode: mode,
      focusMinutes: durations.focus,
      breakMinutes: durations.break,
      taskId: task.id,
      taskTitle: task.title,
      category: task.category,
      firstAction: task.firstAction,
      dayKey: currentDayKey,
      phaseDurationMs: duration,
      remainingMs: duration,
      endsAt: now + duration,
      startedAt: now,
      completedAt: null,
      logged: false
    };

    saveState();
    renderFocus();
    openFocusOverlay({ requestFullscreen: true });
  }

  function pauseFocusTimer() {
    var timer = state.focusTimer;
    if (!timer || timer.status !== 'running') return;

    var now = Date.now();
    var remaining = Math.max(0, timer.endsAt - now);
    if (remaining <= 0) {
      completeFocusPhase(true);
      return;
    }

    timer.status = 'paused';
    timer.remainingMs = remaining;
    timer.endsAt = null;
    saveState();
    renderFocus();
    focusFocusAction('focus-resume');
    setOverlayLive('Session en pause.');
  }

  function resumeFocusTimer() {
    var timer = state.focusTimer;
    if (!timer || timer.status !== 'paused') return;

    ensureAudioContext();
    timer.status = 'running';
    timer.endsAt = Date.now() + timer.remainingMs;
    saveState();
    renderFocus();
    focusFocusAction('focus-pause');
    setOverlayLive('Session reprise.');
  }

  function startFocusBreak() {
    var timer = state.focusTimer;
    if (!timer || timer.status !== 'completed' || timer.phase !== 'focus') return;

    var now = Date.now();
    var duration = timer.breakMinutes * 60000;
    timer.source = 'focus';
    timer.phase = 'break';
    timer.status = 'running';
    timer.phaseDurationMs = duration;
    timer.remainingMs = duration;
    timer.endsAt = now + duration;
    timer.startedAt = now;
    timer.completedAt = null;
    timer.logged = true;

    saveState();
    renderFocus();
    openFocusOverlay({ requestFullscreen: true });
    focusFocusAction('focus-pause');
    setOverlayLive('Pause de ' + timer.breakMinutes + ' minutes démarrée.');
  }

  function startNextFocusPhase() {
    var timer = state.focusTimer;
    if (!timer || timer.status !== 'completed' || timer.phase !== 'break') return;

    var now = Date.now();
    var duration = timer.focusMinutes * 60000;
    timer.id = makeLocalId('focus');
    timer.source = 'focus';
    timer.phase = 'focus';
    timer.status = 'running';
    timer.phaseDurationMs = duration;
    timer.remainingMs = duration;
    timer.endsAt = now + duration;
    timer.startedAt = now;
    timer.completedAt = null;
    timer.logged = false;
    timer.dayKey = currentDayKey;

    saveState();
    renderFocus();
    openFocusOverlay({ requestFullscreen: true });
    focusFocusAction('focus-pause');
    setOverlayLive('Nouvelle concentration de ' + timer.focusMinutes + ' minutes.');
  }

  function completeFocusPhase(playSound) {
    var timer = state.focusTimer;
    if (!timer || timer.status !== 'running') return;

    var now = Date.now();
    var endedAt = timer.endsAt || now;

    if (timer.phase === 'focus' && !timer.logged) {
      logFocusSession(timer, Math.round(timer.phaseDurationMs / 1000), true, endedAt);
      timer.logged = true;
    }

    timer.status = 'completed';
    timer.remainingMs = 0;
    timer.endsAt = null;
    timer.completedAt = now;

    saveState();
    if (playSound !== false && state.settings.focusSound !== false) {
      playFocusChime();
    }
    renderFocus();
    renderProgressScreen();

    var message = timer.source === 'juste5'
      ? 'Juste 5 minutes terminées. Continue avec une session de ' + timer.focusMinutes + ' min ou arrête ici.'
      : (timer.phase === 'focus'
        ? 'Concentration terminée. Pause de ' + timer.breakMinutes + ' min proposée.'
        : 'Pause terminée. Concentration de ' + timer.focusMinutes + ' min disponible.');

    if (focusOverlayIsOpen) {
      setOverlayLive(message);
      focusFocusAction(timer.source === 'juste5'
        ? 'focus-continue'
        : (timer.phase === 'focus' ? 'focus-break' : 'focus-next'));
    } else {
      showToast(message, 'info');
    }
  }

  function syncFocusTimer(playSound) {
    var timer = state.focusTimer;
    if (!timer) return false;

    if (timer.status === 'running' && timer.endsAt && Date.now() >= timer.endsAt) {
      completeFocusPhase(playSound);
      return true;
    }

    if (timer.status === 'completed' && timer.phase === 'focus' && !timer.logged) {
      logFocusSession(timer, Math.round(timer.phaseDurationMs / 1000), true, timer.completedAt || Date.now());
      timer.logged = true;
      saveState();
      renderFocus();
      renderProgressScreen();
      return true;
    }

    return false;
  }

  function updateFocusTimer() {
    if (!state) return;

    var timer = state.focusTimer;
    if (!timer) {
      updateFocusPill();
      return;
    }

    if (timer.status === 'running' && timer.endsAt && Date.now() >= timer.endsAt) {
      completeFocusPhase(true);
      return;
    }

    updateFocusDisplays();
  }

  function terminateFocusSession() {
    var timer = state.focusTimer;
    if (!timer) return;

    var isFocus = timer.phase === 'focus';
    var elapsed = isFocus ? getFocusElapsedMs(timer, Date.now()) : 0;

    if (isFocus && timer.status !== 'completed') {
      var elapsedSeconds = Math.round(elapsed / 1000);
      var durationLabel = elapsedSeconds >= 60
        ? Math.floor(elapsedSeconds / 60) + ' min'
        : elapsedSeconds + ' s';
      var confirmMessage = elapsedSeconds > 0
        ? 'Terminer la concentration ? ' + durationLabel + ' de concentration seront comptées.'
        : 'Terminer la concentration ?';
      if (!window.confirm(confirmMessage)) {
        return;
      }
    }

    var logged = false;
    if (isFocus && !timer.logged && elapsed >= 1000) {
      logged = logFocusSession(timer, Math.round(elapsed / 1000), timer.status === 'completed', Date.now());
    }

    selectedFocusTaskId = timer.taskId || selectedFocusTaskId;
    state.focusTimer = null;
    saveState();

    closeFocusOverlay({ silent: true });
    renderFocus();
    renderProgressScreen();

    if (refs.focusTaskSelect && !refs.focusTaskSelect.disabled) {
      refs.focusTaskSelect.focus();
    } else if (refs.focusAddTask) {
      refs.focusAddTask.focus();
    }

    if (logged) {
      showToast('Session arrêtée. ' + formatFocusSeconds(Math.round(elapsed / 1000)) + ' ajoutée à ton bilan.', 'info');
    } else {
      showToast('Session terminée.', 'info');
    }
  }

  function logFocusSession(timer, durationSeconds, completed, endedAt) {
    if (!timer || !durationSeconds || durationSeconds <= 0) return false;

    mergeFocusSessionsFromDisk();

    var exists = Array.isArray(state.focusSessions) && state.focusSessions.some(function (session) {
      return session.timerId && session.timerId === timer.id;
    });
    if (exists) return false;

    if (!Array.isArray(state.focusSessions)) state.focusSessions = [];
    state.focusSessions.push({
      id: makeLocalId('session'),
      timerId: timer.id,
      taskId: timer.taskId,
      taskTitle: timer.taskTitle,
      category: timer.category,
      mode: timer.mode,
      durationSeconds: Math.round(durationSeconds),
      startedAt: timer.startedAt || null,
      endedAt: endedAt || Date.now(),
      dayKey: timer.dayKey || currentDayKey,
      completed: completed === true
    });

    return true;
  }

  function mergeFocusSessionsFromDisk() {
    if (!storageAvailable) return;
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;

      var parsed = JSON.parse(raw);
      var diskSessions = Array.isArray(parsed.focusSessions)
        ? parsed.focusSessions.filter(isObject).map(normalizeFocusSession)
        : [];
      if (!diskSessions.length) return;
      if (!Array.isArray(state.focusSessions)) state.focusSessions = [];

      diskSessions.forEach(function (session) {
        var exists = state.focusSessions.some(function (current) {
          return (session.id && current.id === session.id)
            || (session.timerId && current.timerId === session.timerId);
        });
        if (!exists) state.focusSessions.push(session);
      });
    } catch (error) {}
  }

  function focusFocusAction(action) {
    var roots = focusOverlayIsOpen
      ? [refs.overlayActions, refs.focusControls]
      : [refs.focusControls, refs.overlayActions];

    for (var i = 0; i < roots.length; i += 1) {
      var root = roots[i];
      if (!root) continue;
      var target = root.querySelector('[data-action="' + action + '"]');
      if (target) {
        target.focus();
        return;
      }
    }
  }

  function setOverlayLive(message) {
    if (!refs.overlayLive) return;
    refs.overlayLive.textContent = '';
    window.setTimeout(function () {
      refs.overlayLive.textContent = message;
    }, 30);
  }

  function setAppInert(inert) {
    [document.querySelector('.app-shell'), document.querySelector('.bottom-nav')].forEach(function (element) {
      if (!element) return;
      if (inert) {
        element.setAttribute('inert', '');
      } else {
        element.removeAttribute('inert');
      }
    });
  }

  function openFocusOverlay(options) {
    options = options || {};
    if (!state.focusTimer || !refs.focusOverlay) return;

    if (!focusOverlayIsOpen) {
      lastFocusBeforeOverlay = document.activeElement;
      refs.focusOverlay.hidden = false;
      document.body.classList.add('focus-overlay-open');
      setAppInert(true);
      focusOverlayIsOpen = true;
    }

    renderFocusSession();
    updateFocusDisplays();

    if (options.requestFullscreen && refs.focusOverlay.requestFullscreen) {
      try {
        var promise = refs.focusOverlay.requestFullscreen();
        if (promise && promise.catch) promise.catch(function () {});
      } catch (error) {}
    }

    window.setTimeout(function () {
      var primary = refs.overlayActions
        ? refs.overlayActions.querySelector('button')
        : null;
      if (primary) {
        primary.focus();
      } else if (refs.focusOverlayClose) {
        refs.focusOverlayClose.focus();
      }
    }, 40);
  }

  function closeFocusOverlay(options) {
    options = options || {};
    if (!refs.focusOverlay) return;

    var wasOpen = focusOverlayIsOpen;
    refs.focusOverlay.hidden = true;
    document.body.classList.remove('focus-overlay-open');
    setAppInert(false);
    focusOverlayIsOpen = false;
    if (refs.overlayLive) refs.overlayLive.textContent = '';

    if (document.fullscreenElement) {
      try {
        var exitPromise = document.exitFullscreen();
        if (exitPromise && exitPromise.catch) exitPromise.catch(function () {});
      } catch (error) {}
    }

    if (wasOpen) {
      if (lastFocusBeforeOverlay
        && lastFocusBeforeOverlay.isConnected
        && lastFocusBeforeOverlay.offsetParent !== null) {
        lastFocusBeforeOverlay.focus();
      } else if (refs.focusControls) {
        var firstControl = refs.focusControls.querySelector('button');
        if (firstControl && !refs.focusSession.hidden) {
          firstControl.focus();
        } else {
          var focusHeading = document.getElementById('focus-title');
          if (focusHeading) focusHeading.focus({ preventScroll: true });
        }
      }
    }

    lastFocusBeforeOverlay = null;
  }

  function handleFocusOverlayKeydown(event) {
    if (!focusOverlayIsOpen) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      closeFocusOverlay();
      return;
    }

    if (event.key !== 'Tab') return;

    var focusable = refs.focusOverlay.querySelectorAll(
      'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    var list = Array.prototype.filter.call(focusable, function (element) {
      return !element.disabled && element.offsetParent !== null;
    });
    if (!list.length) return;

    var first = list[0];
    var last = list[list.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function handleFocusAction(event) {
    var button = event.target.closest ? event.target.closest('[data-action]') : null;
    if (!button) return;

    var action = button.getAttribute('data-action');
    if (action === 'focus-pause') {
      pauseFocusTimer();
    } else if (action === 'focus-resume') {
      resumeFocusTimer();
    } else if (action === 'focus-continue') {
      continueFromJusteCinq();
    } else if (action === 'focus-break') {
      startFocusBreak();
    } else if (action === 'focus-next') {
      startNextFocusPhase();
    } else if (action === 'focus-stop') {
      terminateFocusSession();
    } else if (action === 'focus-overlay-open') {
      openFocusOverlay({ requestFullscreen: true });
    }
  }

  function addDistractionFrom(input, errorElement, isOverlay) {
    var text = input.value.trim();

    if (!text) {
      if (errorElement) {
        errorElement.textContent = 'Écris une idée avant de la garer.';
        errorElement.hidden = false;
      } else {
        setOverlayLive('Écris une idée avant de la garer.');
      }
      input.focus();
      return;
    }

    var now = Date.now();
    if (!Array.isArray(state.distractions)) state.distractions = [];
    state.distractions.push({
      id: makeLocalId('idea'),
      text: text,
      createdAt: now,
      done: false,
      doneAt: null,
      updatedAt: now
    });
    saveState();

    input.value = '';
    if (errorElement) {
      errorElement.textContent = '';
      errorElement.hidden = true;
    }
    renderParking();

    if (isOverlay) {
      setOverlayLive('Idée garée pour plus tard.');
    } else {
      showToast('Idée garée pour plus tard.', 'info');
    }
    input.focus();
  }

  function clearParkingError() {
    if (!refs.parkingError) return;
    refs.parkingError.hidden = true;
    refs.parkingError.textContent = '';
  }

  function handleParkingSubmit(event) {
    event.preventDefault();
    clearParkingError();
    addDistractionFrom(refs.parkingInput, refs.parkingError, false);
  }

  function handleOverlayParkingSubmit(event) {
    event.preventDefault();
    addDistractionFrom(refs.overlayParkingInput, null, true);
  }

  function handleDistractionAction(event) {
    var actionElement = event.target.closest ? event.target.closest('[data-action]') : null;
    if (!actionElement) return;

    var row = actionElement.closest('[data-distraction-id]');
    if (!row) return;

    var distractionId = row.getAttribute('data-distraction-id');
    var action = actionElement.getAttribute('data-action');
    var idea = (state.distractions || []).filter(function (item) {
      return item.id === distractionId;
    })[0];
    if (!idea) return;

    if (action === 'distraction-toggle') {
      idea.done = !idea.done;
      idea.doneAt = idea.done ? Date.now() : null;
      idea.updatedAt = Date.now();
      saveState();
      renderParking();
      var nextButton = refs.distractionList.querySelector(
        '[data-distraction-id="' + distractionId + '"] [data-action="distraction-toggle"]'
      );
      if (nextButton) nextButton.focus();
      return;
    }

    if (action === 'distraction-delete') {
      if (!window.confirm('Supprimer cette idée du parking ?')) return;

      state.distractions = state.distractions.filter(function (item) {
        return item.id !== distractionId;
      });
      saveState();
      renderParking();
      showToast('Idée supprimée.', 'info');
      if (refs.parkingInput) refs.parkingInput.focus();
    }
  }

  function setupRoadmap() {
    if (refs.roadmapList) {
      refs.roadmapList.addEventListener('click', handleRoadmapAction);
    }
  }

  function renderRoadmap() {
    if (!refs.roadmapList) return;

    var steps = (Array.isArray(state.roadmap) ? state.roadmap.slice() : []).sort(function (a, b) {
      return a.order - b.order;
    });
    var doneCount = steps.filter(function (step) { return step.done; }).length;
    var total = steps.length;
    var percent = total > 0 ? Math.round((doneCount / total) * 100) : 0;
    var todayTasks = getCurrentTasks();

    if (refs.roadmapProgressCount) {
      refs.roadmapProgressCount.textContent = doneCount + ' / ' + total;
    }
    if (refs.roadmapProgressFill) {
      refs.roadmapProgressFill.style.width = percent + '%';
    }
    if (refs.roadmapProgress) {
      refs.roadmapProgress.setAttribute('aria-valuenow', String(percent));
      refs.roadmapProgress.setAttribute('aria-valuetext', doneCount + ' étapes terminées sur ' + total + ', ' + percent + ' %');
    }
    if (refs.roadmapEmpty) {
      refs.roadmapEmpty.hidden = steps.length > 0;
    }

    while (refs.roadmapList.firstChild) {
      refs.roadmapList.removeChild(refs.roadmapList.firstChild);
    }

    steps.forEach(function (step, index) {
      var row = document.createElement('article');
      row.className = 'roadmap-step' + (step.done ? ' is-done' : '');
      row.setAttribute('data-roadmap-id', step.id);

      var check = document.createElement('button');
      check.type = 'button';
      check.className = 'task-check';
      check.setAttribute('data-action', 'roadmap-toggle');
      check.setAttribute('aria-pressed', step.done ? 'true' : 'false');
      check.setAttribute('aria-label', step.done
        ? 'Rouvrir l’étape ' + step.title
        : 'Marquer l’étape ' + step.title + ' comme acquise');
      var checkBox = document.createElement('span');
      checkBox.className = 'task-check-box';
      checkBox.appendChild(createIcon('check', 'check-icon'));
      check.appendChild(checkBox);

      var main = document.createElement('div');
      main.className = 'roadmap-step-main';
      var heading = document.createElement('div');
      heading.className = 'roadmap-step-heading';
      var rank = document.createElement('span');
      rank.className = 'roadmap-rank';
      rank.textContent = String(index + 1).padStart(2, '0');
      var title = document.createElement('h3');
      title.className = 'roadmap-step-title';
      title.textContent = step.title;
      heading.appendChild(rank);
      heading.appendChild(title);
      if (step.done) {
        var doneBadge = document.createElement('span');
        doneBadge.className = 'status-badge status-done';
        doneBadge.textContent = 'Terminée';
        heading.appendChild(doneBadge);
      }

      var meta = document.createElement('div');
      meta.className = 'roadmap-step-meta';
      meta.appendChild(createCategoryChip(step.category));

      var description = document.createElement('p');
      description.className = 'roadmap-step-description';
      description.textContent = step.description || '';

      main.appendChild(heading);
      main.appendChild(meta);
      if (step.description) main.appendChild(description);

      var actions = document.createElement('div');
      actions.className = 'roadmap-step-actions';

      var alreadyToday = todayTasks.some(function (task) {
        return task.roadmapId === step.id;
      });
      var addButton = document.createElement('button');
      addButton.type = 'button';
      addButton.className = 'btn btn--soft btn--tiny';
      addButton.setAttribute('data-action', 'roadmap-add');
      addButton.setAttribute('aria-label', alreadyToday
        ? 'Déjà ajoutée aux tâches d’aujourd’hui'
        : 'Ajouter l’étape ' + step.title + ' aux tâches d’aujourd’hui');
      addButton.disabled = alreadyToday;
      addButton.textContent = alreadyToday ? 'Ajoutée aujourd’hui' : 'Ajouter à aujourd’hui';
      actions.appendChild(addButton);

      var edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'icon-button icon-button--small';
      edit.setAttribute('data-action', 'roadmap-edit');
      edit.setAttribute('aria-label', 'Modifier le nom de l’étape ' + step.title);
      edit.appendChild(createIcon('edit'));
      actions.appendChild(edit);

      row.appendChild(check);
      row.appendChild(main);
      row.appendChild(actions);
      refs.roadmapList.appendChild(row);
    });
  }

  function handleRoadmapAction(event) {
    var actionElement = event.target.closest ? event.target.closest('[data-action]') : null;
    if (!actionElement) return;

    var row = actionElement.closest('[data-roadmap-id]');
    if (!row) return;

    var stepId = row.getAttribute('data-roadmap-id');
    var step = state.roadmap.filter(function (item) { return item.id === stepId; })[0];
    if (!step) return;

    var action = actionElement.getAttribute('data-action');

    if (action === 'roadmap-toggle') {
      step.done = !step.done;
      step.doneAt = step.done ? Date.now() : null;
      step.updatedAt = Date.now();
      saveState();
      renderRoadmap();
      showToast(step.done ? 'Étape validée.' : 'Étape rouverte.', 'info');
      return;
    }

    if (action === 'roadmap-edit') {
      var title = window.prompt('Nom de l’étape :', step.title);
      if (title === null) return;
      title = title.trim();
      if (!title) {
        showToast('Le nom de l’étape ne peut pas être vide.', 'error');
        return;
      }
      step.title = title.slice(0, 120);
      step.updatedAt = Date.now();
      saveState();
      renderRoadmap();
      showToast('Étape modifiée.', 'info');
      return;
    }

    if (action === 'roadmap-add') {
      addRoadmapStepToToday(step);
    }
  }

  function addRoadmapStepToToday(step) {
    var tasks = getCurrentTasks();
    var alreadyToday = tasks.some(function (task) {
      return task.roadmapId === step.id;
    });
    if (alreadyToday) {
      showToast('Cette étape est déjà dans tes tâches aujourd’hui.', 'info');
      return;
    }
    if (tasks.length >= MAX_TASKS) {
      showToast('Limite de 6 tâches atteinte pour aujourd’hui.', 'error');
      return;
    }

    var now = Date.now();
    var day = getDayData(currentDayKey, true);
    day.tasks.push({
      id: createTaskId(),
      title: step.title.slice(0, 120),
      category: step.category,
      duration: 25,
      firstAction: ('Ouvrir une ressource sur « ' + step.title + ' » et noter la première question.').slice(0, 200),
      priority: false,
      done: false,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
      reports: [],
      subtasks: [],
      roadmapId: step.id,
      fromReviewDate: null
    });

    saveState();
    renderToday();
    renderRoadmap();
    showToast('« ' + step.title + ' » ajoutée à aujourd’hui.', 'info');
  }

  function setupReview() {
    if (refs.reviewForm) {
      refs.reviewForm.addEventListener('submit', handleReviewSubmit);
    }
    if (refs.yesterdayPriorities) {
      refs.yesterdayPriorities.addEventListener('click', handleYesterdayPriorityAction);
    }
  }

  function getReviewForDay(dayKey, create) {
    var day = getDayData(dayKey, create);
    if (!day) return normalizeReview(null);
    day.review = normalizeReview(day.review);
    return day.review;
  }

  function renderReview() {
    if (!refs.reviewForm) return;

    var review = getReviewForDay(currentDayKey, false);

    if (refs.reviewLearned && document.activeElement !== refs.reviewLearned) {
      refs.reviewLearned.value = review.learned;
    }
    if (refs.reviewBlocked && document.activeElement !== refs.reviewBlocked) {
      refs.reviewBlocked.value = review.blocked;
    }

    var priorityFields = [refs.reviewPriority1, refs.reviewPriority2, refs.reviewPriority3];
    priorityFields.forEach(function (field, index) {
      if (field && document.activeElement !== field) {
        field.value = review.tomorrowPriorities[index] || '';
      }
    });

    if (refs.reviewStatusChip) {
      refs.reviewStatusChip.className = 'chip' + (review.updatedAt ? ' chip--accent' : '');
      refs.reviewStatusChip.textContent = review.updatedAt ? 'Enregistré' : 'À remplir';
    }
    if (refs.reviewSavedHint) {
      refs.reviewSavedHint.textContent = review.updatedAt
        ? 'Dernier enregistrement à ' + formatTime(new Date(review.updatedAt)) + '.'
        : '';
    }
  }

  function handleReviewSubmit(event) {
    event.preventDefault();

    var day = getDayData(currentDayKey, true);
    var review = normalizeReview(day.review);
    review.learned = refs.reviewLearned ? refs.reviewLearned.value.trim() : '';
    review.blocked = refs.reviewBlocked ? refs.reviewBlocked.value.trim() : '';
    review.tomorrowPriorities = [
      refs.reviewPriority1 ? refs.reviewPriority1.value.trim() : '',
      refs.reviewPriority2 ? refs.reviewPriority2.value.trim() : '',
      refs.reviewPriority3 ? refs.reviewPriority3.value.trim() : ''
    ];
    review.updatedAt = Date.now();
    day.review = review;

    saveState();
    renderReview();
    showToast('Bilan du soir enregistré.', 'info');
  }

  function renderYesterdayPriorities(tasks) {
    if (!refs.yesterdayPriorities) return;

    var previousKey = getDateKeyOffset(-1);
    var previousDay = getDayData(previousKey, false);
    var review = previousDay && previousDay.review
      ? normalizeReview(previousDay.review)
      : normalizeReview(null);
    var priorities = review.tomorrowPriorities
      .map(function (priority) { return priority.trim(); })
      .filter(Boolean);

    while (refs.yesterdayPriorities.firstChild) {
      refs.yesterdayPriorities.removeChild(refs.yesterdayPriorities.firstChild);
    }

    if (!priorities.length) {
      refs.yesterdayPriorities.hidden = true;
      return;
    }

    refs.yesterdayPriorities.hidden = false;
    var heading = document.createElement('p');
    heading.className = 'yesterday-priorities-title';
    heading.textContent = 'Priorités préparées hier pour aujourd’hui';
    refs.yesterdayPriorities.appendChild(heading);

    review.tomorrowPriorities.forEach(function (priority, index) {
      var text = priority.trim();
      if (!text) return;

      var added = tasks.some(function (task) {
        return task.fromReviewDate === previousKey && task.title === text;
      });

      var row = document.createElement('div');
      row.className = 'yesterday-priority' + (added ? ' is-added' : '');
      var label = document.createElement('span');
      label.className = 'yesterday-priority-text';
      label.textContent = text;

      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn btn--soft btn--tiny';
      button.setAttribute('data-action', 'add-review-priority');
      button.setAttribute('data-review-index', String(index));
      button.disabled = added;
      button.textContent = added ? 'Ajoutée' : 'Ajouter';
      button.setAttribute('aria-label', added
        ? 'Priorité déjà ajoutée aux tâches d’aujourd’hui'
        : 'Ajouter la priorité « ' + text + ' » aux tâches d’aujourd’hui');

      row.appendChild(label);
      row.appendChild(button);
      refs.yesterdayPriorities.appendChild(row);
    });
  }

  function handleYesterdayPriorityAction(event) {
    var actionElement = event.target.closest
      ? event.target.closest('[data-action="add-review-priority"]')
      : null;
    if (!actionElement) return;

    var previousKey = getDateKeyOffset(-1);
    var previousDay = getDayData(previousKey, false);
    if (!previousDay) return;

    var review = normalizeReview(previousDay.review);
    var index = Number(actionElement.getAttribute('data-review-index'));
    var text = review.tomorrowPriorities[index] ? review.tomorrowPriorities[index].trim() : '';
    if (!text) return;

    var tasks = getCurrentTasks();
    if (tasks.some(function (task) { return task.fromReviewDate === previousKey && task.title === text; })) {
      showToast('Cette priorité est déjà ajoutée aujourd’hui.', 'info');
      return;
    }
    if (tasks.length >= MAX_TASKS) {
      showToast('Limite de 6 tâches atteinte pour aujourd’hui.', 'error');
      return;
    }
    if (tasks.filter(function (task) { return task.priority; }).length >= MAX_PRIORITIES) {
      showToast('Trois priorités maximum. Retire une étoile avant d’en ajouter une autre.', 'error');
      return;
    }

    var now = Date.now();
    var day = getDayData(currentDayKey, true);
    day.tasks.push({
      id: createTaskId(),
      title: text.slice(0, 120),
      category: 'other',
      duration: 25,
      firstAction: ('Préparer la première étape de « ' + text + ' ».').slice(0, 200),
      priority: true,
      done: false,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
      reports: [],
      subtasks: [],
      roadmapId: null,
      fromReviewDate: previousKey
    });

    saveState();
    renderToday();
    showToast('Priorité ajoutée à aujourd’hui.', 'info');
  }

  function setupProgressScreen() {
    if (refs.restDaySelect) {
      refs.restDaySelect.addEventListener('change', function () {
        var value = Number(refs.restDaySelect.value);
        if (!isFinite(value) || value < 0 || value > 6) return;
        state.settings.restDay = Math.floor(value);
        saveState();
        renderProgressScreen();
        showToast('Jour de repos : ' + capitalize(WEEKDAYS[state.settings.restDay]) + '.', 'info');
      });
    }

    if (refs.dataExportButton) {
      refs.dataExportButton.addEventListener('click', exportDataJson);
    }

    if (refs.dataImportButton && refs.dataImportInput) {
      refs.dataImportButton.addEventListener('click', function () {
        refs.dataImportInput.click();
      });
    }

    if (refs.dataImportInput) {
      refs.dataImportInput.addEventListener('change', handleDataImportFile);
    }
  }

  function getMissedBlocksForDay(dayKey, now) {
    if (isBeforeTracking(dayKey) || isRestDayKey(dayKey)) return 0;

    var blocks = getPlanBlocksForDay(dayKey);
    var date = parseDateKey(dayKey);
    if (!date) return 0;

    var missed = 0;
    blocks.forEach(function (block) {
      var endAt = dateAtLocalTime(date, block.end);
      if (!endAt || endAt.getTime() > now.getTime()) return;

      var record = getBlockRecord(dayKey, block.id);
      if (record && (record.done || record.excused)) return;
      missed += 1;
    });

    return missed;
  }

  function getRecentDayData(count) {
    var now = new Date();
    var result = [];

    for (var offset = count - 1; offset >= 0; offset -= 1) {
      var date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset, 12, 0, 0, 0);
      var key = dateKey(date);
      var tracked = !isBeforeTracking(key);
      var day = getDayData(key, false);
      var tasks = tracked && day && Array.isArray(day.tasks) ? day.tasks : [];
      var info = getDaySuccessInfo(key);
      var focusSeconds = tracked ? state.focusSessions.reduce(function (sum, session) {
        return sum + (session.dayKey === key ? (Number(session.durationSeconds) || 0) : 0);
      }, 0) : 0;

      result.push({
        key: key,
        date: date,
        isToday: key === currentDayKey,
        tracked: tracked,
        info: info,
        focusSeconds: focusSeconds,
        tasksCount: tasks.length,
        tasksDone: tasks.filter(function (task) { return task.done; }).length,
        missed: tracked ? getMissedBlocksForDay(key, now) : 0
      });
    }

    return result;
  }

  function renderReportReasons() {
    if (!refs.reportHistory) return;

    var reports = Array.isArray(state.reportReasons) ? state.reportReasons : [];
    var validReports = reports.filter(function (report) {
      return report && typeof report.reason === 'string' && report.reason.trim();
    });

    if (refs.reportCount) {
      refs.reportCount.textContent = validReports.length + (validReports.length > 1 ? ' reports' : ' report');
    }

    while (refs.reportHistory.firstChild) {
      refs.reportHistory.removeChild(refs.reportHistory.firstChild);
    }

    if (!validReports.length) {
      if (refs.reportMostFrequent) refs.reportMostFrequent.hidden = true;
      if (refs.reportEmpty) refs.reportEmpty.hidden = false;
      return;
    }

    if (refs.reportEmpty) refs.reportEmpty.hidden = true;

    var groups = {};
    validReports.forEach(function (report) {
      var key = report.reason.trim().toLowerCase();
      if (!groups[key]) {
        groups[key] = { label: report.reason.trim(), count: 0 };
      }
      groups[key].count += 1;
    });

    var sortedGroups = Object.keys(groups).map(function (key) {
      return groups[key];
    }).sort(function (a, b) {
      if (b.count !== a.count) return b.count - a.count;
      return a.label.localeCompare(b.label, 'fr');
    });

    if (refs.reportMostFrequent) {
      refs.reportMostFrequent.hidden = false;
      while (refs.reportMostFrequent.firstChild) {
        refs.reportMostFrequent.removeChild(refs.reportMostFrequent.firstChild);
      }
      var topLabel = document.createElement('p');
      topLabel.className = 'report-top-label';
      topLabel.textContent = 'Raison la plus fréquente';
      var topReason = document.createElement('strong');
      topReason.textContent = sortedGroups[0].label;
      var topCount = document.createElement('span');
      topCount.className = 'report-top-count';
      topCount.textContent = sortedGroups[0].count + ' fois';
      refs.reportMostFrequent.appendChild(topLabel);
      refs.reportMostFrequent.appendChild(topReason);
      refs.reportMostFrequent.appendChild(topCount);
    }

    validReports.slice().sort(function (a, b) {
      return (b.createdAt || 0) - (a.createdAt || 0);
    }).slice(0, 8).forEach(function (report) {
      var item = document.createElement('article');
      item.className = 'report-item';
      var reason = document.createElement('p');
      reason.className = 'report-item-reason';
      reason.textContent = report.reason;
      var meta = document.createElement('p');
      meta.className = 'report-item-meta';
      var fromDate = report.fromDayKey ? parseDateKey(report.fromDayKey) : null;
      meta.textContent = (report.taskTitle || 'Tâche')
        + (fromDate ? ' · ' + formatDayMonth(fromDate) : '');
      item.appendChild(reason);
      item.appendChild(meta);
      refs.reportHistory.appendChild(item);
    });
  }

  function renderProgressScreen() {
    if (!refs.weekGrid) return;

    var days = getRecentDayData(7);
    var trackedDays = days.filter(function (day) { return day.tracked; });
    var streak = getCurrentStreak();
    var focusSeconds = trackedDays.reduce(function (sum, day) { return sum + day.focusSeconds; }, 0);
    var tasksCount = trackedDays.reduce(function (sum, day) { return sum + day.tasksCount; }, 0);
    var tasksDone = trackedDays.reduce(function (sum, day) { return sum + day.tasksDone; }, 0);
    var missed = trackedDays.reduce(function (sum, day) { return sum + day.missed; }, 0);
    var taskRate = tasksCount > 0 ? Math.round((tasksDone / tasksCount) * 100) : 0;

    if (refs.statStreak) {
      refs.statStreak.textContent = streak + (streak > 1 ? ' jours' : ' jour');
    }
    if (refs.statFocus) {
      refs.statFocus.textContent = formatFocusSeconds(focusSeconds);
    }
    if (refs.statTaskRate) {
      refs.statTaskRate.textContent = taskRate + ' %';
    }
    if (refs.statTaskDetail) {
      refs.statTaskDetail.textContent = tasksDone + ' / ' + tasksCount + ' tâches · 7 jours';
    }
    if (refs.statMissed) {
      refs.statMissed.textContent = String(missed);
    }
    if (refs.weekRange && days.length) {
      refs.weekRange.textContent = formatDateNoWeekday(days[0].date) + ' – ' + formatDateNoWeekday(days[days.length - 1].date);
    }
    if (refs.progressTrackingNote) {
      var trackingDate = parseDateKey(getTrackingStartKey());
      refs.progressTrackingNote.textContent = trackingDate
        ? 'Suivi depuis le ' + formatDateNoWeekday(trackingDate) + '.'
        : '';
    }

    if (refs.restDaySelect) {
      refs.restDaySelect.value = String(state.settings.restDay);
    }

    while (refs.weekGrid.firstChild) {
      refs.weekGrid.removeChild(refs.weekGrid.firstChild);
    }

    var maxFocus = trackedDays.reduce(function (max, day) {
      return Math.max(max, day.focusSeconds);
    }, 0);

    days.forEach(function (day) {
      var statusKey = !day.tracked
        ? 'before'
        : (day.info.rest
          ? 'rest'
          : (day.info.success ? 'success' : (day.isToday ? 'pending' : 'failed')));
      var statusLabel = statusKey === 'before'
        ? '—'
        : (statusKey === 'rest'
          ? 'Repos'
          : (statusKey === 'success' ? 'Réussi' : (statusKey === 'pending' ? 'En cours' : 'Non réussi')));

      var card = document.createElement('article');
      card.className = 'week-day week-day--' + statusKey + (day.isToday ? ' is-today' : '');
      var dayName = '';
      try {
        dayName = capitalize(new Intl.DateTimeFormat('fr-FR', { weekday: 'short' }).format(day.date));
      } catch (error) {
        dayName = capitalize(WEEKDAYS[day.date.getDay()].slice(0, 3)) + '.';
      }

      card.setAttribute('aria-label', dayName + ' ' + day.date.getDate()
        + (day.tracked
          ? ' : ' + statusLabel + ', ' + formatFocusSeconds(day.focusSeconds)
            + ', ' + day.tasksDone + ' tâches terminées sur ' + day.tasksCount
            + (day.missed ? ', ' + day.missed + ' bloc' + (day.missed > 1 ? 's' : '') + ' manqué' + (day.missed > 1 ? 's' : '') : '')
          : ' : avant le début du suivi'));

      var label = document.createElement('p');
      label.className = 'week-day-name';
      label.textContent = dayName;
      var date = document.createElement('p');
      date.className = 'week-day-date';
      date.textContent = String(day.date.getDate());
      var badge = document.createElement('span');
      badge.className = 'week-day-status';
      badge.textContent = statusLabel;
      var focus = document.createElement('p');
      focus.className = 'week-day-focus';
      focus.textContent = day.tracked ? formatFocusSeconds(day.focusSeconds) : '—';
      var tasks = document.createElement('p');
      tasks.className = 'week-day-tasks';
      tasks.textContent = day.tracked ? day.tasksDone + '/' + day.tasksCount : '—';
      var bar = document.createElement('div');
      bar.className = 'week-day-bar';
      var fill = document.createElement('span');
      fill.style.width = (day.tracked && day.focusSeconds > 0 && maxFocus > 0
        ? Math.max(4, Math.round((day.focusSeconds / maxFocus) * 100))
        : 0) + '%';
      bar.appendChild(fill);

      card.appendChild(label);
      card.appendChild(date);
      card.appendChild(badge);
      card.appendChild(bar);
      card.appendChild(focus);
      card.appendChild(tasks);
      refs.weekGrid.appendChild(card);
    });

    renderReportReasons();
  }

  function exportDataJson() {
    var now = new Date();
    var payload = {
      app: 'Cap Ingénieur IA',
      schemaVersion: SCHEMA_VERSION,
      exportedAt: now.toISOString(),
      data: state
    };
    var content = JSON.stringify(payload, null, 2);
    downloadTextFile(
      content,
      'cap-ingenieur-ia-sauvegarde-' + dateKey(now) + '.json',
      'application/json;charset=utf-8'
    );
    showToast('Sauvegarde exportée.', 'info');
  }

  function applyImportedState(rawData) {
    hideStrictAlert();
    closeFocusOverlay({ silent: true });

    state = normalizeState(rawData);
    currentDayKey = dateKey(new Date());
    selectedWeekday = new Date().getDay();
    editingTaskId = null;
    selectedFocusTaskId = null;
    resetTaskFormFields();
    resetBlockForm();
    applyStrictModeState(false);
    lastScheduleSignature = '';
    applyTheme(getPreferredTheme());
    writeState(state);
    renderDate();
    renderWhy();
    renderToday();
    renderTodaySchedule();
    renderPlanning();
    renderFocus();
    renderStrictUI();
    renderReview();
    renderRoadmap();
    renderProgressScreen();
    syncFocusTimer(false);
    updateLiveSchedule(true);
    updateFocusPill();
  }

  function handleDataImportFile(event) {
    var input = event.target;
    var file = input.files && input.files[0];
    if (!file) return;

    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result || ''));
        var data = isObject(parsed.data) ? parsed.data : parsed;
        if (!isObject(data)
          || (!isObject(data.days) && !isObject(data.settings) && typeof data.schemaVersion !== 'number')) {
          throw new Error('Format inconnu');
        }

        if (!window.confirm('Importer cette sauvegarde ? Toutes les données actuelles seront remplacées.')) {
          input.value = '';
          return;
        }

        applyImportedState(data);
        input.value = '';
        showToast('Sauvegarde importée.', 'info');
      } catch (error) {
        input.value = '';
        showToast('Ce fichier ne ressemble pas à une sauvegarde Cap Ingénieur IA.', 'error');
      }
    };
    reader.onerror = function () {
      input.value = '';
      showToast('Impossible de lire ce fichier.', 'error');
    };
    reader.readAsText(file, 'utf-8');
  }

  function getRouteFromHash() {
    var key = window.location.hash.replace(/^#\/?/, '').toLowerCase();
    return ROUTES[key] ? key : DEFAULT_ROUTE;
  }

  function setHash(routeKey, replace) {
    var target = '#' + routeKey;
    if (window.location.hash === target) return;

    try {
      if (replace && window.history && window.history.replaceState) {
        window.history.replaceState(null, '', target);
      } else {
        window.location.hash = target;
      }
    } catch (error) {
      try {
        window.location.hash = target;
      } catch (fallbackError) {}
    }
  }

  function renderRoute(routeKey, options) {
    options = options || {};
    var route = ROUTES[routeKey] || ROUTES[DEFAULT_ROUTE];
    var resolvedKey = ROUTES[routeKey] ? routeKey : DEFAULT_ROUTE;

    refs.screens.forEach(function (screen) {
      screen.hidden = screen.getAttribute('data-screen') !== route.screen;
    });

    refs.navLinks.forEach(function (link) {
      if (link.getAttribute('data-route') === resolvedKey) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    });

    currentRoute = resolvedKey;
    document.title = route.title + ' · Cap Ingénieur IA';

    if (route.screen === 'focus') {
      renderFocus();
    } else if (route.screen === 'roadmap') {
      renderRoadmap();
    } else if (route.screen === 'progress') {
      renderProgressScreen();
    } else if (route.screen === 'today') {
      renderReview();
    }

    if (options.scroll !== false) {
      window.scrollTo(0, 0);
    }

    if (options.focus) {
      window.setTimeout(function () {
        var activeScreen = refs.screens.filter(function (screen) {
          return !screen.hidden;
        })[0];
        var heading = activeScreen ? activeScreen.querySelector('h1') : null;
        if (heading) {
          heading.focus({ preventScroll: true });
        }
      }, 30);
    }
  }

  function setupNavigation() {
    refs.navLinks.forEach(function (link) {
      link.addEventListener('click', function () {
        var routeKey = link.getAttribute('data-route');
        if (routeKey === currentRoute) {
          renderRoute(routeKey, { focus: true });
        }
      });
    });

    window.addEventListener('hashchange', function () {
      checkDayChange(false);
      var routeKey = getRouteFromHash();
      setHash(routeKey, true);
      renderRoute(routeKey, { focus: true });
    });
  }

  function pad2(number) {
    return number < 10 ? '0' + number : String(number);
  }

  function dateKey(date) {
    var d = date || new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function formatLongDate(date) {
    try {
      return new Intl.DateTimeFormat('fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      }).format(date);
    } catch (error) {
      return WEEKDAYS[date.getDay()] + ' ' + date.getDate() + '/' + (date.getMonth() + 1) + '/' + date.getFullYear();
    }
  }

  function formatShortDate(date) {
    try {
      return new Intl.DateTimeFormat('fr-FR', {
        weekday: 'short',
        day: 'numeric',
        month: 'short'
      }).format(date);
    } catch (error) {
      return formatLongDate(date);
    }
  }

  function formatTime(date) {
    return pad2(date.getHours()) + ':' + pad2(date.getMinutes());
  }

  function capitalize(text) {
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
  }

  function getWeekNumber(date) {
    var d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    var day = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - day);
    var yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  }

  function renderDate() {
    var now = new Date();
    if (refs.todayDate) refs.todayDate.textContent = capitalize(formatLongDate(now));
    if (refs.topbarDate) refs.topbarDate.textContent = capitalize(formatShortDate(now));
    if (refs.weekChip) refs.weekChip.textContent = 'Semaine ' + getWeekNumber(now);
  }

  function setupDayWatcher() {
    scheduleMidnightCheck();

    window.setInterval(function () {
      checkDayChange(false);
    }, 30000);

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        flushPendingSave();
      } else {
        checkDayChange(true);
        renderDate();
        updateLiveSchedule(true);
        syncFocusTimer(true);
        updateFocusDisplays();
      }
    });

    window.addEventListener('focus', function () {
      checkDayChange(false);
      updateLiveSchedule(true);
      syncFocusTimer(true);
      updateFocusDisplays();
    });
  }

  function scheduleMidnightCheck() {
    window.clearTimeout(midnightTimer);
    var now = new Date();
    var nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1, 0);
    var delay = Math.max(1000, nextMidnight.getTime() - now.getTime());

    midnightTimer = window.setTimeout(function () {
      checkDayChange(true);
      scheduleMidnightCheck();
    }, delay);
  }

  function checkDayChange(announce) {
    var now = new Date();
    var nextKey = dateKey(now);
    if (nextKey === currentDayKey) return;

    var oldWeekday = new Date(currentDayKey + 'T12:00:00').getDay();
    var previousDayKey = currentDayKey;
    if (freezePreviousDayPlan(previousDayKey)) {
      saveState();
    }
    currentDayKey = nextKey;

    if (selectedWeekday === oldWeekday) {
      selectedWeekday = now.getDay();
    }

    applyStrictModeState(true);
    resetTaskFormFields();
    resetBlockForm();
    lastScheduleSignature = '';
    renderDate();
    renderToday();
    renderTodaySchedule();
    renderPlanning();
    syncFocusTimer(true);
    renderFocus();
    renderStrictUI();
    renderReview();
    renderRoadmap();
    renderProgressScreen();

    if (announce) {
      showToast('Nouveau jour : ' + capitalize(formatLongDate(now)) + '.', 'info');
    }

    document.dispatchEvent(new CustomEvent('cap:daychange', {
      detail: { dayKey: nextKey }
    }));
  }

  function setupStorageSync() {
    window.addEventListener('storage', function (event) {
      if (event.key !== STORAGE_KEY) return;

      if (!event.newValue) {
        state = defaultState();
        editingTaskId = null;
        resetTaskFormFields();
        resetBlockForm();
        lastScheduleSignature = '';
        selectedWeekday = new Date().getDay();
        applyTheme(getPreferredTheme());
        renderWhy();
        renderToday();
        renderTodaySchedule();
        renderPlanning();
        renderFocus();
        renderStrictUI();
        renderReview();
        renderRoadmap();
        renderProgressScreen();
        setSaveStatus('idle');
        showToast('Les données ont été réinitialisées dans un autre onglet.', 'info');
        return;
      }

      try {
        var incoming = normalizeState(JSON.parse(event.newValue));
        var keepLocalWhy = refs.whyInput &&
          document.activeElement === refs.whyInput &&
          refs.whyInput.value !== state.why;
        var localWhy = refs.whyInput ? refs.whyInput.value : '';

        state = incoming;
        applyStrictModeState(false);

        if (keepLocalWhy) {
          state.why = localWhy;
          updateWhyCount();
        } else {
          renderWhy();
        }

        lastScheduleSignature = '';
        applyTheme(getPreferredTheme());
        renderDate();
        renderToday();
        renderTodaySchedule();
        renderPlanning();
        syncFocusTimer(false);
        renderFocus();
        renderStrictUI();
        renderReview();
        renderRoadmap();
        renderProgressScreen();
        showToast('Données actualisées depuis un autre onglet.', 'info');
      } catch (error) {
        showToast('La mise à jour reçue est illisible.', 'error');
      }
    });
  }

  function showToast(message, type) {
    if (!refs.toastRegion) return;

    var toast = document.createElement('div');
    toast.className = 'toast' + (type ? ' toast--' + type : '');
    toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
    toast.textContent = message;
    refs.toastRegion.appendChild(toast);

    while (refs.toastRegion.children.length > 3) {
      refs.toastRegion.removeChild(refs.toastRegion.firstElementChild);
    }

    window.setTimeout(function () {
      toast.classList.add('is-leaving');
      window.setTimeout(function () {
        if (toast.parentNode) {
          toast.parentNode.removeChild(toast);
        }
      }, 220);
    }, 4200);
  }
})();
