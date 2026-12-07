import { requireTripMember } from "@/server/guards";
import { handler } from "@/server/http";
import { buildTripCsv } from "@/server/services/export";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const GET = handler<{ id: string }>(async (req, { params }) => {
  const ctx = await requireTripMember(req, params.id);
  const { filename, csv } = await buildTripCsv(ctx);
  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "X-Content-Type-Options": "nosniff",
    },
  });
});
