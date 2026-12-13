import { latestResults } from "../../data/learning";
import { useEffect, useState } from "react";
import { problemIndex, problemIndexById } from "../../data/bank";
import type { LearningState } from "../../db/learning";
import { localDay } from "../formulas/engine";

const key = "mc-daily-v1";

export function pickDaily(state: LearningState, day: string, previous?: string) {
  const results = latestResults(state);
  const available = problemIndex.filter(p => p.id !== previous);
  const mistakes = available.filter(p => results.get(p.id) === false);
  const unseen = available.filter(p => !results.has(p.id));
  const current = unseen.filter(p => p.lessonId === state.lastLesson);
  const pool = mistakes.length ? mistakes : current.length ? current : unseen.length ? unseen : available;
  const ordinal = Math.floor(Date.parse(day) / 86400000);
  return pool[ordinal % pool.length];
}

function recommendation(state: LearningState, day: string) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null");
    const previous = problemIndexById.get(saved?.id);
    if (saved?.day === day && previous) return previous;
    return pickDaily(state, day, previous?.id);
  } catch {
    return pickDaily(state, day);
  }
}

export function useDaily(state: LearningState) {
  const [day, setDay] = useState(() => localDay());
  const problem = recommendation(state, day);
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify({ day, id: problem.id }));
    } catch { /* Storage may be disabled. The practice link still works. */ }
    const refresh = () => setDay(localDay());
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const timer = setTimeout(refresh, midnight.getTime() - now.getTime());
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [day, problem.id]);
  const done = state.attempts.some(a => a.problemId === problem.id && localDay(new Date(a.at)) === day);
  return { problem, done, day };
}
