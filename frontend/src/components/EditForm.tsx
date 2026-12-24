"use client";
import { useI18n } from "@/lib/i18n-client";
import { useState, type FormEvent } from "react";
import TextEditor from "./TextEditor";

export default function EditForm({ title, body, spoiler, bodyRequired = false, onSave, onCancel }: {
  title?: string; body: string; spoiler?: boolean; bodyRequired?: boolean;
  onSave: (values: { title?: string; body: string; is_spoiler?: boolean }) => Promise<void>; onCancel: () => void;
}) {
  const { t } = useI18n();
  const [newTitle, setTitle] = useState(title ?? "");
  const [newBody, setBody] = useState(body);
  const [newSpoiler, setSpoiler] = useState(spoiler);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const invalid = (title !== undefined && newTitle.trim().length < 3) || (bodyRequired && !newBody.trim());

  async function submit(e: FormEvent) {
    e.preventDefault(); setError(""); setBusy(true);
    try { await onSave({ title: title === undefined ? undefined : newTitle, body: newBody, is_spoiler: newSpoiler }); }
    catch (err) { setError((err as Error).message); setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="mt-2 space-y-2">
      {title !== undefined && <input className="field" aria-label={t("Título")} value={newTitle} maxLength={200} required onChange={e => setTitle(e.target.value)} />}
      <TextEditor label={t("Texto")} hideLabel rows={bodyRequired ? 3 : 6} maxLength={bodyRequired ? 10000 : 20000} value={newBody} onChange={setBody} autoFocus />
      {spoiler !== undefined && (
        <label className="flex items-center gap-2 text-sm font-bold">
          <input type="checkbox" checked={!!newSpoiler} onChange={e => setSpoiler(e.target.checked)} /> {t("Marcar como spoiler")}
        </label>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-red" disabled={busy || invalid}>{t(busy ? "Guardando…" : "Guardar cambios")}</button>
        <button type="button" className="btn btn-white" onClick={onCancel} disabled={busy}>{t("Cancelar")}</button>
        {error && <span role="alert" className="text-sm font-bold text-red">{error}</span>}
      </div>
    </form>
  );
}
