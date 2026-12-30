---
title: 자주 쓰는 SQL
kind: 표
tags: [SQL, 쿼리, 질의, 예시, 재시험률, 조인]
---

# 자주 쓰는 SQL

도구 7종으로 답할 수 있으면 도구를 먼저 쓴다. SQL은 생산량, 재시험률처럼 도구가 다루지 않는 질문에 쓴다.

## 최종 회차 + 적용 알고리즘 + 양산 lot
```sql
SELECT l.lot_no, p.family, l.made_on, a.within_15, a.bias_pct
FROM lot l
JOIN product p USING (product_id)
JOIN accuracy_test a ON a.lot_no = l.lot_no AND a.algorithm = p.service_algorithm
WHERE l.is_pilot = 0
  AND a.round = (SELECT max(round) FROM accuracy_test x WHERE x.lot_no = l.lot_no);
```

## 월별 재시험률
```sql
SELECT substr(l.made_on, 1, 7) AS month,
       round(100.0 * avg(EXISTS (SELECT 1 FROM accuracy_test a WHERE a.lot_no = l.lot_no AND a.round > 1)), 1) AS retest_pct
FROM lot l WHERE l.is_pilot = 0 GROUP BY 1 ORDER BY 1;
```

## 최근 N개월
오늘 날짜 대신 `(SELECT max(made_on) FROM lot)`을 기준으로 `date(..., '-3 months')`를 쓴다. SQLite에는 표준편차 함수가 없으므로 산포는 도구로 본다.

약속은 [[policies/analysis-defaults]], [[policies/retest]], 표 구조는 [[tables/overview]]에 있다.
