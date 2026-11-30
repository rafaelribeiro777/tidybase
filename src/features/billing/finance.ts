import { db } from "@/lib/db";
import { addDays, endOfMonth, startOfMonth } from "@/lib/dates";
import { jobPay, workedMinutes } from "@/features/team/payroll";

/**
 * Financial overview computed from real records only:
 *  - Revenue = payments recorded (cash basis), by payment date.
 *  - Outstanding = unpaid balance of sent invoices.
 *  - Estimated profit = revenue − estimated labor (completed visits × assigned cleaners' hourly cost)
 *    − recorded expenses (e.g. supply purchases). It is an estimate and labelled as such.
 */
export async function getFinancials(companyId: string, today: string) {
  const monthStart = startOfMonth(today);
  const monthEnd = endOfMonth(today);
  const [paymentsMonth, openInvoices, paidThisMonth, completedMonth, expensesMonth] = await Promise.all([
    db.payment.findMany({ where: { companyId, date: { gte: monthStart, lte: monthEnd } }, select: { amountCents: true, date: true } }),
    db.invoice.findMany({
      where: { companyId, status: "SENT" },
      select: { id: true, number: true, totalCents: true, paidCents: true, dueDate: true, customer: { select: { name: true } } },
      orderBy: { dueDate: "asc" },
    }),
    db.invoice.findMany({ where: { companyId, status: "PAID", paidAt: { gte: monthStart, lte: monthEnd } }, select: { totalCents: true } }),
    db.appointment.findMany({
      where: { companyId, status: "COMPLETED", date: { gte: monthStart, lte: monthEnd } },
      select: {
        durationMin: true,
        priceCents: true,
        timeEntries: { select: { startedAt: true, endedAt: true } },
        cleaners: { select: { payOverrideCents: true, cleaner: { select: { payType: true, hourlyCostCents: true, perJobCents: true, payPercent: true } } } },
      },
    }),
    db.expense.aggregate({ where: { companyId, date: { gte: monthStart, lte: monthEnd } }, _sum: { amountCents: true } }),
  ]);

  const revenueToday = paymentsMonth.filter((p) => p.date === today).reduce((s, p) => s + p.amountCents, 0);
  const revenueMonth = paymentsMonth.reduce((s, p) => s + p.amountCents, 0);
  const outstanding = openInvoices.reduce((s, i) => s + i.totalCents - i.paidCents, 0);
  const overdue = openInvoices.filter((i) => i.dueDate < today);
  const upcomingPayments = openInvoices.filter((i) => i.dueDate >= today && i.dueDate <= addDays(today, 14));
  // Labor = each worker's pay for each completed job (same rules as payroll).
  const laborCents = completedMonth.reduce((s, a) => {
    const worked = workedMinutes(a.timeEntries);
    return s + a.cleaners.reduce((c, x) => c + jobPay(x.cleaner, a, worked || null, x.payOverrideCents).cents, 0);
  }, 0);
  const expenseCents = expensesMonth._sum.amountCents ?? 0;

  return {
    revenueToday,
    revenueMonth,
    outstanding,
    outstandingCount: openInvoices.length,
    overdueCount: overdue.length,
    overdueCents: overdue.reduce((s, i) => s + i.totalCents - i.paidCents, 0),
    paidCount: paidThisMonth.length,
    paidCents: paidThisMonth.reduce((s, i) => s + i.totalCents, 0),
    laborCents,
    expenseCents,
    profit: revenueMonth - laborCents - expenseCents,
    upcomingPayments: upcomingPayments.slice(0, 5),
  };
}
