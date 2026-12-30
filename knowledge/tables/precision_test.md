---
title: precision_test 표
kind: 표
tags: [precision_test, level_mgdl, cv, sd]
---

# precision_test 표

| 열 | 뜻 |
| --- | --- |
| `lot_no`, `round`, `algorithm`, `level_mgdl` | 기본 키 |
| `tested_on` | 시험일 |
| `n` | 반복 횟수 |
| `mean`, `sd`, `cv` | 평균(mg/dL), 표준편차(mg/dL), 변동계수(%) |

한 lot이 최소 4행이다. lot 수를 셀 때는 `count(DISTINCT lot_no)`를 쓴다. SD와 CV를 고르는 기준은 [[policies/precision]], 회차를 고르는 기준은 [[policies/retest]]에 있다.
