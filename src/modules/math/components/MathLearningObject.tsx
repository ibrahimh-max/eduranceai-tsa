import type { MathItem } from "../types";
import type { MathPresentationState } from "../presentation";

const COUNTING_COLORS = ["coral", "gold", "mint", "sky"] as const;

export function MathLearningObject({
  item,
  state,
}: {
  item: MathItem;
  state: MathPresentationState;
}) {
  const successful = ["success", "milestone", "complete"].includes(state);
  return (
    <div
      className="math-object"
      data-math-kind={item.kind}
      data-math-state={state}
      data-success={successful || undefined}
    >
      <div className="math-object__surface">
        <span className="math-object__eyebrow">
          {item.kind === "count" ? "Count the shapes" : "Name the number"}
        </span>
        {item.kind === "count" && item.quantity ? (
          <div
            className="math-quantity"
            role="img"
            aria-label={`${item.quantity.count} shapes to count`}
          >
            {Array.from({ length: item.quantity.count }, (_, index) => (
              <span
                key={index}
                className="math-counter"
                data-color={COUNTING_COLORS[index % COUNTING_COLORS.length]}
                aria-hidden="true"
              >
                <span>{index + 1}</span>
              </span>
            ))}
          </div>
        ) : (
          <strong className="math-numeral" aria-label={`Number ${item.label}`}>
            {item.label}
          </strong>
        )}
      </div>
    </div>
  );
}
