import { Queue, QueueEvents } from 'bullmq';

const connection = { host: '127.0.0.1', port: 6379 };
const queue = new Queue('alan-jobs', { connection });
const events = new QueueEvents('alan-jobs', { connection });

try {
  await events.waitUntilReady();
  const job = await queue.add('smoke.integration', { source: 'docker-validation' });
  const result = await job.waitUntilFinished(events, 10_000);
  console.log(JSON.stringify({ jobId: job.id, result }));
} finally {
  await events.close();
  await queue.close();
}
