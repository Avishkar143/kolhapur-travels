import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function GET() {
  const { data, error } = await supabaseAdmin
    .from("drivers")
    .select("*, vehicle_types(name, has_ac)")
    .order("priority_rank", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json(data);
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      name,
      phone,
      license_number,
      vehicle_number,
      vehicle_type_id,
      vehicle_has_ac,
      priority_rank,
    } = body;

    const { data, error } = await supabaseAdmin
      .from("drivers")
      .insert({
        name,
        phone,
        license_number,
        vehicle_number,
        vehicle_type_id,
        vehicle_has_ac: Boolean(vehicle_has_ac),
        priority_rank: Number(priority_rank) || 10,
        status: "AVAILABLE",
        is_verified: true,
      })
      .select("*, vehicle_types(name, has_ac)")
      .single();

    if (error) throw error;
    return NextResponse.json(data, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to add driver";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const { id, status, priority_rank, vehicle_has_ac, is_verified } = body;

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (status !== undefined) updates.status = status;
    if (priority_rank !== undefined) updates.priority_rank = Number(priority_rank);
    if (vehicle_has_ac !== undefined) updates.vehicle_has_ac = Boolean(vehicle_has_ac);
    if (is_verified !== undefined) updates.is_verified = Boolean(is_verified);

    const { data, error } = await supabaseAdmin
      .from("drivers")
      .update(updates)
      .eq("id", id)
      .select("*, vehicle_types(name, has_ac)")
      .single();

    if (error) throw error;
    return NextResponse.json(data);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to update driver";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
