import { Worker } from 'bullmq';
import IORedis from 'ioredis';

const connection = new IORedis(process.env.REDIS_URL ?? 'redis://localhost:6379', { maxRetriesPerRequest: null });
const worker = new Worker('alan-jobs', (job) => Promise.resolve({ processed: true, name: job.name, id: job.id }), { connection });
worker.on('completed', (job) => console.info(JSON.stringify({ level: 'info', event: 'job.completed', jobId: job.id, jobName: job.name })));
worker.on('failed', (job, error) => console.error(JSON.stringify({ level: 'error', event: 'job.failed', jobId: job?.id, message: error.message })));

async function shutdown() { await worker.close(); await connection.quit(); }
process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
