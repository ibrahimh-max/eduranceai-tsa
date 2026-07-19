// React binding for the QuestionRepository.
//
// Components call `useQuestionBank(query)` and get back a typed envelope
// with `status`, `subjects`, `questions`, `error`, `isEmpty`. The engine
// receives its questions *from this hook* — never by hardcoding or
// importing question data directly.
//
// The hook is intentionally cache-free today; a future revision can wrap
// the repository call in TanStack Query or an in-memory cache without
// changing any consumer.

import { useEffect, useMemo, useRef, useState } from "react";
import {
  getQuestionRepository,
  LOADING_RESULT,
  type QuestionBankResult,
  type QuestionQuery,
  type RepositoryOptions,
} from "./repository";

export function useQuestionBank(
  query: QuestionQuery,
  options?: RepositoryOptions,
): QuestionBankResult {
  const [result, setResult] = useState<QuestionBankResult>(LOADING_RESULT);
  const queryKey = useMemo(() => JSON.stringify({ query, options }), [
    query,
    options,
  ]);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setResult(LOADING_RESULT);
    const repo = getQuestionRepository();
    repo
      .load(query, options)
      .then((res) => {
        if (cancelled || !mounted.current) return;
        setResult(res);
      })
      .catch((err) => {
        if (cancelled || !mounted.current) return;
        setResult({
          status: "error",
          subjects: [],
          questions: [],
          isEmpty: true,
          error: err instanceof Error ? err.message : String(err),
        });
      });
    return () => {
      cancelled = true;
    };
    // queryKey serializes the deps so callers can pass inline objects.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryKey]);

  return result;
}
