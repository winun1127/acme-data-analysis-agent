/** 첫 화면의 예시 질문. id가 같은 저장 기록이 public/examples에 있으면 재생할 수 있다. focus는 재생이 끝났을 때 펼칠 리포트의 순서다. */
export const EXAMPLES: { id: string; tag: string; question: string; focus?: number }[] = [
  { id: "home-precision", tag: "원인 분석", question: "최근 Home 제품 정밀도가 나빠진 것 같아. 원인이 뭐야?", focus: 2 },
  { id: "pro-accuracy", tag: "원인 분석", question: "올해 상반기에 Pro 제품 정확도가 떨어졌다가 회복한 이유를 찾아줘", focus: 3 },
  { id: "algorithm", tag: "의사결정", question: "ALG-3으로 바꿔도 될까? 지금 알고리즘과 비교해줘" },
  { id: "mini-humidity", tag: "상관 분석", question: "Mini 정밀도가 여름마다 흔들리는데 습도 때문이야?", focus: 1 },
  { id: "retest-sql", tag: "Text-to-SQL", question: "월별 재시험률을 제품군별로 차트로 그려줘" },
  { id: "vague", tag: "되묻기", question: "요즘 성능 어때?" },
];
