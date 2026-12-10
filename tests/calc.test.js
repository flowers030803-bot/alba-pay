// 계산 규칙 테스트: node tests/calc.test.js
// 기대값은 손으로 계산한 값 (07_check.md 계산 사례와 동일)
const C = require('../calc.js');
let pass = 0, fail = 0;
function eq(name, actual, expected) {
  if (actual === expected) { pass++; console.log('PASS', name, actual); }
  else { fail++; console.log('FAIL', name, 'expected', expected, 'got', actual); }
}
const W = 10320;
const rec = (date, i, o, breaks = []) => ({ date, in: i, out: o, breaks });

// 사례 1: 18:00~22:00, 휴게 20분 → 220분 × 10,320 ÷ 60 = 37,840원
const r1 = rec('2026-12-02', 1080, 1320, [{ start: 1200, end: 1220 }]);
eq('C1 실근무시간(분)', C.workMinutes(r1), 220);
eq('C1 일급', C.dailyPay(220, W), 37840);
// 사례 2: 3시간 48분 → 39,216원
eq('C2 일급 3h48m', C.dailyPay(228, W), 39216);
// 사례 3: 주휴수당 경계
eq('C3 14.5시간 → 0원', C.weeklyAllowance(870, W), 0);
eq('C3 15시간 → 30,960원', C.weeklyAllowance(900, W), 30960);
eq('C3 45시간 → 40시간 상한 82,560원', C.weeklyAllowance(2700, W), 82560);
// 사례 4: 3.3% (세전 633,432원) → 소득세 19,000 + 지방세 1,900
const d33 = C.deductions(633432, 'tax33');
eq('C4 소득세', d33.items[0].amount, 19000);
eq('C4 지방소득세', d33.items[1].amount, 1900);
eq('C4 합계', d33.total, 20900);
// 사례 5: 4대보험 (세전 1,000,000원)
const di = C.deductions(1000000, 'insurance');
eq('C5 국민연금', di.items[0].amount, 47500);
eq('C5 건강보험', di.items[1].amount, 35950);
eq('C5 장기요양', di.items[2].amount, 4720);
eq('C5 고용보험', di.items[3].amount, 9000);
eq('C5 합계', di.total, 97170);
// 사례 6: 자정 넘김 22:00 ~ 다음 날 02:00 → 240분
eq('C6 자정 넘김', C.workMinutes(rec('2026-12-03', 1320, 1560)), 240);
// 사례 7: 두 달에 걸친 주 (11/30 월 ~ 12/6 일) → 주휴수당은 12월
const recs = [rec('2026-11-30', 540, 1020), rec('2026-12-01', 540, 1020)]; // 8시간씩
const nov = C.monthSummary(recs, '2026-11', { wage: W, deduction: 'none' }, '2026-12-10');
const dec = C.monthSummary(recs, '2026-12', { wage: W, deduction: 'none' }, '2026-12-10');
eq('C7 11월 기본급(11/30만)', nov.basePay, 82560);
eq('C7 11월 주휴수당 없음', nov.allowance, 0);
eq('C7 12월 기본급(12/1만)', dec.basePay, 82560);
eq('C7 12월 주휴수당 16h', dec.allowance, 33024);
// 사례 8: 월 요약 전체 흐름 (3.3%)
const dec33 = C.monthSummary(recs, '2026-12', { wage: W, deduction: 'tax33' }, '2026-12-10');
eq('C8 세전', dec33.gross, 115584);
eq('C8 공제', dec33.deductions.total, 3800); // 3,460 + 340
eq('C8 실수령', dec33.net, 111784);
// 사례 9: 퇴근 안 한 기록은 계산 제외
eq('C9 미퇴근 제외', C.monthSummary([rec('2026-12-04', 540, null)], '2026-12', { wage: W, deduction: 'none' }, '2026-12-04').basePay, 0);
// 사례 10: 진행 중인 주 표시
eq('C10 진행 중인 주', C.monthSummary(recs, '2026-12', { wage: W, deduction: 'none' }, '2026-12-01').weeks[0].inProgress, true);

// 사례 11~13: 이번 달 예상 월급 (반복 일정: 월·수·금 18:00~22:00, 휴게 20분 = 220분)
const sch = { days: [1, 3, 5], in: 1080, out: 1320, breakMin: 20 };
const none = { wage: W, deduction: 'none' };
// 오늘 12/21(월) → 남은 월·수·금: 21, 23, 25, 28, 30 = 5일 × 37,840원
const f1 = C.forecastSummary([], '2026-12', none, '2026-12-21', sch);
eq('C11 남은 예정 근무일', f1.plannedDays, 5);
eq('C11 예상 기본급', f1.basePay, 189200);
// 12/21에 연장근무 18:00~23:00, 휴게 20분(280분 = 48,160원) 기록 → 그날은 실제 기록 우선, 예정 4일
const f2 = C.forecastSummary([rec('2026-12-21', 1080, 1380, [{ start: 1200, end: 1220 }])], '2026-12', none, '2026-12-21', sch);
eq('C12 실제 기록 날은 예정에서 제외', f2.plannedDays, 4);
eq('C12 연장근무 반영 기본급', f2.basePay, 48160 + 4 * 37840);
// 오늘 근무 중(퇴근 전)이면 오늘은 예정으로 계산
eq('C13 근무 중인 오늘은 예정 사용', C.forecastSummary([rec('2026-12-21', 1080, null)], '2026-12', none, '2026-12-21', sch).plannedDays, 5);
// 주휴수당 포함: 12/14(월) 기준 14~20일 주에 예정 3일 660분(11시간) + 실제 12/14 이전 기록 없음 → 15시간 미만 0원
eq('C13 15시간 미만 주는 주휴수당 0', C.forecastSummary([], '2026-12', none, '2026-12-14', sch).weeks.filter(w => w.start === '2026-12-14')[0].allowance, 0);
// 하루 5시간 근무(휴게 없음) 월·수·금 → 주 15시간 → 주휴수당 30,960원
eq('C13 주 15시간 예정 → 주휴수당', C.forecastSummary([], '2026-12', none, '2026-12-14', { days: [1, 3, 5], in: 540, out: 840, breakMin: 0 }).weeks.filter(w => w.start === '2026-12-14')[0].allowance, 30960);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
