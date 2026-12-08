import "server-only";
import type { ActivityDTO } from "@/lib/contracts";
import { collections } from "@/server/db";
import { toActivityDTO } from "@/server/dto";
import type { MemberContext } from "@/server/guards";

export async function listActivity(ctx: MemberContext, limit: number): Promise<ActivityDTO[]> {
  const { activity } = await collections();
  const docs = await activity
    .find({ tripId: ctx.trip._id })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit)
    .toArray();
  return docs.map(toActivityDTO);
}
