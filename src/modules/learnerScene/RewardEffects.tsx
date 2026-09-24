// The success burst: stars fly out from the learning object on a measured
// correct answer (and a bigger one on lesson completion). Pure SVG + Framer
// Motion — this component is visual only. The matching sound (a short SFX
// on the same correct/complete transitions) is triggered separately, from
// routes/reading.tsx's phase effect via modules/audio/sfx.ts, so this purely
// decorative burst never depends on audio loading or playing. With reduced
// motion it becomes a single soft glow pulse instead of flying particles.

import { motion, useReducedMotion } from "framer-motion";

const STAR_PATH = "M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z";
const COLORS = ["#ffc93c", "#ffb020", "#2dd4a8", "#ff8a5b", "#ffd86b"];

export function RewardEffects({
  burstKey,
  big = false,
}: {
  burstKey: string | null;
  big?: boolean;
}) {
  const reduceMotion = useReducedMotion();
  if (!burstKey) return null;

  if (reduceMotion) {
    return (
      <motion.div
        key={burstKey}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[8cqmin]"
        style={{ boxShadow: "0 0 80px 20px rgb(255 206 84 / 0.55)" }}
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 1, 0] }}
        transition={{ duration: 1.1 }}
      />
    );
  }

  const count = big ? 18 : 12;
  return (
    <div key={burstKey} aria-hidden="true" className="pointer-events-none absolute inset-0">
      {Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2 + (i % 2 ? 0.2 : -0.1);
        const distance = (big ? 46 : 36) + (i % 3) * 6;
        const size = (i % 3 === 0 ? 7 : 5) * (big ? 1.2 : 1);
        return (
          <motion.svg
            key={i}
            viewBox="0 0 24 24"
            className="absolute left-1/2 top-1/2"
            style={{
              width: `${size}cqmin`,
              height: `${size}cqmin`,
              marginLeft: `-${size / 2}cqmin`,
              marginTop: `-${size / 2}cqmin`,
            }}
            initial={{ x: 0, y: 0, scale: 0.2, opacity: 0, rotate: 0 }}
            animate={{
              x: `${Math.cos(angle) * distance}cqw`,
              y: `${Math.sin(angle) * distance * 0.8}cqh`,
              scale: [0.2, 1.15, 0.9],
              opacity: [0, 1, 0],
              rotate: i % 2 ? 90 : -90,
            }}
            transition={{ duration: big ? 1.5 : 1.15, ease: "easeOut", delay: (i % 4) * 0.03 }}
          >
            <path d={STAR_PATH} fill={COLORS[i % COLORS.length]} />
          </motion.svg>
        );
      })}
    </div>
  );
}
