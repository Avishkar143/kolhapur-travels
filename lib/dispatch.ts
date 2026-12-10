import { supabaseAdmin } from "./supabaseAdmin";

async function triggerAttentionCall(
  driverPhone: string,
  carName: string,
  acLabel: string,
  pickup: string,
  drop: string
) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_PHONE_NUMBER;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;

  if (!sid || !token || !from || !appUrl || appUrl.includes("localhost")) {
    console.log(
      `[ATTENTION CALL SIMULATION] Dialing ${driverPhone}: "New priority ${acLabel} ${carName} booking (${pickup} -> ${drop}). Open app to accept."`
    );
    return null;
  }

  const voiceUrl = `${appUrl}/api/voice/attention?car=${encodeURIComponent(
    carName
  )}&ac=${encodeURIComponent(acLabel)}&pickup=${encodeURIComponent(
    pickup
  )}&drop=${encodeURIComponent(drop)}`;

  const auth = Buffer.from(`${sid}:${token}`).toString("base64");
  const body = new URLSearchParams({
    To: driverPhone,
    From: from,
    Url: voiceUrl,
  });

  const res = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${sid}/Calls.json`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    }
  );

  const data = await res.json();
  return data.sid || null;
}

export async function dispatchNextDriver(bookingId: string) {
  const { data: booking, error: bookingErr } = await supabaseAdmin
    .from("bookings")
    .select("*, vehicle_types(name)")
    .eq("id", bookingId)
    .single();

  if (bookingErr || !booking) throw new Error("Booking not found");
  if (booking.status !== "SEARCHING_DRIVER") {
    return { status: "SKIPPED" };
  }

  const { data: previousLogs } = await supabaseAdmin
    .from("dispatch_logs")
    .select("driver_id")
    .eq("booking_id", bookingId);

  const triedDriverIds = (previousLogs || []).map((log) => log.driver_id);

  // 1. Find drivers who own this vehicle type in driver_vehicles
  let dvQuery = supabaseAdmin
    .from("driver_vehicles")
    .select("driver_id")
    .eq("vehicle_type_id", booking.vehicle_type_id);

  if (booking.is_ac_requested) {
    dvQuery = dvQuery.eq("vehicle_has_ac", true);
  }

  const { data: matchingVehicles } = await dvQuery;
  const multiCarDriverIds = new Set(
    (matchingVehicles || []).map((v) => v.driver_id)
  );

  // 2. Fetch all available verified drivers sorted by priority
  const { data: allAvailable, error: driverErr } = await supabaseAdmin
    .from("drivers")
    .select("*")
    .eq("status", "AVAILABLE")
    .eq("is_verified", true)
    .order("priority_rank", { ascending: true })
    .order("last_trip_at", { ascending: true, nullsFirst: true });

  if (driverErr) throw driverErr;

  // 3. Match drivers by primary car OR secondary cars in driver_vehicles
  const untriedCandidates = (allAvailable || []).filter((d) => {
    if (triedDriverIds.includes(d.id)) return false;

    const matchesPrimary =
      d.vehicle_type_id === booking.vehicle_type_id &&
      (!booking.is_ac_requested || d.vehicle_has_ac);

    const matchesMultiCar = multiCarDriverIds.has(d.id);

    return matchesPrimary || matchesMultiCar;
  });

  // 4. Call preferred driver FIRST if selected and untried
  let nextDriver = booking.preferred_driver_id
    ? untriedCandidates.find((d) => d.id === booking.preferred_driver_id)
    : undefined;

  if (!nextDriver) {
    nextDriver = untriedCandidates[0];
  }

  if (!nextDriver) {
    await supabaseAdmin
      .from("bookings")
      .update({ status: "MANUAL_REQUIRED", updated_at: new Date().toISOString() })
      .eq("id", bookingId);

    return { status: "MANUAL_REQUIRED" };
  }

  const acLabel = booking.is_ac_requested ? "AC" : "Non-AC";
  const carName = booking.vehicle_types?.name || "Car";

  // 5. Place attention call
  const callSid = await triggerAttentionCall(
    nextDriver.phone,
    carName,
    acLabel,
    booking.pickup_location,
    booking.drop_location
  );

  // 6. Insert dispatch log (triggers live alert in Driver Portal)
  const attemptOrder = triedDriverIds.length + 1;
  const { data: log, error: logErr } = await supabaseAdmin
    .from("dispatch_logs")
    .insert({
      booking_id: bookingId,
      driver_id: nextDriver.id,
      attempt_order: attemptOrder,
      call_sid: callSid,
      status: "CALLING",
    })
    .select()
    .single();

  if (logErr) throw logErr;

  // 7. Auto-cascade to next priority driver if not accepted within 45 seconds
  setTimeout(async () => {
    try {
      const { data: currentLog } = await supabaseAdmin
        .from("dispatch_logs")
        .select("status")
        .eq("id", log.id)
        .single();

      if (currentLog?.status === "CALLING") {
        await supabaseAdmin
          .from("dispatch_logs")
          .update({ status: "MISSED", updated_at: new Date().toISOString() })
          .eq("id", log.id);

        await dispatchNextDriver(bookingId);
      }
    } catch (err) {
      console.error("Auto-cascade error:", err);
    }
  }, 45000);

  return { status: "CALLING", driver: nextDriver, dispatchLog: log };
}
