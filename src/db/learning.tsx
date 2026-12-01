import { createContext, useContext, useState, type ReactNode } from "react";
import { lessons } from "../data/learning";
import { problemIndexById } from "../data/bank";
import { firstLessonId } from "../data/textbookSections";
import type { TeachingProgress } from "../data/teaching";
export interface Attempt {
  problemId: string;
  correct: boolean;
  answer: string;
  at: string;
  hints: number;
  teaching?: TeachingProgress;
}
export interface LearningState {
  completed: string[];
  attempts: Attempt[];
  lastLesson: string;
  /** Latest result per problem, independent of the rolling attempt log. */
  questionResults?: Record<string, boolean>;
}
const empty: LearningState = {
  completed: [],
  attempts: [],
  lastLesson: firstLessonId,
};
export const learningKey = "mc-learning-v1";
function read(): LearningState {
  try {
    const x = JSON.parse(localStorage.getItem(learningKey) || "null");
    if (!x) return empty;
    return {
      completed: Array.isArray(x.completed)
        ? x.completed.filter((id: unknown) => lessons.some((l) => l.id === id))
        : [],
      lastLesson: lessons.some((l) => l.id === x.lastLesson)
        ? x.lastLesson
        : "limit",
      ...(x.questionResults && typeof x.questionResults === "object" && !Array.isArray(x.questionResults)
        ? { questionResults: Object.fromEntries(Object.entries(x.questionResults).filter(
          ([id, result]) => problemIndexById.has(id) && typeof result === "boolean",
        )) as Record<string, boolean> }
        : {}),
      attempts: Array.isArray(x.attempts)
        ? x.attempts
            .filter(
              (a: Attempt) =>
                a &&
                problemIndexById.has(a.problemId) &&
                typeof a.correct === "boolean" &&
                typeof a.answer === "string" &&
                typeof a.at === "string" &&
                Number.isFinite(a.hints),
            )
            .slice(-500)
        : [],
    };
  } catch {
    return empty;
  }
}
const Context = createContext<{
  state: LearningState;
  save: (s: LearningState) => void;
  storageError: boolean;
} | null>(null);
export function LearningProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(read);
  const [storageError, setStorageError] = useState(() => {
    try {
      localStorage.getItem(learningKey);
      return false;
    } catch {
      return true;
    }
  });
  function save(next: LearningState) {
    const latestAttempt = next.attempts.at(-1);
    const saved = latestAttempt && latestAttempt !== state.attempts.at(-1) ? {
      ...next,
      questionResults: {
        ...state.questionResults,
        ...Object.fromEntries([...state.attempts, ...next.attempts].map(({ problemId, correct }) => [problemId, correct])),
      },
    } : next;
    setState(saved);
    try {
      localStorage.setItem(learningKey, JSON.stringify(saved));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }
  return (
    <Context.Provider value={{ state, save, storageError }}>
      {children}
    </Context.Provider>
  );
}
// Shared context hook is kept with its provider for this small feature.
// eslint-disable-next-line react-refresh/only-export-components
export function useLearning() {
  const value = useContext(Context);
  if (!value) throw new Error("Missing learning provider");
  return value;
}
