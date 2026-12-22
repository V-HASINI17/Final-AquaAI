const mongoose = require('mongoose');

const pondSchema = new mongoose.Schema({
  pondId: { type: String, required: true },
  farmerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  species: { type: String, default: 'IMC_Polyculture' }, // IMC_Polyculture, GIFT_Tilapia, Pangasius
  areaAcres: { type: Number, required: true },
  stockingDate: { type: Date, required: true },
  initialSeedCount: { type: Number, required: true },
  latestAbwGrams: { type: Number, default: 15 },
  totalFeedUsedKg: { type: Number, default: 0 },
  expensesInr: { type: Number, default: 0 }
}, { timestamps: true });

module.exports = mongoose.model('Pond', pondSchema);
