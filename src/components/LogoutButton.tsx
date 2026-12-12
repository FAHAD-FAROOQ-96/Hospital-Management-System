"use client";

import { signOut } from "@/lib/auth-client";
import { useRouter } from "next/navigation";

export default function LogoutButton({ className }: { className?: string } = {}) {
  const router = useRouter();

  const handleLogout = async () => {
    await signOut({
      fetchOptions: {
        onSuccess: () => {
          router.push("/");
          router.refresh();
        }
      }
    });
  };

  return (
    <button
      onClick={handleLogout}
      className={className ?? "inline-flex items-center justify-center px-8 py-4 text-base font-medium rounded-md text-red-700 bg-red-100 hover:bg-red-200 shadow-lg hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1"}
    >
      Logout
    </button>
  );
}
