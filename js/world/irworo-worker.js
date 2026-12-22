import { paintIrworo } from './irworo-art.js';
onmessage = e => {
  const { width, height, layers, error } = paintIrworo({ scale: e.data.scale }), pass = []; if (error) throw new Error(error);
  const out = layers.map(({ color, relief, ...l }) => { const a = color.transferToImageBitmap(), b = relief.transferToImageBitmap(); pass.push(a, b); return { ...l, color: a, relief: b }; });
  postMessage({ width, height, layers: out }, pass);
};
