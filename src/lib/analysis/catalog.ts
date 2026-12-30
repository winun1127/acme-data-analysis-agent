/** 분석 도구가 아는 지표와 요인의 목록. 화면, 도구 설명, 입력 검사가 모두 이 목록을 쓴다. */

export type MetricKey = "precision_cv" | "precision_sd" | "accuracy_within_15" | "accuracy_bias";
export type Metric = { key: MetricKey; label: string; unit: string; better: "low" | "high" | "zero"; digits: number; help: string };

export const METRICS: Record<MetricKey, Metric> = {
  precision_cv: { key: "precision_cv", label: "정밀도 CV", unit: "%", better: "low", digits: 2, help: "100 mg/dL 이상 농도의 반복 측정 변동계수. 낮을수록 좋다." },
  precision_sd: { key: "precision_sd", label: "저농도 정밀도 SD", unit: "mg/dL", better: "low", digits: 2, help: "100 mg/dL 미만 농도의 표준편차. 낮을수록 좋다." },
  accuracy_within_15: { key: "accuracy_within_15", label: "정확도 ±15% 이내", unit: "%", better: "high", digits: 1, help: "기준값의 ±15%(저농도는 ±15 mg/dL) 안에 든 측정 비율. 높을수록 좋다." },
  accuracy_bias: { key: "accuracy_bias", label: "평균 편향", unit: "%", better: "zero", digits: 2, help: "기준값 대비 평균 차이. 0에 가까울수록 좋다." },
};

export type FactorKey =
  | "enzyme_lot" | "ink_lot" | "film_lot" | "dryer" | "line" | "shift" | "product" | "algorithm" | "status" | "month"
  | "print_thickness_um" | "coat_weight_mg" | "coat_viscosity_cp" | "dry_temp_c" | "dry_minutes" | "laminate_pressure_kpa" | "cut_width_mm" | "room_humidity_pct";
export type Factor = { key: FactorKey; label: string; kind: "group" | "number"; unit?: string; digits?: number };

const F = (key: FactorKey, label: string, kind: Factor["kind"], unit?: string, digits = 1): Factor => ({ key, label, kind, unit, digits });
export const FACTORS: Record<FactorKey, Factor> = Object.fromEntries(
  [
    F("enzyme_lot", "효소 lot", "group"), F("ink_lot", "잉크 lot", "group"), F("film_lot", "필름 lot", "group"),
    F("dryer", "건조기", "group"), F("line", "생산 라인", "group"), F("shift", "교대", "group"),
    F("product", "제품", "group"), F("algorithm", "측정 알고리즘", "group"), F("status", "출하 판정", "group"), F("month", "생산월", "group"),
    F("print_thickness_um", "인쇄 두께", "number", "µm", 2), F("coat_weight_mg", "도포량", "number", "mg", 3), F("coat_viscosity_cp", "도포액 점도", "number", "cP"),
    F("dry_temp_c", "건조 온도", "number", "℃"), F("dry_minutes", "건조 시간", "number", "분"), F("laminate_pressure_kpa", "합지 압력", "number", "kPa", 0),
    F("cut_width_mm", "절단 폭", "number", "mm", 3), F("room_humidity_pct", "작업실 습도", "number", "%"),
  ].map((f) => [f.key, f]),
) as Record<FactorKey, Factor>;

export const NUMERIC = Object.values(FACTORS).filter((f) => f.kind === "number");
/** 원인 후보로 훑어볼 요인. 생산월, 판정, 제품, 알고리즘은 원인 후보가 아니라 뺀다. */
export const SCREENED = Object.values(FACTORS).filter((f) => !["month", "status", "product", "algorithm"].includes(f.key));

export const FAMILIES = { HOME: "Home (가정용)", PRO: "Pro (병원용)", MINI: "Mini (휴대용)" } as const;
export type Family = keyof typeof FAMILIES;
export const LEVELS = [60, 120, 250, 400];

export const TOOL_NAMES = ["metric_trend", "compare_groups", "screen_causes", "correlate_factor", "control_chart", "list_lots", "lot_detail"] as const;
export type AnalysisTool = (typeof TOOL_NAMES)[number];
export const TOOL_LABELS: Record<AnalysisTool | "create_chart", string> = {
  metric_trend: "기간별 추이", compare_groups: "그룹 비교", screen_causes: "원인 후보 탐색", correlate_factor: "공정값 상관 분석",
  control_chart: "관리도·공정능력", list_lots: "Lot 목록", lot_detail: "Lot 상세", create_chart: "맞춤 차트",
};
