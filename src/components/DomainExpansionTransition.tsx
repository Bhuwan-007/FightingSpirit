"use client";

import { AnimatePresence, motion } from "framer-motion";
import { usePathname } from "next/navigation";
import { ReactNode } from "react";

export default function DomainExpansionTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <AnimatePresence mode="wait">
      <motion.div key={pathname} className="relative w-full h-full flex flex-col flex-1 z-10">
        {/* The Black Void - Domain Expansion */}
        <motion.div
          initial={{ scale: 0, opacity: 1 }}
          animate={{ scale: 0, opacity: 0 }}
          exit={{ scale: 150, opacity: 1 }}
          transition={{ duration: 0.8, ease: "easeInOut" }}
          className="fixed top-1/2 left-1/2 w-10 h-10 bg-black rounded-full pointer-events-none z-[100] transform -translate-x-1/2 -translate-y-1/2"
        />
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="w-full h-full flex flex-col flex-1"
        >
          {children}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
