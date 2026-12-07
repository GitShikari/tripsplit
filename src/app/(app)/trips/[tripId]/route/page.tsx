"use client";

import { useParams } from "next/navigation";
import { RoutePlanner } from "@/components/route/route-planner";

export default function RoutePage() {
  const params = useParams<{ tripId: string }>();
  return <RoutePlanner tripId={decodeURIComponent(params.tripId)} />;
}
