"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

type Slash = {
  id: number;
  x: number;
  y: number;
  angle: number;
  length: number;
  thickness: number;
};

type Shard = {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  vx: number;
  vy: number;
  vRot: number;
};

export default function CombatOverlay() {
  const [slashes, setSlashes] = useState<Slash[]>([]);
  const [shards, setShards] = useState<Shard[]>([]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      // Ignore clicks on interactive elements (they will stop propagation anyway)
      const target = e.target as HTMLElement;
      if (target.closest("button, input, form, a")) return;

      const isCleave = Math.random() > 0.5;

      if (isCleave) {
        // Create Cleave (Slash)
        setSlashes((prev) => [
          ...prev,
          {
            id: Date.now(),
            x: e.clientX,
            y: e.clientY,
            angle: Math.random() * 360,
            length: 200 + Math.random() * 200,
            thickness: 6 + Math.random() * 4,
          },
        ]);
      } else {
        // Create Dismantle Shard
        setShards((prev) => [
          ...prev,
          {
            id: Date.now(),
            x: e.clientX,
            y: e.clientY,
            width: 50 + Math.random() * 100,
            height: 50 + Math.random() * 100,
            vx: (Math.random() - 0.5) * 4,
            vy: (Math.random() - 0.5) * 4,
            vRot: (Math.random() - 0.5) * 10,
          },
        ]);
      }
    };

    // Use capturing phase to ensure we catch it before React synthetic events might stop it
    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, []);

  return (
    <div className="fixed inset-0 pointer-events-none z-[60] overflow-hidden">
      <AnimatePresence>
        {slashes.map((s) => (
          <motion.div
            key={`slash-${s.id}`}
            initial={{ scaleX: 0, opacity: 1 }}
            animate={{ scaleX: 1, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            style={{
              position: "absolute",
              left: s.x,
              top: s.y,
              width: s.length,
              height: s.thickness,
              backgroundColor: "black",
              boxShadow: "0 0 15px 5px white",
              border: "1px solid white",
              borderRadius: "50%",
              transformOrigin: "center",
              transform: `translate(-50%, -50%) rotate(${s.angle}deg)`,
              // Slashes perfectly bisect the cursor
            }}
            onAnimationComplete={() => {
              setSlashes((prev) => prev.filter((p) => p.id !== s.id));
            }}
          />
        ))}
      </AnimatePresence>

      {shards.map((sh) => (
        <motion.div
          key={`shard-${sh.id}`}
          initial={{ opacity: 1, scale: 0.8 }}
          animate={{
            x: sh.vx * 1000, 
            y: sh.vy * 1000,
            rotate: sh.vRot * 360,
          }}
          transition={{ duration: 20, ease: "linear" }}
          style={{
            position: "absolute",
            left: sh.x - sh.width / 2,
            top: sh.y - sh.height / 2,
            width: sh.width,
            height: sh.height,
            background: "rgba(0, 0, 0, 0.5)",
            backdropFilter: "blur(15px)",
            WebkitBackdropFilter: "blur(15px)",
            border: "1px solid rgba(255, 255, 255, 0.2)",
            boxShadow: "inset 0 0 30px black",
            transformOrigin: "center",
            clipPath: "polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)", // Hexagon shard
          }}
        />
      ))}
    </div>
  );
}
