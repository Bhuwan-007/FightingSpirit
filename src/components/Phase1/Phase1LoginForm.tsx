"use client";

import { motion } from "framer-motion";

export default function Phase1LoginForm() {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center z-40 pointer-events-none">
      <motion.div 
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.5, duration: 1, ease: "easeOut" }}
        className="pointer-events-auto bg-black/40 backdrop-blur-md border border-white/10 p-10 rounded-2xl shadow-2xl flex flex-col gap-8 w-full max-w-md relative overflow-hidden"
        onClick={(e) => e.stopPropagation()} 
      >
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-red-600 to-transparent opacity-50" />
        
        <div className="text-center">
          <h2 className="text-2xl font-bold tracking-widest text-white uppercase drop-shadow-[0_0_10px_rgba(255,255,255,0.3)]">
            Authenticate
          </h2>
          <p className="text-red-500 text-sm tracking-[0.3em] uppercase mt-2 font-medium">Cursed Energy</p>
        </div>

        <form className="flex flex-col gap-6" onSubmit={(e) => e.preventDefault()}>
          <div className="flex flex-col gap-2">
            <label className="text-[10px] text-zinc-500 uppercase tracking-widest font-bold">Sorcerer ID</label>
            <input 
              type="text" 
              className="bg-black/60 border border-zinc-800 rounded-lg px-4 py-3 text-white text-sm focus:outline-none focus:border-red-600 focus:shadow-[0_0_10px_rgba(220,20,60,0.3)] transition-all"
              placeholder="e.g. YUJI-001"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
          <div className="flex flex-col gap-2">
            <label className="text-[10px] text-zinc-500 uppercase tracking-widest font-bold">Cursed Seal</label>
            <input 
              type="password" 
              className="bg-black/60 border border-zinc-800 rounded-lg px-4 py-3 text-white text-sm focus:outline-none focus:border-red-600 focus:shadow-[0_0_10px_rgba(220,20,60,0.3)] transition-all"
              placeholder="••••••••"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
          <button 
            className="mt-4 bg-gradient-to-r from-red-900 to-red-800 hover:from-red-800 hover:to-red-600 text-white font-bold tracking-widest text-sm uppercase py-4 rounded-lg transition-all shadow-[0_0_20px_rgba(220,20,60,0.4)] hover:shadow-[0_0_30px_rgba(220,20,60,0.8)]"
            onClick={(e) => e.stopPropagation()}
          >
            Manifest Domain
          </button>
        </form>
      </motion.div>

      {/* Fixed Grid Navigation */}
      <div className="fixed bottom-0 left-0 w-full grid grid-cols-3 p-8 text-[10px] uppercase tracking-widest text-zinc-600 pointer-events-auto font-bold">
        <div className="text-left hover:text-white transition-colors cursor-pointer" onClick={(e) => e.stopPropagation()}>
          About Project
        </div>
        <div className="text-center hover:text-white transition-colors cursor-pointer" onClick={(e) => e.stopPropagation()}>
          Register Sorcerer
        </div>
        <div className="text-right hover:text-white transition-colors cursor-pointer" onClick={(e) => e.stopPropagation()}>
          Developer Profile
        </div>
      </div>
    </div>
  );
}
