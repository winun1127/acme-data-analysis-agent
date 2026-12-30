---
title: accuracy_test 표
kind: 표
tags: [accuracy_test, within_15, bias_pct]
---

# accuracy_test 표

| 열 | 뜻 |
| --- | --- |
| `lot_no`, `round`, `algorithm` | 기본 키 |
| `tested_on` | 시험일 |
| `n` | 시료 수 |
| `within_15` | 기준값 ±15% 안에 든 비율(%) |
| `bias_pct` | 평균 편향(%) |

해석은 [[policies/accuracy]], 회차를 고르는 기준은 [[policies/retest]]에 있다.
