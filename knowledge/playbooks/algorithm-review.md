---
title: ALG-3 전환 검토
kind: 절차
tags: [ALG-3, 전환, 알고리즘 비교, 병행]
---

# ALG-3 전환 검토

2026-03-02부터 HOME과 MINI의 lot을 ALG-2와 ALG-3으로 함께 시험한다.

- 비교는 **두 알고리즘으로 함께 시험한 lot**으로만 한다. `compare_groups`에 `factor: "algorithm"`을 주면 도구가 알아서 짝을 맞춘다.
- 정밀도, ±15% 비율, 편향을 모두 본다. 하나만 좋아졌다고 전환하지 않는다.
- PRO는 병행 평가를 하지 않아 판단할 자료가 없다.

전환 조건: 세 지표가 모두 나빠지지 않고, 정밀도나 편향 중 하나 이상이 뚜렷하게 좋아질 것.

용어는 [[glossary/algorithm]], 지표의 뜻은 [[policies/precision]]과 [[policies/accuracy]]에 있다.
