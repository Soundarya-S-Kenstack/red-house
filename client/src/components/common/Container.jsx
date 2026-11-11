import { cn } from "../../lib/cn";

export default function Container({ className, children, as: Tag = "div" }) {
  return <Tag className={cn("container-app", className)}>{children}</Tag>;
}
