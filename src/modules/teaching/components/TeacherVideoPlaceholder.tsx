// Teacher Video Placeholder — a clear "Canva asset will replace this" slot.

import { PlayCircle, Video } from "lucide-react";

interface TeacherVideoPlaceholderProps {
  gradientClass: string;
  label: string;
  teacherName?: string;
}

export function TeacherVideoPlaceholder({
  gradientClass,
  label,
  teacherName = "Ms. Priya Nair",
}: TeacherVideoPlaceholderProps) {
  return (
    <div
      className={`relative overflow-hidden rounded-3xl shadow-lg ${gradientClass}`}
      aria-label="Teacher video placeholder"
    >
      <div className="aspect-video w-full">
        <div className="absolute inset-0 grid place-items-center">
          <div className="flex flex-col items-center gap-2 text-center">
            <span className="grid h-16 w-16 place-items-center rounded-full bg-white/90 text-primary shadow-xl">
              <PlayCircle className="h-9 w-9" />
            </span>
            <span className="glass rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider">
              {label}
            </span>
          </div>
        </div>
        <div className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1 text-[11px] font-bold text-foreground/85 shadow">
          <Video className="h-3.5 w-3.5" />
          {teacherName}
        </div>
      </div>
    </div>
  );
}
