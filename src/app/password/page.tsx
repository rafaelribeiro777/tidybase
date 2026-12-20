import { redirect } from "next/navigation";
import { KeyRound } from "lucide-react";
import { requireMember } from "@/lib/context";
import { MESSAGES } from "@/lib/i18n/config";
import { homePath } from "@/lib/permissions";
import { Providers } from "@/components/providers";
import { Card } from "@/components/ui";
import { PasswordForm } from "@/app/work/account/account-forms";

// Required password change after an administrator created the account or reset the password.
export default async function ForcedPasswordPage() {
  const m = await requireMember({ allowPasswordChange: true });
  if (!m.user.mustChangePassword) redirect(homePath(m.role));
  return (
    <Providers locale={m.locale} messages={MESSAGES[m.locale]} currency={m.company.currency} timeZone={m.company.timezone}>
      <div className="flex min-h-screen items-start justify-center px-4 pt-12 sm:pt-20">
        <div className="w-full max-w-md">
          <div className="mb-6 flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-ink text-brand-500 shadow-soft">
              <KeyRound className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-semibold text-gray-900">{m.t("auth.choosePassword")}</h1>
              <p className="text-sm text-gray-500">{m.t("auth.choosePasswordHint", { company: m.company.name })}</p>
            </div>
          </div>
          <Card>
            <PasswordForm stacked />
          </Card>
        </div>
      </div>
    </Providers>
  );
}
