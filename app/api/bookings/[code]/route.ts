import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;

  const { data: booking, error } = await supabaseAdmin
    .from("bookings")
    .select(`
      id,
      booking_code,
      customer_name,
      pickup_location,
      drop_location,
      pickup_datetime,
      is_ac_requested,
      estimated_km,
      estimated_fare,
      actual_km,
      extra_km,
      final_fare,
      status,
      vehicle_types (name),
      drivers (name, phone, vehicle_number, photo_url)
    `)
    .eq("booking_code", code)
    .single();

  if (error || !booking) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }

  // STRICT RULE: Only expose driver details AFTER confirmation
  const isConfirmed = ["ASSIGNED", "IN_PROGRESS", "COMPLETED"].includes(booking.status);

  return NextResponse.json({
    booking_code: booking.booking_code,
    customer_name: booking.customer_name,
    pickup_location: booking.pickup_location,
    drop_location: booking.drop_location,
    pickup_datetime: booking.pickup_datetime,
    is_ac_requested: booking.is_ac_requested,
    estimated_km: booking.estimated_km,
    estimated_fare: booking.estimated_fare,
    actual_km: booking.actual_km,
    extra_km: booking.extra_km,
    final_fare: booking.final_fare,
    status: booking.status,
    vehicle_name: (booking.vehicle_types as unknown as { name: string })?.name,
    driver: isConfirmed ? booking.drivers : null,
  });
}
