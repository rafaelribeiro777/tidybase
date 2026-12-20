import Link from "next/link";
import { notFound } from "next/navigation";
import { Archive, ArchiveRestore, BadgeCheck, CalendarClock, CalendarPlus, Check, CheckCircle2, FilePlus2, KeyRound, Mail, MapPinned, MessageCircle, Pencil, Phone, ReceiptText, UserCheck, UserX } from "lucide-react";
import { db } from "@/lib/db";
import { requireCtx } from "@/lib/context";
import { geocodingAvailable } from "@/features/customers/geocode";
import { LOCALE_NAMES, toLocale } from "@/lib/i18n/config";
import { APPOINTMENT_TONES, INVOICE_TONES, QUOTE_TONES, describeRecurrence, invoiceStatus, quoteStatus } from "@/lib/status";
import { HOME_ACCESS_FIELDS, parseJson } from "@/features/portal/portal-constants";
import { setCustomerArchived } from "@/features/customers/customer-actions";
import { confirmAccountLink, reviewAddressChange, separateAccount, setPortalAccess } from "@/features/portal/portal-admin-actions";
import { logHomeAccessView, readHomeAccess } from "@/features/customers/home-access";
import { ActionButton } from "@/components/form";
import { Badge, Card, DL, LinkButton, Notice, PageHeader, Stat } from "@/components/ui";
import { PropertyManager } from "./property-manager";
import { HomeAccessAdmin, SupervisorSelect } from "./portal-panels";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireCtx();
  const c = await db.customer.findFirst({ where: { id, companyId: ctx.companyId }, select: { name: true } });
  return { title: c?.name ?? ctx.t("nav.customers") };
}

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireCtx();
  const { t, fmt, today } = ctx;
  const c = await db.customer.findFirst({
    where: { id, companyId: ctx.companyId },
    include: {
      serviceType: true,
      properties: { where: { archived: false }, orderBy: { createdAt: "asc" } },
      series: { where: { active: true }, include: { property: true } },
      appointments: { orderBy: [{ date: "desc" }, { startTime: "desc" }], include: { property: true, serviceType: true }, take: 200 },
      invoices: { orderBy: { number: "desc" }, include: { payments: { orderBy: { date: "desc" } } } },
      quotes: { orderBy: { number: "desc" }, take: 10 },
      account: true,
      addressChanges: { orderBy: { createdAt: "desc" }, take: 10 },
      scheduleRequests: { where: { status: "PENDING" }, include: { appointment: { select: { id: true, date: true, startTime: true } } } },
      conversations: { select: { id: true }, take: 1, orderBy: { lastMessageAt: "desc" } },
    },
  });
  if (!c) notFound();
  const supervisors = await db.cleaner.findMany({ where: { companyId: ctx.companyId, position: "SUPERVISOR", active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } });
  // Household instructions (decrypted for admins; each view is recorded in the audit log).
  const access = await Promise.all(c.properties.map(async (p) => ({ p, data: await readHomeAccess(p.id) })));
  for (const a of access) if (a.data) await logHomeAccessView(ctx.companyId, { type: "USER", id: ctx.user.id, name: ctx.user.name }, a.p.id);
  const accessLog = await db.auditLog.findMany({
    where: { companyId: ctx.companyId, entityType: "property", entityId: { in: c.properties.map((p) => p.id) }, action: { in: ["homeAccess.viewed", "homeAccess.updated"] } },
    orderBy: { createdAt: "desc" },
    take: 8,
  });
  const pendingChanges = c.addressChanges.filter((ch) => ch.status === "PENDING");
  const prefServices = parseJson<string[]>(c.preferredServices, []);

  const upcoming = c.appointments.filter((a) => a.date >= today && a.status === "SCHEDULED").reverse().slice(0, 5);
  const history = c.appointments.filter((a) => a.date < today || a.status !== "SCHEDULED").slice(0, 10);
  const outstanding = c.invoices.filter((i) => i.status === "SENT").reduce((s, i) => s + i.totalCents - i.paidCents, 0);
  const lifetime = c.invoices.reduce((s, i) => s + i.paidCents, 0);
  const payments = c.invoices.flatMap((i) => i.payments.map((p) => ({ ...p, invoiceNumber: i.number, invoiceId: i.id }))).sort((a, b) => (a.date < b.date ? 1 : -1));
  const completedCount = c.appointments.filter((a) => a.status === "COMPLETED").length;

  return (
    <div>
      <PageHeader
        back={{ href: "/customers", label: t("nav.customers") }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {c.name}
            {c.archived && <Badge>{t("customers.archivedBadge")}</Badge>}
          </span>
        }
        subtitle={t("customers.since", { date: fmt.date(c.createdAt.toISOString().slice(0, 10)) })}
        actions={
          <>
            <LinkButton href={`/schedule/new?customerId=${c.id}`} icon={CalendarPlus}>
              {t("customers.scheduleCleaning")}
            </LinkButton>
            <LinkButton href={`/quotes/new?customerId=${c.id}`} variant="secondary" icon={FilePlus2}>
              {t("quotes.create")}
            </LinkButton>
            <LinkButton href={`/invoices/new?customerId=${c.id}`} variant="secondary" icon={ReceiptText}>
              {t("invoices.create")}
            </LinkButton>
            <LinkButton href={`/customers/${c.id}/edit`} variant="ghost" icon={Pencil}>
              {t("common.edit")}
            </LinkButton>
          </>
        }
      />

      {c.archived && (
        <div className="mb-4">
          <Notice tone="warn">{t("customers.archivedNotice")}</Notice>
        </div>
      )}

      {c.account && !c.account.verified && (
        <div className="mb-4">
          <Notice tone="warn">
            <p className="font-medium">{t("cadmin.account.pendingTitle")}</p>
            <p className="mt-1">{t("cadmin.account.pendingText", { name: c.account.name, phone: c.account.phone, email: c.account.email ?? "—" })}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <ActionButton action={confirmAccountLink} fields={{ customerId: c.id }} variant="primary" icon={<UserCheck className="h-4 w-4" />} confirm={t("cadmin.account.confirmQuestion")}>
                {t("cadmin.account.confirm")}
              </ActionButton>
              <ActionButton action={separateAccount} fields={{ customerId: c.id }} icon={<UserX className="h-4 w-4" />} confirm={t("cadmin.account.separateQuestion")}>
                {t("cadmin.account.separate")}
              </ActionButton>
            </div>
          </Notice>
        </div>
      )}

      {pendingChanges.map((ch) => (
        <div key={ch.id} className="mb-4">
          <Notice tone="warn">
            <p className="font-medium">{t("cadmin.address.title", { date: fmt.dateTime(ch.createdAt) })}</p>
            <p className="mt-1">
              {t("cadmin.address.from")}: {ch.oldAddress}
              <br />
              {t("cadmin.address.to")}: <strong>{ch.newAddress}</strong>
            </p>
            {ch.flaggedCount > 0 ? (
              <>
                <p className="mt-1">{t("cadmin.address.flagged", { count: ch.flaggedCount })}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <ActionButton action={reviewAddressChange} fields={{ id: ch.id, decision: "APPLY" }} variant="primary" icon={<MapPinned className="h-4 w-4" />} confirm={t("cadmin.address.applyConfirm", { count: ch.flaggedCount })}>
                    {t("cadmin.address.apply")}
                  </ActionButton>
                  <ActionButton action={reviewAddressChange} fields={{ id: ch.id, decision: "KEEP" }}>
                    {t("cadmin.address.keep")}
                  </ActionButton>
                </div>
              </>
            ) : (
              <div className="mt-3">
                <ActionButton action={reviewAddressChange} fields={{ id: ch.id, decision: "KEEP" }} icon={<Check className="h-4 w-4" />}>
                  {t("cadmin.address.acknowledge")}
                </ActionButton>
              </div>
            )}
          </Notice>
        </div>
      ))}

      {c.scheduleRequests.length > 0 && (
        <div className="mb-4">
          <Notice tone="warn">
            <p className="font-medium">{t("cadmin.schedule.pendingTitle", { count: c.scheduleRequests.length })}</p>
            <ul className="mt-1 space-y-0.5">
              {c.scheduleRequests.map((r) => (
                <li key={r.id}>
                  <Link href={`/schedule/${r.appointment.id}`} className="underline">
                    {t(`portal.schedule.request.${r.kind}`)} · {fmt.date(r.appointment.date)} {fmt.time(r.appointment.startTime)}
                  </Link>
                </li>
              ))}
            </ul>
          </Notice>
        </div>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("customers.outstanding")} value={fmt.money(outstanding)} tone={outstanding > 0 ? "warn" : "default"} icon={ReceiptText} />
        <Stat label={t("customers.lifetimePaid")} value={fmt.money(lifetime)} icon={BadgeCheck} />
        <Stat label={t("customers.completedVisits")} value={completedCount} icon={CheckCircle2} />
        <Stat label={t("customers.nextVisit")} value={upcoming[0] ? fmt.dayMonth(upcoming[0].date) : "—"} hint={upcoming[0] ? fmt.time(upcoming[0].startTime) : undefined} icon={CalendarClock} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title={t("customers.properties")}>
            <PropertyManager customerId={c.id} properties={c.properties} geocoding={geocodingAvailable()} />
          </Card>

          <Card
            title={
              <span className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-orange-600" /> {t("portal.access.title")}
              </span>
            }
          >
            <p className="mb-3 text-xs text-gray-500">{t("cadmin.access.help")}</p>
            <div className="space-y-3">
              {access.map(({ p, data }) => (
                <HomeAccessAdmin
                  key={p.id}
                  propertyId={p.id}
                  label={p.label ? `${p.label} — ${p.street}` : p.street}
                  values={Object.fromEntries(HOME_ACCESS_FIELDS.filter((f) => data?.[f]).map((f) => [f, data![f] as string]))}
                  updated={data?._updatedAt ? t("cadmin.access.updated", { date: fmt.dateTime(data._updatedAt), by: data._updatedBy ?? t("customers.customer") }) : null}
                />
              ))}
            </div>
            {accessLog.length > 0 && (
              <details className="mt-3 text-xs text-gray-600">
                <summary className="cursor-pointer font-medium">{t("cadmin.access.log")}</summary>
                <ul className="mt-2 space-y-1">
                  {accessLog.map((l) => (
                    <li key={l.id}>
                      {fmt.dateTime(l.createdAt)} · {l.actorName ?? "—"} · {t(`cadmin.access.actions.${l.action === "homeAccess.viewed" ? "viewed" : "updated"}`)}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </Card>

          <Card
            title={t("customers.upcoming")}
            actions={
              <Link href={`/schedule/new?customerId=${c.id}`} className="text-sm text-brand-700 hover:underline">
                + {t("common.add")}
              </Link>
            }
            padded={false}
          >
            {upcoming.length === 0 ? (
              <p className="px-5 py-4 text-sm text-gray-500">{t("customers.noUpcoming")}</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {upcoming.map((a) => (
                  <li key={a.id}>
                    <Link href={`/schedule/${a.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-gray-50">
                      <div className="text-sm">
                        <p className="font-medium text-gray-900">
                          {fmt.date(a.date)} · {fmt.time(a.startTime)}
                        </p>
                        <p className="text-gray-500">
                          {a.serviceType?.name ?? "—"} · {a.property.street}
                        </p>
                      </div>
                      <span className="text-sm tabular-nums text-gray-700">{fmt.money(a.priceCents)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title={t("customers.history")} padded={false}>
            {history.length === 0 ? (
              <p className="px-5 py-4 text-sm text-gray-500">{t("customers.noHistory")}</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {history.map((a) => (
                  <li key={a.id}>
                    <Link href={`/schedule/${a.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-gray-50">
                      <div className="text-sm">
                        <p className="font-medium text-gray-900">{fmt.date(a.date)}</p>
                        <p className="text-gray-500">{a.serviceType?.name ?? "—"}</p>
                      </div>
                      <Badge tone={APPOINTMENT_TONES[a.status]}>{t(`status.appointment.${a.status}`)}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title={t("customers.invoices")} padded={false}>
            {c.invoices.length === 0 ? (
              <p className="px-5 py-4 text-sm text-gray-500">{t("invoices.empty")}</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {c.invoices.map((i) => {
                  const st = invoiceStatus(i, today);
                  return (
                    <li key={i.id}>
                      <Link href={`/invoices/${i.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-gray-50">
                        <div className="text-sm">
                          <p className="font-medium text-gray-900">{t("invoices.invoiceNumber", { number: i.number })}</p>
                          <p className="text-gray-500">{t("invoices.dueOn", { date: fmt.date(i.dueDate) })}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-sm tabular-nums">{fmt.money(i.totalCents)}</span>
                          <Badge tone={INVOICE_TONES[st]}>{t(`status.invoice.${st}`)}</Badge>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title={t("customers.contact")}>
            <div className="space-y-2 text-sm">
              {c.phone && (
                <a href={`tel:${c.phone}`} className="flex items-center gap-2 text-gray-800 hover:underline">
                  <Phone className="h-4 w-4 text-gray-400" /> {c.phone}
                </a>
              )}
              {c.email && (
                <a href={`mailto:${c.email}`} className="flex items-center gap-2 break-all text-gray-800 hover:underline">
                  <Mail className="h-4 w-4 text-gray-400" /> {c.email}
                </a>
              )}
              <p className="text-gray-600">
                {t("customers.language")}: {LOCALE_NAMES[toLocale(c.locale)]}
              </p>
            </div>
          </Card>

          <Card title={t("cadmin.account.title")}>
            <div className="space-y-4 text-sm">
              {c.account ? (
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gray-100 text-gray-500">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {c.account.photoKey ? <img src={`/api/portal/avatar/${c.account.id}`} alt="" className="h-full w-full object-cover" /> : c.account.name.charAt(0)}
                  </span>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2">
                      <Badge tone={!c.account.active ? "gray" : c.account.verified ? "green" : "orange"}>
                        {!c.account.active ? t("cadmin.account.disabledBadge") : c.account.verified ? t("cadmin.account.verified") : t("cadmin.account.pendingShort")}
                      </Badge>
                      {c.status === "LEAD" && <Badge tone="ink">{t("cadmin.lead")}</Badge>}
                    </p>
                    <p className="mt-1 text-gray-600">{t("cadmin.account.lastLogin", { date: c.account.lastLoginAt ? fmt.dateTime(c.account.lastLoginAt) : "—" })}</p>
                    <div className="mt-2">
                      <ActionButton action={setPortalAccess} fields={{ customerId: c.id, active: c.account.active ? "false" : "true" }} variant="ghost" confirm={c.account.active ? t("cadmin.account.disableConfirm") : undefined}>
                        {c.account.active ? t("cadmin.account.disable") : t("cadmin.account.enable")}
                      </ActionButton>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-gray-600">{t("cadmin.account.none")}</p>
              )}
              <SupervisorSelect customerId={c.id} current={c.supervisorId} supervisors={supervisors} />
              {c.conversations[0] && (
                <Link href={`/messages/customers/${c.conversations[0].id}`} className="inline-flex items-center gap-1 text-brand-700 hover:underline">
                  <MessageCircle className="h-4 w-4" /> {t("cadmin.openConversation")}
                </Link>
              )}
            </div>
          </Card>

          {(c.preferredFrequency || prefServices.length > 0 || c.servicePreferences) && (
            <Card title={t("cadmin.preferences")}>
              <DL
                items={[
                  { label: t("portal.profile.preferredFrequency"), value: c.preferredFrequency ? t(`portal.frequencies.${c.preferredFrequency}`) : null },
                  { label: t("portal.profile.preferredServices"), value: prefServices.map((s) => t(`portal.cleaningTypes.${s}`)).join(", ") },
                  { label: t("portal.profile.otherPreferences"), value: c.servicePreferences },
                ]}
              />
            </Card>
          )}

          {c.addressChanges.some((ch) => ch.status !== "PENDING") && (
            <Card title={t("cadmin.address.history")}>
              <ul className="space-y-2 text-xs text-gray-600">
                {c.addressChanges
                  .filter((ch) => ch.status !== "PENDING")
                  .map((ch) => (
                    <li key={ch.id}>
                      <span className="text-gray-900">{fmt.dateTime(ch.createdAt)}</span> · {ch.oldAddress} → {ch.newAddress} · {t(`cadmin.address.status.${ch.status}`)}
                      {ch.reviewedByName && ` (${ch.reviewedByName})`}
                    </li>
                  ))}
              </ul>
            </Card>
          )}

          <Card title={t("customers.business")}>
            <DL
              items={[
                { label: t("customers.defaultService"), value: c.serviceType?.name },
                { label: t("customers.standardPrice"), value: c.standardPriceCents != null ? fmt.money(c.standardPriceCents) : null },
                { label: t("customers.internalNotes"), value: c.notes },
              ]}
            />
          </Card>

          <Card title={t("customers.recurringSchedule")}>
            {c.series.length === 0 ? (
              <p className="text-sm text-gray-500">{t("customers.noRecurring")}</p>
            ) : (
              <ul className="space-y-3 text-sm">
                {c.series.map((s) => (
                  <li key={s.id}>
                    <p className="font-medium text-gray-900">
                      {describeRecurrence(t, s)} · {fmt.time(s.startTime)}
                    </p>
                    <p className="text-gray-500">
                      {s.property.street} · {fmt.money(s.priceCents)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title={t("customers.payments")}>
            {payments.length === 0 ? (
              <p className="text-sm text-gray-500">{t("customers.noPayments")}</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {payments.slice(0, 10).map((p) => (
                  <li key={p.id} className="flex justify-between gap-2">
                    <span className="text-gray-600">
                      {fmt.date(p.date)} · {t(`payments.methods.${p.method}`)}
                    </span>
                    <span className="tabular-nums text-gray-900">{fmt.money(p.amountCents)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title={t("customers.quotes")}>
            {c.quotes.length === 0 ? (
              <p className="text-sm text-gray-500">{t("quotes.empty")}</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {c.quotes.map((q) => {
                  const st = quoteStatus(q, today);
                  return (
                    <li key={q.id} className="flex items-center justify-between gap-2">
                      <Link href={`/quotes/${q.id}`} className="text-gray-800 hover:underline">
                        {t("quotes.quoteNumber", { number: q.number })} · {fmt.money(q.totalCents)}
                      </Link>
                      <Badge tone={QUOTE_TONES[st]}>{t(`status.quote.${st}`)}</Badge>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <ActionButton
            action={setCustomerArchived}
            fields={{ id: c.id, archived: c.archived ? "false" : "true" }}
            variant="ghost"
            icon={c.archived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
            confirm={c.archived ? undefined : t("customers.archiveConfirm")}
          >
            {c.archived ? t("customers.restore") : t("customers.archive")}
          </ActionButton>
        </div>
      </div>
    </div>
  );
}
