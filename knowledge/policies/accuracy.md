---
title: 정확도 해석 기준
kind: 기준
tags: [정확도, 편향, bias, 15%]
---

# 정확도 해석 기준

정확도는 기준 장비의 값과 얼마나 가까운지를 뜻한다.

- `accuracy_within_15`: 기준값의 ±15%(100 mg/dL 미만은 ±15 mg/dL) 안에 든 비율. 높을수록 좋다.
- `accuracy_bias`: 평균 편향(%). 0에 가까울수록 좋다. 양수면 높게 잰다는 뜻이다.

둘은 함께 본다. 편향이 한쪽으로 움직이면 ±15% 비율은 조금 늦게 떨어진다. 그래서 편향은 이른 경고로 쓴다. 정밀도가 나빠져도 ±15% 비율이 떨어질 수 있으므로 [[policies/precision]]도 확인한다.

원자료는 [[tables/accuracy_test]], 합격 기준은 [[policies/judgement-limits]]에 있다.
