"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { formatDate } from "@/lib/utils";

interface Escalation {
  id: string;
  type: string;
  severity: string;
  createdAt: string;
  resolvedAt: string | null;
  task: {
    id: string;
    outcome: { name: string };
    operator: { name: string | null; email: string | null };
  };
}

export default function AdminEscalationsPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [escalations, setEscalations] = useState<Escalation[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/login");
      return;
    }

    if (status === "authenticated") {
      fetch("/api/admin/escalations")
        .then((res) => res.json())
        .then((data) => {
          setEscalations(data);
          setLoading(false);
        });
    }
  }, [status, router]);

  const resolveEscalation = async (id: string) => {
    const res = await fetch("/api/admin/escalations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });

    if (res.ok) {
      setEscalations((prev) =>
        prev.map((e) => (e.id === id ? { ...e, resolvedAt: new Date().toISOString() } : e))
      );
    }
  };

  if (status === "loading" || loading) {
    return <div className="p-8">Loading...</div>;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8 flex justify-between items-center">
          <h1 className="text-2xl font-bold text-gray-900">Escalations</h1>
          <Link href="/admin" className="text-sm text-blue-600 hover:text-blue-800">
            ← Back to admin
          </Link>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        <section className="bg-white rounded-lg shadow p-6">
          {escalations.length === 0 ? (
            <p className="text-gray-500">No escalations found.</p>
          ) : (
            <div className="space-y-4">
              {escalations.map((escalation) => (
                <div
                  key={escalation.id}
                  className={`border rounded-lg p-4 ${
                    escalation.resolvedAt ? "border-gray-200 bg-gray-50" : "border-red-200 bg-red-50"
                  }`}
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-medium text-gray-900">{escalation.task.outcome.name}</h3>
                      <p className="text-sm text-gray-500">
                        Type: {escalation.type} | Severity: {escalation.severity}
                      </p>
                      <p className="text-sm text-gray-500">
                        Operator: {escalation.task.operator?.name || "Unknown"}
                      </p>
                      <p className="text-sm text-gray-500">
                        Created: {formatDate(escalation.createdAt)}
                      </p>
                    </div>
                    <div className="text-right">
                      {escalation.resolvedAt ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                          Resolved
                        </span>
                      ) : (
                        <button
                          onClick={() => resolveEscalation(escalation.id)}
                          className="px-3 py-1 bg-blue-600 text-white text-sm rounded-md hover:bg-blue-700"
                        >
                          Resolve
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
