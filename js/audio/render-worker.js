import { render } from './render.js';

self.onmessage = ({ data: { name, rate } }) => {
  const job = render(name, rate);
  self.postMessage(job, job.channels.map((c) => c.buffer));
};
