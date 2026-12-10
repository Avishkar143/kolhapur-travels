"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { Loader2, CheckCircle2, Phone, Car, MapPin, ShieldAlert } from "lucide-react";

type TrackingData = {
  booking_code: string;
  customer_name: string;
  pickup_location: string;
  drop_location: string;
  pickup_datetime: string;
  is_ac_requested: boolean;
  estimated_km: number;
  estimated_fare: number;
  actual_km: number | null;
  extra_km: number | null;
  final_fare: number | null;
  status: string;
  vehicle_name: string;
  driver: {
    name: string;
    phone: string;
    vehicle_number: string;
  } | null;
};

export default function BookingStatusPage() {
  const { code } = useParams<{ code: string }>();
  const [data, setData] = useState<TrackingData | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchStatus = useCallback(async () => {
    const res = await fetch(`/api/bookings/${code}`);
    if (res.ok) {
      setData(await res.json());
    }
    setLoading(false);
  }, [code]);

  useEffect(() => {
    fetchStatus();

    const channel = supabase
      .channel(`booking-${code}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "bookings" },
        fetchStatus
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [code, fetchStatus]);

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-zinc-400">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="max-w-lg mx-auto px-6 py-16 text-center space-y-4">
        <p className="text-zinc-400">Booking not found.</p>
        <Link
          href="/"
          className="inline-block px-4 py-2 rounded-lg bg-white text-black text-sm font-medium"
        >
          Book a Car
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto px-4 py-8 space-y-6">
      <div className="p-6 rounded-2xl border border-zinc-800 bg-zinc-900/60 space-y-5">
        <div className="flex items-center justify-between">
          <span className="font-mono text-sm font-bold text-zinc-300">
            {data.booking_code}
          </span>
          <span className="text-xs px-2.5 py-1 rounded-full bg-zinc-800 text-zinc-300">
            {data.vehicle_name} • {data.is_ac_requested ? "AC" : "Non-AC"}
          </span>
        </div>

        {/* Status Banner */}
        {data.status === "SEARCHING_DRIVER" && (
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center gap-3">
            <Loader2 className="w-5 h-5 text-amber-400 animate-spin shrink-0" />
            <div className="text-sm">
              <div className="font-semibold text-amber-400">Confirming your driver...</div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Driver details will appear here automatically once confirmed.
              </p>
            </div>
          </div>
        )}

        {data.status === "MANUAL_REQUIRED" && (
          <div className="p-4 rounded-xl bg-zinc-800/80 border border-zinc-700 flex items-center gap-3">
            <ShieldAlert className="w-5 h-5 text-zinc-300 shrink-0" />
            <div className="text-sm">
              <div className="font-semibold">Assigning Driver Shortly</div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Our Kolhapur dispatch team is assigning your car. Stay on this page.
              </p>
            </div>
          </div>
        )}

        {data.driver && (
          <div className="p-5 rounded-xl bg-emerald-500/10 border border-emerald-500/40 space-y-3">
            <div className="flex items-center gap-2 text-emerald-400 font-semibold text-sm">
              <CheckCircle2 className="w-5 h-5" />
              {data.status === "COMPLETED"
                ? "Trip Completed"
                : "Booking Confirmed — Driver Assigned"}
            </div>
            <div className="space-y-1 text-sm">
              <div className="text-lg font-bold text-white">{data.driver.name}</div>
              <div className="text-zinc-300 flex items-center gap-2">
                <Car className="w-4 h-4 text-zinc-400" />
                {data.driver.vehicle_number}
              </div>
            </div>
            {data.status !== "COMPLETED" && (
              <a
                href={`tel:${data.driver.phone}`}
                className="mt-2 w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-emerald-500 text-black font-semibold text-sm hover:bg-emerald-400"
              >
                <Phone className="w-4 h-4" /> Call Driver ({data.driver.phone})
              </a>
            )}
          </div>
        )}

        {/* Trip & Fare Summary */}
        <div className="pt-4 border-t border-zinc-800 space-y-3 text-sm">
          <div className="flex items-center gap-2 text-zinc-300">
            <MapPin className="w-4 h-4 text-zinc-500 shrink-0" />
            <span>
              <strong>{data.pickup_location}</strong> → <strong>{data.drop_location}</strong>
            </span>
          </div>

          {data.final_fare !== null ? (
            <div className="p-4 rounded-xl bg-zinc-950 border border-emerald-500/30 space-y-1.5">
              <div className="flex justify-between text-xs text-zinc-400">
                <span>Actual Distance</span>
                <span>{data.actual_km} km</span>
              </div>
              {Number(data.extra_km) > 0 && (
                <div className="flex justify-between text-xs text-zinc-400">
                  <span>Added / Extra Distance</span>
                  <span>+{data.extra_km} km</span>
                </div>
              )}
              <div className="flex justify-between items-center pt-2 border-t border-zinc-800">
                <span className="text-xs font-medium text-emerald-400">Final Fare</span>
                <strong className="text-xl text-emerald-400">
                  ₹{Number(data.final_fare).toLocaleString("en-IN")}
                </strong>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1">
              <div className="flex justify-between items-center">
                <span className="text-xs text-amber-400">Rough Estimate</span>
                <strong className="text-lg text-white">
                  ~₹{Number(data.estimated_fare).toLocaleString("en-IN")}
                </strong>
              </div>
              <p className="text-[11px] text-zinc-500">
                Final distance & price will be updated by your driver after the trip.
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between text-sm text-zinc-400 px-1">
        <Link href="/my-bookings" className="hover:text-white">
          ← My Trips
        </Link>
        <Link href="/" className="hover:text-white">
          Book another car →
        </Link>
      </div>
    </div>
  );
}
