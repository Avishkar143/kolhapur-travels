import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { dispatchNextDriver } from "@/lib/dispatch";

export async function GET() {
  const { data, error } = await supabaseAdmin
    .from("bookings")
    .select(`
      *,
      vehicle_types(name, has_ac),
      drivers(name, phone, vehicle_number),
      dispatch_logs(id, attempt_order, status, created_at, drivers(name, phone, priority_rank))
    `)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json(data);
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      customer_id,
      customer_name,
      customer_phone,
      trip_type,
      pricing_mode, // "PER_KM" | "PER_DAY"
      pickup_location,
      drop_location,
      pickup_datetime,
      estimated_km,
      estimated_days,
      vehicle_type_id,
      preferred_driver_id,
      is_ac_requested,
      notes,
    } = body;

    if (!customer_id) {
      return NextResponse.json({ error: "Customer login required" }, { status: 401 });
    }

    const { data: vehicle, error: vehErr } = await supabaseAdmin
      .from("vehicle_types")
      .select("*")
      .eq("id", vehicle_type_id)
      .single();

    if (vehErr || !vehicle) {
      return NextResponse.json({ error: "Invalid vehicle selected" }, { status: 400 });
    }

    // Enforce Direct Non-AC rule on both vehicle type and preferred driver's car
    let driverHasAc = true;
    if (preferred_driver_id) {
      const { data: prefDriver } = await supabaseAdmin
        .from("drivers")
        .select("vehicle_has_ac")
        .eq("id", preferred_driver_id)
        .single();
      if (prefDriver) driverHasAc = Boolean(prefDriver.vehicle_has_ac);
    }

    const finalAcRequested =
      vehicle.has_ac && driverHasAc ? Boolean(is_ac_requested) : false;

    const mode = pricing_mode === "PER_DAY" ? "PER_DAY" : "PER_KM";

    const appliedKmRate = finalAcRequested
      ? Number(vehicle.ac_per_km_rate)
      : Number(vehicle.non_ac_per_km_rate);

    const appliedDayRate = finalAcRequested
      ? Number(vehicle.ac_per_day_rate)
      : Number(vehicle.non_ac_per_day_rate);

    const km = estimated_km ? Number(estimated_km) : vehicle.min_km_per_day;
    const days = estimated_days ? Number(estimated_days) : 1;

    const estimatedFare =
      mode === "PER_DAY"
        ? days * appliedDayRate
        : km * appliedKmRate + Number(vehicle.driver_bata);

    const bookingCode = `KLP-${Math.floor(1000 + Math.random() * 9000)}`;

    const { data: booking, error: insertErr } = await supabaseAdmin
      .from("bookings")
      .insert({
        booking_code: bookingCode,
        customer_id,
        customer_name,
        customer_phone,
        trip_type,
        pricing_mode: mode,
        pickup_location,
        drop_location,
        pickup_datetime,
        estimated_km: mode === "PER_KM" ? km : null,
        estimated_days: days,
        vehicle_type_id,
        preferred_driver_id: preferred_driver_id || null,
        is_ac_requested: finalAcRequested,
        applied_per_km_rate: appliedKmRate,
        applied_per_day_rate: appliedDayRate,
        fuel_included: Boolean(vehicle.fuel_included),
        estimated_fare: estimatedFare,
        status: "SEARCHING_DRIVER",
        notes,
      })
      .select()
      .single();

    if (insertErr) throw insertErr;

    await dispatchNextDriver(booking.id);

    // Return only booking code & status (driver details hidden until confirmed)
    return NextResponse.json(
      { booking_code: booking.booking_code, status: booking.status },
      { status: 201 }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to create booking";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
