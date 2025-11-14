const { Worker } = require('bullmq');
const IORedis = require('ioredis');
const mongoose = require('mongoose');
const AnalyticsEvent = require('./model');

mongoose.connect('mongodb://localhost:27017/analytics_db')
    .then(() => console.log('Worker connected to Mongo'))
    .catch(err => console.error('Mongo Error:', err));

const connection = new IORedis({ maxRetriesPerRequest: null });

const worker = new Worker('analytics-events', async (job) => {
    const eventData = job.data;

    console.log(`Processing event for user: ${eventData.user_id}`);

    
    await AnalyticsEvent.create({
        site_id: eventData.site_id,
        event_type: eventData.event_type,
        path: eventData.path,
        user_id: eventData.user_id,
        timestamp: new Date(eventData.timestamp)
    });

    return 'Done';
}, { 
    connection,
    concurrency: 5 
});

worker.on('completed', (job) => {
    console.log(`Job ${job.id} completed!`);
});

worker.on('failed', (job, err) => {
    console.log(`Job ${job.id} failed: ${err.message}`);
});

console.log('Worker Service started...');