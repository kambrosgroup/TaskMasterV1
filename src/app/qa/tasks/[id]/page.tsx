"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { formatDate } from "@/lib/utils";

interface QaTaskDetail {
  id: string;
  status: string;
  outcome: { name: string; category: string; requiredFields: Record<string, string> };
  operator: { name: string | null };
  result: Record<string, unknown> | null;
  aiSuggestions: Record<string, unknown> | null;
  slaDeadline: string;
}

export default function QaTaskPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const params = useParams();
  const taskId = params.id as string;

  const [task, setTask] = useState<QaTaskDetail | null>(null);
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/login");
      return;
    }

    if (status === "authenticated" && taskId) {
      fetch(`/api/tasks/${taskId}`)
        .then((res) => res.json())
        .then((data) => {
          setTask(data);
          setLoading(false);
        });
    }
  }, [status, router, taskId]);

  const handleDecision = async (decision: "approved" | "rejected") => {
    setSubmitting(true);
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: decision, notes }),
    });

    if (res.ok) {
      router.push("/qa");
    } else {
      const data = await res.json();
      alert(data.error || "Failed to process QA decision");
      setSubmitting(false);
    }
  };

  if (status === "loading" || loading) {
    return <div className="p-8">Loading...</div>;
  }

  if (!task) {
    return <div className="p-8">Task not found</div>;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8 flex justify-between items-center">
          <h1 className="text-2xl font-bold text-gray-900">QA Review</h1>
          <Link href="/qa" className="text-sm text-blue-600 hover:text-blue-800">
            ← Back to QA dashboard
          </Link>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <section className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">{task.outcome.name}</h2>
            <p className="text-sm text-gray-500 mb-2">{task.outcome.category}</p>
            <p className="text-sm text-gray-600 mb-2">Operator: {task.operator?.name || "Unknown"}</p>
            <p className="text-sm text-gray-600 mb-4">
              SLA Deadline: {formatDate(task.slaDeadline)}
            </p>

            <div className="mt-6">
              <h3 className="text-sm font-medium text-gray-900 mb-2">Submitted Result</h3>
              <pre className="p-4 bg-gray-50 rounded-md text-xs overflow-auto max-h-64">
                {JSON.stringify(task.result, null, 2)}
              </pre>
            </div>

            {task.aiSuggestions && (
              <div className="mt-6">
                <h3 className="text-sm font-medium text-gray-900 mb-2">AI Suggestions</h3>
                <pre className="p-4 bg-blue-50 rounded-md text-xs overflow-auto max-h-64">
                  {JSON.stringify(task.aiSuggestions, null, 2)}
                </pre>
              </div>
            )}
          </section>

          <section className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Decision</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">Review Notes</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={4}
                  className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md"
                  placeholder="Enter feedback or rejection reason..."
                />
              </div>
            </div>

            <div className="mt-6 flex gap-4">
              <button
                onClick={() => handleDecision("approved")}
                disabled={submitting}
                className="flex-1 px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:opacity-50"
              >
                Approve
              </button>
              <button
                onClick={() => handleDecision("rejected")}
                disabled={submitting}
                className="flex-1 px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 disabled:opacity-50"
              >
                Reject / Rework
              </button>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
