export type Company = { id: number; name: string; balance_credits: number };
export type Campaign = {
  id: number; company_id: number; company: string; title: string; image_url: string; destination_url: string;
  community_ids: number[]; starts_at: string; ends_at: string; budget_credits: number; spent_credits: number;
  status: "draft" | "pending" | "approved" | "paused" | "rejected"; revision: number; review_note: string | null;
};
export type Metrics = { impressions: number; unique_accounts: number; clicks: number; charged_accounts: number; spent_credits: number; budget_credits: number };
export type Delivery = { delivery_id: string; company: string; title: string; image_url: string; destination_url: string; expires_at: string };
export const statusLabel: Record<Campaign["status"], string> = { draft: "Borrador", pending: "En revisión", approved: "Aprobada", paused: "Pausada", rejected: "Rechazada" };
