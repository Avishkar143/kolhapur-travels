import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function POST(req: Request) {
  try {
    const { booking_id, actual_km, actual_days, extra_km, notes } = await req.json();

    const { data: booking, error: fetchErr } = await supabaseAdmin
      .from("bookings")
      .select("*, vehicle_types(driver_bata)")
      .eq("id", booking_id)
      .single();

    if (fetchErr || !booking) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    const baseKm = Number(actual_km) || 0;
    const addedKm = Number(extra_km) || 0;
    const days = Number(actual_days) || booking.estimated_days || 1;
    const kmRate = Number(booking.applied_per_km_rate);
    const dayRate = Number(booking.applied_per_day_rate || 0);
    const bata = Number(booking.vehicle_types?.driver_bata || 0);

    const finalFare =
      booking.pricing_mode === "PER_DAY"
        ? days * dayRate + addedKm * kmRate
        : (baseKm + addedKm) * kmRate + bata;

    const { data: updated, error: updateErr } = await supabaseAdmin
      .from("bookings")
      .update({
        actual_km: baseKm,
        actual_days: days,
        extra_km: addedKm,
        final_fare: finalFare,
        status: "COMPLETED",
        notes: notes || booking.notes,
        updated_at: new Date().toISOString(),
      })
      .eq("id", booking_id)
      .select()
      .single();

    if (updateErr) throw updateErr;

    if (booking.assigned_driver_id) {
      await supabaseAdmin
        .from("drivers")
        .update({
          status: "AVAILABLE",
          last_trip_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", booking.assigned_driver_id);
    }

    return NextResponse.json(updated);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to complete trip";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
