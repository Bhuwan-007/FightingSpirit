// Builds the open city piece by piece away from the picture, so that walking into a new street never makes it stutter.
import { make, type Built, type Order } from "./cityShapes";

const post = self as unknown as { postMessage(m: Built, move: Transferable[]): void };
self.onmessage = ({ data: o }: MessageEvent<Order>) => {
  const b = make(o);
  post.postMessage(b, b.kind === "light" ? [b.steady.buffer, b.sick.buffer] : b.parts.flatMap((p) => Object.values(p.parts).map((a) => a.array.buffer)));
};
