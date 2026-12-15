import { redirect } from "next/navigation";

export default function LegacyShortcutsSettingsPage() {
  redirect("/dashboard/settings/expense-api");
}
