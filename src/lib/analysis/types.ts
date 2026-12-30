import type { AnalysisTool } from "./catalog";

export type Limits = { lower: number | null; upper: number | null };
export type Dot = { lot: string; x: string | number; y: number };
export type Chart =
  | { kind: "trend"; yLabel: string; unit: string; digits: number; points: { x: string; mean: number; sd: number | null; n: number; flag: boolean }[]; limits: Limits; changes: { x: string; label: string }[] }
  | { kind: "groups"; yLabel: string; unit: string; digits: number; groups: { name: string; n: number; mean: number; min: number; q1: number; median: number; q3: number; max: number; dots: { lot: string; y: number }[] }[]; limits: Limits }
  | { kind: "rank"; xLabel: string; items: { key: string; name: string; value: number; significant: boolean }[] }
  | { kind: "scatter"; xLabel: string; xUnit: string; yLabel: string; unit: string; digits: number; dots: Dot[]; fit: { slope: number; intercept: number } | null; limits: Limits }
  | { kind: "control"; yLabel: string; unit: string; digits: number; dots: (Dot & { rules: number[] })[]; center: number; ucl: number; lcl: number; limits: Limits }
  | { kind: "profile"; items: { name: string; z: number; value: string; typical: string }[] }
  | { kind: "custom"; type: "line" | "bar" | "scatter"; xLabel: string; yLabel: string; categories: string[]; series: { name: string; data: (number | null | [number, number])[] }[] };

export type Stat = { label: string; value: string; hint?: string; tone?: "good" | "bad" };
export type Table = { title: string; columns: string[]; rows: (string | number | null)[][] };
export type Panel = { id: string; label: string; verdict?: string; stats: Stat[]; charts: { title: string; chart: Chart }[]; tables: Table[]; data?: Table };
export type Report = {
  tool: AnalysisTool | "create_chart"; title: string; scope: { label: string; value: string }[]; panels: Panel[]; notes: string[];
};
export class InputError extends Error {}
