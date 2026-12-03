"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";

const MIN = 8;

export default function Settings() {
  const { user, ready, logout } = useAuth();
  const router = useRouter();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!ready) return null;
  if (!user) return <p className="font-bold"><Link href="/login" className="text-red underline">Inicia sesión</Link> para ver tus ajustes.</p>;

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setDone(false);
    if (next.length < MIN) return setErr(`La nueva contraseña debe tener al menos ${MIN} caracteres.`);
    if (next !== repeat) return setErr("Las contraseñas nuevas no coinciden.");
    if (next === current) return setErr("La nueva contraseña debe ser distinta de la actual.");
    setBusy(true);
    try {
      await api("/auth/password", { method: "POST", json: { current_password: current, new_password: next } });
      setCurrent(""); setNext(""); setRepeat(""); setDone(true);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "No se pudo cambiar la contraseña.");
    }
    setBusy(false);
  }

  async function signOut() {
    await logout();
    router.push("/");
  }

  return (
    <div className="mx-auto max-w-md space-y-5">
      <h1 className="font-display text-3xl">Ajustes</h1>

      <form onSubmit={submit} className="sticker space-y-3 rounded-2xl bg-white p-6">
        <h2 className="font-display text-xl">Cambiar contraseña</h2>
        <p className="text-sm text-muted">Al cambiarla se cierra tu sesión en los demás dispositivos. En este sigues dentro.</p>
        {/* Campo oculto para que el gestor de contraseñas sepa de qué cuenta es */}
        <input type="text" name="username" autoComplete="username" value={user.username} readOnly hidden />
        <label className="block font-bold">Contraseña actual
          <input className="field mt-1 font-normal" type="password" required autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </label>
        <label className="block font-bold">Nueva contraseña
          <input className="field mt-1 font-normal" type="password" required minLength={MIN} maxLength={128} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
          <span className="mt-1 block text-xs font-normal text-muted">Mínimo {MIN} caracteres.</span>
        </label>
        <label className="block font-bold">Repite la nueva contraseña
          <input className="field mt-1 font-normal" type="password" required autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} />
        </label>
        {err && <p className="font-bold text-red" role="alert">{err}</p>}
        {done && <p className="font-bold text-blue" role="status">Listo: contraseña cambiada y las otras sesiones cerradas.</p>}
        <button className="btn btn-red w-full" disabled={busy}>{busy ? "Guardando…" : "Cambiar contraseña"}</button>
      </form>

      <section className="sticker space-y-3 rounded-2xl bg-white p-6">
        <h2 className="font-display text-xl">Sesión</h2>
        <p className="text-sm text-muted">Cierra la sesión solo en este dispositivo.</p>
        <button type="button" onClick={signOut} className="btn btn-white w-full">Salir</button>
      </section>
    </div>
  );
}
