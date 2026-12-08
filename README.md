# 알바 정산기

출근·휴게·퇴근 버튼으로 근무를 기록하고, 이번 달 예상 급여와 **계산 과정**(기본급 → 주휴수당 → 공제 → 실수령액)을 확인하는 아르바이트 급여 계산 웹앱입니다.

- 웹앱 실행: https://flowers030803-bot.github.io/alba-pay/
- 저장소: https://github.com/flowers030803-bot/alba-pay
- 기술: HTML, CSS, JavaScript (서버 없음, 기록은 같은 브라우저에 저장)

## 프로젝트 문서

| 문서 | 내용 |
|---|---|
| [01_charter.md](01_charter.md) | 프로젝트 헌장 |
| [02_user.md](02_user.md) | 사용자 분석 (근거: [interview.md](interview.md)) |
| [03_requirements.md](03_requirements.md) | 요구사항 후보 |
| [04_requirements_mvp.md](04_requirements_mvp.md) | MVP 범위 확정 |
| [05_plan.md](05_plan.md) | 실행 계획 |
| [06_design.md](06_design.md) | 화면·사용 흐름 설계 |
| [07_check.md](07_check.md) | 요구사항별 확인 결과 |

## 파일 구성

- `index.html`, `style.css`, `app.js`: 화면과 동작
- `calc.js`: 급여 계산 규칙 (06_design.md 5절)
- `tests/calc.test.js`: 계산 규칙 테스트 (`node tests/calc.test.js`)
