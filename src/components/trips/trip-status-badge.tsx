import { CircleCheck, Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";

/** "Active" / "Closed" pill used on trip cards and the trip header. */
export function TripStatusBadge({ status, size = "md" }: { status: "active" | "closed"; size?: "sm" | "md" }) {
  return status === "active" ? (
    <Badge variant="success" size={size}>
      <CircleCheck aria-hidden />
      Active
    </Badge>
  ) : (
    <Badge variant="neutral" size={size}>
      <Lock aria-hidden />
      Closed
    </Badge>
  );
}
