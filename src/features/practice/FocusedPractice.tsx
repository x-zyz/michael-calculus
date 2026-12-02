import MathText from "../../components/MathText";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Compass } from "lucide-react";
import { Link } from "react-router-dom";
import PracticeFormulaReference from "./PracticeFormulaReference";
import Formula from "../../components/Formula";
import { Button, Card, InfoTip } from "../../components/ui";
import { checkAnswer, parseAnswer, practiceDifficultyLabels, type Problem } from "../../data/learning";
import { initialTeachingProgress, teachingEvidence, type TeachingLesson, type TeachingProgress } from "../../data/teaching";
import { useLearning } from "../../db/learning";
import { StuckButton } from "../formulas/FormulaActions";
import ReferenceGraph from "./ReferenceGraph";
import { ObstacleRemediation } from "./RemediationEntry";
import TeachingSession, { type TeachingStepPresentation } from "./TeachingSession";

type View = "question" | "guide" | "solution" | "result";

export interface FocusedPracticeContent {
  contextLabel: string;
  solutionIntro?: string;
  stepPresentation?: Readonly<Record<string, TeachingStepPresentation>>;
  diagnostic?: {
    describe: (answer: number) => string;
    prompt: string;
    choices: readonly { label: string; feedback: string }[];
  };
}

