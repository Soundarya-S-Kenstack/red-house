import { Link } from "react-router-dom";
import { cn } from "../../lib/cn";
import logo from "../../assets/logo.webp";

export default function Logo({ className, mono = false }) {
  return (
    <Link to="/" className={cn("inline-flex items-center", className)}>
      <img
        src={logo}
        alt="Red House"
        className={cn("h-8 w-auto object-contain", mono && "rounded-md bg-white px-2 py-1")}
      />
    </Link>
  );
}
