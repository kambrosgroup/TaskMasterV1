"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { formatCurrency } from "@/lib/utils";

interface Analytics {
  totalTasks: number;
  completedTasks: number;
  overdueTasks: number;
  activeSubscriptions: number;
  totalUsers: number;
  totalRevenue: number;
  openEscalations: number;
  completionRate: number;
}

export default function AdminDashboardPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/login");
      return;
    }

    if (status === "authenticated") {
      fetch("/api/admin/analytics")
        .then((res) => res.json())
        .then((data) => {
          setAnalytics(data);
          setLoading(false);
        });
    }
  }, [status, router]);

  const triggerJob = async (job: string) => {
    const res = await fetch("/api/scheduler/trigger", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ job }),
    });
    if (res.ok) {
      alert("Job triggered successfully");
    } else {
      alert("Failed to trigger job");
    }
  };

  if (status === "loading" || loading) {
    return <div className="p-8">Loading...</div>;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8 flex justify-between items-center">
          <h1 className="text-2xl font-bold text-gray-900">Admin Dashboard</h1>
          <div className="flex items-center gap-4">
            <span className="text-sm text-gray-600">{session?.user?.email}</span>
            <Link href="/api/auth/signout" className="text-sm text-blue-600 hover:text-blue-800">
              Sign out
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <StatCard title="Total Tasks" value={analytics?.totalTasks || 0} />
          <StatCard title="Completed" value={analytics?.completedTasks || 0} />
          <StatCard title="Overdue" value={analytics?.overdueTasks || 0} color="red" />
          <StatCard title="Completion Rate" value={`${analytics?.completionRate || 0}%`} />
          <StatCard title="Active Subscriptions" value={analytics?.activeSubscriptions || 0} />
          <StatCard title="Total Users" value={analytics?.totalUsers || 0} />
          <StatCard title="Open Escalations" value={analytics?.openEscalations || 0} color="red" />
          <StatCard
            title="Total Revenue"
            value={formatCurrency(Number(analytics?.totalRevenue || 0))}
          />
        </div>

        <section className="bg-white rounded-lg shadow p-6 mb-8">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Automation Controls</h2>
          <div className="flex gap-4">
            <button
              onClick={() => triggerJob("sla-monitor")}
              className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
            >
              Run SLA Monitor
            </button>
            <button
              onClick={() => triggerJob("billing-cycle")}
              className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700"
            >
              Run Billing Cycle
            </button>
          </div>
        </section>

        <section className="bg-white rounded-lg shadow p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Management</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Link
              href="/admin/users"
              className="p-4 border border-gray-200 rounded-lg hover:bg-gray-50"
            >
              <h3 className="font-medium text-gray-900">Users</h3>
              <p className="text-sm text-gray-500">Manage users and roles</p>
            </Link>
            <Link
              href="/admin/pods"
              className="p-4 border border-gray-200 rounded-lg hover:bg-gray-50"
            >
              <h3 className="font-medium text-gray-900">Pods</h3>
              <p className="text-sm text-gray-500">Manage operator pods</p>
            </Link>
            <Link
              href="/admin/outcomes"
              className="p-4 border border-gray-200 rounded-lg hover:bg-gray-50"
            >
              <h3 className="font-medium text-gray-900">Outcomes</h3>
              <p className="text-sm text-gray-500">Manage outcome catalog</p>
            </Link>
            <Link
              href="/admin/escalations"
              className="p-4 border border-gray-200 rounded-lg hover:bg-gray-50"
            >
              <h3 className="font-medium text-gray-900">Escalations</h3>
              <p className="text-sm text-gray-500">View and resolve escalations</p>
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}

function StatCard({
  title,
  value,
  color = "blue",
}: {
  title: string;
  value: string | number;
  color?: "blue" | "red";
}) {
  return (
    <div className="bg-white rounded-lg shadow p-6">
      <dt className="text-sm font-medium text-gray-500">{title}</dt>
      <dd
        className={`mt-2 text-3xl font-semibold ${
          color === "red" ? "text-red-600" : "text-blue-600"
        }`}
      >
        {value}
      </dd>
    </div>
  );
}
