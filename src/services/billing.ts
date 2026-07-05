import { prisma } from "@/lib/prisma";
import { SubscriptionStatus, PaymentStatus } from "@/generated/prisma";
import { createInvoiceItem } from "@/lib/stripe";
import { addJob } from "@/lib/queue";

export async function runBillingCycle() {
  const activeSubscriptions = await prisma.subscription.findMany({
    where: { status: SubscriptionStatus.ACTIVE },
    include: { user: true, outcome: true, payments: true },
  });

  const results = [];
  for (const subscription of activeSubscriptions) {
    try {
      // Create pending payment record
      const payment = await prisma.payment.create({
        data: {
          subscriptionId: subscription.id,
          amount: subscription.outcome.price,
          status: PaymentStatus.PENDING,
        },
      });

      // Create Stripe invoice item (if Stripe customer exists)
      if (subscription.user.profile && (subscription.user.profile as Record<string, unknown>).stripeCustomerId) {
        const stripeCustomerId = (subscription.user.profile as Record<string, unknown>).stripeCustomerId as string;
        await createInvoiceItem(
          stripeCustomerId,
          Number(subscription.outcome.price),
          `Monthly subscription: ${subscription.outcome.name}`,
          subscription.stripeSubscriptionId || undefined
        );
      }

      // Notify client
      await addJob("notifications", "notify-client", {
        userId: subscription.userId,
        eventTrigger: "billing_invoice",
        variables: {
          totalAmount: `$${subscription.outcome.price}`,
          billingPeriod: new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" }),
          appUrl: process.env.NEXT_PUBLIC_APP_URL,
        },
      });

      results.push({ subscriptionId: subscription.id, paymentId: payment.id, success: true });
    } catch (error) {
      console.error(`Billing failed for subscription ${subscription.id}:`, error);
      results.push({ subscriptionId: subscription.id, success: false, error: (error as Error).message });
    }
  }

  return results;
}
