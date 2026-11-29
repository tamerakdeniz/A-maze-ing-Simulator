import { simulate } from './simulator';
import type { Config } from './config';
self.onmessage = (event: MessageEvent<Config>) => {
  try {
    self.postMessage({ timeline: simulate(event.data) });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};
