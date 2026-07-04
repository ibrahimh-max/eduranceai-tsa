import { useEffect, useRef, useState } from "react";
import { Play, Pause, RotateCcw, Car, Bike, PersonStanding } from "lucide-react";
import cityRoad from "@/assets/city-road.png.asset.json";

type Vehicle = "car" | "bike" | "walker";

const vehicles: { id: Vehicle; label: string; emoji: string; icon: typeof Car; baseSpeed: number }[] = [
  { id: "car", label: "Car", emoji: "🚗", icon: Car, baseSpeed: 60 },
  { id: "bike", label: "Bicycle", emoji: "🚲", icon: Bike, baseSpeed: 20 },
  { id: "walker", label: "Walking Boy", emoji: "🚶", icon: PersonStanding, baseSpeed: 5 },
];

export function MotionSim() {
  const [placed, setPlaced] = useState<Vehicle[]>([]);
  const [dragging, setDragging] = useState<Vehicle | null>(null);
  const [hover, setHover] = useState(false);

  const [speed, setSpeed] = useState(40); // km/h
  const [distance, setDistance] = useState(100); // km
  const [time, setTime] = useState(2); // hours (derived display)
  const [running, setRunning] = useState(false);
  const [positions, setPositions] = useState<Record<Vehicle, number>>({
    car: 0,
    bike: 0,
    walker: 0,
  });
  const raf = useRef<number | undefined>(undefined);

  // computed speed shown live = distance / time
  const computedSpeed = time > 0 ? (distance / time).toFixed(1) : "∞";

  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setPositions((p) => {
        const next = { ...p };
        for (const v of placed) {
          const base = vehicles.find((x) => x.id === v)!.baseSpeed;
          const factor = (speed / 40) * (base / 30);
          next[v] = Math.min(100, p[v] + dt * factor * 12);
        }
        return next;
      });
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [running, placed, speed]);

  const reset = () => {
    setRunning(false);
    setPositions({ car: 0, bike: 0, walker: 0 });
  };

  const drop = () => {
    if (!dragging) return;
    setPlaced((p) => (p.includes(dragging) ? p : [...p, dragging]));
    setDragging(null);
    setHover(false);
  };

  const remove = (v: Vehicle) => {
    setPlaced((p) => p.filter((x) => x !== v));
    setPositions((p) => ({ ...p, [v]: 0 }));
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Palette */}
      <div className="glass flex flex-wrap items-center gap-2 rounded-3xl p-3">
        <span className="mr-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Drag or tap to place on road →
        </span>
        {vehicles.map((v) => {
          const used = placed.includes(v.id);
          return (
            <button
              key={v.id}
              draggable={!used}
              onDragStart={() => setDragging(v.id)}
              onDragEnd={() => setDragging(null)}
              onClick={() => {
                if (used) return;
                setPlaced((p) => (p.includes(v.id) ? p : [...p, v.id]));
              }}
              disabled={used}
              className={`flex cursor-grab items-center gap-2 rounded-2xl bg-white/85 px-3 py-2 text-sm font-semibold shadow-md transition-all active:cursor-grabbing ${
                used ? "opacity-40" : "hover:-translate-y-0.5"
              }`}
            >
              <span className="text-lg">{v.emoji}</span>
              {v.label}
            </button>
          );
        })}
      </div>

      {/* Track */}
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
          backgroundImage: `url(${cityRoad.url})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        {/* readability overlay */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-black/25" />

        {/* Floating clouds */}
        <span className="absolute left-4 top-6 text-3xl opacity-90 animate-[cloud-drift_18s_ease-in-out_infinite]">☁️</span>
        <span className="absolute right-10 top-12 text-2xl opacity-80 animate-[cloud-drift_22s_ease-in-out_infinite_reverse]">☁️</span>

        {placed.length === 0 && (
          <div className="absolute inset-x-0 top-6 grid place-items-center">
            <div className="glass rounded-2xl px-4 py-2 text-center text-xs font-semibold shadow-md">
              Drag a vehicle onto the road to begin
            </div>
          </div>
        )}

        {/* Lanes */}
        <div className="absolute inset-x-0 bottom-0 flex flex-col justify-end gap-2 p-4">
          {placed.map((v) => {
            const info = vehicles.find((x) => x.id === v)!;
            return (
              <div key={v} className="relative h-14">
                <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white/40" />
                <span
                  className="absolute top-1/2 -translate-y-1/2 text-3xl transition-all duration-100 drop-shadow-lg"
                  style={{ left: `calc(${positions[v]}% - 1rem)` }}
                >
                  {info.emoji}
                </span>
                <button
                  onClick={() => remove(v)}
                  className="absolute right-1 top-1 rounded-full bg-white/60 px-2 text-[10px] font-bold text-foreground/60 hover:bg-white"
                  aria-label={`Remove ${info.label}`}
                >
                  ✕
                </button>
              </div>
            );
          })}
        </div>

        <style>{`
          @keyframes cloud-drift {
            0%, 100% { transform: translateX(0); }
            50% { transform: translateX(24px); }
          }
        `}</style>
      </div>

      {/* Controls */}
      <div className="glass flex flex-col gap-4 rounded-3xl p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <SliderControl label="Speed" unit="km/h" value={speed} min={5} max={120} onChange={setSpeed} tint="var(--gradient-time)" />
          <SliderControl label="Distance" unit="km" value={distance} min={10} max={500} onChange={setDistance} tint="var(--gradient-plant)" />
          <SliderControl label="Time" unit="hrs" value={time} min={0.5} max={10} step={0.5} onChange={setTime} tint="var(--gradient-button)" />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/70 p-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Calculated speed (distance ÷ time)
            </div>
            <div className="mt-1 text-3xl font-bold text-foreground">
              {computedSpeed}
              <span className="ml-1 text-base font-semibold text-muted-foreground">km/h</span>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setRunning((r) => !r)}
              disabled={placed.length === 0}
              className="inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-bold text-white shadow-lg transition-transform hover:scale-[1.02] disabled:opacity-40"
              style={{ background: "var(--gradient-button)" }}
            >
              {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {running ? "Pause" : "Start"}
            </button>
            <button
              onClick={reset}
              className="inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-sm font-bold shadow"
            >
              <RotateCcw className="h-4 w-4" />
              Reset
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function SliderControl({
  label,
  unit,
  value,
  min,
  max,
  step = 1,
  onChange,
  tint,
}: {
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  tint: string;
}) {
  return (
    <div className="rounded-2xl bg-white/70 p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          {label}
        </span>
        <span className="rounded-full px-2 py-0.5 text-xs font-bold text-white" style={{ background: tint }}>
          {value} {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-3 w-full accent-primary"
      />
    </div>
  );
}
