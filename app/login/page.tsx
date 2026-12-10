"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { UserCheck } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setInfo("");

    if (isSignUp) {
      const { data, error: signUpErr } = await supabase.auth.signUp({
        email,
        password,
      });
      if (signUpErr) {
        setError(signUpErr.message);
        setLoading(false);
        return;
      }
      if (data.session) {
        router.push("/");
        router.refresh();
      } else {
        setInfo("Account created! Check your email to confirm or sign in.");
        setIsSignUp(false);
        setLoading(false);
      }
      return;
    }

    const { data, error: authErr } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (authErr || !data.user) {
      setError(authErr?.message || "Invalid credentials");
      setLoading(false);
      return;
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", data.user.id)
      .single();

    if (profile?.role === "ADMIN") {
      router.push("/admin");
    } else if (profile?.role === "DRIVER") {
      router.push("/driver");
    } else {
      router.push("/");
    }
    router.refresh();
  };

  return (
    <div className="max-w-sm mx-auto px-4 py-14">
      <form
        onSubmit={handleSubmit}
        className="p-6 rounded-2xl border border-zinc-800 bg-zinc-900/60 space-y-4"
      >
        <div className="flex items-center gap-2 font-semibold text-lg">
          <UserCheck className="w-5 h-5" />
          <span>{isSignUp ? "Create Customer Account" : "Sign In"}</span>
        </div>
        <p className="text-xs text-zinc-400">
          {isSignUp
            ? "Sign up to book cars and track your trips in Kolhapur."
            : "Customers, Drivers & Admin sign in here."}
        </p>

        <div>
          <label className="block text-xs text-zinc-400 mb-1">Email</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-base focus:outline-none focus:border-white"
          />
        </div>

        <div>
          <label className="block text-xs text-zinc-400 mb-1">Password</label>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-base focus:outline-none focus:border-white"
          />
        </div>

        {error && <p className="text-xs text-red-400">{error}</p>}
        {info && <p className="text-xs text-emerald-400">{info}</p>}

        <button
          type="submit"
          disabled={loading}
          className="w-full min-h-[48px] rounded-xl bg-white text-black font-semibold text-sm hover:bg-zinc-200 disabled:opacity-50"
        >
          {loading ? "Please wait..." : isSignUp ? "Create Account" : "Sign In"}
        </button>

        <button
          type="button"
          onClick={() => {
            setIsSignUp(!isSignUp);
            setError("");
          }}
          className="w-full text-center text-xs text-zinc-400 hover:text-white pt-1"
        >
          {isSignUp
            ? "Already have an account? Sign In"
            : "New customer? Create an account"}
        </button>
      </form>
    </div>
  );
}
