const EXPRESSIONS = {
  resting: "resting",
  practicing: "practicing",
  studying: "studying",
  thinking: "thinking",
  waving: "waving",
  applauding: "applauding",
  wondering: "wondering",
  celebrating: "celebrating",
  encouraging: "encouraging",
  greeting: "greeting",
  idea: "idea",
  reading: "reading",
} as const;

export type EduExpression = keyof typeof EXPRESSIONS;

/** The supplied Edu artwork, kept intact and selected to match the learning moment. */
export function EduMascot({
  expression,
  className = "",
  priority = false,
}: {
  expression: EduExpression;
  className?: string;
  priority?: boolean;
}) {
  return (
    <img
      className={`edu-mascot ${className}`}
      src={`/edu-${EXPRESSIONS[expression]}.jpeg`}
      alt={`Edu, your rhino learning companion, ${expression}`}
      width="462"
      height="540"
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      decoding="async"
    />
  );
}
