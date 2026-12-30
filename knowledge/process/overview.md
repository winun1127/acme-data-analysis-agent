---
title: 제조 공정 흐름
kind: 공정
tags: [공정, 인쇄, 도포, 건조, 합지, 절단]
---

# 제조 공정 흐름

1. **인쇄**: 필름에 전극용 잉크를 인쇄한다. `print_thickness_um`
2. **도포**: 효소가 든 용액을 올린다. [[process/coating]]
3. **건조**: 용액의 수분을 날린다. [[process/drying]]
4. **합지**: 덮개 필름을 눌러 붙인다. `laminate_pressure_kpa`
5. **절단**: 낱개로 자른다. `cut_width_mm`

작업실 환경은 모든 단계에 영향을 줄 수 있다. [[process/environment]]

원재료 투입 이력은 [[process/materials]], 표의 열은 [[tables/process]]를 본다.
