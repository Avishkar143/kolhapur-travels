"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  Snowflake,
  Wind,
  Users,
  MapPin,
  Loader2,
  Fuel,
  Calendar,
  Gauge,
  Phone,
} from "lucide-react";

type Vehicle = {
  id: string;
  name: string;
  seats: number;
  has_ac: boolean;
  ac_per_km_rate: number | null;
  non_ac_per_km_rate: number;
  ac_per_day_rate: number | null;
  non_ac_per_day_rate: number;
  fuel_included: boolean;
  driver_bata: number;
  min_km_per_day: number;
};

type DriverVehicle = {
  id: string;
  vehicle_type_id: string;
  vehicle_number: string;
  vehicle_has_ac: boolean;
  vehicle_types: Vehicle;
};

type AvailableDriver = {
  id: string;
  name: string;
  phone: string;
  vehicle_number: string;
  vehicle_has_ac: boolean;
  vehicle_type_id: string;
  status: "AVAILABLE" | "ON_TRIP" | "OFFLINE";
  vehicle_types: Vehicle;
  driver_vehicles?: DriverVehicle[];
};

export default function HomePage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [availableDrivers, setAvailableDrivers] = useState<AvailableDriver[]>([]);
  const [loadingVehicles, setLoadingVehicles] = useState(true);

  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [selectedDriver, setSelectedDriver] = useState<AvailableDriver | null>(null);
  const [mismatchDriver, setMismatchDriver] = useState<AvailableDriver | null>(null);
  const [isAcSelected, setIsAcSelected] = useState(true);
  const [pricingMode, setPricingMode] = useState<"PER_DAY" | "PER_KM">("PER_DAY");

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [tripType, setTripType] = useState("OUTSTATION_ROUNDTRIP");
  const [pickup, setPickup] = useState("Kolhapur");
  const [drop, setDrop] = useState("");
  const [pickupDateTime, setPickupDateTime] = useState("");
  const [estimatedKm, setEstimatedKm] = useState("300");
  const [estimatedDays, setEstimatedDays] = useState("1");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const checkUser = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.replace("/login");
        return;
      }
      setUserId(user.id);
      setCheckingAuth(false);
    };
    checkUser();
  }, [router]);

  useEffect(() => {
    if (checkingAuth) return;

    fetch("/api/vehicles")
      .then(async (res) => {
        if (!res.ok) throw new Error(`Failed to load vehicles (${res.status})`);
        return res.json();
      })
      .then((data: Vehicle[]) => {
        if (Array.isArray(data) && data.length > 0) {
          setVehicles(data);
          setSelectedVehicle(data[0]);
          setIsAcSelected(data[0].has_ac);
        }
      })
      .catch(() => setError("Unable to load cars right now. Please refresh."))
      .finally(() => setLoadingVehicles(false));

    fetch("/api/drivers/available")
      .then((res) => (res.ok ? res.json() : []))
      .then((data: AvailableDriver[]) => {
        if (Array.isArray(data)) setAvailableDrivers(data);
      })
      .catch(() => {});
  }, [checkingAuth]);

  const driverOwnsVehicle = (d: AvailableDriver, vehicleTypeId: string) => {
    if (d.vehicle_type_id === vehicleTypeId) return true;
    return (d.driver_vehicles || []).some(
      (dv) => dv.vehicle_type_id === vehicleTypeId
    );
  };

  const getDriverCarHasAc = (d: AvailableDriver, vehicleTypeId: string) => {
    const matchedDv = (d.driver_vehicles || []).find(
      (dv) => dv.vehicle_type_id === vehicleTypeId
    );
    if (matchedDv) return matchedDv.vehicle_has_ac;
    return d.vehicle_has_ac;
  };

  const getDriverCarNames = (d: AvailableDriver) => {
    if (d.driver_vehicles && d.driver_vehicles.length > 0) {
      return d.driver_vehicles
        .map((dv) => dv.vehicle_types?.name)
        .filter(Boolean)
        .join(" • ");
    }
    return `${d.vehicle_types?.name} (${d.vehicle_number})`;
  };

  const handleSelectVehicle = (v: Vehicle) => {
    setSelectedVehicle(v);
    setSelectedDriver(null);
    setMismatchDriver(null);
    setIsAcSelected(v.has_ac);
  };

  const handleDriverClick = (d: AvailableDriver) => {
    if (d.status !== "AVAILABLE") return;

    // Different car than currently selected -> show direct Call option
    if (selectedVehicle && !driverOwnsVehicle(d, selectedVehicle.id)) {
      setMismatchDriver(d);
      return;
    }

    setMismatchDriver(null);
    if (selectedDriver?.id === d.id) {
      setSelectedDriver(null);
    } else {
      setSelectedDriver(d);
      if (selectedVehicle) {
        const canUseAc =
          selectedVehicle.has_ac && getDriverCarHasAc(d, selectedVehicle.id);
        setIsAcSelected(canUseAc);
      }
    }
  };

  const handleSwitchToDriverCar = (d: AvailableDriver) => {
    setSelectedVehicle(d.vehicle_types);
    setSelectedDriver(d);
    setIsAcSelected(d.vehicle_types.has_ac && d.vehicle_has_ac);
    setMismatchDriver(null);
  };

  const effectiveHasAc = selectedVehicle
    ? selectedVehicle.has_ac &&
      (selectedDriver
        ? getDriverCarHasAc(selectedDriver, selectedVehicle.id)
        : true)
    : false;

  const activeKmRate = selectedVehicle
    ? effectiveHasAc && isAcSelected
      ? Number(selectedVehicle.ac_per_km_rate)
      : Number(selectedVehicle.non_ac_per_km_rate)
    : 0;

  const activeDayRate = selectedVehicle
    ? effectiveHasAc && isAcSelected
      ? Number(selectedVehicle.ac_per_day_rate)
      : Number(selectedVehicle.non_ac_per_day_rate)
    : 0;

  const kmNum = Number(estimatedKm) || (selectedVehicle?.min_km_per_day ?? 300);
  const daysNum = Math.max(1, Number(estimatedDays) || 1);

  const estimatedFare = selectedVehicle
    ? pricingMode === "PER_DAY"
      ? daysNum * activeDayRate
      : kmNum * activeKmRate + Number(selectedVehicle.driver_bata)
    : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVehicle || !userId) return;
    setSubmitting(true);
    setError("");

    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_id: userId,
          customer_name: customerName,
          customer_phone: customerPhone,
          trip_type: tripType,
          pricing_mode: pricingMode,
          pickup_location: pickup,
          drop_location: drop,
          pickup_datetime: pickupDateTime || new Date().toISOString(),
          estimated_km: kmNum,
          estimated_days: daysNum,
          vehicle_type_id: selectedVehicle.id,
          preferred_driver_id: selectedDriver?.id || null,
          is_ac_requested: effectiveHasAc ? isAcSelected : false,
        }),
      });

      if (!res.ok) {
        const parsed = await res.json().catch(() => ({}));
        throw new Error(parsed.error || "Booking failed");
      }

      const data = await res.json();
      router.push(`/booking/${data.booking_code}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setSubmitting(false);
    }
  };

  if (checkingAuth) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-zinc-400">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  return (
    <main className="max-w-6xl mx-auto px-4 md:px-6 py-6 md:py-10 grid lg:grid-cols-5 gap-8 md:gap-10">
      {/* Left: Fleet & Preferred Driver Selection */}
      <section className="lg:col-span-3 space-y-5">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">
            Book a Car in Kolhapur
          </h1>
          <p className="text-zinc-400 mt-1 text-sm">
            Book by Day or by Kilometer. Driver details are shared once confirmed.
          </p>
        </div>

        {/* Pricing Mode Toggle: Per Day vs Per Km */}
        <div className="grid grid-cols-2 gap-3 p-1.5 rounded-2xl bg-zinc-900 border border-zinc-800">
          <button
            type="button"
            onClick={() => setPricingMode("PER_DAY")}
            className={`min-h-[44px] flex items-center justify-center gap-2 rounded-xl text-sm font-semibold transition ${
              pricingMode === "PER_DAY"
                ? "bg-white text-black"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <Calendar className="w-4 h-4" /> Per Day Package
          </button>
          <button
            type="button"
            onClick={() => setPricingMode("PER_KM")}
            className={`min-h-[44px] flex items-center justify-center gap-2 rounded-xl text-sm font-semibold transition ${
              pricingMode === "PER_KM"
                ? "bg-white text-black"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <Gauge className="w-4 h-4" /> Per Kilometer
          </button>
        </div>

        {loadingVehicles ? (
          <div className="p-10 rounded-2xl border border-zinc-800 bg-zinc-900/40 flex items-center justify-center text-zinc-400 text-sm gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading available cars...
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3.5">
            {vehicles.map((v) => {
              const isSelected = selectedVehicle?.id === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => handleSelectVehicle(v)}
                  className={`min-h-[44px] text-left p-4 md:p-5 rounded-2xl border transition active:scale-[0.99] ${
                    isSelected
                      ? "border-white bg-zinc-900"
                      : "border-zinc-800 bg-zinc-900/40 hover:border-zinc-700"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-semibold text-base">{v.name}</h2>
                    {v.has_ac ? (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300 shrink-0">
                        AC / Non-AC
                      </span>
                    ) : (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30 shrink-0">
                        Direct Non-AC
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 mt-2">
                    <span className="flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" /> {v.seats} Seats
                    </span>
                    <span>•</span>
                    {v.fuel_included ? (
                      <span className="flex items-center gap-1 text-emerald-400">
                        <Fuel className="w-3.5 h-3.5" /> Fuel Included
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-red-400 font-medium">
                        <Fuel className="w-3.5 h-3.5" /> Fuel Not Included
                      </span>
                    )}
                  </div>

                  <div className="mt-4 pt-3 border-t border-zinc-800 text-sm">
                    {pricingMode === "PER_DAY" ? (
                      <div className="flex items-center justify-between">
                        {v.has_ac ? (
                          <>
                            <span>
                              AC: <strong>₹{v.ac_per_day_rate}/day</strong>
                            </span>
                            <span className="text-zinc-400">
                              Non-AC: ₹{v.non_ac_per_day_rate}/day
                            </span>
                          </>
                        ) : (
                          <span>
                            Non-AC: <strong>₹{v.non_ac_per_day_rate}/day</strong>
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between">
                        {v.has_ac ? (
                          <>
                            <span>
                              AC: <strong>₹{v.ac_per_km_rate}/km</strong>
                            </span>
                            <span className="text-zinc-400">
                              Non-AC: ₹{v.non_ac_per_km_rate}/km
                            </span>
                          </>
                        ) : (
                          <span>
                            Non-AC: <strong>₹{v.non_ac_per_km_rate}/km</strong>
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Optional: Choose Preferred Driver & Their Car(s) */}
        {availableDrivers.length > 0 && (
          <div className="p-4 md:p-5 rounded-2xl border border-zinc-800 bg-zinc-900/60 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-sm font-medium">
                Preferred Driver (Optional)
              </div>
              {selectedDriver && (
                <button
                  type="button"
                  onClick={() => setSelectedDriver(null)}
                  className="text-xs text-zinc-400 hover:text-white underline"
                >
                  Clear (Auto-Assign)
                </button>
              )}
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5">
              {availableDrivers.map((d) => {
                const isAvailable = d.status === "AVAILABLE";
                const isSelected = selectedDriver?.id === d.id;
                const isMismatch =
                  selectedVehicle && !driverOwnsVehicle(d, selectedVehicle.id);

                return (
                  <button
                    key={d.id}
                    type="button"
                    disabled={!isAvailable}
                    onClick={() => handleDriverClick(d)}
                    className={`min-h-[44px] text-left p-3.5 rounded-xl border transition ${
                      !isAvailable
                        ? "border-zinc-800/60 bg-zinc-950/30 opacity-50 cursor-not-allowed"
                        : isSelected
                        ? "border-emerald-400 bg-emerald-500/10"
                        : "border-zinc-800 bg-zinc-950/60 hover:border-zinc-700"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm">{d.name}</span>
                      {isAvailable ? (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 shrink-0">
                          Available
                        </span>
                      ) : (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-500/15 text-red-400 shrink-0">
                          Unavailable
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-zinc-400 mt-1">
                      {getDriverCarNames(d)}
                    </div>
                    {isAvailable && isMismatch && (
                      <div className="text-[11px] text-amber-400 mt-1">
                        Different car — tap to call & discuss
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Mismatch Call Box */}
            {mismatchDriver && (
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-3">
                <p className="text-xs text-zinc-200">
                  <strong>{mismatchDriver.name}</strong> drives{" "}
                  <strong>{getDriverCarNames(mismatchDriver)}</strong>, but you selected{" "}
                  <strong>{selectedVehicle?.name}</strong>. You can call them directly to discuss or book their car instead.
                </p>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <a
                    href={`tel:${mismatchDriver.phone}`}
                    className="min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-emerald-500 text-black font-semibold text-xs hover:bg-emerald-400"
                  >
                    <Phone className="w-4 h-4" /> Call {mismatchDriver.name}
                  </a>
                  <button
                    type="button"
                    onClick={() => handleSwitchToDriverCar(mismatchDriver)}
                    className="min-h-[44px] px-3 rounded-xl bg-zinc-800 text-white font-medium text-xs hover:bg-zinc-700"
                  >
                    Switch to {mismatchDriver.vehicle_types?.name} & Select
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* AC / Non-AC Selector */}
        {selectedVehicle && (
          <div className="p-4 md:p-5 rounded-2xl border border-zinc-800 bg-zinc-900/60 space-y-3">
            <div className="text-sm font-medium">
              Climate Control for {selectedVehicle.name}
            </div>
            {effectiveHasAc ? (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setIsAcSelected(true)}
                  className={`min-h-[48px] flex items-center justify-center gap-2 rounded-xl border text-sm font-medium transition ${
                    isAcSelected
                      ? "border-white bg-white text-black"
                      : "border-zinc-700 text-zinc-300 hover:border-zinc-500"
                  }`}
                >
                  <Snowflake className="w-4 h-4" />
                  AC (
                  {pricingMode === "PER_DAY"
                    ? `₹${selectedVehicle.ac_per_day_rate}/day`
                    : `₹${selectedVehicle.ac_per_km_rate}/km`}
                  )
                </button>
                <button
                  type="button"
                  onClick={() => setIsAcSelected(false)}
                  className={`min-h-[48px] flex items-center justify-center gap-2 rounded-xl border text-sm font-medium transition ${
                    !isAcSelected
                      ? "border-white bg-white text-black"
                      : "border-zinc-700 text-zinc-300 hover:border-zinc-500"
                  }`}
                >
                  <Wind className="w-4 h-4" />
                  Non-AC (
                  {pricingMode === "PER_DAY"
                    ? `₹${selectedVehicle.non_ac_per_day_rate}/day`
                    : `₹${selectedVehicle.non_ac_per_km_rate}/km`}
                  )
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2.5 text-sm text-amber-400 bg-amber-500/10 border border-amber-500/20 px-4 py-3 rounded-xl">
                <Wind className="w-4 h-4 shrink-0" />
                <span>
                  This vehicle is <strong>Direct Non-AC</strong>. AC option is not available.
                </span>
              </div>
            )}

            {!selectedVehicle.fuel_included && (
              <div className="flex items-center gap-2 text-xs text-red-400 bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 rounded-xl">
                <Fuel className="w-4 h-4 shrink-0" />
                <span>
                  <strong>Note:</strong> Fuel is <strong>NOT included</strong> for{" "}
                  {selectedVehicle.name}. Customer pays fuel charges separately.
                </span>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Right: Booking Form */}
      <section className="lg:col-span-2">
        <form
          onSubmit={handleSubmit}
          className="p-5 md:p-6 rounded-2xl border border-zinc-800 bg-zinc-900/70 space-y-4"
        >
          <h2 className="text-lg font-semibold">Trip Details</h2>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Your Name</label>
              <input
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Rohan Desai"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-base md:text-sm focus:outline-none focus:border-white"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Phone Number</label>
              <input
                required
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="+91 98220..."
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-base md:text-sm focus:outline-none focus:border-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Trip Type</label>
            <select
              value={tripType}
              onChange={(e) => setTripType(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-base md:text-sm focus:outline-none focus:border-white"
            >
              <option value="LOCAL">Local Kolhapur</option>
              <option value="OUTSTATION_ONEWAY">Outstation (One-Way)</option>
              <option value="OUTSTATION_ROUNDTRIP">Outstation (Round Trip)</option>
              <option value="AIRPORT">Airport Transfer</option>
            </select>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Pickup</label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-zinc-500 absolute left-3 top-3" />
                <input
                  required
                  value={pickup}
                  onChange={(e) => setPickup(e.target.value)}
                  className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-base md:text-sm focus:outline-none focus:border-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Drop Location</label>
              <input
                required
                value={drop}
                onChange={(e) => setDrop(e.target.value)}
                placeholder="e.g. Pune / Goa"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-base md:text-sm focus:outline-none focus:border-white"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">
                Pickup Date & Time
              </label>
              <input
                type="datetime-local"
                required
                value={pickupDateTime}
                onChange={(e) => setPickupDateTime(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-base md:text-sm focus:outline-none focus:border-white"
              />
            </div>
            {pricingMode === "PER_DAY" ? (
              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Number of Days
                </label>
                <input
                  type="number"
                  min={1}
                  value={estimatedDays}
                  onChange={(e) => setEstimatedDays(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-base md:text-sm focus:outline-none focus:border-white"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Approx. Distance (km)
                </label>
                <input
                  type="number"
                  min={10}
                  value={estimatedKm}
                  onChange={(e) => setEstimatedKm(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-base md:text-sm focus:outline-none focus:border-white"
                />
              </div>
            )}
          </div>

          {/* Rough Estimate Summary */}
          <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
            <div className="flex items-center justify-between">
              <div className="text-xs text-zinc-400 space-y-0.5">
                <div>
                  {selectedVehicle?.name} (
                  {effectiveHasAc && isAcSelected ? "AC" : "Non-AC"})
                </div>
                {selectedDriver && (
                  <div className="text-emerald-400">
                    Preferred Driver: {selectedDriver.name}
                  </div>
                )}
                <div>
                  {pricingMode === "PER_DAY"
                    ? `${daysNum} day(s) × ₹${activeDayRate}/day`
                    : `~${kmNum} km × ₹${activeKmRate} + ₹${
                        selectedVehicle?.driver_bata ?? 0
                      } bata`}
                </div>
                <div
                  className={
                    selectedVehicle?.fuel_included
                      ? "text-emerald-400"
                      : "text-red-400 font-medium"
                  }
                >
                  {selectedVehicle?.fuel_included
                    ? "✓ Fuel Included"
                    : "⚠ Fuel Not Included"}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-amber-400">Rough Estimate</div>
                <div className="text-xl font-bold">
                  ~₹{estimatedFare.toLocaleString("en-IN")}
                </div>
              </div>
            </div>
            <p className="text-[11px] text-zinc-500 border-t border-zinc-800/80 pt-2">
              * Estimate only. Final distance/days and any extra km are calculated by the driver after the trip.
            </p>
          </div>

          {error && <p className="text-xs text-red-400">{error}</p>}

          <button
            type="submit"
            disabled={submitting || !selectedVehicle}
            className="w-full min-h-[48px] rounded-xl bg-white text-black font-semibold text-sm hover:bg-zinc-200 transition disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Confirming Booking...
              </>
            ) : (
              "Book Car Now"
            )}
          </button>
        </form>
      </section>
    </main>
  );
}
