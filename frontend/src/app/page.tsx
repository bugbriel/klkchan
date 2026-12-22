"use client";
import Link from "next/link";
import { useState } from "react";
import Feed from "@/components/Feed";
import ForYou from "@/components/ForYou";
import { useAuth } from "@/lib/auth";
import { useCommunitiesVersion } from "@/lib/communities";
import Icon from "@/components/Icon";

export default function Home() {
  const { user } = useAuth();
  const [scope, setScope] = useState<"all" | "mine" | "you">("all");
  const mine = scope === "mine";
  const version = useCommunitiesVersion();

  return (
    <div>
      <h1 className="mb-5 text-3xl font-bold tracking-tight">Inicio</h1>
      {user && (
        <Link href="/submit" className="composer" aria-label="Crear publicación">
          <span className="composer-avatar" aria-hidden="true">{user.username[0].toUpperCase()}</span>
          <span className="composer-input">Crear publicación</span>
          <Icon name="image" aria-hidden="true" /><Icon name="link" aria-hidden="true" />
        </Link>
      )}
      {user && (
        <div className="mb-4 flex gap-2">
          <button onClick={() => setScope("all")} aria-pressed={scope === "all"} className="scope-button">Todo KLK</button>
          <button onClick={() => setScope("you")} aria-pressed={scope === "you"} className="scope-button">Para ti</button>
          <button onClick={() => setScope("mine")} aria-pressed={mine} className="scope-button">Mis comunidades</button>
        </div>
      )}
      {user && scope === "you" ? <ForYou /> : <Feed
        key={user && mine ? `home-${version}` : "public"}
        path={user && mine ? "/timelines/home" : "/timelines/public"}
        defaultSort={user && mine ? "hot" : "new"}
        empty={
          mine ? (
            <p className="font-bold">
              Aún no sigues ninguna comunidad. <Link href="/communities" className="text-red underline">Únete a algunas</Link>.
            </p>
          ) : undefined
        }
      />}
    </div>
  );
}
