import { PasswordRecovery } from "@/app/customer/(auth)/password-recovery";

export const metadata = { referrer: "no-referrer" as const };

export default function Page() { return <PasswordRecovery experience="business" mode="request" />; }
