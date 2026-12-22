import React, { useState } from 'react';

export default function PondAdvisory({ pondId = "POND-01" }) {
  const [question, setQuestion] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const askAI = async (labReport = null) => {
    setLoading(true);
    const res = await fetch('http://localhost:5000/api/ai/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pondId, userQuestion: question, labReport })
    });
    const data = await res.json();
    setResult(data);
    setLoading(false);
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
        <button onClick={() => askAI()} className="bg-blue-600 text-white px-4 py-2 rounded">
          {loading ? 'Checking...' : 'Ask AI'}
        </button>
      </div>

      {result && (
        <div className="mt-4 space-y-2">
          <div className="text-sm font-semibold text-blue-800">
            Day {result.advisory.doc} • {result.advisory.stage} • Daily Feed: {result.advisory.feedPlan.dailyFeedKg} kg
          </div>
          <p className="text-gray-800 whitespace-pre-line">{result.aiReply}</p>
        </div>
      )}
    </div>
  );
}
