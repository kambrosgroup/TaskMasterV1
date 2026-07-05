"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { formatDate } from "@/lib/utils";

interface Task {
  id: string;
  status: string;
  outcome: { name: string; category: string; description: string };
  slaDeadline: string;
  aiSuggestions: Record<string, unknown> | null;
  result: Record<string, unknown> | null;
}

export default function OperatorDashboardPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/login");
      return;
    }

    if (status === "authenticated") {
      fetch("/api/tasks?assignedToMe=true")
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
          <h1 className="text-2xl font-bold text-gray-900">Operator Dashboard</h1>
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
          <h2 className="text-lg font-semibold text-gray-900 mb-4">My Tasks</h2>
          {tasks.length === 0 ? (
            <p className="text-gray-500">No tasks assigned.</p>
          ) : (
            <div className="space-y-4">
              {tasks.map((task) => (
                <div key={task.id} className="border border-gray-200 rounded-lg p-4">
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-medium text-gray-900">{task.outcome.name}</h3>
                      <p className="text-sm text-gray-500">{task.outcome.category}</p>
                    </div>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                      {task.status}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-gray-600">{task.outcome.description}</p>
                  <p className="mt-1 text-sm text-gray-500">
                    SLA Deadline: {formatDate(task.slaDeadline)}
                  </p>
                  <Link
                    href={`/operator/tasks/${task.id}`}
                    className="mt-3 inline-block text-sm text-blue-600 hover:text-blue-800"
                  >
                    View task →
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
