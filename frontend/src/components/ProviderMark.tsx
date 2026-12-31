import type { Provider } from "@/lib/oauth";

export default function ProviderMark({ provider }: { provider: Provider }) {
  if (provider === "facebook") return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="12" fill="#1877f2" />
      <path fill="#fff" d="M13.4 24v-8.6h2.8l.5-3.5h-3.3V9.7c0-1 .5-1.9 2-1.9h1.5V4.9s-1.400-.2-2.600-.2c-2.700 0-4.400 1.600-4.400 4.500v2.7H7v3.500h2.900V24z" />
    </svg>
  );
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285f4" d="M23.500 12.300c0-.8-.1-1.600-.2-2.300H12v4.500h6.500a5.600 5.600 0 0 1-2.4 3.6v3h3.900c2.3-2.1 3.5-5.2 3.5-8.8Z" />
      <path fill="#34a853" d="M12 24c3.2 0 6-1.1 8-2.900l-3.900-3c-1.100.7-2.500 1.200-4.100 1.200-3.100 0-5.800-2.100-6.7-5H1.300v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#fbbc05" d="M5.300 14.300a7.200 7.200 0 0 1 0-4.600V6.600H1.300a12 12 0 0 0 0 10.8Z" />
      <path fill="#ea4335" d="M12 4.800c1.800 0 3.3.6 4.600 1.800l3.400-3.400A11.500 11.500 0 0 0 12 0 12 12 0 0 0 1.300 6.600l4 3.100c.9-2.900 3.600-4.9 6.700-4.900Z" />
    </svg>
  );
}
