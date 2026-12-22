"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { readingEnabled, setReading } from "@/lib/reading";
import Feed from "./Feed";

export default function ForYou() {
  const { user } = useAuth();
  const [on, setOn] = useState<boolean | null>(null);
  const [version, setVersion] = useState(0);
  const [notice, setNotice] = useState("");
  useEffect(() => { if (user) setOn(readingEnabled(user.username)); }, [user]);
  if (!user || on === null) return null;

  function toggle(next: boolean) {
    setReading(user!.username, next);
    setOn(next); setNotice(""); setVersion(v => v + 1);
  }
  async function forget() {
    try { await api("/reads", { method: "DELETE" }); setNotice("Historial borrado."); setVersion(v => v + 1); }
    catch { setNotice("No se pudo borrar el historial."); }
  }

  return (
    <div>
      <div className="panel mb-4 text-sm">
        <p className="mb-2"><Link href="/privacy#lectura" className="underline">Qué guardamos y para qué</Link></p>
        {on ? (
          <p>Esta pestaña se ordena según cuánto tiempo miras cada publicación.{" "}
            <button onClick={() => toggle(false)} className="font-bold underline">Desactivar</button>{" · "}
            <button onClick={forget} className="font-bold underline">Borrar mi historial</button></p>
        ) : (
          <>
            <p>Para recomendarte contenido, KLKChan puede guardar cuánto tiempo miras cada publicación. Solo se usa para ordenar tu pestaña y puedes borrarlo cuando quieras.</p>
            <button onClick={() => toggle(true)} className="btn btn-red mt-3">Activar recomendaciones</button>{" "}
            <button onClick={forget} className="btn btn-white mt-3">Borrar mi historial</button>
          </>
        )}
        {notice && <p role="status" className="mt-2 text-muted">{notice}</p>}
      </div>
      <Feed key={version} path="/timelines/for-you" search />
    </div>
  );
}
