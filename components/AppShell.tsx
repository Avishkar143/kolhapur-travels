"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { Car, PhoneCall, ShieldCheck, LogIn, LogOut, History } from "lucide-react";

type Role = "ADMIN" | "DRIVER" | "CUSTOMER" | null;

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [role, setRole] = useState<Role>(null);

  useEffect(() => {
    const loadRole = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setRole(null);
        return;
      }
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();
      setRole((profile?.role as Role) || "CUSTOMER");
    };

    loadRole();
    const { data: listener } = supabase.auth.onAuthStateChange(() => loadRole());
    return () => listener.subscription.unsubscribe();
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setRole(null);
    router.push("/login");
  };

  const navItems = [
    { href: "/", label: "Book Car", icon: Car },
    ...(role === "CUSTOMER" ? [{ href: "/my-bookings", label: "My Trips", icon: History }] : []),
    ...(role === "DRIVER" ? [{ href: "/driver", label: "Driver", icon: PhoneCall }] : []),
    ...(role === "ADMIN" ? [{ href: "/admin", label: "Admin", icon: ShieldCheck }] : []),
  ];

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      <header className="hidden md:flex sticky top-0 z-40 border-b border-zinc-800 bg-zinc-950/90 backdrop-blur px-6 py-4 items-center justify-between">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight text-lg">
          <Car className="w-5 h-5 text-white" />
          <span>Kolhapur Travels</span>
        </Link>
        <nav className="flex items-center gap-2">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`px-3.5 py-2 rounded-lg text-sm font-medium transition ${
                pathname === item.href
                  ? "bg-white text-black"
                  : "text-zinc-400 hover:text-white hover:bg-zinc-900"
              }`}
            >
              {item.label}
            </Link>
          ))}
          {role ? (
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm text-zinc-400 hover:text-white hover:bg-zinc-900"
            >
              <LogOut className="w-4 h-4" /> Logout
            </button>
          ) : (
            <Link
              href="/login"
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm text-zinc-400 hover:text-white hover:bg-zinc-900"
            >
              <LogIn className="w-4 h-4" /> Login
            </Link>
          )}
        </nav>
      </header>

      <header className="md:hidden sticky top-0 z-40 border-b border-zinc-800 bg-zinc-950/95 backdrop-blur px-4 py-3 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2 font-semibold text-base">
          <Car className="w-5 h-5 text-white" />
          <span>Kolhapur Travels</span>
        </Link>
        {role ? (
          <button onClick={handleLogout} className="text-xs text-zinc-400">
            Logout
          </button>
        ) : (
          <Link href="/login" className="text-xs text-zinc-400">
            Login
          </Link>
        )}
      </header>

      <div className="flex-1 pb-20 md:pb-0">{children}</div>

      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 border-t border-zinc-800 bg-zinc-950/95 backdrop-blur pb-[env(safe-area-inset-bottom)]">
        <div className="flex justify-around">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center py-2.5 px-4 gap-1 text-[11px] font-medium ${
                  active ? "text-white" : "text-zinc-500"
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
