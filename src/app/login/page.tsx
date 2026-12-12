"use client";

import { useEffect, useState } from "react";
import { signIn } from "@/lib/auth-client";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [facilityName, setFacilityName] = useState("");
  const router = useRouter();
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/facility", { signal: controller.signal }).then(response => response.ok ? response.json() : null)
      .then(facility => { if (facility?.name) setFacilityName(facility.name); }).catch(() => {});
    return () => controller.abort();
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    
    const { data, error: signInError } = await signIn.email({
      email,
      password,
    });
    
    if (signInError) {
      setError(signInError.message || "Invalid email or password");
      setLoading(false);
      return;
    }

    const role = data?.user?.role;

    if (role === "SUPER_ADMIN") {
      router.push("/super-admin/dashboard");
    } else if (role === "ADMIN") {
      router.push("/admin/dashboard");
    } else if (role === "DOCTOR") {
      router.push("/doctor/dashboard");
    } else if (role === "RECEPTIONIST") {
      router.push("/reception/dashboard");
    } else if (role === 'PATIENT' || role === 'user') {
      router.push('/portal');
    } else if (role === 'NURSE') {
      router.push('/care');
    } else if (role === "RADIOLOGIST" || role === "RADIOLOGY_TECHNICIAN") {
      router.push("/radiology");
    } else if (role === "PHARMACIST") {
      router.push('/pharmacy');
    } else if (role === "LAB_TECHNICIAN") {
      router.push("/laboratory/tests");
    } else {
      router.push("/");
    }
    
    router.refresh();
    setLoading(false);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 dark:bg-gray-900 px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md space-y-8 bg-white dark:bg-gray-800 p-8 rounded-xl shadow-lg border border-gray-100 dark:border-gray-700">
        <div>
          <h2 className="mt-2 text-center text-3xl font-extrabold tracking-tight text-gray-900 dark:text-white">
            Sign in to your account
          </h2>
          {facilityName && <p className="mt-2 text-center font-medium text-gray-600 dark:text-gray-300">{facilityName}</p>}
          <p className="mt-2 text-center text-sm text-gray-600 dark:text-gray-400">
            Or{" "}
            <Link href="/signup" className="font-medium text-blue-600 hover:text-blue-500 dark:text-blue-400 dark:hover:text-blue-300">
              create a new account
            </Link>
          </p>
        </div>
        <form className="mt-8 space-y-6" onSubmit={handleLogin}>
          <div className="space-y-4 rounded-md shadow-sm">
            <div>
              <label htmlFor="email-address" className="sr-only">
                Email address
              </label>
              <input
                id="email-address"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="relative block w-full appearance-none rounded-lg border border-gray-300 px-3 py-3 text-gray-900 placeholder-gray-500 focus:z-10 focus:border-blue-500 focus:outline-none focus:ring-blue-500 sm:text-sm dark:border-gray-600 dark:bg-gray-700 dark:text-white dark:placeholder-gray-400"
                placeholder="Email address"
              />
            </div>
            <div>
              <label htmlFor="password" className="sr-only">
                Password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="relative block w-full appearance-none rounded-lg border border-gray-300 px-3 py-3 text-gray-900 placeholder-gray-500 focus:z-10 focus:border-blue-500 focus:outline-none focus:ring-blue-500 sm:text-sm dark:border-gray-600 dark:bg-gray-700 dark:text-white dark:placeholder-gray-400"
                placeholder="Password"
              />
            </div>
          </div>

          {error && (
            <div className="text-red-500 text-sm text-center font-medium bg-red-50 dark:bg-red-900/30 p-2 rounded-lg">
              {error}
            </div>
          )}

          <div>
            <button
              type="submit"
              disabled={loading}
              className="group relative flex w-full justify-center rounded-lg border border-transparent bg-blue-600 py-3 px-4 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:bg-blue-400 transition-colors"
            >
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </div>
        </form>
        <Link href="/reset-password" className="block text-sm text-blue-700 dark:text-blue-300">Forgot password?</Link>
      </div>
    </div>
  );
}
