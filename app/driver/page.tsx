"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  PhoneIncoming,
  Check,
  X,
  PhoneMissed,
  ShieldCheck,
  Loader2,
  Navigation,
} from "lucide-react";

type Driver = {
  id: string;
  name: string;
  phone: string;
  vehicle_number: string;
  vehicle_has_ac: boolean;
  status: "AVAILABLE" | "ON_TRIP" | "OFFLINE";
  priority_rank: number;
  is_verified: boolean;
  vehicle_types: { name: string; driver_bata: number };
};

type IncomingDispatch = {
  id: string;
  attempt_order: number;
  status: string;
  bookings: {
    booking_code: string;
    customer_name: string;
    customer_phone: string;
    pickup_location: string;
    drop_location: string;
    is_ac_requested: boolean;
    estimated_km: number;
    vehicle_types: { name: string };
  };
};

type ActiveTrip = {
  id: string;
  booking_code: string;
  customer_name: string;
  customer_phone: string;
  pickup_location: string;
  drop_location: string;
  is_ac_requested: boolean;
  estimated_km: number;
  applied_per_km_rate: number;
  vehicle_types: { name: string; driver_bata: number };
};

export default function DriverPortalPage() {
  const router = useRouter();
  const [driver, setDriver] = useState<Driver | null>(null);
  const [incomingCalls, setIncomingCalls] = useState<IncomingDispatch[]>([]);
  const [activeTrip, setActiveTrip] = useState<ActiveTrip | null>(null);
  const [actualKm, setActualKm] = useState("");
  const [extraKm, setExtraKm] = useState("0");
  const [loading, setLoading] = useState(true);
  const [loadingAction, setLoadingAction] = useState(false);

  const loadDriverWork = useCallback(async (driverId: string) => {
    // 1. Incoming CALLING alerts
    const { data: calls } = await supabase
      .from("dispatch_logs")
      .select(`
        id, attempt_order, status,
        bookings (
          booking_code, customer_name, customer_phone,
          pickup_location, drop_location, is_ac_requested, estimated_km,
          vehicle_types (name)
        )
      `)
      .eq("driver_id", driverId)
      .eq("status", "CALLING")
      .order("created_at", { ascending: false });

    setIncomingCalls((calls as unknown as IncomingDispatch[]) || []);

    // 2. Currently ASSIGNED active trip (for editing km & completing)
    const { data: trip } = await supabase
      .from("bookings")
      .select(`
        id, booking_code, customer_name, customer_phone,
        pickup_location, drop_location, is_ac_requested,
        estimated_km, applied_per_km_rate,
        vehicle_types (name, driver_bata)
      `)
      .eq("assigned_driver_id", driverId)
      .in("status", ["ASSIGNED", "IN_PROGRESS"])
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (trip) {
      const t = trip as unknown as ActiveTrip;
      setActiveTrip(t);
      setActualKm((prev) => prev || String(t.estimated_km || 300));
    } else {
      setActiveTrip(null);
    }
  }, []);

  const loadMyProfile = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return router.replace("/login");

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profile?.role !== "DRIVER") return router.replace("/");

    const { data: myDriver } = await supabase
      .from("drivers")
      .select("*, vehicle_types(name, driver_bata)")
      .eq("user_id", user.id)
      .single();

    if (myDriver) {
      setDriver(myDriver as unknown as Driver);
      await loadDriverWork(myDriver.id);
    }
    setLoading(false);
  }, [router, loadDriverWork]);

  useEffect(() => {
    loadMyProfile();
  }, [loadMyProfile]);

  useEffect(() => {
    if (!driver) return;
    const channel = supabase
      .channel(`driver-live-${driver.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "dispatch_logs" }, () => {
        loadDriverWork(driver.id);
        loadMyProfile();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, () => {
        loadDriverWork(driver.id);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [driver, loadDriverWork, loadMyProfile]);

  const updateStatus = async (newStatus: "AVAILABLE" | "ON_TRIP" | "OFFLINE") => {
    if (!driver) return;
    await fetch("/api/drivers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: driver.id, status: newStatus }),
    });
    loadMyProfile();
  };

  const respondToCall = async (
    dispatchLogId: string,
    action: "ACCEPTED" | "REJECTED" | "MISSED"
  ) => {
    if (!driver) return;
    setLoadingAction(true);
    await fetch("/api/dispatch/respond", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dispatch_log_id: dispatchLogId, action }),
    });
    await loadDriverWork(driver.id);
    await loadMyProfile();
    setLoadingAction(false);
  };

  const handleCompleteTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTrip || !driver) return;
    setLoadingAction(true);
    await fetch("/api/trips/complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        booking_id: activeTrip.id,
        actual_km: Number(actualKm),
        extra_km: Number(extraKm),
      }),
    });
    setActualKm("");
    setExtraKm("0");
    await loadDriverWork(driver.id);
    await loadMyProfile();
    setLoadingAction(false);
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-zinc-400">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  if (!driver) {
    return (
      <div className="max-w-lg mx-auto px-6 py-16 text-center text-zinc-400 text-sm">
        Account not linked to a driver profile yet.
      </div>
    );
  }

  const calculatedTotalKm = (Number(actualKm) || 0) + (Number(extraKm) || 0);
  const liveFinalFare = activeTrip
    ? calculatedTotalKm * Number(activeTrip.applied_per_km_rate) +
      Number(activeTrip.vehicle_types?.driver_bata || 0)
    : 0;

  return (
    <main className="max-w-4xl mx-auto px-4 md:px-6 py-6 md:py-8 space-y-6">
      {/* Driver Profile Header */}
      <div className="p-5 rounded-2xl border border-zinc-800 bg-zinc-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold">{driver.name}</h1>
            {driver.is_verified && <ShieldCheck className="w-4 h-4 text-emerald-400" />}
          </div>
          <p className="text-sm text-zinc-400">
            {driver.vehicle_types?.name} • {driver.vehicle_number} •{" "}
            {driver.vehicle_has_ac ? "AC" : "Non-AC"}
          </p>
          <p className="text-xs text-zinc-500">
            {driver.phone} • Priority Rank #{driver.priority_rank}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {(["AVAILABLE", "ON_TRIP", "OFFLINE"] as const).map((st) => (
            <button
              key={st}
              onClick={() => updateStatus(st)}
              className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold border transition ${
                driver.status === st
                  ? st === "AVAILABLE"
                    ? "bg-emerald-500 text-black border-emerald-500"
                    : st === "ON_TRIP"
                    ? "bg-blue-500 text-black border-blue-500"
                    : "bg-zinc-200 text-black border-zinc-200"
                  : "border-zinc-700 text-zinc-400 hover:border-zinc-500"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Active Trip Meter & Distance Editor */}
      {activeTrip && (
        <form
          onSubmit={handleCompleteTrip}
          className="p-5 md:p-6 rounded-2xl border border-blue-500/40 bg-blue-500/10 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-blue-400 font-semibold text-sm">
              <Navigation className="w-4 h-4" />
              <span>Active Trip — Enter Actual Distance</span>
            </div>
            <span className="font-mono text-xs px-2.5 py-1 rounded-full bg-zinc-950 border border-zinc-800">
              {activeTrip.booking_code}
            </span>
          </div>

          <div className="grid sm:grid-cols-2 gap-3 text-sm">
            <div>
              <span className="text-xs text-zinc-400 block">Route</span>
              <strong>
                {activeTrip.pickup_location} → {activeTrip.drop_location}
              </strong>
            </div>
            <div>
              <span className="text-xs text-zinc-400 block">Customer</span>
              <a href={`tel:${activeTrip.customer_phone}`} className="underline">
                {activeTrip.customer_name} ({activeTrip.customer_phone})
              </a>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-xs text-zinc-300 mb-1">
                Actual Distance (km)
              </label>
              <input
                type="number"
                required
                min={1}
                value={actualKm}
                onChange={(e) => setActualKm(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-zinc-950 border border-zinc-700 text-base"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-300 mb-1">
                Added / Extra Distance (km)
              </label>
              <input
                type="number"
                min={0}
                value={extraKm}
                onChange={(e) => setExtraKm(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-zinc-950 border border-zinc-700 text-base"
              />
            </div>
          </div>

          <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between">
            <div className="text-xs text-zinc-400">
              Total: <strong>{calculatedTotalKm} km</strong> × ₹
              {activeTrip.applied_per_km_rate} + ₹
              {activeTrip.vehicle_types?.driver_bata} bata
            </div>
            <div className="text-right">
              <div className="text-xs text-zinc-400">Final Fare</div>
              <div className="text-xl font-bold text-emerald-400">
                ₹{liveFinalFare.toLocaleString("en-IN")}
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={loadingAction}
            className="w-full min-h-[48px] rounded-xl bg-emerald-500 text-black font-semibold text-sm hover:bg-emerald-400"
          >
            {loadingAction ? "Saving..." : "Complete Trip & Submit Final Fare"}
          </button>
        </form>
      )}

      {/* Incoming Priority Call Alerts */}
      <div className="space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Incoming Priority Booking Alerts
        </h2>

        {incomingCalls.length === 0 ? (
          <div className="p-10 rounded-2xl border border-dashed border-zinc-800 text-center text-sm text-zinc-500">
            No incoming calls right now. Keep status on <strong>AVAILABLE</strong> to receive priority alerts.
          </div>
        ) : (
          incomingCalls.map((call) => (
            <div
              key={call.id}
              className="p-5 md:p-6 rounded-2xl border-2 border-emerald-500 bg-emerald-500/10 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-emerald-400 font-semibold text-sm">
                  <PhoneIncoming className="w-5 h-5 animate-pulse" />
                  <span>Priority Booking Alert (#{call.attempt_order})</span>
                </div>
                <span className="text-xs px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-700 font-mono">
                  {call.bookings.booking_code}
                </span>
              </div>

              <div className="grid sm:grid-cols-2 gap-3 text-sm">
                <div>
                  <span className="text-zinc-400 text-xs block">Route</span>
                  <strong>
                    {call.bookings.pickup_location} → {call.bookings.drop_location}
                  </strong>
                </div>
                <div>
                  <span className="text-zinc-400 text-xs block">Car & Climate</span>
                  <strong>
                    {call.bookings.vehicle_types?.name} (
                    {call.bookings.is_ac_requested ? "AC" : "Non-AC"})
                  </strong>
                </div>
                <div>
                  <span className="text-zinc-400 text-xs block">Customer</span>
                  <span>
                    {call.bookings.customer_name} ({call.bookings.customer_phone})
                  </span>
                </div>
                <div>
                  <span className="text-zinc-400 text-xs block">Approx. Distance</span>
                  <strong>~{call.bookings.estimated_km} km (Driver calculates final)</strong>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5 pt-2">
                <button
                  disabled={loadingAction}
                  onClick={() => respondToCall(call.id, "ACCEPTED")}
                  className="min-h-[48px] flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 text-black font-semibold text-sm hover:bg-emerald-400"
                >
                  <Check className="w-4 h-4" /> Accept
                </button>
                <button
                  disabled={loadingAction}
                  onClick={() => respondToCall(call.id, "REJECTED")}
                  className="min-h-[48px] flex items-center justify-center gap-1.5 rounded-xl bg-red-500/20 text-red-400 border border-red-500/40 font-semibold text-sm hover:bg-red-500/30"
                >
                  <X className="w-4 h-4" /> Reject
                </button>
                <button
                  disabled={loadingAction}
                  onClick={() => respondToCall(call.id, "MISSED")}
                  className="min-h-[48px] flex items-center justify-center gap-1.5 rounded-xl bg-zinc-800 text-zinc-300 font-semibold text-sm hover:bg-zinc-700"
                >
                  <PhoneMissed className="w-4 h-4" /> Missed
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </main>
  );
}