export default function FocusedPractice({ problem, lesson, content, embedded, chapter, onNext, preserveQuestionPosition }: {
  problem: Problem;
  lesson: TeachingLesson;
  content: FocusedPracticeContent;
  embedded: boolean;
  chapter?: number;
  onNext?: () => void;
  preserveQuestionPosition?: boolean;
}) {
  const { state, save } = useLearning();
  const [view, setView] = useState<View>("question");
  const [answer, setAnswer] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [correct, setCorrect] = useState<boolean>();
  const [wrongStreak, setWrongStreak] = useState(0);
  const [assisted, setAssisted] = useState(false);
  const [progress, setProgress] = useState<TeachingProgress>();
  const [diagnosticOpen, setDiagnosticOpen] = useState(false);
  const [diagnosticAnswer, setDiagnosticAnswer] = useState<number>();
  const heading = useRef<HTMLHeadingElement>(null);
  const previousView = useRef<View>("question");
  const diagnostic = content.diagnostic;
  const Heading = embedded ? "h2" : "h1";
  const written = "answer" in problem ? undefined : problem;
  const hintUsage = Math.max(Number(assisted), progress?.stepsSeen ?? 0);

  useEffect(() => {
    const keepPosition = preserveQuestionPosition && previousView.current === "question" && view === "question";
    previousView.current = view;
    if (view === "guide" || keepPosition) return;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView?.({ block: view === "question" ? "nearest" : "start" });
  }, [preserveQuestionPosition, view]);

  function openGuide() {
    setAssisted(true);
    setProgress(progress ?? initialTeachingProgress);
    setView("guide");
  }

  function openSolution() {
    setAssisted(true);
    setView("solution");
  }

  function record(result: boolean, response: string) {
    if (correct !== undefined) return;
    setCorrect(result);
    setWrongStreak((previous) => result ? 0 : previous + 1);
    save({
      ...state,
      attempts: [...state.attempts, {
        problemId: problem.id,
        correct: result,
        answer: response,
        at: new Date().toISOString(),
        hints: hintUsage,
        ...(progress ? { teaching: progress } : {}),
      }].slice(-500),
    });
    setView("result");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!("answer" in problem)) return;
    const result = checkAnswer(answer, problem.answer);
    if (result === null) {
      setInvalid(true);
      return;
    }
    record(result, answer);
  }

  function assess(result: boolean) {
    const response = !result ? "自评：还需复习" : hintUsage ? "自评：辅助完成" : "自评：独立做对";
    record(result, response);
  }

  function retry() {
    setCorrect(undefined);
    setAnswer("");
    setInvalid(false);
    setDiagnosticOpen(false);
    setDiagnosticAnswer(undefined);
    setView("question");
  }

  const guideFirst = correct === false && wrongStreak >= 2;
  const retryPrimary = correct ? !onNext : !guideFirst;
  const title = {
    question: problem.title,
    guide: "一步一步教我",
    solution: "完整解法",
    result: correct ? teachingEvidence(state.attempts, problem.id) : "需要复习",
  }[view];

  const renderQuestion = (reference: ReactNode) => (
    <div className="practice-focus" data-chapter={chapter} data-original-wide={problem.formula.includes("\\quad") || undefined}>
      <header className={view === "guide" ? "practice-focus-nav practice-focus-nav-sticky" : "practice-focus-nav"}>
        {view === "question"
          ? <Link to="/practice"><ArrowLeft size={18} aria-hidden="true" /> 练习中心</Link>
          : <Button variant="ghost" onClick={() => setView(view === "result" || correct === undefined ? "question" : "result")}>
            <ArrowLeft size={18} aria-hidden="true" /> {view !== "result" && correct !== undefined ? "返回结果" : "返回题目"}
          </Button>}
        <span>{view === "guide" ? "原题" : content.contextLabel}</span>
        {reference}
        {view === "guide" && (
          <div className="practice-focus-original" role="region" aria-label="原题">
            <Formula value={problem.formula} />
          </div>
        )}
      </header>
      <Card className="practice-focus-paper" data-view={view}>
        {view !== "guide" && (
          <header className="practice-focus-header">
            {view === "question" && <small>{practiceDifficultyLabels[problem.difficulty ?? "basic"]}</small>}
            <Heading tabIndex={-1} ref={heading}>{title}</Heading>
          </header>
        )}
        {view === "question" && (
          <>
            {written && <p><MathText notationOnly text={written.prompt} /></p>}
            <Formula value={problem.formula} />
            {written?.questionGraph && <ReferenceGraph graph={written.questionGraph} />}
            {correct !== undefined ? (
              <Button variant="primary" onClick={() => setView("result")}>查看作答结果</Button>
            ) : written ? (
              <>
                <p>先在纸上完成题目，再自评完成情况。</p>
                <Button variant="primary" onClick={() => assess(true)}>
                  {hintUsage ? "我完成了（自评）" : "我独立完成了"}
                </Button>
              </>
            ) : (
              <form className="practice-focus-answer" onSubmit={submit}>
                <div className="section-header">
                  <label htmlFor="answer">{("unit" in problem && problem.unit) || "请输入数值或分数"}</label>
                  <InfoTip label="判分说明">
                    目前只检查预设数值或分数答案，不判断任意推导过程。
                  </InfoTip>
                </div>
                <input id="answer" value={answer} autoComplete="off" maxLength={64}
                  aria-invalid={invalid || undefined} aria-describedby={invalid ? "focus-answer-error" : undefined}
                  placeholder="例如 0.25 或 1/4"
                  onChange={(event) => { setAnswer(event.target.value); setInvalid(false); }} />
                {invalid && <p role="alert" id="focus-answer-error">请输入有效的数值或分数。分母不能为 0。</p>}
                <Button variant="primary" type="submit">检查答案</Button>
              </form>
            )}
            <div className="practice-focus-help">
              <Button variant="ghost" onClick={openGuide}>
                <Compass size={18} aria-hidden="true" /> {progress ? "继续引导教学" : "一步一步教我"}
              </Button>
              <Button variant="ghost" onClick={openSolution}>
                <BookOpen size={18} aria-hidden="true" /> 查看完整解法
              </Button>
              <StuckButton problemId={problem.id} />
            </div>
          </>
        )}
        {progress && (
          <div hidden={view !== "guide"}>
            <TeachingSession lesson={lesson} active={view === "guide"} locked={false} onProgress={setProgress}
              remediationForStep={ObstacleRemediation}
              focused presentation={content.stepPresentation}
              finishMessage={written ? "教学步骤已结束。试着在纸上从头写一遍，再核对参考解析。" : undefined} onFinish={() => { if (correct === false) retry(); else setView("question"); }} />
          </div>
        )}
        {view === "solution" && (
          <section aria-label="完整解析" className="practice-focus-solution">
            {content.solutionIntro && <p><MathText notationOnly text={content.solutionIntro} /></p>}
            <Formula value={lesson.solution} />
            {lesson.solutionExplanation && <p><MathText notationOnly text={lesson.solutionExplanation} /></p>}
            {lesson.solutionSteps && <ol>{lesson.solutionSteps.map((step, index) => <li key={index}><MathText notationOnly text={step} /></li>)}</ol>}
            {written?.commonMistake && <p><MathText notationOnly text={written.commonMistake} /></p>}
            {written?.graph && <ReferenceGraph graph={written.graph} />}
            <div className="practice-focus-actions">
              {written && correct === undefined ? (
                <>
                  <Button variant="primary" onClick={() => assess(true)}>核对后确认完成</Button>
                  <Button variant="ghost" onClick={() => assess(false)}>还需复习</Button>
                  <Button variant="ghost" onClick={() => setView("question")}>返回作答</Button>
                </>
              ) : (
                <>
                  <Button variant="primary" onClick={() => setView(correct === undefined ? "question" : "result")}>
                    {correct === undefined ? "回去作答" : "回到作答结果"}
                  </Button>
                  <Button variant="ghost" onClick={retry}>重新练习</Button>
                </>
              )}
            </div>
          </section>
        )}
        {view === "result" && (
          <div className="practice-focus-result">
            <p role="status">{written
              ? (correct ? "已记录自评完成。" : "已记录为需要复习，并加入错题。")
              : (correct ? "回答正确。" : "这次答案还不对，题目已加入错题。")}</p>
            {!correct && diagnostic && (
              <section aria-label="错因小检查">
                <Button variant="ghost" aria-expanded={diagnosticOpen} onClick={() => {
                  if (!diagnosticOpen) setAssisted(true);
                  setDiagnosticOpen(!diagnosticOpen);
                }}>{diagnosticOpen ? "收起错因检查" : "看看我可能卡在哪"}</Button>
                {diagnosticOpen && <>
                  <p><MathText notationOnly text={diagnostic.describe(parseAnswer(answer) ?? 0)} /></p>
                  <p><MathText notationOnly text={diagnostic.prompt} /></p>
                  <div className="practice-focus-actions">
                    {diagnostic.choices.map((choice, index) => (
                      <Button key={choice.label} aria-label={choice.label} aria-pressed={diagnosticAnswer === index}
                        onClick={() => setDiagnosticAnswer(index)}><MathText notationOnly text={choice.label} /></Button>
                    ))}
                  </div>
                  {diagnosticAnswer !== undefined && <p role="status"><MathText notationOnly text={diagnostic.choices[diagnosticAnswer].feedback} /></p>}
                </>}
              </section>
            )}
            <div className="practice-focus-actions">
              {correct && onNext && <Button variant="primary" onClick={onNext}>下一题 <ArrowRight size={18} aria-hidden="true" /></Button>}
              {guideFirst && <Button variant="primary" onClick={openGuide}>一步一步教我</Button>}
              {guideFirst && <ObstacleRemediation errorTag={problem.errorTag} />}
              <Button variant={retryPrimary ? "primary" : "ghost"}
                onClick={retry}>{correct ? "重新练习" : "我再试一次"}</Button>
              {!correct && !guideFirst && <Button variant="ghost" onClick={openGuide}>一步一步教我</Button>}
              {!correct && onNext && <Button variant="ghost" onClick={onNext}>下一题</Button>}
            </div>
            <div className="practice-focus-help">
              <Button variant="ghost" onClick={openSolution}>查看完整解法</Button>
              <Link to="/practice/mistakes">查看错题</Link>
            </div>
          </div>
        )}
      </Card>
    </div>
  );

  return <PracticeFormulaReference key={problem.id} problem={problem}>{renderQuestion}</PracticeFormulaReference>;
}
