"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { formatCurrency } from "@/lib/utils";

interface Outcome {
  id: string;
  name: string;
  category: string;
  price: number;
  slaDays: number;
  description: string;
  isActive: boolean;
}

export default function AdminOutcomesPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    name: "",
    category: "DEMAND_GEN",
    price: 0,
    slaDays: 1,
    description: "",
  });

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/login");
      return;
    }

    if (status === "authenticated") {
      fetchOutcomes();
    }
  }, [status, router]);

  const fetchOutcomes = () => {
    fetch("/api/admin/outcomes")
      .then((res) => res.json())
      .then((data) => {
        setOutcomes(data);
        setLoading(false);
      });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/outcomes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });

    if (res.ok) {
      setForm({ name: "", category: "DEMAND_GEN", price: 0, slaDays: 1, description: "" });
      fetchOutcomes();
    } else {
      alert("Failed to create outcome");
    }
  };

  if (status === "loading" || loading) {
    return <div className="p-8">Loading...</div>;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8 flex justify-between items-center">
          <h1 className="text-2xl font-bold text-gray-900">Outcomes</h1>
          <Link href="/admin" className="text-sm text-blue-600 hover:text-blue-800">
            ← Back to admin
          </Link>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        <section className="bg-white rounded-lg shadow p-6 mb-8">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Create Outcome</h2>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input
              type="text"
              placeholder="Outcome name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="px-3 py-2 border border-gray-300 rounded-md"
              required
            />
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="px-3 py-2 border border-gray-300 rounded-md"
            >
              <option value="DEMAND_GEN">Demand Gen</option>
              <option value="CREATIVE">Creative</option>
              <option value="FIN_OPS">Fin Ops</option>
              <option value="LEGAL">Legal</option>
              <option value="REV_OPS">Rev Ops</option>
              <option value="OTHER">Other</option>
            </select>
            <input
              type="number"
              placeholder="Price"
              value={form.price}
              onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
              className="px-3 py-2 border border-gray-300 rounded-md"
              required
            />
            <input
              type="number"
              placeholder="SLA Days"
              value={form.slaDays}
              onChange={(e) => setForm({ ...form, slaDays: Number(e.target.value) })}
              className="px-3 py-2 border border-gray-300 rounded-md"
              required
            />
            <textarea
              placeholder="Description"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="md:col-span-2 px-3 py-2 border border-gray-300 rounded-md"
              rows={3}
              required
            />
            <button
              type="submit"
              className="md:col-span-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
            >
              Create Outcome
            </button>
          </form>
        </section>

        <section className="bg-white rounded-lg shadow p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">All Outcomes</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {outcomes.map((outcome) => (
              <div key={outcome.id} className="border border-gray-200 rounded-lg p-4">
                <div className="flex justify-between items-start">
                  <h3 className="font-medium text-gray-900">{outcome.name}</h3>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                      outcome.isActive ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-800"
                    }`}
                  >
                    {outcome.isActive ? "Active" : "Inactive"}
                  </span>
                </div>
                <p className="text-sm text-gray-500">{outcome.category}</p>
                <p className="text-sm text-gray-600 mt-2">{outcome.description}</p>
                <div className="mt-3 flex justify-between text-sm">
                  <span className="font-medium text-gray-900">
                    {formatCurrency(outcome.price)}
                  </span>
                  <span className="text-gray-500">{outcome.slaDays} day SLA</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
