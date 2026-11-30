// Payment-provider architecture (prepared for Stripe and similar services).
//
// The customer portal never talks to a provider directly: it asks this registry whether a method
// can be paid online. Today NO provider is implemented, so card / Apple Pay / in-app payments are
// shown as "not available online yet" and nothing is ever charged or simulated. Manual methods
// (Zelle, other) work through payment submissions that a manager must confirm.
//
// To add a provider: implement PaymentProvider in this folder (e.g. stripe.ts), register it in
// PROVIDERS, and set `implemented: true` once createCheckout + webhook handling are real.
// Card numbers and security codes must never reach this app: use the provider's hosted checkout
// or client-side elements, and store only the provider's payment/customer IDs
// (Payment.externalId, Payment.source).
import type { PaymentMethodKind } from "@/features/portal/portal-constants";

export type CheckoutRequest = {
  companyId: string;
  invoiceId: string;
  amountCents: number;
  currency: string;
  customerEmail?: string | null;
  successUrl: string;
  cancelUrl: string;
};

export interface PaymentProvider {
  id: string;
  name: string;
  /** Methods this provider can take when connected. */
  methods: PaymentMethodKind[];
  /** True once real checkout + webhook confirmation exist in code. */
  implemented: boolean;
  /** True when the provider's credentials are configured on the server. */
  configured(): boolean;
  /** Starts a hosted checkout and returns the URL to send the customer to. */
  createCheckout(req: CheckoutRequest): Promise<{ url: string }>;
}

const stripe: PaymentProvider = {
  id: "stripe",
  name: "Stripe",
  methods: ["CARD", "APPLE_PAY", "IN_APP"],
  implemented: false,
  configured: () => !!process.env.STRIPE_SECRET_KEY,
  async createCheckout() {
    throw new Error("Stripe checkout is not implemented yet");
  },
};

export const PROVIDERS: PaymentProvider[] = [stripe];

/** The provider that can take this method online right now, or null. */
export function providerFor(kind: PaymentMethodKind): PaymentProvider | null {
  return PROVIDERS.find((p) => p.implemented && p.configured() && p.methods.includes(kind)) ?? null;
}

export function onlinePaymentsAvailable() {
  return PROVIDERS.some((p) => p.implemented && p.configured());
}
