"use client";
import ProfileEditor from "@/components/ProfileEditor";
import { useAuth } from "@/lib/auth";
import { useAccount } from "@/lib/settings";

export default function ProfileSettings() {
  const { refresh } = useAuth();
  const account = useAccount();
  return account && <ProfileEditor key={account.id} user={account} onSaved={refresh} />;
}
