import { cn } from "../../lib/cn";
import { Loader2 } from "lucide-react";

const variants = {
  primary: "btn-primary",
  accent: "btn-accent",
  ghost: "btn-ghost",
  outline: "btn-outline",
  danger: "btn bg-danger text-white hover:bg-red-700",
};
const sizes = { sm: "btn-sm", md: "btn-md", lg: "btn-lg" };

export default function Button({
  as: Tag = "button",
  variant = "primary",
  size = "md",
  className,
  loading,
  disabled,
  leftIcon,
  rightIcon,
  children,
  ...rest
}) {
  return (
    <Tag
      className={cn(variants[variant] || variants.primary, sizes[size] || sizes.md, className)}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : leftIcon}
      {children}
      {rightIcon}
    </Tag>
  );
}
