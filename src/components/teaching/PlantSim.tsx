import { useState } from "react";
import { Sun, Droplet, Wind, RotateCcw } from "lucide-react";
import forest from "@/assets/forest.png.asset.json";

type Input = "sun" | "water" | "co2";

const inputs: { id: Input; label: string; emoji: string; icon: typeof Sun; color: string }[] = [
  { id: "sun", label: "Sunlight", emoji: "☀️", icon: Sun, color: "var(--coin)" },
  { id: "water", label: "Water", emoji: "💧", icon: Droplet, color: "var(--brand-2)" },
  { id: "co2", label: "Carbon Dioxide", emoji: "🌬️", icon: Wind, color: "var(--xp)" },
];

export function PlantSim() {
  const [applied, setApplied] = useState<Record<Input, boolean>>({
    sun: false,
    water: false,
    co2: false,
  });
  const [dragging, setDragging] = useState<Input | null>(null);
  const [hover, setHover] = useState(false);

  const count = Object.values(applied).filter(Boolean).length;
  const growth = count / 3; // 0..1
  const food = Math.round(growth * 100);

  const drop = () => {
    if (!dragging) return;
    setApplied((a) => ({ ...a, [dragging]: true }));
    setDragging(null);
    setHover(false);
  };

  const reset = () => setApplied({ sun: false, water: false, co2: false });

  return (
    <div className="flex flex-col gap-4">
      {/* Palette */}
      <div className="glass flex flex-wrap items-center gap-2 rounded-3xl p-3">
        <span className="mr-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Drag or tap to feed the plant →
        </span>
        {inputs.map((i) => {
          const used = applied[i.id];
          return (
            <button
              key={i.id}
              draggable={!used}
              onDragStart={() => setDragging(i.id)}
              onDragEnd={() => setDragging(null)}
              onClick={() => {
                if (used) return;
                setApplied((a) => ({ ...a, [i.id]: true }));
              }}
              disabled={used}
              className={`flex cursor-grab items-center gap-2 rounded-2xl bg-white/85 px-3 py-2 text-sm font-semibold shadow-md transition-all active:cursor-grabbing ${
                used ? "opacity-40" : "hover:-translate-y-0.5"
              }`}
            >
              <span className="text-lg">{i.emoji}</span>
              {i.label}
            </button>
          );
        })}
      </div>

      {/* Scene */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setHover(true);
        }}
        onDragLeave={() => setHover(false)}
        onDrop={drop}
        className={`relative h-80 overflow-hidden rounded-3xl transition-all ${
          hover ? "ring-4 ring-primary/60" : ""
        }`}
        style={{
          backgroundImage: `url(${forest.url})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-black/20" />

        {/* Floating leaves */}
        <span className="absolute left-6 bottom-24 text-xl opacity-80 animate-[leaf-fall_9s_linear_infinite]">🍃</span>
        <span className="absolute right-10 bottom-16 text-lg opacity-70 animate-[leaf-fall_11s_linear_infinite_reverse]">🍂</span>

        <style>{`
          @keyframes leaf-fall {
            0% { transform: translateY(-10px) rotate(0deg); opacity: 0.85; }
            50% { transform: translateY(10px) rotate(180deg); opacity: 1; }
            100% { transform: translateY(-10px) rotate(360deg); opacity: 0.85; }
          }
        `}</style>

        {/* Sun */}
        {applied.sun && (
          <div className="absolute left-6 top-6 animate-fade-in">
            <div className="relative">
              <span className="absolute inset-0 -m-4 animate-pulse rounded-full bg-yellow-300/50 blur-xl" />
              <span className="relative text-5xl">☀️</span>
            </div>
          </div>
        )}

        {/* Water drops */}
        {applied.water && (
          <div className="absolute inset-x-0 top-8 flex justify-center gap-6 animate-fade-in">
            <span className="text-2xl animate-bounce" style={{ animationDelay: "0ms" }}>💧</span>
            <span className="text-2xl animate-bounce" style={{ animationDelay: "150ms" }}>💧</span>
            <span className="text-2xl animate-bounce" style={{ animationDelay: "300ms" }}>💧</span>
          </div>
        )}

        {/* CO2 */}
        {applied.co2 && (
          <div className="absolute right-8 top-14 animate-fade-in text-3xl">
            <span className="opacity-80">🌬️</span>
          </div>
        )}

        {/* Plant — grows with count */}
        <div className="absolute inset-x-0 bottom-6 flex flex-col items-center gap-1">
          <div
            className={`transition-all duration-700 ease-out ${
              applied.sun ? "drop-shadow-[0_0_15px_rgba(255,255,150,0.9)]" : ""
            }`}
            style={{
              fontSize: `${3 + growth * 5}rem`,
              lineHeight: 1,
              transform: `translateY(${(1 - growth) * 8}px)`,
            }}
          >
            {count === 0 ? "🌰" : count === 1 ? "🌱" : count === 2 ? "🌿" : "🌳"}
          </div>
          <div className="h-4 w-40 rounded-full bg-black/20" style={{ transform: `scaleX(${0.5 + growth * 0.7})` }} />
        </div>

        {count === 0 && (
          <div className="absolute inset-0 grid place-items-center">
            <div className="glass rounded-2xl px-4 py-3 text-center text-sm font-semibold">
              Give the plant sunlight, water and CO₂
            </div>
          </div>
        )}
      </div>

      {/* Metrics */}
      <div className="glass grid grid-cols-1 gap-3 rounded-3xl p-5 sm:grid-cols-3">
        <MetricBar label="Sunlight" value={applied.sun ? 100 : 0} tint="var(--coin)" />
        <MetricBar label="Water" value={applied.water ? 100 : 0} tint="var(--brand-2)" />
        <MetricBar label="CO₂" value={applied.co2 ? 100 : 0} tint="var(--xp)" />

        <div className="sm:col-span-3 rounded-2xl bg-white/70 p-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Food produced
              </div>
              <div className="mt-1 text-3xl font-bold">{food}%</div>
            </div>
            <button
              onClick={reset}
              className="inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-sm font-bold shadow"
            >
              <RotateCcw className="h-4 w-4" /> Reset
            </button>
          </div>
          <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-white/60">
            <div
              className="h-full rounded-full transition-all duration-700"
              style={{ width: `${food}%`, background: "var(--gradient-plant)" }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function MetricBar({ label, value, tint }: { label: string; value: number; tint: string }) {
  return (
    <div className="rounded-2xl bg-white/70 p-3">
      <div className="flex items-center justify-between text-xs font-bold">
        <span className="uppercase tracking-wider text-muted-foreground">{label}</span>
        <span>{value}%</span>
      </div>
      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/60">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${value}%`, background: tint }}
        />
      </div>
    </div>
  );
}
