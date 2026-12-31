# acme 데이터 분석 Agent

제조사 품질팀을 위한 데이터 분석 Agent의 공개 데모입니다. 한국어로 물어보면 사내 문서에서 기준을 찾아 읽고, 통계 도구로 원인을 확인한 뒤, 차트가 담긴 리포트와 함께 답합니다.

> acme는 가상의 회사입니다. 데이터, 문서, 제품, 기준값은 모두 이 데모를 위해 새로 만들었습니다.

## 할 수 있는 일

| 화면 | 내용 |
| --- | --- |
| 데이터 분석 에이전트 | 채팅으로 물으면 생각과 도구 호출을 차례로 보여 주고, 만든 리포트를 오른쪽 Artifact 패널에 엽니다. 대화는 브라우저에 저장됩니다 |
| 대시보드 | 최근 3개월에 달라진 지표를 찾아 보여 주고, 바로 Agent에게 원인을 물을 수 있습니다 |
| 지식베이스 | Agent가 읽는 문서 27개와 그 연결을 그래프로 봅니다 |
| MCP 서버 | `/api/mcp`로 같은 도구를 다른 AI 앱에서 씁니다 |

## 설계에서 신경 쓴 점

**숫자는 모델이 만들지 않습니다.** 언어 모델은 어떤 도구를 어떤 조건으로 쓸지만 정합니다. ANOVA, Kruskal-Wallis, Tukey, Mann-Kendall, 관리도와 공정능력은 `src/lib/analysis/stats.ts`가 계산하고, 테스트에서 SciPy·statsmodels의 값과 대조합니다.

**회사의 기준은 원문을 찾아 읽습니다.** 임베딩 검색 대신 낱말로 문서를 찾아 통째로 읽습니다. 표의 한 줄이나 예외 조항이 잘려 나가지 않고, 무엇을 읽고 답했는지가 남습니다.

**작은 모델이 틀려도 이어 갑니다.** 도구는 표기가 조금 달라도 받아 주고, 모르는 값이면 가능한 값을 글로 알려 줍니다. 모델이 읽고 고쳐서 다시 부릅니다.

**정답을 아는 데이터로 평가합니다.** `scripts/generate-data.ts`가 원인과 함정을 심은 데이터를 만들고, `scripts/evaluate.ts`가 배포된 Agent에게 물어 정답을 찾는지 확인합니다.

**공개해도 비용이 새지 않습니다.** 방문자별 질문 수, 요청 크기, 단계 수를 제한하고 AI Gateway에 하루 예산을 겁니다. 한도에 닿으면 실제로 실행했던 기록을 대신 보여 줍니다.

## 구조

```mermaid
flowchart TB
  B[브라우저] <--> A[Agent<br/>AI SDK]
  A <--> M[언어 모델<br/>Vercel AI Gateway]
  A --> K[지식베이스<br/>Markdown 27개]
  A --> T[분석 도구 7종<br/>TypeScript]
  A --> S[SQL과 맞춤 차트<br/>읽기 전용]
  X[외부 AI 앱] --> P[MCP 서버] --> K & T
  T --> D[(acme 가상 데이터<br/>SQLite)]
  S --> D
```

| 위치 | 내용 |
| --- | --- |
| `knowledge/` | 지식베이스 원문 |
| `data/` | 가상 데이터와 심어 둔 정답 |
| `src/lib/analysis/` | 통계 함수, 분석 도구 7종, 입력 해석 |
| `src/lib/agent/` | 지시문, 도구 정의, 방문자 한도 |
| `src/lib/db.ts` | 별도 프로세스에서 도는 읽기 전용 SQL |
| `src/components/ai-elements/` | AI Elements 기반 대화, 도구 호출, 추론, 입력창, Artifact |
| `src/components/ui/` | shadcn/ui |
| `src/components/` | 채팅, Artifact 패널, 리포트, 차트, 지식 그래프 |

## 실행

Node.js 22.13 이상이 필요합니다.

```bash
npm install
cp .env.example .env.local   # AI_GATEWAY_API_KEY를 넣는다
npm run dev
```

키가 없어도 Agent를 뺀 모든 화면과 MCP 서버는 동작합니다.

```bash
npm test         # 통계, 도구, Agent 흐름
npm run data     # 가상 데이터 다시 만들기 (시드가 같아 결과도 같다)
npx tsx scripts/evaluate.ts https://배포주소
```

## 실제 서비스와 다른 점

실제 서비스는 사내 서버에서 운영하는 언어 모델과 Python 분석 환경을 씁니다. 이 데모는 누구나 접속할 수 있도록 AI Gateway의 모델을 쓰고, 분석 도구를 TypeScript로 다시 만들었습니다. 맞춤 분석은 Python 코드 실행 대신 SQL과 정해진 차트 형식으로 합니다.
