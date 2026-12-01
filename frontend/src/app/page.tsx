"use client";
import Link from "next/link";
import { useState } from "react";
import Feed from "@/components/Feed";
import { useAuth } from "@/lib/auth";

export default function Home() {
  const { user } = useAuth();
  const [mine, setMine] = useState(false);

  return (
    <div>
      {!user && (
        <section className="sticker mb-6 overflow-hidden rounded-3xl bg-blue p-6 text-white sm:p-8">
          <p className="font-display text-3xl leading-tight sm:text-4xl">
            Aquí se habla <span className="rounded-lg bg-sun px-2 text-ink">de todo</span>
          </p>
          <p className="mt-3 max-w-xl font-semibold text-white/90">
            Política, pelota, barrio, empleos y cultura. Comunidades dominicanas dentro y fuera de la isla, con voz propia
            y, si quieres, en anónimo.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/register" className="btn btn-red">Crear cuenta</Link>
            <Link href="/communities" className="btn btn-white text-ink">Ver comunidades</Link>
          </div>
        </section>
      )}
      {user && (
        <div className="mb-4 flex gap-2">
          <button onClick={() => setMine(false)} className={`btn ${!mine ? "btn-red" : "btn-white"}`}>Todo KLK</button>
          <button onClick={() => setMine(true)} className={`btn ${mine ? "btn-red" : "btn-white"}`}>Mis comunidades</button>
        </div>
      )}
      <Feed
        key={mine ? "home" : "public"}
        path={mine ? "/timelines/home" : "/timelines/public"}
        defaultSort={mine ? "hot" : "new"}
        empty={
          mine ? (
            <p className="font-bold">
              Aún no sigues ninguna comunidad. <Link href="/communities" className="text-red underline">Únete a algunas</Link>.
            </p>
          ) : undefined
        }
      />
    </div>
  );
}
