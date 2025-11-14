const express = require('express');
const { Queue } = require('bullmq');
const IORedis = require('ioredis');
const mongoose = require('mongoose');
const AnalyticsEvent = require('./model');

const app = express();
app.use(express.json());

const connection = new IORedis({ maxRetriesPerRequest: null });
const eventQueue = new Queue('analytics-events', { connection });

mongoose.connect('mongodb://localhost:27017/analytics_db')
    .then(() => console.log('API connected to Mongo'))
    .catch(err => console.error('Mongo Error:', err));

app.post('/event', async (req, res) => {
    const { site_id, event_type, path, user_id, timestamp } = req.body;

    if (!site_id || !event_type || !path || !user_id) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    
    try {
        await eventQueue.add('process-event', {
            site_id,
            event_type,
            path,
            user_id,
            timestamp: timestamp || new Date().toISOString()
        });

        return res.status(202).json({ message: 'Event accepted' });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ error: 'Internal Server Error' });
    }
});

app.get('/stats', async (req, res) => {
    try {
        const { site_id, date } = req.query;

        if (!site_id) return res.status(400).json({ error: 'site_id is required' });

   
const dateStr = date ? date : new Date().toISOString().split('T')[0];

const startOfDay = new Date(dateStr + 'T00:00:00.000Z');
const endOfDay = new Date(dateStr + 'T23:59:59.999Z');

        const stats = await AnalyticsEvent.aggregate([
            {
                $match: {
                    site_id: site_id,
                    timestamp: { $gte: startOfDay, $lte: endOfDay }
                }
            },
            {
                $facet: {
                    "overview": [
                        {
                            $group: {
                                _id: null,
                                total_views: { $sum: 1 },
                                unique_users: { $addToSet: "$user_id" } 
                            }
                        },
                        {
                            $project: {
                                total_views: 1,
                                unique_users: { $size: "$unique_users" } 
                            }
                        }
                    ],
                    "top_paths": [
                        {
                            $group: {
                                _id: "$path",
                                views: { $sum: 1 }
                            }
                        },
                        { $sort: { views: -1 } }, 
                        { $limit: 3 },            
                        {
                            $project: {
                                _id: 0,
                                path: "$_id",
                                views: 1
                            }
                        }
                    ]
                }
            }
        ]);

        const result = stats[0];
        const overview = result.overview[0] || { total_views: 0, unique_users: 0 };

        res.json({
            site_id,
            date: dateStr,
            total_views: overview.total_views,
            unique_users: overview.unique_users,
            top_paths: result.top_paths
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Database error' });
    }
});

app.listen(3000, () => {
    console.log('API Service running on port 3000');
});