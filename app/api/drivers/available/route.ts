import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function GET() {
  const { data, error } = await supabaseAdmin
    .from("drivers")
    .select(`
      id,
      name,
      phone,
      photo_url,
      vehicle_number,
      vehicle_has_ac,
      vehicle_type_id,
      status,
      vehicle_types (
        id, name, seats, has_ac,
        ac_per_km_rate, non_ac_per_km_rate,
        ac_per_day_rate, non_ac_per_day_rate,
        fuel_included, driver_bata, min_km_per_day
      ),
      driver_vehicles (
        id,
        vehicle_type_id,
        vehicle_number,
        vehicle_has_ac,
        vehicle_types (
          id, name, seats, has_ac,
          ac_per_km_rate, non_ac_per_km_rate,
          ac_per_day_rate, non_ac_per_day_rate,
          fuel_included, driver_bata, min_km_per_day
        )
      )
    `)
    .eq("is_verified", true)
    .order("priority_rank", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const sorted = (data || []).sort((a, b) => {
    if (a.status === "AVAILABLE" && b.status !== "AVAILABLE") return -1;
    if (a.status !== "AVAILABLE" && b.status === "AVAILABLE") return 1;
    return 0;
  });

  return NextResponse.json(sorted);
}
