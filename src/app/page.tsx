import Link from "next/link";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center">
      <div className="max-w-4xl mx-auto px-4 text-center">
        <h1 className="text-5xl font-bold text-gray-900 mb-6">Task Master</h1>
        <p className="text-xl text-gray-600 mb-8">
          Unified task orchestration platform with AI-powered routing, QA workflows,
          SLA monitoring, and integrated billing.
        </p>
        <div className="flex justify-center gap-4">
          <Link
            href="/login"
            className="px-6 py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700"
          >
            Sign In
          </Link>
          <Link
            href="/login"
            className="px-6 py-3 bg-white text-blue-600 border border-blue-600 rounded-lg font-medium hover:bg-blue-50"
          >
            Get Started
          </Link>
        </div>
      </div>
    </div>
  );
}
