(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var $ = function (sel, ctx) { return (ctx || doc).querySelector(sel); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); };
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var rub = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 });

  var storage = {
    get: function (key) {
      try { return window.localStorage.getItem(key); } catch (e) { return null; }
    },
    set: function (key, value) {
      try { window.localStorage.setItem(key, value); } catch (e) { /* демо работает и без сохранения */ }
    }
  };

  function uid() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
    return 'task-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  /* ---------- Тема ---------- */
  var themeMeta = $('meta[name="theme-color"]');
  var themeButtons = $$('[data-theme-toggle]');
  var themeLabels = $$('[data-theme-label]');

  function applyTheme(theme, persist) {
    root.dataset.theme = theme;
    if (persist) storage.set('potok-theme', theme);
    if (themeMeta) themeMeta.setAttribute('content', theme === 'dark' ? '#111410' : '#f4f1e8');
    var isDark = theme === 'dark';
    themeButtons.forEach(function (btn) {
      if (btn.getAttribute('role') !== 'option') btn.setAttribute('aria-pressed', String(isDark));
    });
    themeLabels.forEach(function (el) {
      el.textContent = isDark ? 'Включить светлую тему' : 'Включить тёмную тему';
    });
  }

  applyTheme(root.dataset.theme === 'dark' ? 'dark' : 'light', false);

  themeButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      applyTheme(root.dataset.theme === 'dark' ? 'light' : 'dark', true);
      if (btn.closest('.palette')) closePalette();
    });
  });

  /* ---------- Демо-задачи ---------- */
  var TASKS_KEY = 'potok-tasks-v1';
  var form = $('#task-form');
  var input = $('#task-input');
  var list = $('#task-list');
  var empty = $('#task-empty');
  var error = $('#task-error');
  var progress = $('#demo-progress');
  var progressBar = $('#demo-progress-bar');
  var progressText = $('#demo-progress-text');
  var srStatus = $('#sr-status');
  var announceTimer = null;

  var seedTasks = [
    { id: 'seed-1', text: 'Сверить смету с дизайнером', done: false },
    { id: 'seed-2', text: 'Забронировать стол на вечер', done: false },
    { id: 'seed-3', text: 'Прогулка без телефона', done: true }
  ];

  var tasks;
  var saved = storage.get(TASKS_KEY);

  if (saved === null) {
    tasks = seedTasks.map(function (task) { return Object.assign({}, task); });
  } else {
    try {
      var parsed = JSON.parse(saved);
      tasks = Array.isArray(parsed)
        ? parsed
            .filter(function (task) { return task && typeof task.text === 'string'; })
            .map(function (task) {
              return { id: String(task.id || uid()), text: task.text, done: Boolean(task.done) };
            })
        : seedTasks.map(function (task) { return Object.assign({}, task); });
    } catch (e) {
      tasks = seedTasks.map(function (task) { return Object.assign({}, task); });
    }
  }

  function saveTasks() {
    storage.set(TASKS_KEY, JSON.stringify(tasks));
  }

  function announce(message) {
    window.clearTimeout(announceTimer);
    srStatus.textContent = '';
    announceTimer = window.setTimeout(function () { srStatus.textContent = message; }, 40);
  }

  function updateProgress() {
    var total = tasks.length;
    var done = tasks.reduce(function (sum, task) { return sum + (task.done ? 1 : 0); }, 0);
    progressBar.style.transform = 'scaleX(' + (total ? done / total : 0) + ')';
    progress.setAttribute('aria-valuenow', String(done));
    progress.setAttribute('aria-valuemax', String(total || 1));
    progress.setAttribute('aria-valuetext', total ? 'Выполнено ' + done + ' из ' + total : 'Задач пока нет');
    progressText.textContent = total ? 'Выполнено ' + done + ' из ' + total : 'Задач пока нет';
    empty.hidden = total !== 0;
    list.hidden = total === 0;
  }

  function deleteIcon() {
    return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 7h16"/><path d="M9 7V5h6v2"/><path d="M6.5 7l1 13h9l1-13"/><path d="M10 11v5M14 11v5"/></svg>';
  }

  function createTaskNode(task) {
    var li = doc.createElement('li');
    li.className = 'task' + (task.done ? ' is-done' : '');
    li.dataset.id = task.id;

    var label = doc.createElement('label');
    label.className = 'task__label';

    var checkbox = doc.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'task__check';
    checkbox.checked = task.done;

    var text = doc.createElement('span');
    text.className = 'task__text';
    text.textContent = task.text;

    var remove = doc.createElement('button');
    remove.type = 'button';
    remove.className = 'task__delete';
    remove.setAttribute('aria-label', 'Удалить задачу: ' + task.text);
    remove.innerHTML = deleteIcon();

    checkbox.addEventListener('change', function () {
      task.done = checkbox.checked;
      li.classList.toggle('is-done', task.done);
      saveTasks();
      updateProgress();
      announce(task.done ? 'Задача выполнена' : 'Задача снова активна');
    });

    remove.addEventListener('click', function () {
      removeTask(task.id, remove);
    });

    label.appendChild(checkbox);
    label.appendChild(text);
    li.appendChild(label);
    li.appendChild(remove);
    return li;
  }

  function renderTasks(focusId) {
    list.replaceChildren.apply(list, tasks.map(createTaskNode));
    updateProgress();
    if (focusId) {
      var node = Array.prototype.find.call(list.children, function (item) { return item.dataset.id === focusId; });
      var check = node && node.querySelector('.task__check');
      if (check) check.focus();
    }
  }

  function removeTask(id, trigger) {
    var index = tasks.findIndex(function (task) { return task.id === id; });
    if (index < 0) return;

    var removed = tasks.splice(index, 1)[0];
    saveTasks();
    trigger.closest('.task').remove();
    updateProgress();

    var buttons = $$('.task__delete', list);
    if (buttons.length) {
      buttons[Math.min(index, buttons.length - 1)].focus();
    } else {
      input.focus();
    }

    announce('Задача удалена. Можно отменить действие.');
    showToast('Задача удалена', 'Отменить', function () {
      tasks.splice(Math.min(index, tasks.length), 0, removed);
      saveTasks();
      renderTasks(removed.id);
      announce('Действие отменено');
    });
  }

  function showFieldError(show) {
    error.hidden = !show;
    form.classList.toggle('is-invalid', show);
    input.setAttribute('aria-invalid', String(show));
    input.setAttribute('aria-describedby', show ? 'task-hint task-error' : 'task-hint');
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var value = input.value.trim();

    if (!value) {
      showFieldError(true);
      input.focus();
      return;
    }

    showFieldError(false);
    var task = { id: uid(), text: value, done: false };
    tasks.push(task);
    saveTasks();
    list.appendChild(createTaskNode(task));
    input.value = '';
    updateProgress();
    announce('Задача добавлена');
    input.focus();
    list.scrollTop = list.scrollHeight;
  });

  input.addEventListener('input', function () {
    if (form.classList.contains('is-invalid')) showFieldError(false);
  });

  renderTasks();

  /* ---------- Тосты ---------- */
  var toastRegion = $('#toasts');

  function showToast(message, actionLabel, onAction) {
    var toast = doc.createElement('div');
    toast.className = 'toast';
    toast.dataset.state = 'closed';

    var text = doc.createElement('p');
    text.className = 'toast__text';
    text.textContent = message;
    toast.appendChild(text);

    var action = null;
    if (actionLabel) {
      action = doc.createElement('button');
      action.type = 'button';
      action.className = 'toast__action';
      action.textContent = actionLabel;
      toast.appendChild(action);
    }

    var close = doc.createElement('button');
    close.type = 'button';
    close.className = 'toast__close';
    close.setAttribute('aria-label', 'Закрыть уведомление');
    close.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="m6 6 12 12M18 6 6 18"/></svg>';
    toast.appendChild(close);

    var current = $$('.toast', toastRegion);
    if (current.length >= 3) current[0].remove();
    toastRegion.appendChild(toast);

    requestAnimationFrame(function () {
      requestAnimationFrame(function () { toast.dataset.state = 'open'; });
    });

    var remaining = 6000;
    var startedAt = 0;
    var timer = null;

    function startTimer() {
      if (timer) return;
      startedAt = Date.now();
      timer = window.setTimeout(dismiss, remaining);
    }
    function pauseTimer() {
      if (!timer) return;
      window.clearTimeout(timer);
      timer = null;
      remaining = Math.max(1200, remaining - (Date.now() - startedAt));
    }
    function resumeTimer() {
      if (toast.dataset.state === 'open') startTimer();
    }
    function dismiss() {
      if (timer) {
        window.clearTimeout(timer);
        timer = null;
      }
      if (toast.dataset.state === 'closing') return;
      toast.dataset.state = 'closing';
      window.setTimeout(function () { toast.remove(); }, 240);
    }

    startTimer();
    toast.addEventListener('pointerenter', pauseTimer);
    toast.addEventListener('pointerleave', resumeTimer);
    toast.addEventListener('focusin', pauseTimer);
    toast.addEventListener('focusout', function (event) {
      if (!toast.contains(event.relatedTarget)) resumeTimer();
    });

    if (action) {
      action.addEventListener('click', function () {
        dismiss();
        if (onAction) onAction();
      });
    }
    close.addEventListener('click', dismiss);
  }

  /* ---------- Палитра команд ---------- */
  var palette = $('#palette');
  var paletteInput = $('#palette-input');
  var paletteList = $('#palette-list');
  var paletteEmpty = $('#palette-empty');
  var paletteOptions = $$('.cmd', paletteList);
  var paletteOpener = null;
  var activeOption = null;

  function visibleOptions() {
    return paletteOptions.filter(function (option) { return !option.hidden; });
  }

  function setActiveOption(option) {
    activeOption = option || null;
    paletteOptions.forEach(function (item) {
      var active = item === activeOption;
      item.classList.toggle('is-active', active);
      item.setAttribute('aria-selected', String(active));
    });
    if (activeOption) {
      paletteInput.setAttribute('aria-activedescendant', activeOption.id);
    } else {
      paletteInput.removeAttribute('aria-activedescendant');
    }
  }

  function filterPalette() {
    var query = paletteInput.value.trim().toLowerCase();
    paletteOptions.forEach(function (option) {
      var label = $('.cmd__label', option);
      var haystack = (label ? label.textContent : option.textContent).toLowerCase();
      option.hidden = query !== '' && haystack.indexOf(query) === -1;
    });
    var visible = visibleOptions();
    paletteEmpty.hidden = visible.length !== 0;
    setActiveOption(visible[0] || null);
  }

  function openPalette(opener) {
    if (palette.open) return;
    if (navDialog.open) navDialog.close();
    paletteOpener = opener || doc.activeElement;
    paletteInput.value = '';
    filterPalette();
    if (typeof palette.showModal === 'function') palette.showModal();
    paletteInput.focus();
    syncScrollLock();
  }

  function closePalette() {
    if (palette.open) palette.close();
  }

  $$('[data-open-palette]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      openPalette(btn);
    });
  });

  $$('[data-close-palette]').forEach(function (btn) {
    btn.addEventListener('click', closePalette);
  });

  paletteInput.addEventListener('input', filterPalette);

  paletteInput.addEventListener('keydown', function (event) {
    var visible = visibleOptions();
    if (!visible.length) return;
    var current = visible.indexOf(activeOption);

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveOption(visible[(current + 1) % visible.length]);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveOption(visible[(current - 1 + visible.length) % visible.length]);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setActiveOption(visible[0]);
    } else if (event.key === 'End') {
      event.preventDefault();
      setActiveOption(visible[visible.length - 1]);
    } else if (event.key === 'Enter' && activeOption) {
      event.preventDefault();
      activeOption.click();
    }
  });

  paletteList.addEventListener('click', function (event) {
    var option = event.target.closest('.cmd');
    if (!option || option.hasAttribute('data-theme-toggle')) return;
    closePalette();
  });

  palette.addEventListener('click', function (event) {
    if (event.target === palette) closePalette();
  });

  palette.addEventListener('close', function () {
    if (paletteOpener && doc.contains(paletteOpener)) {
      paletteOpener.focus({ preventScroll: true });
    }
    syncScrollLock();
  });

  doc.addEventListener('keydown', function (event) {
    var key = event.key.toLowerCase();
    var isK = key === 'k' || event.code === 'KeyK';
    if ((event.ctrlKey || event.metaKey) && !event.altKey && isK) {
      event.preventDefault();
      if (palette.open) {
        closePalette();
      } else {
        openPalette(doc.activeElement);
      }
    }
  });

  /* ---------- Мобильное меню ---------- */
  var navDialog = $('#nav-dialog');
  var menuButton = $('#menu-open');

  menuButton.addEventListener('click', function () {
    if (typeof navDialog.showModal === 'function') navDialog.showModal();
    syncScrollLock();
  });

  function closeNav() {
    if (navDialog.open) navDialog.close();
  }

  $$('[data-close-nav]').forEach(function (btn) {
    btn.addEventListener('click', closeNav);
  });

  $$('a', navDialog).forEach(function (link) {
    link.addEventListener('click', closeNav);
  });

  navDialog.addEventListener('click', function (event) {
    if (event.target === navDialog) closeNav();
  });

  navDialog.addEventListener('close', syncScrollLock);

  function syncScrollLock() {
    root.classList.toggle('is-locked', palette.open || navDialog.open);
  }

  /* ---------- Тарифы ---------- */
  var billingToggle = $('#billing-toggle');
  var proPrice = $('#pro-price');
  var proNote = $('#pro-note');
  var freePrice = $('#free-price');
  var billingStatus = $('#billing-status');

  function setPeriod(period, updateUrl) {
    var isYear = period === 'year';
    billingToggle.classList.toggle('is-year', isYear);

    $$('.billing-toggle__option', billingToggle).forEach(function (btn) {
      var active = btn.dataset.period === period;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    var amount = Number(isYear ? proPrice.dataset.yearly : proPrice.dataset.monthly);
    proPrice.textContent = rub.format(amount);
    proNote.textContent = isYear
      ? rub.format(2388) + ' в год. Экономия ' + rub.format(600) + '.'
      : 'Оплата каждый месяц. Отмена в любой момент.';
    billingStatus.textContent = isYear
      ? 'Годовой тариф: ' + rub.format(amount) + ' в месяц, ' + rub.format(2388) + ' в год'
      : 'Месячный тариф: ' + rub.format(amount) + ' в месяц';

    if (updateUrl) {
      try {
        var url = new URL(window.location.href);
        if (isYear) url.searchParams.set('period', 'year');
        else url.searchParams.delete('period');
        window.history.replaceState(null, '', url);
      } catch (e) { /* локальный файл может запрещать изменение URL */ }
    }
  }

  if (freePrice) freePrice.textContent = rub.format(0);

  var initialPeriod = 'month';
  try {
    if (new URLSearchParams(window.location.search).get('period') === 'year') initialPeriod = 'year';
  } catch (e) { /* оставляем месяц */ }
  setPeriod(initialPeriod, false);

  $$('.billing-toggle__option', billingToggle).forEach(function (btn) {
    btn.addEventListener('click', function () { setPeriod(btn.dataset.period, true); });
  });

  $$('[data-plan]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      showToast('Это демо-сайт: оплата не подключена', 'К демо-задачам', goToDemo);
    });
  });

  /* ---------- Переход к демо ---------- */
  function goToDemo() {
    var card = $('#demo');
    var field = $('#task-input');
    if (card) card.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
    window.setTimeout(function () {
      if (field) field.focus({ preventScroll: true });
    }, 60);
  }

  $$('[data-focus-demo]').forEach(function (link) {
    link.addEventListener('click', function (event) {
      event.preventDefault();
      goToDemo();
    });
  });

  /* ---------- Мелочи ---------- */
  var isMac = /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);
  var cmdKey = isMac ? '⌘\u00A0K' : 'Ctrl\u00A0K';
  $$('[data-cmd-key]').forEach(function (el) { el.textContent = cmdKey; });

  var dateEl = $('#demo-date');
  if (dateEl) {
    var rawDate = new Intl.DateTimeFormat('ru-RU', {
      weekday: 'long',
      day: 'numeric',
      month: 'long'
    }).format(new Date());
    dateEl.textContent = rawDate.charAt(0).toUpperCase() + rawDate.slice(1);
  }

  var yearEl = $('#year');
  if (yearEl) {
    yearEl.textContent = new Intl.DateTimeFormat('ru-RU', { year: 'numeric' }).format(new Date());
  }

  var header = $('.site-header');
  function onScroll() {
    header.classList.toggle('is-scrolled', window.scrollY > 6);
  }
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  /* ---------- Появление при прокрутке ---------- */
  var revealEls = $$('[data-reveal]');
  if (!reduceMotion && 'IntersectionObserver' in window) {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    revealEls.forEach(function (el) { observer.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('is-visible'); });
  }
})();
