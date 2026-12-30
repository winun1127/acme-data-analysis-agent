---
title: 측정 알고리즘
kind: 용어
tags: [ALG-1, ALG-2, ALG-3, 알고리즘, 적용]
---

# 측정 알고리즘

전기 신호를 혈당값으로 바꾸는 계산식이다. 같은 lot이라도 알고리즘이 다르면 결과가 다르다.

| 이름 | 상태 | 적용 제품 |
| --- | --- | --- |
| ALG-1 | 적용 중 | Pro 1 |
| ALG-2 | 적용 중 | Home 1, Home 2, Pro 2, Mini 1 |
| ALG-3 | 병행 평가 | HOME, MINI (2026-03-02부터) |

"적용 알고리즘"은 출하 판정에 쓰는 것이고 `product.service_algorithm`에 있다. 전환 판단은 [[playbooks/algorithm-review]]를 본다.
