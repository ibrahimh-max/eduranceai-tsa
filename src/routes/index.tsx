import { createFileRoute } from "@tanstack/react-router";
import { AppLayout } from "@/components/AppLayout";
import { LessonCard } from "@/components/LessonCard";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Edurance — Learn, Play, Grow" },
      {
        name: "description",
        content:
          "A colorful, AI-powered learning adventure for Grade 7 students. Explore science topics with interactive lessons.",
      },
      { property: "og:title", content: "Edurance — Learn, Play, Grow" },
      {
        property: "og:description",
        content: "AI-powered EdTech for curious Grade 7 minds.",
      },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <AppLayout>
      <div className="flex flex-col gap-6">
        <section className="glass rounded-3xl p-6 sm:p-8">
          <p className="text-sm font-semibold uppercase tracking-wider text-primary">
            Hi Aarav 👋
          </p>
          <h1 className="mt-2 text-3xl font-bold text-foreground sm:text-4xl">
            Ready for today&apos;s adventure?
          </h1>
          <p className="mt-2 max-w-xl text-muted-foreground">
            Pick a lesson to keep your 7-day streak alive. Earn XP, unlock coins,
            and level up your science powers!
          </p>
        </section>

        <section>
          <div className="mb-4 flex items-end justify-between">
            <h2 className="text-2xl font-bold text-foreground">Your lessons</h2>
            <span className="text-sm font-semibold text-muted-foreground">
              2 topics
            </span>
          </div>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <LessonCard
              title="Measurement of Time and Motion"
              description="Discover how we measure seconds, speed, and motion in the world around us."
              progress={35}
              gradient="time"
              badge="Physics"
            />
            <LessonCard
              title="Life Processes in Plants"
              description="Explore photosynthesis, respiration, and how plants grow and thrive."
              progress={10}
              gradient="plant"
              badge="Biology"
            />
          </div>
        </section>
      </div>
    </AppLayout>
  );
}
