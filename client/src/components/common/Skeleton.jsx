import { cn } from "../../lib/cn";

export default function Skeleton({ className, variant = "rect", w, h }) {
  const shape = variant === "circle" ? "rounded-full" : variant === "text" ? "h-3 rounded" : "rounded-lg";
  return <div className={cn("skeleton", shape, className)} style={{ width: w, height: h }} />;
}
