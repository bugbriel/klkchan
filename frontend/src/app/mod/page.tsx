"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

// La cola de moderación vive ahora dentro del panel de administración.
export default function ModRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace("/admin/moderation"); }, [router]);
  return <p className="text-muted" role="status">Redirigiendo a moderación…</p>;
}
