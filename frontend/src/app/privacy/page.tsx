import PolicyPage from "@/components/PolicyPage";
import { policies } from "@/lib/policies";
export const metadata = { title: "Política de privacidad | KLKCHAN" };
export default function Page() { return <PolicyPage policy={policies.privacy} />; }
