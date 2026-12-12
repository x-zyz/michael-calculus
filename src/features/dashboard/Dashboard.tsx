import { useDaily } from "./daily";
import { Link } from "react-router-dom";
import {
  chapters,
  lessons,
  computeMastery,
} from "../../data/learning";
import { firstLessonId, textbookSections } from "../../data/textbookSections";
import { useLearning } from "../../db/learning";
import { useFormulas } from "../../db/formulas";
import { counters } from "../formulas/engine";
import {
  ActionLink,
  Card,
  PageHeader,
  StatTile,
  ProgressBar,
  SectionHeader,
} from "../../components/ui";
import ChapterPainting from "../../components/ChapterPainting";
export default function Dashboard() {
  const { state } = useLearning();
  const { store } = useFormulas();
  const { problem, done } = useDaily(state);
  const lesson = lessons.find((l) => l.id === state.lastLesson) || lessons[0];
  const chapter = chapters.find((c) => c.id === lesson.chapter)!;
  const hasProgress =
    state.completed.length > 0 ||
    state.attempts.length > 0 ||
    state.lastLesson !== firstLessonId;
  const mastery = computeMastery(state.attempts, state.questionResults);
  const counts = counters(store);
  const pending = mastery.chapters.reduce((sum, item) => sum + item.pending, 0);
  return (
    <div className="home-scene" data-chapter={lesson.chapter}>
      <ChapterPainting key={lesson.chapter} chapter={lesson.chapter} background />
      <div className="page dashboard">
        <PageHeader title="学习首页" />
        <Card variant="emphasis" className="home-focus">
          <ChapterPainting chapter={lesson.chapter} cover />
          <div className="cover-copy">
            <p className="cover-kicker">
              {hasProgress ? `继续学习 · ${chapter.title}` : "从 §1.1 函数开始"}
            </p>
            <h2>{lesson.title}</h2>
            <div className="cover-meta">
              <p>
                当前环节 · {state.completed.includes(lesson.id) ? "练习" : "直觉"}
              </p>
              <p>
                已学 {state.completed.length} / {lessons.length} 节
              </p>
            </div>
            <ProgressBar
              label="课程阅读进度"
              value={(state.completed.length / lessons.length) * 100}
            />
            <div className="learning-actions">
              <ActionLink variant="primary" to={`/curriculum/${lesson.id}`}>
                {hasProgress ? "继续学习" : "开始学习"} →
              </ActionLink>
              <Link to="/curriculum">查看全部课程</Link>
              <ActionLink to={`/practice?problem=${problem.id}`}>
                每日一题 · {done ? "已练习 · " : ""}{problem.title} →
              </ActionLink>
            </div>
          </div>
        </Card>
        <div className="stat-row">
          <StatTile value={pending} label="待复习错题" to="/practice/mistakes" />
          <StatTile
            value={counts.due}
            label="今日到期公式"
            to="/review/formulas"
          />
          <StatTile
            value={mastery.chapters.reduce((n, c) => n + c.mastered, 0)}
            label="已掌握题数"
            to="/practice/mistakes"
          />
        </div>
        <Card>
          <SectionHeader
            title="课程地图"
            action={<Link to="/curriculum">课程目录 →</Link>}
          />
          {chapters.map((c) => {
            const list = lessons.filter((l) => l.chapter === c.id),
              done = list.filter((l) => state.completed.includes(l.id)).length;
            return (
              <Link
                className="chapter-progress"
                data-chapter={c.id}
                key={c.id}
                to={`/curriculum/${textbookSections[c.id][0].lessons[0]}`}
              >
                <ChapterPainting chapter={c.id} />
                <strong>{c.title}</strong>
                <small>
                  {done}/{list.length}
                </small>
                <ProgressBar
                  value={(done / list.length) * 100}
                  label={`${c.title}阅读进度`}
                />
              </Link>
            );
          })}
        </Card>
        <Link className="about-link" to="/assistant">
          AI 教师 · 尚未开放 →
        </Link>
      </div>
    </div>
  );
}
