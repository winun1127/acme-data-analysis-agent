/** 받침에 맞는 조사를 고른다. josa("효소 lot", "이/가") → "효소 lot이" */
const DIGIT_FINAL = [true, true, false, true, false, false, true, true, true, false];
export function josa(word: string, pair: "이/가" | "은/는" | "을/를" | "와/과") {
  const last = word.replace(/[)\]"'%\s]+$/, "").at(-1) ?? "";
  const code = last.charCodeAt(0);
  const final = code >= 0xac00 && code <= 0xd7a3 ? (code - 0xac00) % 28 > 0 : /\d/.test(last) ? DIGIT_FINAL[Number(last)] : /[lmnrLMNR]/.test(last) || /[bckpt]$/i.test(last);
  const [a, b] = pair.split("/");
  return word + (pair === "와/과" ? (final ? b : a) : final ? a : b);
}
