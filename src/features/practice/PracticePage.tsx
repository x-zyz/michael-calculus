import { useRef, useState, type TouchEvent } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, List } from "lucide-react";
import { chapters, practiceDifficultyLabels, writtenProblemKinds, type PracticeDifficulty, type WrittenProblem } from "../../data/learning";
import { useLearning } from "../../db/learning";
import { Button, Tabs, EmptyState, ActionLink } from "../../components/ui";
import StudyHeading from "../../components/StudyHeading";
import ReviewPage from "../review/ReviewPage";
import Question from "./Question";
import FocusedPractice from "./FocusedPractice";
import { p8FocusContent } from "./p8FocusContent";
import { problemIndex, problemIndexById, searchProblemIndex, type ProblemSearchFilter } from "../../data/bank";
import { useBankProblem } from "../../data/bank/useBankProblem";
import BankProblemStatus from "../../components/BankProblemStatus";
import PracticeProblemPicker, { type AttemptFilter } from "./PracticeProblemPicker";

export default function PracticePage() {
  const { pathname, search, state } = useLocation();
  const showMistakes = pathname === "/practice/mistakes";
  const query = new URLSearchParams(search);
  const requested = problemIndexById.get(query.get("problem") ?? "");
  const compact = !showMistakes && query.get("ui") !== "classic" &&
    (state?.practiceCompact ?? Boolean(requested?.hasEli5));
  query.delete("problem");
  const filterKey = query.toString();
  return compact ? <div className="page focus-layout"><PracticeQuestions key={filterKey} compact /></div>
    : <PracticeOverview showMistakes={showMistakes} filterKey={filterKey} />;
}

function PracticeOverview({ showMistakes, filterKey }: { showMistakes: boolean; filterKey: string }) {
  const navigate = useNavigate();
  const { state } = useLearning();
  const latest = new Map(state.attempts.map(({ problemId, correct }) => [problemId, correct]));
  const wrong = problemIndex.filter(({ id }) => latest.get(id) === false).length;

  return (
    <div className="page focus-layout practice-study">
      <StudyHeading title="练习中心" chapter={5} />
      <Tabs
        label="练习分类"
        value={showMistakes ? "mistakes" : "questions"}
        items={[
          { value: "questions", label: "做题" },
          { value: "mistakes", label: wrong ? `错题 (${wrong})` : "错题" },
        ]}
        onChange={(value) => navigate(value === "mistakes" ? "/practice/mistakes" : "/practice")}
      />
      {showMistakes ? <ReviewPage /> : <PracticeQuestions key={filterKey} />}
    </div>
  );
}

