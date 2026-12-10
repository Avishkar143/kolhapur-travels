"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Users, ClipboardList, Plus, RefreshCw, Loader2 } from "lucide-react";

type Vehicle = {
  id: string;
  name: string;
  has_ac: boolean;
};

type Driver = {
  id: string;
  name: string;
  phone: string;
  license_number: string;
  vehicle_number: string;
  vehicle_has_ac: boolean;
  status: string;
  priority_rank: number;
  is_verified: boolean;
  vehicle_types: { name: string };
};

type Booking = {
  id: string;
  booking_code: string;
  customer_name: string;
  customer_phone: string;
  pickup_location: string;
  drop_location: string;
  is_ac_requested: boolean;
  estimated_fare: number;
  status: string;
  vehicle_types: { name: string };
  drivers: { name: string; phone: string; vehicle_number: string } | null;
  dispatch_logs: {
    id: string;
    attempt_order: number;
    status: string;
    drivers: { name: string; priority_rank: number };
  }[];
};

export default function AdminPanelPage() {
  const router = useRouter();
  const [authorized, setAuthorized] = useState(false);
  const [tab, setTab] = useState<"BOOKINGS" | "DRIVERS">("BOOKINGS");
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);

  // Add Driver form state
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [license, setLicense] = useState("");
  const [vehicleNo, setVehicleNo] = useState("");
  const [vehicleTypeId, setVehicleTypeId] = useState("");
  const [vehicleHasAc, setVehicleHasAc] = useState(true);
  const [priorityRank, setPriorityRank] = useState("5");

  // 1. Role-based access check (ADMIN only)
  useEffect(() => {
    const checkAdmin = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.replace("/login");
        return;
      }
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (profile?.role !== "ADMIN") {
        router.replace("/");
        return;
      }
      setAuthorized(true);
    };
    checkAdmin();
  }, [router]);

  const fetchAll = useCallback(async () => {
    const [bRes, dRes, vRes] = await Promise.all([
      fetch("/api/bookings"),
      fetch("/api/drivers"),
      fetch("/api/vehicles"),
    ]);
    const [bData, dData, vData] = await Promise.all([
      bRes.json(),
      dRes.json(),
      vRes.json(),
    ]);
    if (Array.isArray(bData)) setBookings(bData);
    if (Array.isArray(dData)) setDrivers(dData);
    if (Array.isArray(vData)) {
      setVehicles(vData);
      if (vData.length > 0) {
        setVehicleTypeId((prev) => prev || vData[0].id);
      }
    }
  }, []);

  // 2. Load data & subscribe to Realtime once authorized
  useEffect(() => {
    if (!authorized) return;
    fetchAll();

    const channel = supabase
      .channel("admin-live-updates")
      .on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, fetchAll)
      .on("postgres_changes", { event: "*", schema: "public", table: "dispatch_logs" }, fetchAll)
      .on("postgres_changes", { event: "*", schema: "public", table: "drivers" }, fetchAll)
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [authorized, fetchAll]);

  const handleAddDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/drivers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        phone,
        license_number: license,
        vehicle_number: vehicleNo,
        vehicle_type_id: vehicleTypeId,
        vehicle_has_ac: vehicleHasAc,
        priority_rank: Number(priorityRank),
      }),
    });
    if (res.ok) {
      setName("");
      setPhone("");
      setLicense("");
      setVehicleNo("");
      fetchAll();
    }
  };

  const updateDriver = async (id: string, patch: Record<string, unknown>) => {
    await fetch("/api/drivers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    fetchAll();
  };

  if (!authorized) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-zinc-400">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-4 md:px-6 py-6 md:py-8 space-y-6">
      {/* Top Title & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Admin Dispatch Center</h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Track live bookings, call cascades, and driver priority ranks.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setTab("BOOKINGS")}
            className={`min-h-[44px] flex items-center gap-2 px-4 rounded-xl text-sm font-medium border transition ${
              tab === "BOOKINGS"
                ? "bg-white text-black border-white"
                : "border-zinc-800 text-zinc-400 hover:text-white"
            }`}
          >
            <ClipboardList className="w-4 h-4" /> Bookings ({bookings.length})
          </button>
          <button
            onClick={() => setTab("DRIVERS")}
            className={`min-h-[44px] flex items-center gap-2 px-4 rounded-xl text-sm font-medium border transition ${
              tab === "DRIVERS"
                ? "bg-white text-black border-white"
                : "border-zinc-800 text-zinc-400 hover:text-white"
            }`}
          >
            <Users className="w-4 h-4" /> Drivers ({drivers.length})
          </button>
          <button
            onClick={fetchAll}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-zinc-800 hover:bg-zinc-900"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {tab === "BOOKINGS" ? (
        <div className="space-y-4">
          {bookings.length === 0 ? (
            <div className="p-10 rounded-2xl border border-dashed border-zinc-800 text-center text-zinc-500 text-sm">
              No bookings yet. Create one on the Customer Site.
            </div>
          ) : (
            bookings.map((b) => (
              <div
                key={b.id}
                className="p-5 rounded-2xl border border-zinc-800 bg-zinc-900/50 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono font-bold text-sm">{b.booking_code}</span>
                    <span className="text-sm font-medium">
                      {b.vehicle_types?.name} ({b.is_ac_requested ? "AC" : "Non-AC"})
                    </span>
                    <span
                      className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${
                        b.status === "ASSIGNED"
                          ? "bg-emerald-500/20 text-emerald-400"
                          : b.status === "MANUAL_REQUIRED"
                          ? "bg-red-500/20 text-red-400"
                          : "bg-amber-500/20 text-amber-400"
                      }`}
                    >
                      {b.status}
                    </span>
                  </div>
                  <div className="text-sm font-semibold">
                    ₹{Number(b.estimated_fare).toLocaleString("en-IN")}
                  </div>
                </div>

                <div className="text-sm text-zinc-400 flex flex-wrap gap-x-6 gap-y-1">
                  <span>
                    Customer: <strong className="text-zinc-200">{b.customer_name}</strong> ({b.customer_phone})
                  </span>
                  <span>
                    Route: <strong className="text-zinc-200">{b.pickup_location} → {b.drop_location}</strong>
                  </span>
                  {b.drivers && (
                    <span className="text-emerald-400">
                      Assigned: <strong>{b.drivers.name}</strong> ({b.drivers.vehicle_number})
                    </span>
                  )}
                </div>

                {b.dispatch_logs && b.dispatch_logs.length > 0 && (
                  <div className="pt-2.5 border-t border-zinc-800 flex flex-wrap gap-2">
                    {b.dispatch_logs.map((log) => (
                      <span
                        key={log.id}
                        className="text-xs px-2.5 py-1 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-300"
                      >
                        #{log.attempt_order} {log.drivers?.name} (P{log.drivers?.priority_rank}) —{" "}
                        <strong
                          className={
                            log.status === "ACCEPTED"
                              ? "text-emerald-400"
                              : log.status === "CALLING"
                              ? "text-amber-400"
                              : "text-red-400"
                          }
                        >
                          {log.status}
                        </strong>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Driver List */}
          <div className="lg:col-span-2 space-y-3">
            {drivers.map((d) => (
              <div
                key={d.id}
                className="p-4 rounded-2xl border border-zinc-800 bg-zinc-900/50 flex flex-wrap items-center justify-between gap-4"
              >
                <div>
                  <div className="font-semibold flex flex-wrap items-center gap-2">
                    <span>{d.name}</span>
                    <span className="text-xs px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">
                      {d.vehicle_types?.name}
                    </span>
                    <span className="text-xs text-zinc-400">
                      {d.vehicle_has_ac ? "AC" : "Non-AC"}
                    </span>
                  </div>
                  <div className="text-xs text-zinc-400 mt-1">
                    {d.phone} • {d.vehicle_number} • DL: {d.license_number}
                  </div>
                </div>

                <div className="flex items-center gap-3 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="text-zinc-400">Priority:</span>
                    <input
                      type="number"
                      min={1}
                      defaultValue={d.priority_rank}
                      onBlur={(e) =>
                        updateDriver(d.id, { priority_rank: Number(e.target.value) })
                      }
                      className="w-16 min-h-[40px] px-2 rounded-lg bg-zinc-950 border border-zinc-700 text-center text-base md:text-xs"
                    />
                  </div>
                  <select
                    value={d.status}
                    onChange={(e) => updateDriver(d.id, { status: e.target.value })}
                    className="min-h-[40px] px-2.5 rounded-lg bg-zinc-950 border border-zinc-700 text-base md:text-xs"
                  >
                    <option value="AVAILABLE">AVAILABLE</option>
                    <option value="ON_TRIP">ON_TRIP</option>
                    <option value="OFFLINE">OFFLINE</option>
                  </select>
                </div>
              </div>
            ))}
          </div>

          {/* Add New Driver Form */}
          <form
            onSubmit={handleAddDriver}
            className="p-5 rounded-2xl border border-zinc-800 bg-zinc-900/60 space-y-3 h-fit"
          >
            <h2 className="font-semibold flex items-center gap-2 text-sm">
              <Plus className="w-4 h-4" /> Register New Driver
            </h2>
            <input
              required
              placeholder="Driver Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-base md:text-sm"
            />
            <input
              required
              type="tel"
              placeholder="Phone (+91...)"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-base md:text-sm"
            />
            <input
              required
              placeholder="License No (MH09-...)"
              value={license}
              onChange={(e) => setLicense(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-base md:text-sm"
            />
            <input
              required
              placeholder="Vehicle No (MH-09-...)"
              value={vehicleNo}
              onChange={(e) => setVehicleNo(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-base md:text-sm"
            />
            <select
              value={vehicleTypeId}
              onChange={(e) => setVehicleTypeId(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-base md:text-sm"
            >
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
            <div className="flex items-center justify-between text-xs text-zinc-300 pt-1">
              <label className="flex items-center gap-2 min-h-[40px]">
                <input
                  type="checkbox"
                  checked={vehicleHasAc}
                  onChange={(e) => setVehicleHasAc(e.target.checked)}
                />
                Vehicle has AC
              </label>
              <div className="flex items-center gap-1.5">
                <span>Priority:</span>
                <input
                  type="number"
                  min={1}
                  value={priorityRank}
                  onChange={(e) => setPriorityRank(e.target.value)}
                  className="w-16 min-h-[40px] px-2 rounded-lg bg-zinc-950 border border-zinc-800 text-center text-base md:text-xs"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full min-h-[48px] rounded-xl bg-white text-black font-semibold text-sm hover:bg-zinc-200 transition"
            >
              Add Driver
            </button>
          </form>
        </div>
      )}
    </main>
  );
}
