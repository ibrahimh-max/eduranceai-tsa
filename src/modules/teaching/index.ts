// Teaching module — public API.
export * from "./interactions";
export { lessons, getLesson } from "./data/lessons";
export type { Activity, Lesson } from "./data/lessons";
export { SimulationStage } from "./components/SimulationStage";
export { TeacherVideoPlaceholder } from "./components/TeacherVideoPlaceholder";
export { AITeacher } from "./components/AITeacher";
export { LessonSummary } from "./components/LessonSummary";
export type { LessonSummaryProps } from "./components/LessonSummary";
export { getNarration } from "./ai/narration";
export type { NarrationSegment, NarrationTopic } from "./ai/narration";
export * from "./progress";