function PracticeQuestions({ compact = false }: { compact?: boolean }) {
  const navigate = useNavigate();
  const { state: routeState } = useLocation();
  const { state } = useLearning();
  const [query] = useSearchParams();
  const [picker, setPicker] = useState<{ displayedId?: string }>();
  const [filters, setFilters] = useState<ProblemSearchFilter>(() => {
    const chapter = chapters.find(({ id }) => String(id) === query.get("chapter"))?.id;
    return {
      chapter,
      lessonId: query.get("lesson") || undefined,
      tag: query.get("tag") || undefined,
      query: query.get("q") || undefined,
      onlyEli5: query.get("eli5") === "1",
      onlyHints: query.get("hints") === "1",
    };
  });
  const [difficulty, setDifficulty] = useState<PracticeDifficulty | "">(() =>
    Object.keys(practiceDifficultyLabels).find((key) => key === query.get("difficulty")) as PracticeDifficulty ?? "",
  );
  const [kind, setKind] = useState<WrittenProblem["kind"] | "数值题" | "">(() =>
    (["数值题", ...writtenProblemKinds] as const).find((value) => value === query.get("kind")) ?? "",
  );
  const [attemptFilter, setAttemptFilter] = useState<AttemptFilter>(() => {
    const status = query.get("attempts");
    return status === "attempted" || status === "unattempted" ? status : "all";
  });
  const latest = new Map(Object.entries(state.questionResults ?? {}));
  for (const { problemId, correct } of state.attempts) latest.set(problemId, correct);
  const [defaultId, setDefaultId] = useState<string>();
  const id = query.get("problem") ?? defaultId;
  const scope = searchProblemIndex(filters).filter(
    (entry) => (!difficulty || entry.difficulty === difficulty) && (!kind || entry.kind === kind),
  );
  const matchesAttempt = (entry: (typeof scope)[number]) =>
    attemptFilter === "all" || latest.has(entry.id) === (attemptFilter === "attempted");
  const results = scope.filter(matchesAttempt);
  // A submission can change the active question's status while its result is on screen.
  const list = scope.filter((entry) => matchesAttempt(entry) || entry.id === id);
  const index = Math.max(0, list.findIndex((entry) => entry.id === id));
  const selected = list[index];
  const displayedId = picker ? picker.displayedId : selected?.id;
  const { problem: current, failed, retry } = useBankProblem(displayedId);
  const currentChapter = displayedId ? problemIndexById.get(displayedId)?.ch : undefined;
  function openProblem(nextId: string, preservePosition = true) {
    const nextQuery = new URLSearchParams(query);
    nextQuery.set("problem", nextId);
    for (const [name, value] of Object.entries({
      chapter: filters.chapter, lesson: filters.lessonId, tag: filters.tag, q: filters.query, difficulty, kind,
      attempts: attemptFilter === "all" ? "" : attemptFilter,
      eli5: filters.onlyEli5 ? "1" : "", hints: filters.onlyHints ? "1" : "",
    })) {
      if (value) nextQuery.set(name, String(value));
      else nextQuery.delete(name);
    }
    navigate({ pathname: "/practice", search: nextQuery.toString() }, {
      state: { practiceCompact: compact, preserveQuestionPosition: preservePosition },
    });
  }

  const focusedLesson = query.get("ui") !== "classic" && current?.teaching;
  const previous = index > 0 ? list[index - 1] : undefined;
  const next = list[index + 1];
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  function startSwipe(event: TouchEvent<HTMLElement>) {
    swipeStart.current = null;
    const target = event.target;
    if (event.touches.length !== 1 || !(target instanceof Element) ||
      target.closest("button, a, input, label, textarea, select, [contenteditable], [role=dialog]")) return;
    const formula = target.closest(".formula");
    if (formula && formula.scrollWidth > formula.clientWidth + 1) return;
    const touch = event.touches[0];
    swipeStart.current = { x: touch.clientX, y: touch.clientY };
  }
  function finishSwipe(event: TouchEvent<HTMLElement>) {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (!start || event.touches.length || event.changedTouches.length !== 1) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < 65 || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
    const destination = dx < 0 ? next : previous;
    if (destination) openProblem(destination.id);
  }
  const focused = current && focusedLesson ? (
    <FocusedPractice key={current.id} problem={current} lesson={focusedLesson} embedded={!compact}
      preserveQuestionPosition={routeState?.preserveQuestionPosition === true}
      chapter={currentChapter}
      content={current.id === "p8" ? p8FocusContent : {
        contextLabel: chapters.find(({ id }) => id === currentChapter)?.title ?? "练习",
      }}
      onNext={next ? () => openProblem(next.id, false) : undefined} />
  ) : null;
  if (compact && !selected) {
    return <EmptyState title="没有匹配的题目" action={<ActionLink to="/practice">返回练习中心</ActionLink>} />;
  }
  return (
    <>
      <div className="practice-toolbar">
        <span aria-live="polite">
          {selected ? `第 ${index + 1} / ${list.length} 题 · 第${selected.ch}章` : "0 道匹配题目"}
          {selected && <small>{latest.get(selected.id) === true ? "已答对" : latest.has(selected.id) ? "已做待复习" : "未做"}</small>}
        </span>
        <div className="practice-nav">
          <Button
            className="icon-button"
            variant="ghost"
            aria-label="上一题"
            disabled={!previous || Boolean(picker)}
            onClick={() => previous && openProblem(previous.id)}
          >
            <ChevronLeft size={24} />
          </Button>
          <Button
            className="icon-button"
            variant="ghost"
            aria-label={query.get("ui") !== "classic" && selected?.hasEli5 ? "切换到后一道题" : "下一题"}
            disabled={!next || Boolean(picker)}
            onClick={() => next && openProblem(next.id)}
          >
            <ChevronRight size={24} />
          </Button>
          <Button
            className="icon-button"
            aria-label="题目列表"
            variant="ghost"
            onClick={() => { setDefaultId(displayedId); setPicker({ displayedId }); }}
          >
            <List size={20} />
          </Button>
        </div>
      </div>
      <div onTouchStart={startSwipe} onTouchEnd={finishSwipe} onTouchCancel={() => { swipeStart.current = null; }}>
        {focused ?? (current ? <Question key={current.id} problem={current} teaching={current.teaching} /> : displayedId ? <BankProblemStatus failed={failed} retry={retry} /> : (
          <EmptyState title="没有匹配的题目" description="可以在题目列表中调整筛选条件。" />
        ))}
      </div>
      <PracticeProblemPicker
        open={Boolean(picker)} onClose={() => setPicker(undefined)}
        filters={filters} onFilters={setFilters}
        difficulty={difficulty} onDifficulty={setDifficulty}
        kind={kind} onKind={setKind}
        results={results} selectedId={displayedId} latest={latest}
        attemptFilter={attemptFilter} onAttemptFilter={setAttemptFilter}
        onSelect={(entry) => {
          setPicker(undefined);
          openProblem(entry.id);
        }}
      />
    </>
  );
}
