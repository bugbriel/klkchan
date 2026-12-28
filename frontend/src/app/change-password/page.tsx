import { redirect } from "next/navigation";

// Enlace antiguo: el formulario vive en Ajustes.
export default function Page() { redirect("/settings/account"); }
