// AI Teacher — placeholder narration scripts.
//
// Each lesson is a sequence of NarrationSegment objects. Segments are grouped
// by activity index so the AI Teacher can auto-pause when the student needs
// to interact and auto-resume when the activity is marked complete.
//
// This module is intentionally decoupled from the TTS engine. Today the
// AITeacher hook uses the browser's Web Speech API with these scripts as-is.
// Tomorrow a backend OpenAI/gpt-4o-mini-tts route can stream the SAME text
// without any change to the UI — just swap the engine inside useAITeacher.

export interface NarrationSegment {
  /** Which lesson activity (index in Lesson.activities) this line belongs to. */
  activityIndex: number;
  /** Line of narration the teacher speaks. */
  text: string;
  /**
   * When true the teacher pauses AFTER this line and waits for the student to
   * complete the current activity before continuing.
   */
  awaitInteraction?: boolean;
}

export type NarrationTopic = "time" | "plants";

const time: NarrationSegment[] = [
  { activityIndex: 0, text: "Hello there! Welcome to today's lesson on the Measurement of Time and Motion." },
  { activityIndex: 0, text: "Motion is simply a change in position over time — a car moves, a ball rolls, you walk." },
  { activityIndex: 0, text: "Drag a vehicle onto the road and adjust its speed to see motion in action.", awaitInteraction: true },
  { activityIndex: 1, text: "Brilliant! Now let's connect instruments to what they measure." },
  { activityIndex: 1, text: "Drop each tool into the correct bucket — time, speed, or distance.", awaitInteraction: true },
  { activityIndex: 2, text: "Well done. Every measurement needs a unit — seconds for time, kilometres for distance, and km per hour for speed." },
  { activityIndex: 2, text: "Match each unit on the left with what it measures on the right.", awaitInteraction: true },
  { activityIndex: 3, text: "Excellent. Not everything moves at the same pace — a cheetah is fast, a snail is slow." },
  { activityIndex: 3, text: "Sort each mover into the fast or slow bucket.", awaitInteraction: true },
  { activityIndex: 4, text: "Perfect. Now arrange these from slowest to fastest.", awaitInteraction: true },
  { activityIndex: 5, text: "Finally, remember the golden formula — Speed equals Distance divided by Time." },
  { activityIndex: 5, text: "Flip each card to lock the formulas into memory.", awaitInteraction: true },
  { activityIndex: 5, text: "Fantastic work! You now understand how motion, time and speed all connect." },
];

const plants: NarrationSegment[] = [
  { activityIndex: 0, text: "Hello! Today we're stepping into the amazing world of Life Processes in Plants." },
  { activityIndex: 0, text: "Plants need three things to make their own food — sunlight, water, and carbon dioxide." },
  { activityIndex: 0, text: "Give the plant sunlight, water and CO₂ and watch it grow.", awaitInteraction: true },
  { activityIndex: 1, text: "Wonderful! Every part of a plant has a special job." },
  { activityIndex: 1, text: "Tap each glowing hotspot to discover what each part does.", awaitInteraction: true },
  { activityIndex: 2, text: "Now let's sort what goes INTO photosynthesis and what comes OUT of it.", awaitInteraction: true },
  { activityIndex: 3, text: "Match each plant part with the job it performs.", awaitInteraction: true },
  { activityIndex: 4, text: "Now arrange the steps of photosynthesis in the correct order.", awaitInteraction: true },
  { activityIndex: 5, text: "Finally, flip each card to master the key vocabulary.", awaitInteraction: true },
  { activityIndex: 5, text: "Superb! You now understand how plants feed themselves — and give us the oxygen we breathe." },
];

const scripts: Record<NarrationTopic, NarrationSegment[]> = { time, plants };

export function getNarration(topic: NarrationTopic): NarrationSegment[] {
  return scripts[topic];
}
