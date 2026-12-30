---
title: lot, product 표
kind: 표
tags: [lot, product, lot 번호, 수량, 판정]
---

# lot, product 표

## lot
| 열 | 뜻 |
| --- | --- |
| `lot_no` | lot 번호. `H1-2610-003`은 Home 1, 2026년 10월, 세 번째 lot |
| `product_id` | `HOME-1`, `HOME-2`, `PRO-1`, `PRO-2`, `MINI-1` |
| `made_on` | 생산일 |
| `line` | 생산 라인 `L1`, `L2`, `L3` |
| `is_pilot` | 시생산이면 1. [[policies/pilot-lots]] |
| `quantity` | 생산 수량(개) |
| `status` | `출하`, `보류`, `시생산`. [[policies/judgement-limits]] |

## product
`product_id`, `family`(`HOME`, `PRO`, `MINI`), `name`, `intended_use`, `launched_on`, `service_algorithm`(적용 알고리즘)

제품 설명은 [[products/home]], [[products/pro]], [[products/mini]]를 본다.
