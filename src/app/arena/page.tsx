import type { Metadata } from "next";
import ArenaLoader from "@/components/arena/ArenaLoader";

export const metadata: Metadata = {
  title: "Technique Arena (prototype)",
  description: "Fight a scripted bot with rule-changing techniques.",
};

export default function ArenaPage() {
  return <ArenaLoader />;
}
