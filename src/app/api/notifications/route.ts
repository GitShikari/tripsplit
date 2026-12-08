import type { NotificationsResponse } from "@/lib/contracts";
import { requireUser } from "@/server/auth";
import { handler } from "@/server/http";
import { listNotifications } from "@/server/services/notifications";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const GET = handler(async (req): Promise<NotificationsResponse> => {
  const user = await requireUser(req);
  return listNotifications(user);
});
