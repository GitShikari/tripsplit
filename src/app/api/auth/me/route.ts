import { updateProfileSchema, type AuthResponse } from "@/lib/contracts";
import { requireUser } from "@/server/auth";
import { toUserDTO } from "@/server/dto";
import { handler, parseBody } from "@/server/http";
import { updateProfile } from "@/server/services/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const GET = handler(async (req): Promise<AuthResponse> => {
  const user = await requireUser(req);
  return { user: toUserDTO(user) };
});

export const PATCH = handler(async (req): Promise<AuthResponse> => {
  const user = await requireUser(req);
  const input = await parseBody(req, updateProfileSchema);
  return { user: toUserDTO(await updateProfile(user, input)) };
});
