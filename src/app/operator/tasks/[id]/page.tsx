"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { formatDate } from "@/lib/utils";

interface TaskDetail {
  id: string;
  status: string;
  outcome: { name: string; category: string; requiredFields: Record<string, string> };
  aiSuggestions: Record<string, unknown> | null;
  result: Record<string, unknown> | null;
  slaDeadline: string;
}

export default function OperatorTaskPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const params = useParams();
  const taskId = params.id as string;

  const [task, setTask] = useState<TaskDetail | null>(null);
  const [result, setResult] = useState<Record<string, unknown>>({});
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
          setResult((data.result as Record<string, unknown>) || {});
          setLoading(false);
        });
    }
  }, [status, router, taskId]);

  const handleFieldChange = (field: string, value: unknown) => {
    setResult((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmitForReview = async () => {
    setSubmitting(true);
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "QA_REVIEW", result }),
    });

    if (res.ok) {
      router.push("/operator");
    } else {
      const data = await res.json();
      alert(data.error || "Failed to submit task");
      setSubmitting(false);
    }
  };

  if (status === "loading" || loading) {
    return <div className="p-8">Loading...</div>;
  }

  if (!task) {
    return <div className="p-8">Task not found</div>;
  }

  const requiredFields = task.outcome.requiredFields || {};

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8 flex justify-between items-center">
          <h1 className="text-2xl font-bold text-gray-900">Task Details</h1>
          <Link href="/operator" className="text-sm text-blue-600 hover:text-blue-800">
            ← Back to dashboard
          </Link>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <section className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">{task.outcome.name}</h2>
            <p className="text-sm text-gray-500 mb-2">{task.outcome.category}</p>
            <p className="text-sm text-gray-600 mb-4">SLA Deadline: {formatDate(task.slaDeadline)}</p>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
              {task.status}
            </span>

            {task.aiSuggestions && (
              <div className="mt-6 p-4 bg-blue-50 rounded-md">
                <h3 className="text-sm font-medium text-blue-900 mb-2">AI Suggestions</h3>
                <pre className="text-xs text-blue-800 overflow-auto max-h-64">
                  {JSON.stringify(task.aiSuggestions, null, 2)}
                </pre>
              </div>
            )}
          </section>

          <section className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Submit Work</h2>
            <div className="space-y-4">
              {Object.entries(requiredFields).map(([field, type]) => (
                <div key={field}>
                  <label className="block text-sm font-medium text-gray-700 capitalize">
                    {field}
                  </label>
                  {type === "string[]" ? (
                    <input
                      type="text"
                      value={((result[field] as string[]) || []).join(", ")}
                      onChange={(e) =>
                        handleFieldChange(
                          field,
                          e.target.value.split(",").map((s) => s.trim())
                        )
                      }
                      className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md"
                      placeholder="Comma-separated values"
                    />
                  ) : type === "number" ? (
                    <input
                      type="number"
                      value={(result[field] as number) || ""}
                      onChange={(e) => handleFieldChange(field, Number(e.target.value))}
                      className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md"
                    />
                  ) : (
                    <textarea
                      value={(result[field] as string) || ""}
                      onChange={(e) => handleFieldChange(field, e.target.value)}
                      rows={4}
                      className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md"
                    />
                  )}
                </div>
              ))}
            </div>

            <button
              onClick={handleSubmitForReview}
              disabled={submitting}
              className="mt-6 w-full px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting ? "Submitting..." : "Submit for QA Review"}
            </button>
          </section>
        </div>
      </main>
    </div>
  );
}
