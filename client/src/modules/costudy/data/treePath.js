// CoStudy huge tree — doors -> branch -> nodes. Basics at roots, crown = job.
// building: existing localCatalog building slug with real lessons (or null).
export const DOORS = [
  { id: 'school', label: 'School', sub: 'Class 6–10', color: '#ffd93d', open: true },
  { id: 'inter', label: 'Inter', sub: 'MPC · BiPC · CEC', color: '#6bcb77', open: true },
  { id: 'btech', label: 'B.Tech', sub: 'CSE · ECE · EEE · Mech', color: '#4d96ff', open: true },
  { id: 'degree', label: 'Degree', sub: 'B.Sc · B.Com · BBA', color: '#ff9f45', open: false },
  { id: 'job', label: 'Job', sub: 'Interview · Placement', color: '#ff6b9d', open: true },
];
export const BTECH_BRANCHES = [
  { id: 'cse', label: 'CSE', sub: 'the huge tree ↓', color: '#4d96ff', open: true },
  { id: 'ece', label: 'ECE', sub: 'growing soon', color: '#ffd93d', open: false },
  { id: 'eee', label: 'EEE', sub: 'growing soon', color: '#6bcb77', open: false },
  { id: 'mech', label: 'Mech', sub: 'growing soon', color: '#ff9f45', open: false },
];
// x,y in 1240x980 canvas. needs = prerequisite node ids (all must be done to unlock).
const N = (id, label, x, y, branch, needs, building, learn) =>
  ({ id, label, x, y, branch, needs, building, learn });
export const TREE_NODES = [
  // roots — basics everyone starts here
  N('computer', 'Computer\nBasics', 620, 905, 'root', [], null, 'Files, folders, typing, shortcuts'),
  N('internet', 'How Internet\nWorks', 500, 820, 'root', ['computer'], null, 'Browser, website, server, URL'),
  N('html', 'HTML', 390, 745, 'web', ['internet'], 'html-building', 'Tags, forms, semantic page'),
  N('css', 'CSS', 520, 725, 'web', ['html'], 'css-building', 'Flex, grid, responsive, animation'),
  N('js', 'JavaScript', 650, 745, 'web', ['css'], 'javascript-building', 'DOM, events, fetch, async'),
  N('git', 'Git &\nGitHub', 780, 820, 'root', ['computer'], null, 'Commit, branch, push, PR'),
  N('maths', 'Maths\nLogic', 860, 905, 'root', [], 'math-ai-building', 'Logic, sets, probability basics'),
  // trunk — programming core
  N('python', 'Python', 300, 630, 'prog', ['js'], 'python-building', 'Syntax, loops, functions, OOP'),
  N('c', 'C / C++', 450, 610, 'prog', ['js'], 'c-building', 'Pointers, memory, OOP'),
  N('dsa', 'DSA', 620, 600, 'prog', ['python'], 'dsa-building', 'Arrays, trees, graphs, DP'),
  N('sql', 'SQL', 790, 630, 'data', ['python'], 'sql-building', 'SELECT, JOIN, GROUP BY'),
  N('linux', 'Linux', 930, 720, 'sys', ['git'], null, 'Terminal, files, permissions'),
  // branches — build real things
  N('react', 'React', 230, 500, 'web', ['js', 'git'], 'react-building', 'Components, hooks, state'),
  N('ts', 'TypeScript', 380, 475, 'web', ['react'], 'typescript-building', 'Types, interfaces, generics'),
  N('node', 'Node +\nAPIs', 540, 465, 'web', ['js', 'sql'], 'nodejs-building', 'Express, REST, auth, JWT'),
  N('dbms', 'DBMS', 720, 475, 'data', ['sql'], 'dbms-building', 'Normal forms, indexing, transactions'),
  N('os', 'Operating\nSystems', 880, 500, 'sys', ['c', 'linux'], 'os-building', 'Process, thread, memory, scheduling'),
  N('networks', 'Computer\nNetworks', 1010, 600, 'sys', ['internet', 'linux'], 'networks-building', 'TCP/IP, DNS, HTTP, sockets'),
  // upper canopy — advanced
  N('projects', 'Build\nProjects', 180, 360, 'crown', ['react', 'node'], null, '3 real apps, deployed live'),
  N('docker', 'Docker', 360, 335, 'sys', ['linux', 'node'], 'docker-building', 'Images, containers, compose'),
  N('sysdesign', 'System\nDesign', 560, 330, 'crown', ['dsa', 'dbms', 'networks'], null, 'Scale, cache, queues, load balancer'),
  N('cloud', 'Cloud\nAWS', 740, 345, 'sys', ['docker'], 'aws-building', 'EC2, S3, deploy, cost control'),
  N('ai', 'AI / ML', 920, 360, 'data', ['python', 'maths', 'sql'], 'ml-building', 'Models, training, LLMs, RAG'),
  N('security', 'Cyber\nSecurity', 1070, 470, 'sys', ['networks', 'os'], 'soc-building', 'OWASP, auth, pentest basics'),
  // crown — earn
  N('portfolio', 'Portfolio', 300, 205, 'crown', ['projects'], null, 'GitHub, resume, live links'),
  N('interview', 'Interview\nPrep', 620, 190, 'crown', ['dsa', 'sysdesign', 'projects'], null, 'DSA rounds, HR, mock interviews'),
  N('jobready', 'JOB\nREADY ★', 620, 80, 'crown', ['interview', 'portfolio'], null, 'Apply, crack, earn'),
];
export const BRANCH_COLORS = {
  root: '#8a5a2b', web: '#4d96ff', prog: '#6bcb77',
  data: '#ff9f45', sys: '#9b5de5', crown: '#ff6b9d',
};
const KEY = 'costudy-tree-done-v1';
export function getTreeDone() {
  try { return new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); }
  catch { return new Set(); }
}
export function markTreeDone(id) {
  const s = getTreeDone(); s.add(id);
  try { localStorage.setItem(KEY, JSON.stringify([...s])); } catch { /* private mode */ }
  return s;
}
export function nodeState(node, done) {
  if (done.has(node.id)) return 'done';
  return node.needs.every((n) => done.has(n)) ? 'open' : 'locked';
}
