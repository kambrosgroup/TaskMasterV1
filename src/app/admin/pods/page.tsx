"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";

interface Pod {
  id: string;
  name: string;
  maxLoad: number;
  currentLoad: number;
  operator: { name: string | null; email: string | null } | null;
  specializations: { id: string; name: string }[];
}

interface Outcome {
  id: string;
  name: string;
}

interface User {
  id: string;
  name: string | null;
}

export default function AdminPodsPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [pods, setPods] = useState<Pod[]>([]);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [operators, setOperators] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ name: "", operatorId: "", maxLoad: 10, specializationIds: [] as string[] });

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/login");
      return;
    }

    if (status === "authenticated") {
      fetchData();
    }
  }, [status, router]);

  const fetchData = () => {
    Promise.all([
      fetch("/api/admin/pods").then((res) => res.json()),
      fetch("/api/admin/outcomes").then((res) => res.json()),
      fetch("/api/admin/users").then((res) => res.json()),
    ]).then(([podsData, outcomesData, usersData]) => {
      setPods(podsData);
      setOutcomes(outcomesData);
      setOperators(usersData.filter((u: User & { role: string }) => u.role === "OPERATOR"));
      setLoading(false);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/pods", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });

    if (res.ok) {
      setForm({ name: "", operatorId: "", maxLoad: 10, specializationIds: [] });
      fetchData();
    } else {
      alert("Failed to create pod");
    }
  };

  if (status === "loading" || loading) {
    return <div className="p-8">Loading...</div>;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8 flex justify-between items-center">
          <h1 className="text-2xl font-bold text-gray-900">Pods</h1>
          <Link href="/admin" className="text-sm text-blue-600 hover:text-blue-800">
            ← Back to admin
          </Link>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        <section className="bg-white rounded-lg shadow p-6 mb-8">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Create Pod</h2>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              type="text"
              placeholder="Pod name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="px-3 py-2 border border-gray-300 rounded-md"
              required
            />
            <select
              value={form.operatorId}
              onChange={(e) => setForm({ ...form, operatorId: e.target.value })}
              className="px-3 py-2 border border-gray-300 rounded-md"
            >
              <option value="">Select operator</option>
              {operators.map((op) => (
                <option key={op.id} value={op.id}>
                  {op.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              placeholder="Max load"
              value={form.maxLoad}
              onChange={(e) => setForm({ ...form, maxLoad: Number(e.target.value) })}
              className="px-3 py-2 border border-gray-300 rounded-md"
              required
            />
            <div className="md:col-span-3">
              <p className="text-sm text-gray-600 mb-2">Specializations:</p>
              <div className="flex flex-wrap gap-2">
                {outcomes.map((outcome) => (
                  <label key={outcome.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={form.specializationIds.includes(outcome.id)}
                      onChange={(e) => {
                        const ids = e.target.checked
                          ? [...form.specializationIds, outcome.id]
                          : form.specializationIds.filter((id) => id !== outcome.id);
                        setForm({ ...form, specializationIds: ids });
                      }}
                    />
                    {outcome.name}
                  </label>
                ))}
              </div>
            </div>
            <button
              type="submit"
              className="md:col-span-3 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
            >
              Create Pod
            </button>
          </form>
        </section>

        <section className="bg-white rounded-lg shadow p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">All Pods</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pods.map((pod) => (
              <div key={pod.id} className="border border-gray-200 rounded-lg p-4">
                <h3 className="font-medium text-gray-900">{pod.name}</h3>
                <p className="text-sm text-gray-500">
                  Operator: {pod.operator?.name || "Unassigned"}
                </p>
                <p className="text-sm text-gray-500">
                  Load: {pod.currentLoad}/{pod.maxLoad}
                </p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {pod.specializations.map((spec) => (
                    <span
                      key={spec.id}
                      className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800"
                    >
                      {spec.name}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
