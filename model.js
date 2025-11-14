const mongoose = require('mongoose');

const eventSchema = new mongoose.Schema({
    site_id: { type: String, required: true, index: true }, 
    event_type: { type: String, required: true },
    path: { type: String, required: true },
    user_id: { type: String, required: true },
    timestamp: { type: Date, default: Date.now }
});

eventSchema.index({ site_id: 1, timestamp: 1 });

module.exports = mongoose.model('AnalyticsEvent', eventSchema);