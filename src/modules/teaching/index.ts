// Teaching module — public API.
export * from "./interactions";
export { lessons, getLesson } from "./data/lessons";
export type { Activity, Lesson } from "./data/lessons";
export { getCanvas } from "./data/canvas";
export type { CanvasBlock, CanvasTopic } from "./data/canvas";
export { SimulationStage } from "./components/SimulationStage";
export { TeacherVideoPlaceholder } from "./components/TeacherVideoPlaceholder";
export { AITeacher } from "./components/AITeacher";
export { LearningCanvas } from "./components/LearningCanvas";
export { AIAssistant } from "./components/AIAssistant";
export { LessonRoadmap } from "./components/LessonRoadmap";
export { LessonSummary } from "./components/LessonSummary";
export type { LessonSummaryProps } from "./components/LessonSummary";
export { getNarration } from "./ai/narration";
export type { NarrationSegment, NarrationTopic } from "./ai/narration";
export { useAITeacher, TEACHER_SPEEDS, TEACHER_VOICES } from "./ai/useAITeacher";
export type { TeacherSpeed, TeacherVoice, TeacherStatus } from "./ai/useAITeacher";
export * from "./progress";
