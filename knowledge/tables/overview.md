---
title: 표 전체 구조
kind: 표
tags: [스키마, 표, 조인, 테이블, SQL, DB]
---

# 표 전체 구조

SQLite 데이터베이스이고 기준 표는 `lot`이다. 나머지는 `lot_no`로 연결한다.

| 표 | 한 행의 뜻 | 문서 |
| --- | --- | --- |
| `lot` | 생산 lot 한 개 | [[tables/lot]] |
| `product` | 제품 한 개 | [[tables/lot]] |
| `process` | lot의 공정 조건 | [[tables/process]] |
| `precision_test` | lot × 회차 × 알고리즘 × 농도 | [[tables/precision_test]] |
| `accuracy_test` | lot × 회차 × 알고리즘 | [[tables/accuracy_test]] |
| `material_lot` | 원재료 lot 한 개 (`material_lot`, `kind`, `supplier`, `received_on`) | [[process/materials]] |
| `spec_limit` | 제품군 × 지표의 기준 (`family`, `metric`, `lower`, `upper`) | [[policies/judgement-limits]] |
| `change_log` | 변경 한 건 (`change_id`, `changed_on`, `kind`, `target`, `summary`) | [[history/change-log]] |

자주 쓰는 질의는 [[tables/sql-recipes]]에 있다. 날짜는 모두 `YYYY-MM-DD` 문자열이다.
