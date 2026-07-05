import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { UserRole } from "@/generated/prisma";
import Link from "next/link";
import { formatCurrency, formatDate } from "@/lib/utils";

export default async function ClientPortalPage() {
  const session = await auth();

  if (!session?.user || session.user.role !== UserRole.CLIENT) {
    redirect("/login");
  }

  const [subscriptions, outcomes] = await Promise.all([
    prisma.subscription.findMany({
      where: { userId: session.user.id },
      include: { outcome: true, tasks: { take: 1, orderBy: { createdAt: "desc" } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.outcome.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
  ]);

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8 flex justify-between items-center">
          <h1 className="text-2xl font-bold text-gray-900">Client Portal</h1>
          <div className="flex items-center gap-4">
            <span className="text-sm text-gray-600">{session.user.email}</span>
            <Link
              href="/api/auth/signout"
              className="text-sm text-blue-600 hover:text-blue-800"
            >
              Sign out
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-8">
            <section className="bg-white rounded-lg shadow p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">My Subscriptions</h2>
              {subscriptions.length === 0 ? (
                <p className="text-gray-500">No active subscriptions.</p>
              ) : (
                <div className="space-y-4">
                  {subscriptions.map((subscription) => (
                    <div
                      key={subscription.id}
                      className="border border-gray-200 rounded-lg p-4"
                    >
                      <div className="flex justify-between items-start">
                        <div>
                          <h3 className="font-medium text-gray-900">{subscription.outcome.name}</h3>
                          <p className="text-sm text-gray-500">{subscription.outcome.category}</p>
                        </div>
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                          {subscription.status}
                        </span>
                      </div>
                      <div className="mt-2 text-sm text-gray-600">
                        <p>Price: {formatCurrency(Number(subscription.outcome.price))}</p>
                        <p>SLA: {subscription.outcome.slaDays} days</p>
                        {subscription.tasks[0] && (
                          <p>Latest task: {subscription.tasks[0].status}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="bg-white rounded-lg shadow p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Available Outcomes</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {outcomes.map((outcome) => (
                  <div key={outcome.id} className="border border-gray-200 rounded-lg p-4">
                    <h3 className="font-medium text-gray-900">{outcome.name}</h3>
                    <p className="text-sm text-gray-500 mt-1">{outcome.description}</p>
                    <div className="mt-3 flex justify-between items-center">
                      <span className="text-sm font-medium text-gray-900">
                        {formatCurrency(Number(outcome.price))}/mo
                      </span>
                      <span className="text-xs text-gray-500">{outcome.slaDays} day SLA</span>
                    </div>
                    <form action="/api/subscriptions" method="POST" className="mt-3">
                      <input type="hidden" name="outcomeId" value={outcome.id} />
                      <button
                        type="submit"
                        className="w-full px-3 py-2 bg-blue-600 text-white text-sm rounded-md hover:bg-blue-700"
                      >
                        Subscribe
                      </button>
                    </form>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <div className="space-y-8">
            <section className="bg-white rounded-lg shadow p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Quick Stats</h2>
              <dl className="space-y-3">
                <div className="flex justify-between">
                  <dt className="text-sm text-gray-500">Active subscriptions</dt>
                  <dd className="text-sm font-medium text-gray-900">{subscriptions.length}</dd>
                </div>
              </dl>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
