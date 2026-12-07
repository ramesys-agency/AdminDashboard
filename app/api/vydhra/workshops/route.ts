import { NextResponse } from "next/server";
import { withAuth } from "@/lib/api/handler";
import { listWorkshops } from "@/lib/workshop";

export const GET = withAuth(async () => {
  return NextResponse.json({ data: await listWorkshops() });
});
