// CoStudy doors/tree: structure, unlock chain roots->crown, real lesson links.
const assert = require('assert');
(async () => {
  const { DOORS, BTECH_BRANCHES, TREE_NODES, nodeState } =
    await import('../client/src/modules/costudy/data/treePath.js');
  const { LOCAL_BUILDINGS } =
    await import('../client/src/modules/costudy/data/localCatalog.js');
  let n = 0; const ok = (c, m) => { assert(c, m); n++; };

  ok(DOORS.map(d => d.id).join() === 'school,inter,btech,degree,job', 'doors school..job');
  ok(BTECH_BRANCHES[0].id === 'cse' && BTECH_BRANCHES[0].open, 'CSE door open');
  ok(BTECH_BRANCHES.slice(1).every(b => !b.open), 'other branches honest soon');
  ok(TREE_NODES.length >= 24, 'huge tree 24+ nodes');
  const ids = new Set(TREE_NODES.map(x => x.id));
  ok(ids.size === TREE_NODES.length, 'unique ids');
  ok(TREE_NODES.every(x => x.needs.every(p => ids.has(p))), 'prereqs exist');
  // acyclic + crown reachable by completing in topo order
  const done = new Set(); let progressed = true;
  while (progressed) { progressed = false;
    for (const x of TREE_NODES) if (!done.has(x.id) && nodeState(x, done) === 'open') { done.add(x.id); progressed = true; } }
  ok(done.size === TREE_NODES.length, 'whole tree unlockable, no cycle/dead node');
  // basics first: HTML before CSS before JS before React; crown last
  const empty = new Set();
  ok(nodeState(TREE_NODES.find(x => x.id === 'computer'), empty) === 'open', 'roots open');
  ok(nodeState(TREE_NODES.find(x => x.id === 'css'), empty) === 'locked', 'css locked till html');
  ok(nodeState(TREE_NODES.find(x => x.id === 'jobready'), empty) === 'locked', 'job crown locked');
  const slugs = new Set(LOCAL_BUILDINGS.map(b => b.slug));
  ok(TREE_NODES.filter(x => x.building).every(x => slugs.has(x.building)), 'lesson links are real buildings');
  ok(TREE_NODES.filter(x => x.building).length >= 14, '14+ nodes open real lessons');
  console.log(`costudy_tree ${n}/${n} PASS`);
})().catch((e) => { console.error(e); process.exit(1); });
