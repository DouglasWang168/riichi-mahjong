import { workerData, parentPort } from 'node:worker_threads';
import { run } from './runner.mjs';
parentPort.postMessage(run(workerData));
