import { answerThought, type ThoughtRequest } from './thinking';

self.onmessage = (event: MessageEvent<ThoughtRequest>) => {
  self.postMessage({ id: event.data.id, answer: answerThought(event.data) });
};
