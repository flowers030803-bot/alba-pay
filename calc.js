/* 알바 정산기 - 급여 계산 규칙 (06_design.md 5절)
 * 화면과 분리해 두어 계산만 따로 테스트할 수 있게 했다.
 * 시각은 "기록 날짜 0시부터 지난 분"으로 저장한다. 자정을 넘기면 1440 이상이 된다.
 */
(function (root) {
  'use strict';

  var MIN_WAGE_2026 = 10320;
  var WEEKLY_MIN_MINUTES = 15 * 60; // 주휴수당 기준 15시간
  var WEEKLY_CAP_MINUTES = 40 * 60; // 주휴수당 계산 상한 40시간

  // 2026년 근로자 부담 요율 (06_design 5절, 소수 정밀도를 위해 정수 비율로 둠)
  var RATES = {
    incomeTax: { num: 3, den: 100 },        // 3%
    localTax: { num: 10, den: 100 },        // 소득세의 10%
    pension: { num: 475, den: 10000 },      // 4.75%
    health: { num: 3595, den: 100000 },     // 3.595%
    longTermCare: { num: 1314, den: 10000 },// 건강보험료의 13.14%
    employment: { num: 9, den: 1000 }       // 0.9%
  };

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function parseDate(str) { // 'YYYY-MM-DD' -> 지역 시간 Date (0시)
    var p = str.split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]);
  }

  function formatDate(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function addDays(str, n) {
    var d = parseDate(str);
    d.setDate(d.getDate() + n);
    return formatDate(d);
  }

  // 그 주 월요일 날짜
  function weekStart(str) {
    var d = parseDate(str);
    var dow = (d.getDay() + 6) % 7; // 월=0 ... 일=6
    return addDays(str, -dow);
  }

  // 10원 미만 버림: amount × num / den 을 계산한 뒤 10원 단위로 내림
  function floor10(amount, rate) {
    return Math.floor((amount * rate.num) / (rate.den * 10)) * 10;
  }

  function breakMinutes(rec) {
    var sum = 0;
    (rec.breaks || []).forEach(function (b) {
      if (b.end != null) sum += b.end - b.start;
    });
    return sum;
  }

  // 하루 실제 일한 시간(분). 퇴근 전이면 null
  function workMinutes(rec) {
    if (rec.out == null) return null;
    return Math.max(0, rec.out - rec.in - breakMinutes(rec));
  }

  // 일급: 분 × 시급 ÷ 60, 원 단위 미만 버림
  function dailyPay(minutes, wage) {
    return Math.floor((minutes * wage) / 60);
  }

  // 주휴수당: 15시간 이상이면 min(주 시간, 40) ÷ 40 × 8 × 시급, 원 단위 미만 버림
  function weeklyAllowance(weekMinutes, wage) {
    if (weekMinutes < WEEKLY_MIN_MINUTES) return 0;
    var m = Math.min(weekMinutes, WEEKLY_CAP_MINUTES);
    return Math.floor((m * 8 * wage) / WEEKLY_CAP_MINUTES);
  }

  function deductions(gross, method) {
    var items = [];
    if (method === 'tax33') {
      var income = floor10(gross, RATES.incomeTax);
      var local = floor10(income, RATES.localTax);
      items.push({ name: '소득세', rule: '세전 합계 × 3%', amount: income });
      items.push({ name: '지방소득세', rule: '소득세 × 10%', amount: local });
    } else if (method === 'insurance') {
      var health = floor10(gross, RATES.health);
      items.push({ name: '국민연금', rule: '세전 합계 × 4.75%', amount: floor10(gross, RATES.pension) });
      items.push({ name: '건강보험', rule: '세전 합계 × 3.595%', amount: health });
      items.push({ name: '장기요양보험', rule: '건강보험료 × 13.14%', amount: floor10(health, RATES.longTermCare) });
      items.push({ name: '고용보험', rule: '세전 합계 × 0.9%', amount: floor10(gross, RATES.employment) });
    }
    var total = items.reduce(function (s, i) { return s + i.amount; }, 0);
    return { items: items, total: total };
  }

  /* 한 달 급여 요약
   * records: [{date, in, out, breaks:[{start,end}]}]
   * month: 'YYYY-MM', today: 'YYYY-MM-DD'
   */
  function monthSummary(records, month, settings, today) {
    var wage = settings.wage;
    var done = records.filter(function (r) { return r.out != null; });

    // 이 달의 날짜별 기록
    var days = done
      .filter(function (r) { return r.date.slice(0, 7) === month; })
      .sort(function (a, b) { return a.date < b.date ? -1 : 1; })
      .map(function (r) {
        var m = workMinutes(r);
        return { date: r.date, minutes: m, pay: dailyPay(m, wage) };
      });

    var totalMinutes = days.reduce(function (s, d) { return s + d.minutes; }, 0);
    var basePay = days.reduce(function (s, d) { return s + d.pay; }, 0);

    // 주별 합계 (모든 기록 대상, 일요일이 이 달에 속한 주만)
    var weekMap = {};
    done.forEach(function (r) {
      var ws = weekStart(r.date);
      weekMap[ws] = (weekMap[ws] || 0) + workMinutes(r);
    });
    var weeks = Object.keys(weekMap).sort().map(function (ws) {
      var we = addDays(ws, 6);
      return {
        start: ws,
        end: we,
        minutes: weekMap[ws],
        allowance: weeklyAllowance(weekMap[ws], wage),
        inProgress: today != null && we >= today
      };
    }).filter(function (w) { return w.end.slice(0, 7) === month; });

    var allowance = weeks.reduce(function (s, w) { return s + w.allowance; }, 0);
    var gross = basePay + allowance;
    var ded = deductions(gross, settings.deduction);

    return {
      month: month,
      wage: wage,
      days: days,
      totalMinutes: totalMinutes,
      basePay: basePay,
      weeks: weeks,
      allowance: allowance,
      gross: gross,
      deductions: ded,
      net: gross - ded.total
    };
  }

  /* 반복 근무 일정으로 남은 날의 예정 근무를 만든다 [REQ-06 예상 월급]
   * schedule: { days:[0~6, 일=0], in:분, out:분(자정 넘기면 1440 이상), breakMin:분 }
   * 오늘(포함) 이후, 일정 요일이고, 퇴근까지 기록된 실제 기록이 없는 날만 만든다.
   * → 실제 기록이 있는 날은 실제 기록이 우선(연장근무 등이 그대로 반영)
   */
  function plannedRecords(records, month, schedule, today) {
    if (!schedule || !schedule.days || !schedule.days.length) return [];
    var doneDates = {};
    records.forEach(function (r) { if (r.out != null) doneDates[r.date] = true; });
    var out = [];
    var d = parseDate(month + '-01');
    while (formatDate(d).slice(0, 7) === month) {
      var ds = formatDate(d);
      if (ds >= today && schedule.days.indexOf(d.getDay()) >= 0 && !doneDates[ds]) {
        var b = schedule.breakMin > 0 ? [{ start: schedule.in, end: schedule.in + schedule.breakMin }] : [];
        out.push({ date: ds, in: schedule.in, out: schedule.out, breaks: b, planned: true });
      }
      d.setDate(d.getDate() + 1);
    }
    return out;
  }

  // 이번 달 예상 월급 = 실제 기록(퇴근까지 끝난 것) + 남은 예정 근무
  function forecastSummary(records, month, settings, today, schedule) {
    var planned = plannedRecords(records, month, schedule, today);
    var plannedDates = {};
    planned.forEach(function (p) { plannedDates[p.date] = true; });
    // 예정으로 대신하는 날의 미완료 기록(오늘 근무 중)은 빼고 계산
    var actual = records.filter(function (r) { return !plannedDates[r.date]; });
    var s = monthSummary(actual.concat(planned), month, settings, today);
    s.plannedDays = planned.length;
    s.plannedMinutes = planned.reduce(function (t, p) { return t + workMinutes(p); }, 0);
    return s;
  }

  var api = {
    MIN_WAGE_2026: MIN_WAGE_2026,
    WEEKLY_MIN_MINUTES: WEEKLY_MIN_MINUTES,
    pad: pad,
    parseDate: parseDate,
    formatDate: formatDate,
    addDays: addDays,
    weekStart: weekStart,
    breakMinutes: breakMinutes,
    workMinutes: workMinutes,
    dailyPay: dailyPay,
    weeklyAllowance: weeklyAllowance,
    deductions: deductions,
    monthSummary: monthSummary,
    plannedRecords: plannedRecords,
    forecastSummary: forecastSummary
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PayCalc = api;
})(this);
