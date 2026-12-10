/* 알바 정산기 - 화면 동작 (06_design.md 2~4, 7절) */
(function () {
  'use strict';

  var C = window.PayCalc;
  var STORAGE_KEY = 'albaPay.v1';
  var $ = function (id) { return document.getElementById(id); };

  // ---------- 저장 [REQ-07] ----------
  var storageOk = (function () {
    try {
      localStorage.setItem('__test', '1');
      localStorage.removeItem('__test');
      return true;
    } catch (e) { return false; }
  })();

  function load() {
    var empty = { settings: { wage: null, deduction: 'none' }, records: [] };
    if (!storageOk) return empty;
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return empty;
      var data = JSON.parse(raw);
      if (!data || !data.settings || !Array.isArray(data.records)) return empty;
      return data;
    } catch (e) { return empty; }
  }

  function save() {
    if (!storageOk) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* 저장 실패 시 화면 상태만 유지 */ }
  }

  var state = load();
  var currentTab = 'home';
  var viewMonth = todayStr().slice(0, 7);
  var selectedDate = todayStr(); // 기록 화면 달력에서 고른 날짜

  // ---------- 공통 도구 ----------
  function todayStr() { return C.formatDate(new Date()); }

  function minutesSince(dateStr) { // 기록 날짜 0시부터 지금까지 지난 분
    return Math.floor((Date.now() - C.parseDate(dateStr).getTime()) / 60000);
  }

  function won(n) { return n.toLocaleString('ko-KR') + '원'; }

  function duration(min) {
    var h = Math.floor(min / 60), m = min % 60;
    if (h && m) return h + '시간 ' + m + '분';
    if (h) return h + '시간';
    return m + '분';
  }

  function clock(min) { // 분 → HH:MM (자정 넘으면 "다음 날" 표시)
    var next = min >= 1440;
    var m = min % 1440;
    return (next ? '다음 날 ' : '') + C.pad(Math.floor(m / 60)) + ':' + C.pad(m % 60);
  }

  function hhmm(min) { var m = min % 1440; return C.pad(Math.floor(m / 60)) + ':' + C.pad(m % 60); }

  function toMin(t) { if (!t) return null; var p = t.split(':'); return +p[0] * 60 + +p[1]; }

  function dateLabel(str) {
    var d = C.parseDate(str);
    return (d.getMonth() + 1) + '/' + d.getDate() + ' (' + '일월화수목금토'[d.getDay()] + ')';
  }

  function monthLabel(ym) { return ym.slice(0, 4) + '년 ' + (+ym.slice(5)) + '월'; }

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function openRecord() {
    for (var i = 0; i < state.records.length; i++) if (state.records[i].out == null) return state.records[i];
    return null;
  }

  function status() {
    var r = openRecord();
    if (!r) return 'idle';
    var last = r.breaks[r.breaks.length - 1];
    return last && last.end == null ? 'resting' : 'working';
  }

  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  // ---------- 탭 이동 ----------
  function showTab(tab) {
    if (state.settings.wage == null) tab = 'settings'; // 시급 없으면 설정부터 [REQ-01]
    currentTab = tab;
    document.querySelectorAll('.view').forEach(function (v) { v.hidden = v.dataset.view !== tab; });
    document.querySelectorAll('.tab').forEach(function (b) { b.classList.toggle('active', b.dataset.tab === tab); });
    render();
  }

  function render() {
    if (currentTab === 'home') renderHome();
    else if (currentTab === 'records') renderRecords();
    else if (currentTab === 'pay') renderPay();
    else renderSettings();
  }

  // ---------- ① 홈 [REQ-02] ----------
  function renderHome() {
    var d = new Date();
    $('home-date').textContent = (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + '일월화수목금토'[d.getDay()] + ')';

    var st = status();
    var open = openRecord();
    var today = todayStr();
    var doneToday = !open && state.records.some(function (r) { return r.date === today; });

    $('status-text').textContent = st === 'working' ? '근무 중' : st === 'resting' ? '휴게 중' : (doneToday ? '퇴근 완료' : '출근 전');
    $('status-dot').className = 'dot' + (st === 'working' ? ' working' : st === 'resting' ? ' resting' : '');

    // 전날 시작한 근무가 아직 열려 있으면 상태 카드에 바로 안내 (FIX-01)
    var missed = open && open.date !== today;
    $('missed-out').hidden = !missed;
    if (missed) {
      $('missed-out').textContent = dateLabel(open.date) + '에 출근한 기록이 아직 퇴근 전이에요. 지금 퇴근한 게 아니라면 기록 화면에서 퇴근 시각을 입력해 주세요.';
    }

    // 상태별 버튼 활성화 (06_design 3절)
    $('btn-in').disabled = st !== 'idle' || doneToday;
    $('btn-break-start').disabled = st !== 'working';
    $('btn-out').disabled = st !== 'working';
    $('btn-break-end').disabled = st !== 'resting';

    var rec = open || state.records.filter(function (r) { return r.date === today; })[0];
    var worked = 0;
    if (rec) {
      var end = rec.out != null ? rec.out : minutesSince(rec.date);
      var br = 0;
      rec.breaks.forEach(function (b) { br += (b.end != null ? b.end : minutesSince(rec.date)) - b.start; });
      worked = Math.max(0, end - rec.in - br);
    }
    $('today-worked').textContent = duration(worked);

    var log = $('today-log');
    log.innerHTML = '';
    if (!rec) {
      log.innerHTML = '<li class="empty-item">아직 기록이 없어요.</li>';
      return;
    }
    var items = [];
    if (rec.date !== today) items.push(dateLabel(rec.date) + '에 시작한 근무');
    items.push(clock(rec.in) + ' 출근');
    rec.breaks.forEach(function (b) {
      items.push(clock(b.start) + ' 휴게 시작' + (b.end != null ? ' → ' + clock(b.end) + ' 휴게 종료' : ''));
    });
    if (rec.out != null) items.push(clock(rec.out) + ' 퇴근');
    if (doneToday) items.push('오늘 기록을 고치려면 기록 화면에서 수정해 주세요.');
    log.innerHTML = items.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('');
  }

  function doAction(action) {
    var st = status();
    var rec = openRecord();
    if (action === 'in' && st === 'idle') {
      var today = todayStr();
      if (state.records.some(function (r) { return r.date === today; })) return;
      state.records.push({ id: newId(), date: today, in: minutesSince(today), out: null, breaks: [] });
    } else if (action === 'breakStart' && st === 'working') {
      rec.breaks.push({ start: minutesSince(rec.date), end: null });
    } else if (action === 'breakEnd' && st === 'resting') {
      rec.breaks[rec.breaks.length - 1].end = minutesSince(rec.date);
    } else if (action === 'out' && st === 'working') {
      rec.out = Math.max(rec.in, minutesSince(rec.date));
    } else {
      return;
    }
    save();
    renderHome();
  }

  // ---------- ② 기록 [REQ-03, REQ-04] ----------
  function recordItem(r, today) {
    var br = C.breakMinutes(r);
    var wm = C.workMinutes(r);
    var tag = '';
    if (r.out == null) tag = r.date < today ? '<span class="tag">퇴근 시각을 입력해 주세요</span>' : '<span class="tag">근무 중</span>';
    return '<li class="record" data-id="' + r.id + '">' +
      '<div class="top"><span>' + dateLabel(r.date) + '</span><span>' + clock(r.in) + ' ~ ' + (r.out != null ? clock(r.out) : '') + '</span></div>' +
      '<div class="meta">휴게 ' + duration(br) + (wm != null ? ' · ' + duration(wm) : '') + '</div>' +
      '<div class="bottom"><span>' + (wm != null ? '일급 <strong>' + won(C.dailyPay(wm, state.settings.wage)) + '</strong>' : tag) + '</span>' +
      '<span class="btns"><button class="btn secondary small" data-edit="' + r.id + '">수정</button>' +
      '<button class="btn secondary small" data-delete="' + r.id + '">삭제</button></span></div>' +
      '</li>';
  }

  function renderRecords() {
    document.querySelectorAll('#view-records .month-label').forEach(function (h) { h.textContent = monthLabel(viewMonth); });
    var today = todayStr();
    var byDate = {};
    state.records.forEach(function (r) { if (r.date.slice(0, 7) === viewMonth) byDate[r.date] = r; });
    var hasMonth = Object.keys(byDate).length > 0;

    // 선택한 날짜가 보고 있는 달 밖이면: 이번 달이면 오늘, 아니면 그 달 1일
    if (selectedDate.slice(0, 7) !== viewMonth) {
      selectedDate = today.slice(0, 7) === viewMonth ? today : viewMonth + '-01';
    }

    // 달력 칸 만들기 (일요일 시작)
    var first = C.parseDate(viewMonth + '-01');
    var lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    var plannedMap = {};
    C.plannedRecords(state.records, viewMonth, state.settings.schedule, today).forEach(function (p) { plannedMap[p.date] = true; });
    var cells = '';
    for (var i = 0; i < first.getDay(); i++) cells += '<span class="cal-cell blank"></span>';
    for (var d = 1; d <= lastDay; d++) {
      var ds = viewMonth + '-' + C.pad(d);
      var r = byDate[ds];
      var dow = (first.getDay() + d - 1) % 7;
      var cls = 'cal-cell' + (r ? ' has' : '') + (ds === today ? ' today' : '') + (ds === selectedDate ? ' selected' : '') +
        (dow === 0 ? ' sun' : dow === 6 ? ' sat' : '');
      var wm = r ? C.workMinutes(r) : null;
      var hint = r && wm != null ? (Math.round(wm / 6) / 10) + 'h' : plannedMap[ds] ? '예정' : r ? '근무중' : '';
      if (!(r && wm != null) && plannedMap[ds]) cls += ' planned';
      cells += '<button type="button" class="' + cls + '" data-date="' + ds + '" aria-pressed="' + (ds === selectedDate) + '"' +
        ' aria-label="' + dateLabel(ds) + (r ? ' 근무 기록 있음' : '') + '">' +
        '<span class="num">' + d + '</span><span class="hint">' + hint + '</span></button>';
    }
    $('cal-grid').innerHTML = cells;

    // 선택한 날짜의 기록
    var sel = byDate[selectedDate];
    $('selected-label').textContent = dateLabel(selectedDate) + ' 기록';
    $('record-list').innerHTML = sel ? recordItem(sel, today) : '';
    $('day-empty').hidden = !!sel || !hasMonth;
    $('records-empty').hidden = hasMonth;
  }

  var editingId = null;

  function addBreakRow(s, e) {
    var row = document.createElement('div');
    row.className = 'break-row';
    row.innerHTML = '<label>시작<input type="time" class="br-start"></label>' +
      '<label>종료<input type="time" class="br-end"></label>' +
      '<button type="button" class="btn secondary small" aria-label="휴게 삭제">✕</button>';
    row.querySelector('.br-start').value = s || '';
    row.querySelector('.br-end').value = e || '';
    row.querySelector('button').addEventListener('click', function () { row.remove(); });
    $('rec-breaks').appendChild(row);
  }

  function openRecordDialog(id) {
    editingId = id || null;
    var r = id ? state.records.filter(function (x) { return x.id === id; })[0] : null;
    $('record-dialog-title').textContent = r ? '기록 수정' : '기록 추가';
    $('rec-date').max = todayStr();
    $('rec-date').value = r ? r.date : (selectedDate <= todayStr() ? selectedDate : todayStr());
    $('rec-in').value = r ? hhmm(r.in) : '';
    $('rec-out').value = r && r.out != null ? hhmm(r.out) : '';
    $('rec-next-day').checked = !!(r && r.out != null && r.out >= 1440);
    $('rec-breaks').innerHTML = '';
    if (r) r.breaks.forEach(function (b) { addBreakRow(hhmm(b.start), b.end != null ? hhmm(b.end) : ''); });
    $('record-error').hidden = true;
    $('record-dialog').showModal();
  }

  function recordError(msg) {
    $('record-error').textContent = msg;
    $('record-error').hidden = false;
  }

  // 입력 검사 (06_design 7절)
  function saveRecordForm() {
    var date = $('rec-date').value;
    var inMin = toMin($('rec-in').value);
    var outMin = toMin($('rec-out').value);
    var nextDay = $('rec-next-day').checked;

    if (!date) return recordError('날짜를 선택해 주세요.');
    if (date > todayStr()) return recordError('오늘 이후 날짜는 기록할 수 없어요.');
    if (inMin == null || outMin == null) return recordError('출근 시각과 퇴근 시각을 모두 입력해 주세요.');
    if (nextDay) outMin += 1440;
    if (outMin <= inMin) return recordError('퇴근 시각이 출근보다 빨라요.');

    var breaks = [];
    var rows = $('rec-breaks').querySelectorAll('.break-row');
    for (var i = 0; i < rows.length; i++) {
      var s = toMin(rows[i].querySelector('.br-start').value);
      var e = toMin(rows[i].querySelector('.br-end').value);
      if (s == null && e == null) continue;
      if (s == null || e == null) return recordError('휴게 시간을 다시 확인해 주세요.');
      if (nextDay && s < inMin) s += 1440;
      if (nextDay && e < s) e += 1440;
      if (e <= s || s < inMin || e > outMin) return recordError('휴게 시간을 다시 확인해 주세요.');
      breaks.push({ start: s, end: e });
    }
    breaks.sort(function (a, b) { return a.start - b.start; });
    for (var j = 1; j < breaks.length; j++) {
      if (breaks[j].start < breaks[j - 1].end) return recordError('휴게 시간을 다시 확인해 주세요.');
    }

    var dup = state.records.some(function (r) { return r.date === date && r.id !== editingId; });
    if (dup) return recordError('이미 기록이 있는 날이에요. 수정을 이용해 주세요.');

    if (editingId) {
      var rec = state.records.filter(function (r) { return r.id === editingId; })[0];
      rec.date = date; rec.in = inMin; rec.out = outMin; rec.breaks = breaks;
    } else {
      state.records.push({ id: newId(), date: date, in: inMin, out: outMin, breaks: breaks });
    }
    save();
    $('record-dialog').close();
    viewMonth = date.slice(0, 7);
    selectedDate = date;
    render();
  }

  var deletingId = null;

  // ---------- ③ 급여 [REQ-04, REQ-05, REQ-06] ----------
  function renderPay() {
    document.querySelectorAll('#view-pay .month-label').forEach(function (h) { h.textContent = monthLabel(viewMonth); });
    renderForecast();
    var s = C.monthSummary(state.records, viewMonth, state.settings, todayStr());
    var hasData = s.days.length > 0 || s.weeks.length > 0;
    $('pay-empty').hidden = hasData;
    $('pay-content').hidden = !hasData;
    if (!hasData) return;

    var dedLabel = { none: '공제 없음', tax33: '공제 (3.3%)', insurance: '공제 (4대보험)' }[state.settings.deduction];
    $('pay-net').textContent = won(s.net);
    $('pay-summary').innerHTML = [
      ['총 근무시간', duration(s.totalMinutes)],
      ['기본급', won(s.basePay)],
      ['주휴수당', won(s.allowance)],
      ['세전 합계', won(s.gross)],
      [dedLabel, (s.deductions.total ? '-' : '') + won(s.deductions.total)]
    ].map(function (p) { return '<div><dt>' + p[0] + '</dt><dd>' + p[1] + '</dd></div>'; }).join('');

    var wage = won(s.wage);
    var h = '';
    h += '<h3>1. 기본급 = 날짜별 일급의 합</h3><table><tr><th>날짜</th><th>계산</th><th class="num">일급</th></tr>';
    s.days.forEach(function (d) {
      h += '<tr><td>' + dateLabel(d.date) + '</td><td class="formula">' + duration(d.minutes) + ' × ' + wage + '</td><td class="num">' + won(d.pay) + '</td></tr>';
    });
    h += '<tr><th>합계</th><td></td><th class="num">' + won(s.basePay) + '</th></tr></table>';

    h += '<h3>2. 주휴수당 (월~일, 15시간 이상인 주)</h3><table><tr><th>기간</th><th>계산</th><th class="num">금액</th></tr>';
    if (!s.weeks.length) h += '<tr><td colspan="3" class="formula">해당하는 주가 없어요.</td></tr>';
    s.weeks.forEach(function (w) {
      var period = dateLabel(w.start) + ' ~ ' + dateLabel(w.end) + (w.inProgress ? ' <span class="tag">진행 중인 주</span>' : '');
      var f = w.allowance
        ? duration(w.minutes) + ' → ' + duration(Math.min(w.minutes, 2400)) + ' ÷ 40시간 × 8시간 × ' + wage
        : duration(w.minutes) + ', 15시간 미만이라 해당 없음';
      h += '<tr><td>' + period + '</td><td class="formula">' + f + '</td><td class="num">' + won(w.allowance) + '</td></tr>';
    });
    h += '<tr><th>합계</th><td></td><th class="num">' + won(s.allowance) + '</th></tr></table>';

    h += '<h3>3. 세전 합계</h3><p class="formula">기본급 ' + won(s.basePay) + ' + 주휴수당 ' + won(s.allowance) + ' = <strong>' + won(s.gross) + '</strong></p>';

    h += '<h3>4. 공제</h3>';
    if (!s.deductions.items.length) h += '<p class="formula">공제 없음으로 설정되어 있어요.</p>';
    else {
      h += '<table>';
      s.deductions.items.forEach(function (it) {
        h += '<tr><td>' + it.name + '</td><td class="formula">' + it.rule + ' (10원 미만 버림)</td><td class="num">' + won(it.amount) + '</td></tr>';
      });
      h += '<tr><th>합계</th><td></td><th class="num">' + won(s.deductions.total) + '</th></tr></table>';
    }

    h += '<h3>5. 실수령액</h3><p class="formula">세전 합계 ' + won(s.gross) + ' − 공제 ' + won(s.deductions.total) + ' = <strong>' + won(s.net) + '</strong></p>';
    $('pay-detail').innerHTML = h;
  }

  // ---------- 이번 달 예상 월급 [REQ-06] ----------
  var DOW = '일월화수목금토';

  function scheduleText(sc) {
    var days = [1, 2, 3, 4, 5, 6, 0].filter(function (d) { return sc.days.indexOf(d) >= 0; })
      .map(function (d) { return DOW[d]; }).join('·');
    return '매주 ' + days + ' ' + hhmm(sc.in) + '~' + clock(sc.out) + (sc.breakMin ? ' (휴게 ' + sc.breakMin + '분)' : '');
  }

  function renderForecast() {
    var today = todayStr();
    var sc = state.settings.schedule;
    // 지난 달은 실제 기록이 전부이므로 예상 카드를 숨긴다
    $('forecast').hidden = viewMonth < today.slice(0, 7);
    if ($('forecast').hidden) return;
    if (!sc) {
      $('fc-net').textContent = '';
      $('fc-meta').textContent = '근무 요일과 시간을 한 번 설정하면, 이번 달 남은 근무까지 더한 예상 월급을 볼 수 있어요.';
      $('fc-sched').textContent = '';
      $('btn-schedule').textContent = '근무 일정 설정';
      return;
    }
    var f = C.forecastSummary(state.records, viewMonth, state.settings, today, sc);
    $('fc-net').textContent = won(f.net);
    $('fc-meta').textContent = '지금까지 기록 + 남은 예정 근무 ' + f.plannedDays + '일(' + duration(f.plannedMinutes) + ') · 세전 ' + won(f.gross) +
      ' (주휴수당 ' + won(f.allowance) + ' 포함). 연장근무처럼 실제 기록이 다르면 기록대로 바로 반영돼요.';
    $('fc-sched').textContent = '근무 일정: ' + scheduleText(sc);
    $('btn-schedule').textContent = '근무 일정 바꾸기';
  }

  function openScheduleDialog() {
    var sc = state.settings.schedule;
    $('sch-days').querySelectorAll('input').forEach(function (c) { c.checked = !!sc && sc.days.indexOf(+c.value) >= 0; });
    $('sch-in').value = sc ? hhmm(sc.in) : '';
    $('sch-out').value = sc ? hhmm(sc.out) : '';
    $('sch-next-day').checked = !!(sc && sc.out >= 1440);
    $('sch-break').value = sc ? String(sc.breakMin) : '0';
    $('schedule-error').hidden = true;
    $('schedule-dialog').showModal();
  }

  function scheduleError(msg) {
    $('schedule-error').textContent = msg;
    $('schedule-error').hidden = false;
  }

  function saveSchedule() {
    var days = [];
    $('sch-days').querySelectorAll('input:checked').forEach(function (c) { days.push(+c.value); });
    var inMin = toMin($('sch-in').value);
    var outMin = toMin($('sch-out').value);
    var brRaw = $('sch-break').value.replace(/[\s분]/g, '') || '0';
    if (!days.length) return scheduleError('근무 요일을 하나 이상 골라 주세요.');
    if (inMin == null || outMin == null) return scheduleError('출근 시각과 퇴근 시각을 모두 입력해 주세요.');
    if ($('sch-next-day').checked) outMin += 1440;
    if (outMin <= inMin) return scheduleError('퇴근 시각이 출근보다 빨라요.');
    if (!/^\d+$/.test(brRaw) || +brRaw >= outMin - inMin) return scheduleError('휴게 시간을 다시 확인해 주세요.');
    state.settings.schedule = { days: days, in: inMin, out: outMin, breakMin: +brRaw };
    save();
    $('schedule-dialog').close();
    render();
  }

  // ---------- ④ 설정 [REQ-01] ----------
  function renderSettings() {
    var st = state.settings;
    $('settings-first').hidden = st.wage != null;
    $('input-wage').value = st.wage != null ? st.wage.toLocaleString('ko-KR') : C.MIN_WAGE_2026.toLocaleString('ko-KR');
    document.querySelectorAll('input[name="deduction"]').forEach(function (r) { r.checked = r.value === st.deduction; });
    $('wage-error').hidden = true;
    showWageWarn(st.wage);
  }

  function showWageWarn(wage) {
    var low = wage != null && wage < C.MIN_WAGE_2026;
    $('wage-warn').hidden = !low;
    if (low) $('wage-warn').textContent = '2026년 최저임금(' + won(C.MIN_WAGE_2026) + ')보다 낮아요.';
  }

  function saveSettings(ev) {
    ev.preventDefault();
    var raw = $('input-wage').value.replace(/[,\s원]/g, '');
    $('settings-saved').hidden = true;
    if (!/^\d+$/.test(raw) || +raw <= 0) {
      $('wage-error').textContent = '시급을 숫자로 입력해 주세요.';
      $('wage-error').hidden = false;
      $('wage-warn').hidden = true;
      return;
    }
    $('wage-error').hidden = true;
    var checked = document.querySelector('input[name="deduction"]:checked');
    state.settings.wage = +raw;
    state.settings.deduction = checked ? checked.value : 'none';
    save();
    $('settings-first').hidden = true;
    $('input-wage').value = state.settings.wage.toLocaleString('ko-KR');
    showWageWarn(state.settings.wage);
    $('settings-saved').hidden = false;
    clearTimeout(saveSettings.t);
    saveSettings.t = setTimeout(function () { $('settings-saved').hidden = true; }, 2000);
  }

  // ---------- 이벤트 연결 ----------
  document.querySelectorAll('.tab').forEach(function (b) {
    b.addEventListener('click', function () { showTab(b.dataset.tab); });
  });
  document.querySelectorAll('[data-action]').forEach(function (b) {
    b.addEventListener('click', function () { doAction(b.dataset.action); });
  });
  document.querySelectorAll('[data-month-step]').forEach(function (b) {
    b.addEventListener('click', function () {
      var d = C.parseDate(viewMonth + '-01');
      d.setMonth(d.getMonth() + +b.dataset.monthStep);
      viewMonth = C.formatDate(d).slice(0, 7);
      render();
    });
  });

  $('record-list').addEventListener('click', function (e) {
    var t = e.target;
    if (t.dataset.edit) openRecordDialog(t.dataset.edit);
    if (t.dataset.delete) { deletingId = t.dataset.delete; $('confirm-dialog').showModal(); }
  });
  $('cal-grid').addEventListener('click', function (e) {
    var cell = e.target.closest('[data-date]');
    if (!cell) return;
    selectedDate = cell.dataset.date;
    renderRecords();
  });
  $('btn-add-record').addEventListener('click', function () { openRecordDialog(null); });
  $('btn-add-break').addEventListener('click', function () { addBreakRow('', ''); });
  $('btn-record-cancel').addEventListener('click', function () { $('record-dialog').close(); });
  $('record-form').addEventListener('submit', function (e) { e.preventDefault(); saveRecordForm(); });

  $('btn-confirm-cancel').addEventListener('click', function () { $('confirm-dialog').close(); });
  $('btn-confirm-ok').addEventListener('click', function () {
    state.records = state.records.filter(function (r) { return r.id !== deletingId; });
    save();
    $('confirm-dialog').close();
    render();
  });

  $('btn-toggle-detail').addEventListener('click', function () {
    var d = $('pay-detail');
    d.hidden = !d.hidden;
    this.setAttribute('aria-expanded', String(!d.hidden));
    this.textContent = d.hidden ? '계산 과정 보기 ▼' : '계산 과정 접기 ▲';
  });

  $('settings-form').addEventListener('submit', saveSettings);

  $('btn-schedule').addEventListener('click', openScheduleDialog);
  $('btn-schedule-cancel').addEventListener('click', function () { $('schedule-dialog').close(); });
  $('btn-schedule-clear').addEventListener('click', function () {
    delete state.settings.schedule;
    save();
    $('schedule-dialog').close();
    render();
  });
  $('schedule-form').addEventListener('submit', function (e) { e.preventDefault(); saveSchedule(); });

  $('storage-warning').hidden = storageOk;

  // 홈 화면의 근무 시간을 30초마다 갱신
  setInterval(function () { if (currentTab === 'home') renderHome(); }, 30000);

  showTab('home');
})();
