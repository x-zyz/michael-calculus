import { ArrowUpRight, BookOpen, CalendarDays, CheckCircle2 } from "lucide-react";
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
  const { problem, done, day } = useDaily(state);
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
      <div className="page dashboard">
        <PageHeader
          title="学习首页"
          action={
            <span className="studio-date">
              <CalendarDays size={17} />
              {new Date(day + "T12:00:00").toLocaleDateString("zh-CN", {
                month: "long", day: "numeric", weekday: "long",
              })}
            </span>
          }
        />
        <Card variant="emphasis" className="home-focus">
          <ChapterPainting chapter={lesson.chapter} cover />
          <div className="cover-copy">
            <p className="cover-kicker"><BookOpen size={16} />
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
            </div>
          </div>
        </Card>
        <Link className="daily-print" to={`/practice?problem=${problem.id}`}>
          <span className="daily-label">
            {done ? <CheckCircle2 size={18} /> : <CalendarDays size={18} />}
            每日一题{done && " · 已练习"}
          </span>
          <strong>{problem.title}</strong>
          <small>第 {problem.ch} 章 · {problem.kind}</small>
          <span className="daily-go">{done ? "再练一次" : "去练习"} <ArrowUpRight size={18} /></span>
          <svg className="daily-sketch" viewBox="0 0 240 100" aria-hidden="true">
            <path d="M0 80H240M142 0V100" />
            <path d="M0 86Q62 -46 128 56T240 16" />
            <path d="M85 100L220 8" />
            <circle cx="125" cy="52" r="4" />
          </svg>
        </Link>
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
        <section className="chapter-gallery">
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
                <span className="plate-number" aria-hidden="true">{String(c.id).padStart(2, "0")}</span>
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
        </section>
        <Link className="about-link" to="/assistant">
          AI 教师 · 尚未开放 →
        </Link>
      </div>
    </div>
  );
}
