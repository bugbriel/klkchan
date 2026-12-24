"use client";
import { useI18n } from "@/lib/i18n-client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { observeAd } from "@/lib/ad-visibility";
import type { Delivery } from "@/lib/ads";
import SponsoredCard from "./SponsoredCard";

function MeasuredCard({ delivery }: { delivery: Delivery }) {
  const { t } = useI18n();
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!card.current) return;
    const base = `/ads/deliveries/${delivery.delivery_id}`;
    return observeAd(card.current, {
      start: id => api(`${base}/view-start`, { method: "POST", json: { attempt_id: id } }),
      cancel: id => api(`${base}/view-cancel`, { method: "POST", json: { attempt_id: id }, keepalive: true }),
      impression: (id, fraction) => api(`${base}/events`, { method: "POST", json: {
        kind: "impression", attempt_id: id, visible_ms: 1050, visible_fraction: fraction, tab_active: true,
      } }),
    });
  }, [delivery.delivery_id]);
  const click = () => { void api(`/ads/deliveries/${delivery.delivery_id}/events`, { method: "POST", json: { kind: "click" }, keepalive: true }).catch(() => {}); };
  return <div className="my-4"><p className="mb-2 text-xs font-bold">{t("Piloto QA · saldo de prueba")}</p><div ref={card} data-testid="served-ad">
    <SponsoredCard company={delivery.company} title={delivery.title} image={delivery.image_url} imageAlt={t("Anuncio de {company}", { company: delivery.company })} destination={delivery.destination_url} onVisit={click} /></div>
  </div>;
}

export default function ServedAd({ communityId }: { communityId: number }) {
  const { user } = useAuth();
  const [delivery, setDelivery] = useState<Delivery | null>(null);
  useEffect(() => {
    let current = true;
    setDelivery(null);
    if (user) void api<{ enabled: boolean }>("/ads/availability").then(async status => {
      if (!status.enabled || !current) return;
      const received = await api<Delivery | null>("/ads/serve", { method: "POST", json: { community_id: communityId } });
      if (current) setDelivery(received);
    }).catch(() => {});
    return () => { current = false; };
  }, [user?.id, communityId]);
  return user && delivery ? <MeasuredCard key={delivery.delivery_id} delivery={delivery} /> : null;
}
