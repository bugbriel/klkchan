"use client";
import Link from "next/link";
import Feed from "@/components/Feed";
import { useAuth } from "@/lib/auth";

export default function Saved() {
  const { user, ready } = useAuth();
  if (ready && !user) return <p className="font-bold"><Link href="/login" className="text-red underline">Inicia sesión</Link> para ver tus publicaciones guardadas.</p>;
  return (
    <div>
      <h1 className="mb-5 text-3xl font-bold tracking-tight">Guardados</h1>
      {ready && user && <Feed path="/posts/saved/mine" search empty={<p className="font-bold">Todavía no has guardado nada. Usa «Guardar» en cualquier publicación.</p>} />}
    </div>
  );
}
