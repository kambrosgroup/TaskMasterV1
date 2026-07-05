"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { formatDate } from "@/lib/utils";

interface QaTask {
  id: string;
  status: string;
  outcome: { name: string; category: string };
  operator: { name: string | null; email: string | null };
  result: Record<string, unknown> | null;
  slaDeadline: string;
}

export default function QaDashboardPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [tasks, setTasks] = useState<QaTask[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/login");
      return;
    }

    if (status === "authenticated") {
      fetch("/api/tasks?status=QA_REVIEW")
        .then((res) => res.json())
        .then((data) => {
          setTasks(data);
          setLoading(false);
        });
    }
  }, [status, router]);

  if (status === "loading" || loading) {
    return <div className="p-8">Loading...</div>;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8 flex justify-between items-center">
          <h1 className="text-2xl font-bold text-gray-900">QA Review Portal</h1>
          <div className="flex items-center gap-4">
            <span className="text-sm text-gray-600">{session?.user?.email}</span>
            <Link href="/api/auth/signout" className="text-sm text-blue-600 hover:text-blue-800">
              Sign out
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        <section className="bg-white rounded-lg shadow p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Pending QA Reviews</h2>
          {tasks.length === 0 ? (
            <p className="text-gray-500">No tasks pending QA review.</p>
          ) : (
            <div className="space-y-4">
              {tasks.map((task) => (
                <div key={task.id} className="border border-gray-200 rounded-lg p-4">
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-medium text-gray-900">{task.outcome.name}</h3>
                      <p className="text-sm text-gray-500">{task.outcome.category}</p>
                    </div>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800">
                      {task.status}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-gray-600">
                    Operator: {task.operator?.name || "Unknown"}
                  </p>
                  <p className="text-sm text-gray-500">
                    SLA Deadline: {formatDate(task.slaDeadline)}
                  </p>
                  <Link
                    href={`/qa/tasks/${task.id}`}
                    className="mt-3 inline-block text-sm text-blue-600 hover:text-blue-800"
                  >
                    Review task →
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
