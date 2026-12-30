---
title: process 표
kind: 표
tags: [process, 공정값, 건조 온도, 도포량, 습도]
---

# process 표

lot마다 한 행이다.

- 원재료: `enzyme_lot`, `ink_lot`, `film_lot`. [[process/materials]]
- 인쇄: `print_thickness_um`
- 도포: `coat_weight_mg`, `coat_viscosity_cp`. [[process/coating]]
- 건조: `dryer`, `dry_temp_c`, `dry_minutes`. [[process/drying]]
- 합지·절단: `laminate_pressure_kpa`, `cut_width_mm`
- 환경: `room_humidity_pct` (빈 값 있음). [[process/environment]]
- 근무: `shift` (`주간`, `야간`)
