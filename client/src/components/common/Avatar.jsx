import { useState } from "react";
import { User } from "lucide-react";
import { cn } from "../../lib/cn";

export default function Avatar({ src, alt = "User profile", className = "w-12 h-12", iconClassName }) {
  const [prevSrc, setPrevSrc] = useState(src);
  const [error, setError] = useState(false);

  if (prevSrc !== src) {
    setPrevSrc(src);
    setError(false);
  }

  return (
    <div className={cn("relative shrink-0 rounded-full overflow-hidden flex items-center justify-center bg-emerald-100 text-emerald-600", className)}>
      {src && !error ? (
        <img
          src={src}
          alt={alt}
          onError={() => setError(true)}
          className="w-full h-full object-cover rounded-full"
        />
      ) : (
        <User className={cn("w-1/2 h-1/2 text-emerald-600 shrink-0", iconClassName)} />
      )}
    </div>
  );
}
