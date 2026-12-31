"use client";
import { useI18n } from "@/lib/i18n-client";
import { PROVIDER_NAMES, startUrl, useProviders } from "@/lib/oauth";
import ProviderMark from "./ProviderMark";

export default function SocialButtons({ next, divider }: { next: string; divider: string }) {
  const { t } = useI18n();
  const providers = useProviders();
  if (providers.length === 0) return null;
  return (
    <>
      <div className="grid gap-2">
        {providers.map(provider => (
          <a key={provider} className="social-button" href={startUrl(provider, next ? { next } : {})}>
            <ProviderMark provider={provider} />{t("Continuar con {name}", { name: PROVIDER_NAMES[provider] })}
          </a>
        ))}
      </div>
      <p className="auth-divider">{divider}</p>
    </>
  );
}
