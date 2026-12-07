import { NextResponse } from "next/server";
import { withAuth } from "@/lib/api/handler";
import { getWorkshop, updateWorkshop, validateWorkshopUpdate } from "@/lib/workshop";

export const GET = withAuth(async (_req, { params }) => {
  const { id } = (await params) as { id: string };
  const workshop = await getWorkshop(id);
  if (!workshop) return NextResponse.json({ error: "Workshop not found" }, { status: 404 });
  return NextResponse.json(workshop);
});

export const PATCH = withAuth(async (req, { params }, user) => {
  const { id } = (await params) as { id: string };
  const parsed = validateWorkshopUpdate(await req.json());
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    await updateWorkshop(id, parsed.data, user.id);
  } catch (err) {
    if (err instanceof Error && err.message === "Workshop not found") {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }
    throw err;
  }
  return NextResponse.json(await getWorkshop(id));
});
