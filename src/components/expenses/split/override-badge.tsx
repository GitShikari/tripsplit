import { ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export function OverrideBadge() {
  return (
    <Badge variant="warning" size="sm">
      <ShieldAlert aria-hidden />
      Included by admin — outside their trip dates
    </Badge>
  );
}
