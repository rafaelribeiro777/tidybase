import { notFound } from "next/navigation";
import { requireCtx } from "@/lib/context";
import { isAdminRole } from "@/lib/permissions";
import { openThread } from "@/features/messaging/messages";
import { LinkButton, PageHeader } from "@/components/ui";
import { MessageThread } from "@/features/messaging/message-thread";

export async function generateMetadata() {
  const { t } = await requireCtx();
  return { title: t("nav.messages") };
}

export default async function ThreadPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  const ctx = await requireCtx();
  const thread = await openThread(ctx, userId);
  if (!thread || isAdminRole(thread.owner.role)) notFound();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        back={{ href: "/messages", label: ctx.t("nav.messages") }}
        title={thread.owner.name}
        subtitle={ctx.t(`roles.${thread.owner.role}`)}
        actions={
          thread.owner.cleanerId ? (
            <LinkButton href={`/team/${thread.owner.cleanerId}`} variant="secondary">
              {ctx.t("messages.viewProfile")}
            </LinkButton>
          ) : undefined
        }
      />
      <MessageThread messages={thread.messages} viewerIsAdmin threadUserId={userId} jobHrefPrefix="/schedule/" />
    </div>
  );
}
