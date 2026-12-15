import {experiment} from "./engine.js";

self.onmessage = ({data}) => {
  try {
    const {shared, arms} = data;
    const jobs = arms.map(arm => experiment({...shared, ...arm}));
    let frame = 0;
    const tick = () => {
      try {
        const state = jobs.map(job => job.advance(frame === 0 ? 0 : 16));
        const done = state.every(s => s.done);
        if (frame % 4 === 0 || done) self.postMessage({kind:"frame", done, states:jobs.map(job => job.snapshot())});
        frame++;
        if (!done) setTimeout(tick, 0);
      } catch (e) { self.postMessage({kind:"error", message:e.message}); }
    };
    tick();
  } catch (e) { self.postMessage({kind:"error", message:e.message}); }
};
