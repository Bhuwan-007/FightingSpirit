"use client";

import dynamic from "next/dynamic";

// WebGL and keyboard input only exist in the browser.
const ArenaGame = dynamic(() => import("./ArenaGame"), {
  ssr: false,
  loading: () => <p className="grid h-dvh place-items-center bg-[#12141c] font-sans text-slate-300">Loading arena…</p>,
});

export default function ArenaLoader() {
  return <ArenaGame />;
}
