const express = require('express');
const router = express.Router();
const Pond = require('../models/Pond');
const { getPondAdvisory } = require('../utils/fishEngine');

// POST /api/ai/ask
router.post('/ask', async (req, res) => {
  try {
    const { pondId, userQuestion, labReport } = req.body;

    // 1. Fetch pond data from MongoDB (or fallback demo data if testing)
    const pond = await Pond.findOne({ pondId }) || {
      pondId: "POND-01",
      species: "IMC_Polyculture",
      stockingDate: new Date(Date.now() - 82 * 24 * 60 * 60 * 1000), // Day 82 demo
      initialSeedCount: 8000,
      latestAbwGrams: 220,
      totalFeedUsedKg: 1950,
      expensesInr: 145000
    };

    // 2. Run deterministic fish engine
    const advisory = getPondAdvisory(pond, labReport);

    // 3. Call LLM (Example using Groq API)
    const llmResponse = await fetch('https://groq.com', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.GROQ_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        messages: [
          {
            role: 'system',
            content: `You are AquaFarm AI for Andhra Pradesh fish farmers. Answer strictly using this verified pond state without inventing dosages:\n${JSON.stringify(advisory)}`
          },
          { role: 'user', content: userQuestion || "Analyze my pond status and tell me today's next steps." }
        ]
      })
    });

    const aiData = await llmResponse.json();
    res.json({
      advisory,
      aiReply: aiData.choices[0].message.content
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
