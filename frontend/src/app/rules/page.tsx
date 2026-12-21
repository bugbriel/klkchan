import PolicyPage from "@/components/PolicyPage";
import { policies } from "@/lib/policies";
export const metadata = { title: "Reglas de KLKCHAN | KLKCHAN" };
export default function Page() { return <PolicyPage policy={policies.rules} />; }
