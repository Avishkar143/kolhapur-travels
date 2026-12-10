import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { dispatchNextDriver } from "@/lib/dispatch";

export async function POST(req: Request) {
  try {
    const { dispatch_log_id, action } = await req.json();

    if (!dispatch_log_id || !["ACCEPTED", "REJECTED", "MISSED"].includes(action)) {
      return NextResponse.json(
        { error: "Invalid dispatch_log_id or action" },
        { status: 400 }
      );
    }

    const { data: log, error: logErr } = await supabaseAdmin
      .from("dispatch_logs")
      .select("*")
      .eq("id", dispatch_log_id)
      .single();

    if (logErr || !log) {
      return NextResponse.json({ error: "Dispatch log not found" }, { status: 404 });
    }

    // 1. Update dispatch log status
    await supabaseAdmin
      .from("dispatch_logs")
      .update({ status: action, updated_at: new Date().toISOString() })
      .eq("id", dispatch_log_id);

    // 2. If driver accepted -> assign booking & mark driver ON_TRIP
    if (action === "ACCEPTED") {
      await supabaseAdmin
        .from("bookings")
        .update({
          assigned_driver_id: log.driver_id,
          status: "ASSIGNED",
          updated_at: new Date().toISOString(),
        })
        .eq("id", log.booking_id);

      await supabaseAdmin
        .from("drivers")
        .update({
          status: "ON_TRIP",
          updated_at: new Date().toISOString(),
        })
        .eq("id", log.driver_id);

      return NextResponse.json({ status: "ASSIGNED", driver_id: log.driver_id });
    }

    // 3. If rejected or missed -> cascade to next priority driver
    const nextResult = await dispatchNextDriver(log.booking_id);
    return NextResponse.json(nextResult);
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to process driver response";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
