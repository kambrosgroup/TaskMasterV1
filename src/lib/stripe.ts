import Stripe from "stripe";
import { env } from "./env";

export const stripe = new Stripe(env.STRIPE_SECRET_KEY, {
  apiVersion: "2026-06-24.dahlia",
  typescript: true,
});

export const STRIPE_WEBHOOK_SECRET = env.STRIPE_WEBHOOK_SECRET;

export async function createStripeProductFromOutcome(outcome: {
  id: string;
  name: string;
  description?: string;
  price: number;
}) {
  const product = await stripe.products.create({
    name: outcome.name,
    description: outcome.description ?? undefined,
    metadata: { outcomeId: outcome.id },
  });

  const price = await stripe.prices.create({
    product: product.id,
    unit_amount: Math.round(outcome.price * 100), // Convert to cents
    currency: "usd",
    recurring: { interval: "month" },
  });

  return { product, price };
}

export async function createSubscription(outcome: {
  id: string;
  name: string;
  price: number;
  stripePriceId?: string;
}, customerId: string) {
  if (!outcome.stripePriceId) {
    const { price } = await createStripeProductFromOutcome(outcome);
    outcome.stripePriceId = price.id;
  }

  const subscription = await stripe.subscriptions.create({
    customer: customerId,
    items: [{ price: outcome.stripePriceId }],
    payment_behavior: "default_incomplete",
    expand: ["latest_invoice.payment_intent"],
  });

  return subscription;
}

export async function releasePayment(paymentIntentId: string, amount: number) {
  const paymentIntent = await stripe.paymentIntents.capture(paymentIntentId, {
    amount_to_capture: Math.round(amount * 100),
  });
  return paymentIntent;
}

export async function createInvoiceItem(
  customerId: string,
  amount: number,
  description: string,
  subscriptionId?: string
) {
  return stripe.invoiceItems.create({
    customer: customerId,
    amount: Math.round(amount * 100),
    currency: "usd",
    description,
    subscription: subscriptionId,
  });
}
