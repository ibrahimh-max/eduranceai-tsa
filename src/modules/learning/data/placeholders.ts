// Placeholder teachers and thumbnails for the Learning Engine.
// The Admin Dashboard will replace all of this later.

export interface PlaceholderTeacher {
  name: string;
  initial: string;
}

export const PLACEHOLDER_TEACHERS: PlaceholderTeacher[] = [
  { name: "Ms. Priya Nair", initial: "P" },
  { name: "Mr. Rohan Verma", initial: "R" },
  { name: "Ms. Ananya Rao", initial: "A" },
  { name: "Mr. Karthik Iyer", initial: "K" },
  { name: "Ms. Meera Joshi", initial: "M" },
  { name: "Mr. Aditya Shah", initial: "A" },
];

export const PLACEHOLDER_THUMBNAIL_GRADIENTS: string[] = [
  "bg-gradient-to-br from-indigo-400 via-purple-400 to-pink-400",
  "bg-gradient-to-br from-emerald-400 via-teal-400 to-cyan-400",
  "bg-gradient-to-br from-orange-400 via-rose-400 to-pink-500",
  "bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-500",
  "bg-gradient-to-br from-amber-300 via-orange-400 to-red-400",
  "bg-gradient-to-br from-lime-400 via-emerald-400 to-teal-500",
];

// Placeholder YouTube URLs — replaced later via Admin Dashboard.
export const PLACEHOLDER_VIDEO_URLS: string[] = [
  "https://www.youtube.com/embed/wo_e0EvEZn8", // Motion (Khan Academy sample)
  "https://www.youtube.com/embed/UPBMG5EYydo", // Photosynthesis
  "https://www.youtube.com/embed/oRQxLQEshBc", // Speed and velocity
  "https://www.youtube.com/embed/D1Ymc311XS8", // Plant transport
  "https://www.youtube.com/embed/ZihywtixUYo", // Simple machines
  "https://www.youtube.com/embed/2ZjMwhrJdV8", // Acceleration
];
