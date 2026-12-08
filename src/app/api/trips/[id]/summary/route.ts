import type { SummaryResponse } from "@/lib/contracts";
import { requireTripMember } from "@/server/guards";
import { handler } from "@/server/http";
import { tripSummary } from "@/server/services/summary";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const GET = handler<{ id: string }>(async (req, { params }): Promise<SummaryResponse> => {
  const ctx = await requireTripMember(req, params.id);
  return tripSummary(ctx);
});
