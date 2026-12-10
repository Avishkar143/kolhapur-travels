"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { Loader2, ArrowRight } from "lucide-react";

type MyBooking = {
  id: string;
  booking_code: string;
  pickup_location: string;
  drop_location: string;
  is_ac_requested: boolean;
  estimated_fare: number;
  final_fare: number | null;
  status: string;
  created_at: string;
  vehicle_types: { name: string };
};

export default function MyBookingsPage() {
  const router = useRouter();
  const [bookings, setBookings] = useState<MyBooking[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.replace("/login");
        return;
      }

      const { data } = await supabase
        .from("bookings")
        .select("id, booking_code, pickup_location, drop_location, is_ac_requested, estimated_fare, final_fare, status, created_at, vehicle_types(name)")
        .eq("customer_id", user.id)
        .order("created_at", { ascending: false });

      setBookings((data as unknown as MyBooking[]) || []);
      setLoading(false);
    };
    load();
  }, [router]);

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-zinc-400">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  return (
    <main className="max-w-3xl mx-auto px-4 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">My Bookings</h1>
        <Link href="/" className="px-4 py-2 rounded-xl bg-white text-black text-sm font-semibold">
          + New Booking
        </Link>
      </div>

      {bookings.length === 0 ? (
        <div className="p-10 rounded-2xl border border-dashed border-zinc-800 text-center text-sm text-zinc-500">
          You haven’t booked any rides yet.
        </div>
      ) : (
        <div className="space-y-3">
          {bookings.map((b) => (
            <Link
              key={b.id}
              href={`/booking/${b.booking_code}`}
              className="block p-5 rounded-2xl border border-zinc-800 bg-zinc-900/50 hover:border-zinc-700 transition"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-sm font-bold">{b.booking_code}</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-zinc-800 text-zinc-300">
                    {b.status}
                  </span>
                </div>
                <ArrowRight className="w-4 h-4 text-zinc-500" />
              </div>

              <div className="mt-2 text-sm font-medium">
                {b.pickup_location} → {b.drop_location}
              </div>

              <div className="mt-2 flex items-center justify-between text-xs text-zinc-400">
                <span>
                  {b.vehicle_types?.name} ({b.is_ac_requested ? "AC" : "Non-AC"})
                </span>
                <span>
                  {b.final_fare ? (
                    <strong className="text-emerald-400 text-sm">
                      Final Fare: ₹{Number(b.final_fare).toLocaleString("en-IN")}
                    </strong>
                  ) : (
                    <>Estimate: ~₹{Number(b.estimated_fare).toLocaleString("en-IN")}</>
                  )}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
