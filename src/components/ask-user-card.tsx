"use client";
import { Questionnaire, QuestionnaireActions, QuestionnaireChoice, QuestionnaireChoiceDescription, QuestionnaireChoices, QuestionnaireError, QuestionnaireInput, QuestionnaireItem, QuestionnaireSubmit, QuestionnaireTitle } from "@/components/ui/questionnaire";

export type AskUserInput = { question: string; options: { label: string; description?: string }[] };
const done = "pointer-events-none data-unchecked:opacity-50";
const keep = () => {};

/** Agent가 되물은 질문. 답한 뒤에는 고른 답만 또렷하게 남는다. */
export function AskUserCard({ input, answer, disabled, onSubmit }: { input: AskUserInput; answer?: string; disabled: boolean; onSubmit: (text: string) => void }) {
  const answered = answer !== undefined;
  const options = input.options ?? [];
  const other = answered && !options.some((o) => o.label === answer) ? answer : null;
  return (
    <Questionnaire
      items={[{ name: "answer", required: !answered, choices: options.map((o) => ({ value: o.label })) }]}
      className="not-prose rounded-md border p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const text = new FormData(e.currentTarget).getAll("answer").map((v) => String(v).trim()).filter(Boolean).join(", ");
        if (!answered && text) onSubmit(text);
      }}
    >
      <QuestionnaireItem name="answer" required={!answered}>
        <QuestionnaireTitle>{input.question}</QuestionnaireTitle>
        <QuestionnaireChoices>
          {options.map((o) => (
            <QuestionnaireChoice key={o.label} value={o.label} {...(answered ? { checked: answer === o.label, onChange: keep, className: done } : {})}>
              <span className="font-medium">{o.label}</span>
              {o.description && <QuestionnaireChoiceDescription className="text-xs">{o.description}</QuestionnaireChoiceDescription>}
            </QuestionnaireChoice>
          ))}
          {other !== null && <QuestionnaireChoice value={other} checked onChange={keep} className={done}><span className="font-medium">{other}</span></QuestionnaireChoice>}
          {!answered && <QuestionnaireInput aria-label="다른 답" placeholder="기타 (직접 입력)" />}
        </QuestionnaireChoices>
        <QuestionnaireError>답을 고르거나 직접 입력해 주세요.</QuestionnaireError>
      </QuestionnaireItem>
      {!answered && <QuestionnaireActions><QuestionnaireSubmit disabled={disabled}>제출</QuestionnaireSubmit></QuestionnaireActions>}
    </Questionnaire>
  );
}
