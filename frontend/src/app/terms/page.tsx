import PolicyPage from "@/components/PolicyPage";
import { policies } from "@/lib/policies";
export const metadata = { title: "Acuerdo del usuario | KLKCHAN" };
export default function Page() { return <PolicyPage policy={policies.terms} />; }
