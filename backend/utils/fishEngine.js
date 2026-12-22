const FISH_STAGES = [
  { minDoc: -15, maxDoc: 0, stage: "1. Pond Preparation", feedSizeMm: "None", proteinPct: 0, feedRatePct: 0, tasks: ["Sun-dry pond 7-10 days", "Apply Agricultural Lime (100-200 kg/acre)", "Fill 4-5 ft water via 60-mesh screen", "Fertilize for green plankton bloom (Secchi 30-40 cm)"] },
  { minDoc: 1, maxDoc: 1, stage: "2. Seed Stocking Day", feedSizeMm: "1.5mm Crumble", proteinPct: 32, feedRatePct: 6.0, tasks: ["Verify uniform 80-100mm fingerlings", "Float seed bags 20 mins for temperature match", "Give 2% salt dip before morning release (6-8 AM)"] },
  { minDoc: 2, maxDoc: 60, stage: "3. Early Grow-Out", feedSizeMm: "2.0mm Floating", proteinPct: 30, feedRatePct: 5.0, tasks: ["Feed twice daily (8 AM & 4 PM) in feeding rings", "Sample 30 fish on Day 30 & Day 60 for ABW", "Check morning Dissolved Oxygen daily"] },
  { minDoc: 61, maxDoc: 180, stage: "4. Mid Grow-Out", feedSizeMm: "3.0-4.0mm Floating", proteinPct: 28, feedRatePct: 2.5, tasks: ["Apply Agricultural Lime (50 kg/acre) every 30 days", "Apply Bacillus water probiotics every 15 days", "Monitor FCR (target 1.3 - 1.5)"] },
  { minDoc: 181, maxDoc: 233, stage: "5. Late Grow-Out & Fattening", feedSizeMm: "4.0mm Floating", proteinPct: 26, feedRatePct: 1.8, tasks: ["Check market rates for Catla (1.2kg+) & Rohu (900g+)", "Watch for Argulus lice or red-spot ulcers", "Maintain water depth at 5-6 ft"] },
  { minDoc: 234, maxDoc: 240, stage: "6. Pre-Harvest & Sale", feedSizeMm: "Stop 36h before", proteinPct: 0, feedRatePct: 0, tasks: ["Exchange 20% water 5 days prior to remove muddy off-flavor", "Stop feeding 24-36 hours before netting", "Harvest early morning (4-7 AM) & pack with 1:1 ice"] }
];

const WATER_THRESHOLDS = {
  do: { min: 5.0, criticalLow: 3.5, fixLow: "Stop feeding immediately. Run all paddle-wheel aerators & broadcast oxygen tablets (1.5 kg/acre)." },
  ph: { min: 7.5, max: 8.5, fixLow: "Apply Agricultural Lime (50-100 kg/acre).", fixHigh: "Exchange 15-20% water & apply jaggery + probiotics." },
  ammonia: { max: 0.05, fixHigh: "Halt feeding 24 hrs. Apply Zeolite (15-20 kg/acre) + Bacillus probiotics." },
  alkalinity: { min: 80, max: 200, fixLow: "Apply Dolomite or Agricultural Lime (80-100 kg/acre)." }
};

function getPondAdvisory(pond, labReport = null, marketPricePerKg = 145) {
  const doc = Math.floor((new Date() - new Date(pond.stockingDate)) / (1000 * 60 * 60 * 24));
  const currentStage = FISH_STAGES.find(s => doc >= s.minDoc && doc <= s.maxDoc) || FISH_STAGES[FISH_STAGES.length - 1];

  const estSurvival = Math.max(0.85, 0.98 - (Math.max(0, doc) * 0.0005));
  const liveFishCount = Math.round(pond.initialSeedCount * estSurvival);
  const totalBiomassKg = (liveFishCount * pond.latestAbwGrams) / 1000;
  const dailyFeedKg = Number(((totalBiomassKg * currentStage.feedRatePct) / 100).toFixed(1));
  const currentFcr = totalBiomassKg > 0 ? Number((pond.totalFeedUsedKg / totalBiomassKg).toFixed(2)) : 0;

  const labAlerts = [];
  if (labReport) {
    if (labReport.do < WATER_THRESHOLDS.do.min) labAlerts.push({ param: "Dissolved Oxygen", value: labReport.do, severity: labReport.do < WATER_THRESHOLDS.do.criticalLow ? "CRITICAL" : "WARNING", action: WATER_THRESHOLDS.do.fixLow });
    if (labReport.ph < WATER_THRESHOLDS.ph.min) labAlerts.push({ param: "pH (Acidic)", value: labReport.ph, severity: "WARNING", action: WATER_THRESHOLDS.ph.fixLow });
    if (labReport.ph > WATER_THRESHOLDS.ph.max) labAlerts.push({ param: "pH (Alkaline)", value: labReport.ph, severity: "WARNING", action: WATER_THRESHOLDS.ph.fixHigh });
    if (labReport.ammonia > WATER_THRESHOLDS.ammonia.max) labAlerts.push({ param: "Toxic Ammonia", value: labReport.ammonia, severity: "CRITICAL", action: WATER_THRESHOLDS.ammonia.fixHigh });
    if (labReport.alkalinity < WATER_THRESHOLDS.alkalinity.min) labAlerts.push({ param: "Low Alkalinity", value: labReport.alkalinity, severity: "WARNING", action: WATER_THRESHOLDS.alkalinity.fixLow });
  }

  const projectedRevenue = Math.round(totalBiomassKg * marketPricePerKg);
  const projectedProfit = projectedRevenue - pond.expensesInr;

  return {
    doc,
    stage: currentStage.stage,
    feedPlan: { dailyFeedKg, pelletSize: currentStage.feedSizeMm, proteinPct: currentStage.proteinPct, mealsPerDay: 2 },
    metrics: { liveFishCount, totalBiomassKg: Math.round(totalBiomassKg), currentFcr },
    mandatoryTasks: currentStage.tasks,
    labAlerts,
    economics: { projectedRevenue, projectedProfit }
  };
}

module.exports = { getPondAdvisory };
