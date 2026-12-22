// CoStudy stickman story — age doors, career doors, winding road.
// Road order respects every prerequisite in treePath.js (needs must be done
// before a node opens). Wallet: mom gives ₹100 once, finishing a node earns
// game ₹, buying the next course spends it. Costs stay below earnings so a
// learner following the road can never soft-lock.
import { TREE_NODES } from './treePath.js';

export const AGE_DOORS = [
  { id: 'kid', age: '5–10', label: 'School kid', line: 'bag bigger than me 🎒', color: '#ffd93d' },
  { id: 'teen', age: '11–16', label: 'School + dreams', line: 'marks… and big dreams', color: '#6bcb77' },
  { id: 'college', age: '17–19', label: 'College gate', line: 'new city, new life', color: '#4d96ff' },
  { id: 'adult', age: '20+', label: 'Job / switch', line: 'never too late', color: '#ff9f45' },
];

export const CAREERS = [
  { id: 'cse', label: 'B.Tech CSE', sub: 'code → job / startup', color: '#4d96ff', open: true,
    road: ['HTML', 'CSS', 'JavaScript', 'Python', 'DSA', 'React', 'Node', 'Cloud', 'AI', 'JOB ★'] },
  { id: 'hotel', label: 'Hotel Mgmt', sub: 'kitchen → hotel', color: '#ff9f45', open: false,
    road: ['Basics', 'Kitchen', 'Front desk', 'Housekeeping', 'Internship', 'Manager ★'] },
  { id: 'arts', label: 'Arts / Design', sub: 'draw → design', color: '#ff6b9d', open: false,
    road: ['Drawing', 'Colour', 'Figma', 'Portfolio', 'Clients ★'] },
  { id: 'bcom', label: 'B.Com', sub: 'accounts → business', color: '#6bcb77', open: false,
    road: ['Accounts', 'Tally', 'GST', 'Excel', 'CA / Job ★'] },
  { id: 'bsc', label: 'B.Sc', sub: 'science → research', color: '#9b5de5', open: false,
    road: ['Basics', 'Lab', 'Projects', 'M.Sc', 'Research ★'] },
  { id: 'mech', label: 'Mech / ECE', sub: 'machines · circuits', color: '#ffd93d', open: false,
    road: ['Drawing', 'Machines', 'CAD', 'Internship', 'Engineer ★'] },
];

// demand: 1–5 qualitative reality check (not a statistic).
// layman: one real-life line. diff: practice difficulty ladder.
const META = {
  computer: { demand: 3, layman: 'Like learning to ride a cycle — first balance, then speed.', diff: 'easy' },
  internet: { demand: 4, layman: 'A website is a shop; the server is the shopkeeper far away.', diff: 'easy' },
  html: { demand: 5, layman: 'HTML is the skeleton of every page you open. Only as much as you need, first.', diff: 'easy' },
  css: { demand: 5, layman: 'CSS is the dress and makeup — same skeleton, now beautiful.', diff: 'easy' },
  js: { demand: 5, layman: 'JavaScript makes the page move, click, and think.', diff: 'medium' },
  git: { demand: 5, layman: 'Git is a time machine for your code. Broke it? Go back.', diff: 'easy' },
  python: { demand: 5, layman: 'Python reads like English. Computers finally listen.', diff: 'medium' },
  c: { demand: 4, layman: 'C shows what happens inside the machine, gear by gear.', diff: 'hard' },
  maths: { demand: 4, layman: 'Logic is just “if this, then that” — you already do it daily.', diff: 'medium' },
  sql: { demand: 5, layman: 'SQL asks the notebook questions: “show me all toppers.”', diff: 'medium' },
  linux: { demand: 5, layman: 'Linux is the engine room. DevOps and cloud live here.', diff: 'medium' },
  react: { demand: 5, layman: 'React builds pages from Lego blocks you reuse everywhere.', diff: 'medium' },
  ts: { demand: 4, layman: 'TypeScript catches your spelling mistakes before users do.', diff: 'medium' },
  node: { demand: 5, layman: 'Node is the kitchen behind the restaurant counter.', diff: 'medium' },
  dbms: { demand: 4, layman: 'DBMS keeps lakhs of records without losing even one.', diff: 'hard' },
  networks: { demand: 4, layman: 'Networks are roads; your data is the bus. DNS is the address board.', diff: 'hard' },
  os: { demand: 4, layman: 'The OS is the manager deciding who works, who waits.', diff: 'hard' },
  dsa: { demand: 5, layman: 'DSA is the queue, the stack of plates, the shortest road home.', diff: 'hard' },
  docker: { demand: 5, layman: 'Docker packs your app in a tiffin box — opens same everywhere.', diff: 'medium' },
  projects: { demand: 5, layman: 'Projects are proof. “I built this” beats “I watched this.”', diff: 'medium' },
  sysdesign: { demand: 5, layman: 'System design: what breaks when 1 crore people come at once?', diff: 'hard' },
  cloud: { demand: 5, layman: 'Cloud is renting a computer in Mumbai instead of buying one.', diff: 'medium' },
  ai: { demand: 5, layman: 'AI learns from examples, like a kid learns from practice sums.', diff: 'hard' },
  security: { demand: 5, layman: 'Security is the lock, the guard, and checking who has the key.', diff: 'hard' },
  portfolio: { demand: 5, layman: 'Your portfolio is your shop window. Make people stop.', diff: 'easy' },
  interview: { demand: 5, layman: 'Interviews test how you think aloud, not only what you know.', diff: 'hard' },
  jobready: { demand: 5, layman: 'The queue ends. Now you choose: job, or your own startup.', diff: 'medium' },
};

const ORDER = ['computer', 'internet', 'html', 'css', 'js', 'git', 'python', 'c', 'maths',
  'sql', 'linux', 'react', 'ts', 'node', 'dbms', 'networks', 'os', 'dsa', 'docker',
  'projects', 'sysdesign', 'cloud', 'ai', 'security', 'portfolio', 'interview', 'jobready'];

const byId = Object.fromEntries(TREE_NODES.map((n) => [n.id, n]));
export const ROAD = ORDER.map((id, i) => ({
  ...byId[id],
  ...META[id],
  step: i + 1,
  chapters: 4 + (i % 5),
  projects: 2,
  cost: i < 3 ? 0 : 40 + (i % 6) * 10, // ₹40–90, always below the ₹100 earn
  earn: 100,
}));

// Character development as the road is walked.
export function heroStage(doneCount) {
  if (doneCount >= 24) return { id: 'founder', label: 'own office 🏢' };
  if (doneCount >= 16) return { id: 'tie', label: 'interview ready 👔' };
  if (doneCount >= 9) return { id: 'glasses', label: 'builder 🤓' };
  if (doneCount >= 3) return { id: 'cap', label: 'coder 🧢' };
  return { id: 'bag', label: 'student 🎒' };
}

const KEY = 'costudy-story-v1';
export function loadStory() {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; }
}
export function saveStory(patch) {
  const next = { ...loadStory(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode */ }
  return next;
}
