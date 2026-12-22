import React, { useState } from "react";

interface PondAdvisoryProps {
  pondId?: string;
  pondData?: Record<string, unknown>;
}

export default function PondAdvisory({ pondId = "POND-01", pondData }: PondAdvisoryProps) {
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const askAI = async (labReport: Record<string, number> | null = null) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/ask", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-app-client": "aquafarm-web"
        },
        body: JSON.stringify({ pondId, pondData, userQuestion: question, labReport })
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || `Request failed with status ${res.status}`);
        if (data?.advisory) setResult(data);
        return;
      }
      setResult(data);
    } catch (err: any) {
      setError(err?.message || "Network error while contacting AquaFarm AI.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-4 border rounded-lg bg-white shadow">
      <div className="flex gap-2">
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about feed, water report, or disease..."
          className="border p-2 flex-1 rounded"
        />
        <button
          onClick={() => askAI()}
          disabled={loading}
          className="bg-blue-600 text-white px-4 py-2 rounded disabled:opacity-50"
        >
          {loading ? "Checking..." : "Ask AI"}
        </button>
      </div>

      {error && (
        <div className="mt-3 p-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded">
          {error}
        </div>
      )}

      {result?.advisory && (
        <div className="mt-4 space-y-2">
          <div className="text-sm font-semibold text-blue-800">
            Day {result.advisory.doc} • {result.advisory.stage} • Daily Feed:{" "}
            {result.advisory.feedPlan?.dailyFeedKg} kg
            {result.isDemoFallback && (
              <span className="ml-2 text-xs text-amber-700 bg-amber-100 px-2 py-0.5 rounded">
                Demo Sample Data
              </span>
            )}
          </div>
          {result.aiReply && (
            <p className="text-gray-800 whitespace-pre-line">{result.aiReply}</p>
          )}
        </div>
      )}
    </div>
  );
}
