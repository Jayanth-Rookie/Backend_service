# High-Throughput Analytics Ingestion Service

This project is a backend solution for capturing website analytics events. It is designed to handle a high volume of ingestion requests by using a decoupled architecture, ensuring the ingestion endpoint (`/event`) is extremely fast and responsive.

The system is built using Node.js, Express, Redis (with BullMQ), and MongoDB.

## Core Architecture

The system is composed of three distinct services:

1.  **Ingestion API (`server.js`):** An Express server that exposes the `POST /event` endpoint. Its only job is to validate the request, add it to a Redis queue, and immediately return a `202" Accepted` response. It **does not** wait for any database write.
2.  **Processor (`worker.js`):** A background service that listens to the Redis queue using BullMQ. When a new event is added, the worker pulls it, processes it, and inserts it into the MongoDB database.
3.  **Reporting API (`server.js`):** The same Express server also exposes the `GET /stats` endpoint. This API queries the MongoDB database directly, using an aggregation pipeline to generate and return summarized analytics.

### Architecture Decision: The Asynchronous Queue

**The core challenge** was to make the `POST /event` endpoint extremely fast. A traditional approach where the API writes directly to the database would make the client wait for that database operation. Under high traffic, this would slow down the API and could lead to request timeouts.

**My Solution:**
I implemented an asynchronous processing queue using **Redis** and the **BullMQ** library.

  * **Why Redis?** Redis is an in-memory data store, which makes write operations (like adding a job to a queue) virtually instantaneous.
  * **Why BullMQ?** It is a robust and high-performance job queue system built on Redis for Node.js. It provides a simple API for producers (the API) and consumers (the worker) and handles features like retries and concurrency out of the box.

This design **decouples** the ingestion from the processing. The API's only bottleneck is how fast it can write to Redis, which is negligible. This allows the API to handle thousands of requests per second, while the background worker processes the events from the queue at a steady, manageable pace.

-----

## Database Schema

I used MongoDB, a NoSQL document database, as it's well-suited for storing JSON-like event data.

  * **Collection:** `analyticsevents`
  * **Document Structure:**
    ```json
    {
      "_id": "ObjectId(...)",
      "site_id": "site-abc-123",
      "event_type": "page_view",
      "path": "/pricing",
      "user_id": "user-xyz-789",
      "timestamp": "ISODate(...)"
    }
    ```
  * **Indexes:**
    1.  `{ site_id: 1 }`: To speed up filtering by `site_id`.
    2.  `{ site_id: 1, timestamp: 1 }`: A compound index to optimize the `GET /stats` query, which filters by both `site_id` and a `timestamp` range.

-----

## Setup Instructions

### Prerequisites

  * Node.js (v18+)
  * Docker (or native installations of Redis and MongoDB)

### 1\. Run Infrastructure (Database & Queue)

You must have Redis and MongoDB running. The easiest way is with Docker:

```bash
docker run -d -p 6379:6379 --name my-redis-db redis
docker run -d -p 27017:27017 --name my-mongo-db mongo
```

### 2\. Install Dependencies

Clone the repository and install the npm packages:

```bash
git clone <your-repo-link>
cd <your-repo-folder>
npm install
```

### 3\. Run the System

You must run the services in two separate terminals.

**Terminal 1: Start the Worker**

```bash
node worker.js
```

**Terminal 2: Start the API Server**

```bash
node server.js
```

The system is now running and ready to accept events.

-----

## API Usage (Testing)

You can use `curl` (or an API client like Postman) to test the endpoints.

### 1\. `POST /event` (Ingest an Event)

This command sends a new event. It will return `{"message":"Event accepted"}` almost instantly.

```bash
curl -Method POST -ContentType "application/json" -Body '{"site_id": "site-abc-123", "event_type": "page_view", "path": "/pricing", "user_id": "user-xyz-789", "timestamp": "2025-11-12T19:30:01Z"}' http://localhost:3000/event
```

### 2\. `GET /stats` (Retrieve Report)

This command retrieves the summary for a given site and date.

```bash
curl "http://localhost:3000/stats?site_id=site-abc-123&date=2025-11-12"
```

**Example Success Response:**

```json
{
  "site_id": "site-abc-123",
  "date": "2025-11-12",
  "total_views": 1,
  "unique_users": 1,
  "top_paths": [
    {
      "path": "/pricing",
      "views": 1
    }
  ]
}
```
