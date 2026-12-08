import { updateMemberSchema, type TripDetailResponse } from "@/lib/contracts";
import { requireTripMember } from "@/server/guards";
import { handler, parseBody, parseObjectId } from "@/server/http";
import { updateMember } from "@/server/services/members";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const PATCH = handler<{ id: string; userId: string }>(async (req, { params }): Promise<TripDetailResponse> => {
  const ctx = await requireTripMember(req, params.id);
  const target = parseObjectId(params.userId, "Member not found");
  const input = await parseBody(req, updateMemberSchema);
  return updateMember(ctx, target, input);
});
