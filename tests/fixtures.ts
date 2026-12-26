import type { Card } from '../src/deck';

export const sample: Card[] = [
  { question: 'What separates two watersheds?', answer: 'A drainage divide — often a ridge. KEYONLY735', reverse: false },
  { question: 'Which river flows through Montréal?', answer: 'The St. Lawrence River.', reverse: false },
  { question: 'An area where fresh water mixes with the sea', answer: 'Estuary', reverse: true },
  { question: 'What does “riparian” mean?', answer: 'Along the banks of a river or stream.', reverse: false },
  { question: 'What is a river’s mouth?', answer: 'The point where it flows into another body of water.', reverse: false },
];

export const twoWay = { front: 'FRONTMARK834', back: 'BACKMARK275' };

export const oversized: Card = {
  question: 'Explain the following observation: ' + 'W'.repeat(2700) + ' ENDQUESTION',
  answer: Array.from({ length: 74 }, (_, i) => `Step ${i + 1}: Measure the café’s water level — then check for changes.`).join('\n') + ' ENDANSWER',
  reverse: false,
};
