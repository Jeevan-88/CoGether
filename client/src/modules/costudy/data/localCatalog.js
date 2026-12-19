/**
 * CoStudy local content catalog (content-as-code pipeline, client side).
 *
 * Why this exists: the server seed (migration 011) ships 15 districts,
 * 28 buildings and 12 subjects, but only ONE lesson (HTML node 1). Every
 * other building either 404s (no subject) or renders an empty roadmap, and
 * the whole city is blank when the API is unreachable. This catalog is the
 * structured, original lesson content that makes navigation work
 * end-to-end today:
 *
 *   district -> building -> subject (course) -> node -> lesson + quiz
 *
 * Shapes deliberately mirror the API responses
 * (GET /api/v1/costudy/{districts,buildings,subjects/:slug/roadmap,nodes/:id})
 * so views can merge server data (progress status) with local content, and
 * so this file can later be lifted into a DB seed/upsert script unchanged
 * (see plan: cogether-content-features-plan.md §6.1). All lesson text here
 * is original writing for CoGether — no copied course material.
 *
 * Node ids for HTML reuse the seeded ids (node_html_01..04) so server
 * progress rows line up; other ids are local until seeded server-side.
 */

import { EXTRA_COURSES, EXTRA_NODES_BY_COURSE } from './moreCourses.js';
import { WAVE3_COURSES } from './wave3Courses.js';

// ── Districts (mirror seed; grid_x/grid_y are map-canvas coordinates) ──
const DISTRICT_DEFS = [
  ['dist_foundation', 'foundation', 'Foundation District', '#FFE082', 'Mathematics, Physics, Discrete Math & Engineering Logic.', 'Binary'],
  ['dist_programming', 'programming', 'Programming District', '#80D8FF', 'C, C++, Java, Python, Data Structures & Algorithms.', 'Code2'],
  ['dist_web', 'web', 'Web District', '#CCFF00', 'HTML, CSS, JavaScript, TypeScript, React & Node.js.', 'Globe'],
  ['dist_cs', 'computer-science', 'Computer Science District', '#B388FF', 'Theory of Computation, Compilers, Architecture & OS.', 'Cpu'],
  ['dist_db', 'database', 'Database District', '#FF80AB', 'SQL, DBMS, PostgreSQL, Redis & Schema Architecture.', 'Database'],
  ['dist_net', 'network', 'Network District', '#A7FFEB', 'Computer Networks, Protocols, Routing & Sockets.', 'Radio'],
  ['dist_systems', 'systems', 'Systems District', '#FFD180', 'Linux, Distributed Systems, Concurrency & Low-Level Code.', 'Terminal'],
  ['dist_se', 'software-engineering', 'Software Engineering District', '#EA80FC', 'Design Patterns, System Design, Testing & Microservices.', 'Layers'],
  ['dist_data', 'data', 'Data District', '#84FFFF', 'Data Analysis, Pandas, Big Data & Apache Spark.', 'BarChart'],
  ['dist_ai', 'ai', 'AI District', '#FF3366', 'Math for AI, Statistics, ML, Deep Learning & LLMs.', 'Sigma'],
  ['dist_cloud', 'cloud', 'Cloud District', '#B9F6CA', 'AWS, Docker, Kubernetes, Terraform & Observability.', 'Server'],
  ['dist_devops', 'devops', 'DevOps District', '#FF9E80', 'Linux Admin, CI/CD, GitOps & SRE.', 'GitBranch'],
  ['dist_security', 'cybersecurity', 'Cybersecurity District', '#FF5252', 'Network Security, SOC, Pentesting & Cryptography.', 'Shield'],
  ['dist_ece', 'electronics', 'Electronics / ECE District', '#FFFF8D', 'Digital Logic, Microprocessors, Embedded & IoT.', 'Zap'],
  ['dist_career', 'career', 'Career District', '#69F0AE', 'Frontend, Backend, Full Stack & AI Portfolios.', 'Award']
];

export const LOCAL_DISTRICTS = DISTRICT_DEFS.map(([id, slug, name, theme_color, description, icon], idx) => ({
  id,
  slug,
  name,
  theme_color,
  description,
  icon,
  order_index: idx + 1,
  grid_x: 100 + (idx % 4) * 580,
  grid_y: 100 + Math.floor(idx / 4) * 520
}));

// ── Buildings (mirror seed ids/slugs so API + local data merge cleanly) ──
const BUILDING_DEFS = [
  ['bld_html', 'dist_web', 'html-building', 'HTML Building', 'Document Engineering', 'FileCode'],
  ['bld_css', 'dist_web', 'css-building', 'CSS Building', 'Visual Design Systems', 'Palette'],
  ['bld_javascript', 'dist_web', 'javascript-building', 'JavaScript Building', 'Interactive Client Systems', 'Zap'],
  ['bld_typescript', 'dist_web', 'typescript-building', 'TypeScript Building', 'Typed Web Applications', 'Shield'],
  ['bld_react', 'dist_web', 'react-building', 'React Building', 'Component Architecture', 'Layers'],
  ['bld_nodejs', 'dist_web', 'nodejs-building', 'Node.js Building', 'Server Runtimes & APIs', 'Server'],
  ['bld_c', 'dist_programming', 'c-building', 'C Building', 'Systems Programming', 'Terminal'],
  ['bld_cpp', 'dist_programming', 'cpp-building', 'C++ Building', 'Object Oriented Programming', 'Boxes'],
  ['bld_java', 'dist_programming', 'java-building', 'Java Building', 'Enterprise Computing', 'Terminal'],
  ['bld_python', 'dist_programming', 'python-building', 'Python Building', 'Automation & Scripting', 'FileCode2'],
  ['bld_dsa', 'dist_programming', 'dsa-building', 'Data Structures Building', 'Memory & Organization', 'FolderTree'],
  ['bld_algo', 'dist_programming', 'algo-building', 'Algorithms Building', 'Computational Complexity', 'GitBranch'],
  ['bld_sql', 'dist_db', 'sql-building', 'SQL Building', 'Relational Query Language', 'Database'],
  ['bld_dbms', 'dist_db', 'dbms-building', 'DBMS Building', 'Database Engine Foundations', 'Database'],
  ['bld_postgres', 'dist_db', 'postgres-building', 'PostgreSQL Building', 'Advanced Relational Store', 'Database'],
  ['bld_redis', 'dist_db', 'redis-building', 'Redis Building', 'In-Memory Caching & Streams', 'Zap'],
  ['bld_math_ai', 'dist_ai', 'math-ai-building', 'Mathematics for AI', 'Linear Algebra & Calculus', 'Sigma'],
  ['bld_ml', 'dist_ai', 'ml-building', 'Machine Learning Building', 'Statistical Models', 'BarChart'],
  ['bld_deep_learning', 'dist_ai', 'deep-learning-building', 'Deep Learning Building', 'Neural Architectures', 'Layers'],
  ['bld_llm_rag', 'dist_ai', 'llm-rag-building', 'LLMs & RAG Building', 'Generative Intelligence', 'Eye'],
  ['bld_docker', 'dist_cloud', 'docker-building', 'Docker Building', 'Container Virtualization', 'Boxes'],
  ['bld_k8s', 'dist_cloud', 'k8s-building', 'Kubernetes Building', 'Cluster Orchestration', 'Settings'],
  ['bld_aws', 'dist_cloud', 'aws-building', 'AWS Building', 'Cloud Infrastructure', 'Globe'],
  ['bld_os', 'dist_cs', 'os-building', 'Operating Systems Building', 'Kernels & Process Scheduling', 'Settings'],
  ['bld_networks', 'dist_net', 'networks-building', 'Computer Networks Building', 'OSI & TCP/IP Stack', 'Wifi'],
  ['bld_soc', 'dist_security', 'soc-building', 'SOC Security Center', 'Incident Response & Threat Intel', 'Shield'],
  ['bld_career_frontend', 'dist_career', 'career-frontend', 'Frontend Engineer Arena', 'Client Engineering Capstone', 'Palette'],
  ['bld_career_backend', 'dist_career', 'career-backend', 'Backend Engineer Arena', 'APIs, DBs & Scalability Capstone', 'Server']
];

export const LOCAL_BUILDINGS = BUILDING_DEFS.map(([id, district_id, slug, name, category, icon]) => ({
  id,
  district_id,
  slug,
  name,
  category,
  icon,
  status: 'AVAILABLE'
}));

// ── Courses: subject + ordered nodes, each node carries a real lesson ──
// lesson: { id, title, summary, reading_time_minutes, key_takeaways[],
//           sections[{heading, body, code?}], quiz[{question, options[],
//           answerIndex, explanation}], sandbox_starter_code? }
export const LOCAL_COURSES = [
  {
    subject: {
      id: 'sub_html', slug: 'html-foundations', name: 'HTML & Web Document Engineering',
      description: 'Semantic markup, forms, media and accessibility — the structure every web page is built on.',
      syllabus_code: 'CS-WEB101', building_id: 'bld_html', building_slug: 'html-building',
      building_name: 'HTML Building', district_name: 'Web District', district_color: '#CCFF00'
    },
    nodes: [
      {
        id: 'node_html_01', node_order: 1, slug: 'reception-architecture',
        title: 'HTML Architecture & Document Anatomy', location_type: 'RECEPTION', estimated_minutes: 12,
        description: 'DOCTYPE, the head/body split, and how a browser turns markup into a DOM tree.',
        lesson: {
          id: 'lesson_html_01', title: 'Anatomy of an HTML Document', reading_time_minutes: 6,
          summary: 'Every page starts as a text file the browser parses into a tree of elements. Learn the skeleton once and every page you ever read makes sense.',
          key_takeaways: [
            '<!DOCTYPE html> switches the browser into standards mode — always include it.',
            'The <head> holds metadata (charset, viewport, title); the <body> holds what is painted.',
            'Elements nest into a tree (the DOM); correct nesting is what makes CSS and JS predictable.'
          ],
          sections: [
            { heading: 'A document is a tree, not a picture', body: 'When a browser loads an HTML file it reads it top to bottom and builds a tree of nodes called the DOM (Document Object Model). The <html> element is the root, <head> and <body> are its two children, and everything you see — headings, paragraphs, buttons — hangs somewhere under <body>. CSS styles nodes in this tree and JavaScript reads and changes them, so understanding the tree is understanding the page.' },
            { heading: 'The five lines every page needs', body: 'A minimal, correct document declares its type, language, character encoding, viewport behaviour and title before any visible content. The viewport line is what stops phones from rendering your page as a shrunken desktop site.', code: '<!DOCTYPE html>\n<html lang="en">\n  <head>\n    <meta charset="UTF-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n    <title>My Page</title>\n  </head>\n  <body>\n    <h1>Hello</h1>\n  </body>\n</html>' },
            { heading: 'Nesting rules', body: 'Most elements come in pairs: an opening tag and a closing tag, with content between them. Elements must close in the reverse order they opened — <p><strong>bold</strong></p> is valid, <p><strong>bold</p></strong> is not, and browsers will silently "repair" it into a tree you did not intend. A few elements (meta, img, br, input) are void: they never have a closing tag or children.' }
          ],
          quiz: [
            { question: 'What does <!DOCTYPE html> do?', options: ['Loads the HTML library', 'Tells the browser to use standards-mode rendering', 'Sets the page language'], answerIndex: 1, explanation: 'Without it, browsers fall back to quirks mode, an emulation of 1990s layout bugs.' },
            { question: 'Where does the <title> element belong?', options: ['Inside <body>', 'Inside <head>', 'After </html>'], answerIndex: 1, explanation: 'Title is metadata, so it lives in the head; it labels the tab, not the page body.' }
          ],
          sandbox_starter_code: '<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <title>My First Page</title>\n</head>\n<body>\n  <h1>Hello, CoStudy</h1>\n  <p>Edit me and press Run.</p>\n</body>\n</html>'
        }
      },
      {
        id: 'node_html_02', node_order: 2, slug: 'elements-lab-text',
        title: 'Elements Lab: Text, Lists & Hypertext', location_type: 'ELEMENTS LAB', estimated_minutes: 12,
        description: 'Headings, paragraphs, lists and links — the vocabulary of written web content.',
        lesson: {
          id: 'lesson_html_02', title: 'Text, Lists and Links', reading_time_minutes: 6,
          summary: 'Headings give a page its outline, lists group related items, and anchors connect documents into the web.',
          key_takeaways: [
            'Use one <h1> per page and never skip heading levels for looks — size is CSS\u2019s job.',
            '<ul> is for unordered items, <ol> when order matters; list items are always <li>.',
            'Link text should describe the destination ("Read the syllabus", not "click here").'
          ],
          sections: [
            { heading: 'Headings are an outline', body: 'Screen readers and search engines read your headings as a table of contents. A page about a trip might have an <h1> for the trip name, <h2> for each day, and <h3> for stops within a day. If you pick a heading level because you like its default size, the outline stops making sense for anyone not looking at the screen.' },
            { heading: 'Lists group meaning', body: 'Any time you write three or more related items — ingredients, steps, menu entries — a list element tells assistive technology "these belong together, and there are N of them". Navigation menus are conventionally a <ul> of links inside a <nav>.', code: '<h2>Packing list</h2>\n<ul>\n  <li>Notebook</li>\n  <li>Charger</li>\n  <li>Water bottle</li>\n</ul>\n\n<h2>Morning routine</h2>\n<ol>\n  <li>Wake up</li>\n  <li>Revise yesterday\u2019s lesson</li>\n  <li>Breakfast</li>\n</ol>' },
            { heading: 'Anchors make the web', body: 'An <a> element with an href attribute is a hyperlink. The href can be a full URL, a path on the same site, or a fragment like #fees that jumps to the element with id="fees" on the same page. Add rel="noopener" when opening a new tab with target="_blank" so the new page cannot script-control yours.' }
          ],
          quiz: [
            { question: 'Your page has an <h1> and needs a sub-section title. Which element?', options: ['<h1> again, styled smaller', '<h2>', '<h4> because it looks right'], answerIndex: 1, explanation: 'Heading levels express outline depth; styling handles appearance.' },
            { question: 'Which list fits recipe steps that must happen in order?', options: ['<ul>', '<ol>', '<dl> only'], answerIndex: 1, explanation: '<ol> numbers items and announces their position.' }
          ],
          sandbox_starter_code: '<h1>My Study Plan</h1>\n<h2>This week</h2>\n<ol>\n  <li>Finish HTML Building</li>\n  <li>Start CSS Building</li>\n</ol>\n<p>More at <a href="#plan">the plan</a>.</p>'
        }
      },
      {
        id: 'node_html_03', node_order: 3, slug: 'forms-workshop',
        title: 'Forms Workshop: Inputs, Validation & State', location_type: 'FORMS WORKSHOP', estimated_minutes: 14,
        description: 'Labels, input types and built-in validation — collecting data users can actually complete.',
        lesson: {
          id: 'lesson_html_03', title: 'Forms People Can Finish', reading_time_minutes: 7,
          summary: 'A form is a conversation. Labels, the right input types and native validation do most of the work before any JavaScript runs.',
          key_takeaways: [
            'Every input needs a <label> connected with for/id — it enlarges the click target and names the field for screen readers.',
            'type="email", type="number" etc. give free validation and the right mobile keyboard.',
            'required, minlength and pattern are checked by the browser before submission.'
          ],
          sections: [
            { heading: 'Labels are not decoration', body: 'Clicking a label focuses its input, which matters on small screens and for anyone with motor difficulties. The connection is explicit: the label\u2019s for attribute must equal the input\u2019s id. Placeholder text is not a label — it vanishes as soon as typing starts, taking the instructions with it.' },
            { heading: 'Let the browser validate', body: 'Before writing validation code, use what HTML gives you. An email input rejects text without an @, a number input can carry min and max, and required blocks empty submission with a localised message. JavaScript validation then becomes a second layer, not the only one.', code: '<form action="/apply" method="post">\n  <label for="name">Full name</label>\n  <input id="name" name="name" required minlength="2" />\n\n  <label for="email">Email</label>\n  <input id="email" name="email" type="email" required />\n\n  <button type="submit">Apply</button>\n</form>' },
            { heading: 'Names carry the data', body: 'When a form submits, the browser sends name=value pairs. An input without a name attribute sends nothing, however beautifully it is styled. Radio buttons share one name to form a group where only one can be selected; checkboxes each keep their own name (or share one for multi-value groups).' }
          ],
          quiz: [
            { question: 'How is a label connected to its input?', options: ['By being placed above it', 'label for = input id', 'By sharing a CSS class'], answerIndex: 1, explanation: 'The for/id pair is the programmatic link assistive tech uses.' },
            { question: 'An input has an id but no name. On submit, its value…', options: ['Is sent using the id', 'Is not sent at all', 'Is sent as "undefined"'], answerIndex: 1, explanation: 'Only named controls contribute data to a submission.' }
          ],
          sandbox_starter_code: '<form>\n  <label for="city">Your city</label>\n  <input id="city" name="city" required />\n  <button type="submit">Save</button>\n</form>'
        }
      },
      {
        id: 'node_html_04', node_order: 4, slug: 'semantic-arena',
        title: 'Semantic Arena: Layout Landmarks', location_type: 'SEMANTIC ARENA', estimated_minutes: 12,
        description: 'header, nav, main, article, footer — naming page regions so machines understand them.',
        lesson: {
          id: 'lesson_html_04', title: 'Semantic Landmarks', reading_time_minutes: 6,
          summary: 'A page built from named regions can be navigated by keyboard, screen reader and search crawler. A page built from anonymous divs cannot.',
          key_takeaways: [
            'Landmarks (header, nav, main, footer) let screen-reader users jump between regions.',
            'There should be exactly one visible <main> per page.',
            'Reach for <div> only when no element describes the content — it means "no meaning".'
          ],
          sections: [
            { heading: 'Div soup vs named regions', body: 'Two pages can look identical while meaning completely different things. <div class="header"> tells a machine nothing; <header> announces "introductory region". Screen readers offer landmark navigation — press a key, jump to main content, skip the menu — but only if the landmarks exist.' },
            { heading: 'The standard skeleton', body: 'Most pages share a shape: a header with the site name and navigation, one main region with the unique content, articles or sections inside it, and a footer with the small print. Start from this skeleton and you rarely need extra wrappers.', code: '<body>\n  <header>\n    <p>CoGether</p>\n    <nav><a href="/">Home</a> <a href="/study">Study</a></nav>\n  </header>\n  <main>\n    <article>\n      <h1>Why semantics matter</h1>\n      <p>…</p>\n    </article>\n  </main>\n  <footer><p>Made with care.</p></footer>\n</body>' },
            { heading: 'article vs section', body: 'An <article> is content that would make sense lifted out on its own — a blog post, a product card, a comment. A <section> is a thematic chunk of a larger whole and should normally start with a heading. When in doubt, ask: "would this appear in an RSS feed by itself?" If yes, article; if no, section.' }
          ],
          quiz: [
            { question: 'How many visible <main> elements should a page have?', options: ['One per section', 'Exactly one', 'As many as needed'], answerIndex: 1, explanation: 'Main marks the unique primary content; duplicates break landmark navigation.' },
            { question: 'A standalone blog post in a list is best marked up as…', options: ['<article>', '<aside>', '<div class="post">'], answerIndex: 0, explanation: 'Article = self-contained, independently distributable content.' }
          ],
          sandbox_starter_code: '<header><nav><a href="#">Home</a></nav></header>\n<main>\n  <article>\n    <h1>My first article</h1>\n    <p>Semantic and proud.</p>\n  </article>\n</main>\n<footer>Footer</footer>'
        }
      }
    ]
  },
  {
    subject: {
      id: 'sub_css', slug: 'css-mastery', name: 'Modern CSS & Visual Styling',
      description: 'Selectors, the cascade, Flexbox and Grid — turning structured documents into designed interfaces.',
      syllabus_code: 'CS-WEB102', building_id: 'bld_css', building_slug: 'css-building',
      building_name: 'CSS Building', district_name: 'Web District', district_color: '#CCFF00'
    },
    nodes: [
      {
        id: 'node_css_01', node_order: 1, slug: 'selectors-cascade',
        title: 'Selectors & the Cascade', location_type: 'STYLE STUDIO', estimated_minutes: 12,
        description: 'How the browser decides which rule wins when several target the same element.',
        lesson: {
          id: 'lesson_css_01', title: 'Which Rule Wins? The Cascade', reading_time_minutes: 6,
          summary: 'CSS conflicts are not random. Specificity, order and inheritance follow rules you can predict — and debug.',
          key_takeaways: [
            'Specificity ranks: inline style > id > class/attribute > element.',
            'Equal specificity? The rule written later wins.',
            'Inherited properties (color, font) flow to children; box properties (margin, border) do not.'
          ],
          sections: [
            { heading: 'Selectors aim, declarations paint', body: 'A CSS rule has a selector (which elements) and declarations (what changes). p { color: navy } targets every paragraph. .warning targets elements with class="warning", and #fees targets the single element with id="fees". Classes are the workhorse: reusable, and specific enough without being brittle.' },
            { heading: 'Specificity, counted', body: 'When two rules set the same property on the same element, the browser compares specificity as a score: count ids, then classes, then elements. #fees (1,0,0) beats .card .price (0,2,0) beats div p (0,0,2). This is why sprinkling ids through a stylesheet eventually forces you into !important — avoid both, and let classes and source order do the work.', code: 'p { color: #333; }          /* (0,0,1) */\n.note { color: #555; }       /* (0,1,0) wins over p */\n.card .note { color: navy; } /* (0,2,0) wins over .note */' },
            { heading: 'Inheritance saves typing', body: 'Set font-family and color on body and every descendant inherits them unless overridden. Margins and borders do not inherit — imagine the chaos if every nested element copied its parent\u2019s border. Knowing which properties inherit explains most "why is this text that colour?" mysteries.' }
          ],
          quiz: [
            { question: 'Which selector has the highest specificity?', options: ['.card .title', '#title', 'div h2'], answerIndex: 1, explanation: 'One id (1,0,0) outranks any number of classes.' },
            { question: 'Two identical-specificity rules conflict. The winner is…', options: ['The first written', 'The last written', 'Neither — both are dropped'], answerIndex: 1, explanation: 'Source order is the final tiebreaker in the cascade.' }
          ],
          sandbox_starter_code: '<style>\n  p { color: #555; }\n  .note { color: navy; font-weight: bold; }\n</style>\n<p>Plain paragraph.</p>\n<p class="note">This one wins by class.</p>'
        }
      },
      {
        id: 'node_css_02', node_order: 2, slug: 'flexbox-layout',
        title: 'Flexbox: One-Dimensional Layout', location_type: 'LAYOUT LAB', estimated_minutes: 14,
        description: 'Rows and columns that align, space and wrap — the layout system behind most components.',
        lesson: {
          id: 'lesson_css_02', title: 'Flexbox Without Tears', reading_time_minutes: 7,
          summary: 'Flexbox lays items along one axis. Master the container properties and navbars, card rows and centering become one-liners.',
          key_takeaways: [
            'display:flex on the parent; children become flex items automatically.',
            'justify-content aligns along the main axis, align-items across it.',
            'gap spaces items without margin hacks; flex-wrap lets rows break gracefully.'
          ],
          sections: [
            { heading: 'Container first', body: 'Flexbox is switched on at the parent. The parent\u2019s flex-direction (row by default) defines the main axis; everything else is relative to that axis. Most confusion comes from forgetting which axis is which after switching to column.', code: '.toolbar {\n  display: flex;\n  justify-content: space-between; /* main axis: horizontal */\n  align-items: center;            /* cross axis: vertical */\n  gap: 12px;\n}' },
            { heading: 'Centering, finally', body: 'The classic interview joke — "center a div" — is two declarations with flexbox: justify-content:center and align-items:center on a parent with a defined height. The child needs no margins, transforms or absolute positioning.' },
            { heading: 'Let items share space', body: 'flex:1 on an item tells it to grow and absorb leftover space; two items with flex:1 split evenly, flex:2 takes twice the share of flex:1. Combined with flex-wrap:wrap and a min-width on cards, a row becomes a responsive grid-ish layout with no media queries.' }
          ],
          quiz: [
            { question: 'In a row flex container, justify-content controls…', options: ['Vertical alignment', 'Horizontal distribution', 'Item size'], answerIndex: 1, explanation: 'Main axis is horizontal in row direction.' },
            { question: 'Two items, flex:2 and flex:1, share 300px of free space as…', options: ['150 / 150', '200 / 100', '300 / 0'], answerIndex: 1, explanation: 'Free space splits in proportion to grow factors.' }
          ],
          sandbox_starter_code: '<style>\n  .row { display:flex; gap:10px; }\n  .box { flex:1; background:#CCFF00; border:2px solid #0B0B0B; padding:16px; text-align:center; font-weight:bold; }\n</style>\n<div class="row"><div class="box">A</div><div class="box">B</div><div class="box">C</div></div>'
        }
      }
    ]
  },
  {
    subject: {
      id: 'sub_javascript', slug: 'javascript-core', name: 'JavaScript & Interactive Web',
      description: 'Variables, functions, arrays and events — making pages respond to people.',
      syllabus_code: 'CS-WEB201', building_id: 'bld_javascript', building_slug: 'javascript-building',
      building_name: 'JavaScript Building', district_name: 'Web District', district_color: '#CCFF00'
    },
    nodes: [
      {
        id: 'node_js_01', node_order: 1, slug: 'variables-functions',
        title: 'Variables, Values & Functions', location_type: 'SCRIPT LAB', estimated_minutes: 12,
        description: 'let/const, the core value types, and functions as reusable named behaviour.',
        lesson: {
          id: 'lesson_js_01', title: 'Values, Variables and Functions', reading_time_minutes: 6,
          summary: 'JavaScript programs are values flowing through functions. Declare bindings with const by default and let when reassignment is the point.',
          key_takeaways: [
            'const for bindings that never reassign, let for those that do; avoid var.',
            'Core types: number, string, boolean, null, undefined, object, array.',
            'A function returns a value; without return it gives back undefined.'
          ],
          sections: [
            { heading: 'Bindings, not boxes', body: 'A variable is a name bound to a value. const name = "Asha" binds name once; trying to rebind it throws. let score = 0 allows score = score + 10 later. Note that const objects can still mutate — const locks the binding, not the contents — so const user = { xp: 0 }; user.xp = 50 is legal.' },
            { heading: 'Functions package behaviour', body: 'A function takes inputs (parameters), does work, and returns an output. Arrow syntax is the compact modern form. Functions are values too: they can be stored, passed and returned, which is how event handlers and array methods like map work.', code: 'const greet = (name) => `Hello, ${name}!`;\n\nfunction xpForLevel(level) {\n  return level * 100;\n}\n\nconsole.log(greet("Asha"));   // Hello, Asha!\nconsole.log(xpForLevel(3));   // 300' },
            { heading: 'Equality without traps', body: 'Use === (strict equality) always. The loose == performs type coercion with surprising results ("0" == false is true). Truthiness matters in conditions: 0, "", null, undefined and NaN are falsy; everything else, including "0" and [], is truthy.' }
          ],
          quiz: [
            { question: 'const list = [1,2]; list.push(3); — what happens?', options: ['TypeError', 'Works: list is now [1,2,3]', 'list becomes [3]'], answerIndex: 1, explanation: 'const prevents rebinding, not mutation of the value.' },
            { question: '"5" === 5 evaluates to…', options: ['true', 'false', 'TypeError'], answerIndex: 1, explanation: 'Strict equality checks type as well as value.' }
          ],
          sandbox_starter_code: '<script>\n  const greet = (name) => `Hello, ${name}!`;\n  document.body.innerHTML = `<h1>${greet("learner")}</h1>`;\n</script>'
        }
      },
      {
        id: 'node_js_02', node_order: 2, slug: 'arrays-events',
        title: 'Arrays, Loops & DOM Events', location_type: 'INTERACTION LAB', estimated_minutes: 14,
        description: 'Transform lists with map/filter, and react to clicks by updating the DOM.',
        lesson: {
          id: 'lesson_js_02', title: 'Lists and Clicks', reading_time_minutes: 7,
          summary: 'Most interfaces are a list rendered on screen plus reactions to input. map/filter handle the list; addEventListener handles the input.',
          key_takeaways: [
            'map transforms every item, filter keeps some, find returns the first match.',
            'Prefer these over manual index loops — intent is clearer and off-by-one bugs vanish.',
            'addEventListener attaches behaviour without inline onclick attributes.'
          ],
          sections: [
            { heading: 'Transform, don\u2019t mutate', body: 'Given scores = [40, 85, 62], the passing scores are scores.filter(s => s >= 50) and their labels are .map(s => s + " marks"). Each method returns a new array, leaving the original untouched — code that does not mutate its inputs is far easier to reason about and test.', code: 'const lessons = [\n  { title: "HTML", done: true },\n  { title: "CSS", done: false },\n  { title: "JS", done: false }\n];\nconst remaining = lessons\n  .filter((l) => !l.done)\n  .map((l) => l.title);\n// remaining = ["CSS", "JS"]' },
            { heading: 'Events: the page talks back', body: 'document.querySelector finds elements; addEventListener registers a function to run when something happens. Inside the handler you typically read state, update it, and re-render the affected part of the DOM. Keeping one source of truth (a variable) and rendering from it beats scattering state across the DOM.', code: 'let count = 0;\nconst label = document.querySelector("#count");\ndocument.querySelector("#inc")\n  .addEventListener("click", () => {\n    count += 1;\n    label.textContent = count;\n  });' }
          ],
          quiz: [
            { question: '[1,2,3].map(n => n * 2) returns…', options: ['[1,2,3]', '[2,4,6]', '6'], answerIndex: 1, explanation: 'map builds a new array from the callback results.' },
            { question: 'filter returns…', options: ['The first matching item', 'A new array of matching items', 'true/false'], answerIndex: 1, explanation: 'find returns one item; filter returns all matches as an array.' }
          ],
          sandbox_starter_code: '<button id="inc">+1</button> <span id="count">0</span>\n<script>\n  let count = 0;\n  const label = document.querySelector("#count");\n  document.querySelector("#inc").addEventListener("click", () => {\n    count += 1;\n    label.textContent = count;\n  });\n</script>'
        }
      }
    ]
  },
  {
    subject: {
      id: 'sub_python_local', slug: 'python-basics', name: 'Python Basics',
      description: 'Variables, loops, functions and lists — a first programming language that reads like plain English.',
      syllabus_code: 'CS-PY101', building_id: 'bld_python', building_slug: 'python-building',
      building_name: 'Python Building', district_name: 'Programming District', district_color: '#80D8FF'
    },
    nodes: [
      {
        id: 'node_py_01', node_order: 1, slug: 'variables-types',
        title: 'Variables & Types in Python', location_type: 'SCRIPT LAB', estimated_minutes: 10,
        description: 'Assignment, numbers, strings and f-strings — Python\u2019s gentle on-ramp.',
        lesson: {
          id: 'lesson_py_01', title: 'First Steps in Python', reading_time_minutes: 5,
          summary: 'Python needs no declarations or semicolons. Assign a value, and the name exists; indentation, not braces, defines blocks.',
          key_takeaways: [
            'Assignment creates a name: score = 10. Types attach to values, not names.',
            'f-strings embed values in text: f"Score: {score}".',
            'Indentation is syntax — a block is the lines indented under a colon.'
          ],
          sections: [
            { heading: 'Names and values', body: 'Python variables are labels stuck onto values. score = 10 sticks the label score on the integer 10; score = "ten" moves the label to a string. The main built-in types are int, float, str, bool, list and dict. type(score) tells you what a label currently points at.' },
            { heading: 'Printing with f-strings', body: 'Prefix a string with f and braces become placeholders evaluated in place. This replaces clumsy concatenation and works for any type.', code: 'name = "Meera"\nxp = 250\nprint(f"{name} has {xp} XP")\nprint(f"Next level at {xp + 50} XP")' },
            { heading: 'Indentation is structure', body: 'Where C-like languages use braces, Python uses consistent indentation (four spaces by convention). The lines indented under if, for or def form its block. Mixing tabs and spaces causes errors — pick spaces and let your editor enforce it.' }
          ],
          quiz: [
            { question: 'After x = 5 then x = "five", type(x) is…', options: ['int', 'str', 'Error: type cannot change'], answerIndex: 1, explanation: 'Python names are untyped labels; the value carries the type.' },
            { question: 'Which prints "XP: 250" when xp = 250?', options: ['print("XP: {xp}")', 'print(f"XP: {xp}")', 'print("XP: " xp)'], answerIndex: 1, explanation: 'The f prefix enables placeholder substitution.' }
          ]
        }
      },
      {
        id: 'node_py_02', node_order: 2, slug: 'loops-functions',
        title: 'Loops, Lists & Functions', location_type: 'AUTOMATION LAB', estimated_minutes: 12,
        description: 'Iterate over lists, accumulate results, and package logic into functions.',
        lesson: {
          id: 'lesson_py_02', title: 'Loops and Functions', reading_time_minutes: 6,
          summary: 'A for loop visits each item in a list; a function names a reusable computation. Together they automate almost anything repetitive.',
          key_takeaways: [
            'for item in list: iterates values directly — no index bookkeeping.',
            'range(n) generates 0..n-1 when you do need positions.',
            'def name(args): … return value — indentation defines the body.'
          ],
          sections: [
            { heading: 'Iterating lists', body: 'Python\u2019s for loop reads like English: for lesson in lessons. To total numbers, keep an accumulator starting at 0 and add each item. List comprehensions compress the common pattern of building a new list: [s * 2 for s in scores].', code: 'scores = [40, 85, 62]\ntotal = 0\nfor s in scores:\n    total += s\nprint(total)            # 187\nprint([s for s in scores if s >= 50])  # [85, 62]' },
            { heading: 'Functions', body: 'Define once with def, call many times. Parameters are local names for the arguments passed in; return sends a value back to the caller. A function without return gives back None.', code: 'def average(values):\n    return sum(values) / len(values)\n\nprint(average([40, 85, 62]))  # 62.33…' }
          ],
          quiz: [
            { question: 'range(3) produces…', options: ['1, 2, 3', '0, 1, 2', '0, 1, 2, 3'], answerIndex: 1, explanation: 'range stops before its end value.' },
            { question: 'A function with no return statement returns…', options: ['0', 'None', 'It raises an error'], answerIndex: 1, explanation: 'None is Python\u2019s "no value" value.' }
          ]
        }
      }
    ]
  },
  {
    subject: {
      id: 'sub_math_ai_local', slug: 'maths-for-ai', name: 'Mathematics for AI',
      description: 'Functions, rates of change and vectors — the maths that machine learning is built from, in plain language.',
      syllabus_code: 'BS-MA201', building_id: 'bld_math_ai', building_slug: 'math-ai-building',
      building_name: 'Mathematics for AI', district_name: 'AI District', district_color: '#FF3366'
    },
    nodes: [
      {
        id: 'node_math_01', node_order: 1, slug: 'functions-rates',
        title: 'Functions & Rates of Change', location_type: 'ANALYSIS HALL', estimated_minutes: 12,
        description: 'What a derivative actually measures, and why training a model is just following slopes downhill.',
        lesson: {
          id: 'lesson_math_01', title: 'Derivatives: How Fast Is It Changing?', reading_time_minutes: 6,
          summary: 'A function maps inputs to outputs. Its derivative at a point is the slope there — how much the output moves when the input nudges.',
          key_takeaways: [
            'Slope = rise over run: change in output divided by change in input.',
            'A derivative is that slope measured over an infinitely small nudge.',
            'Gradient descent: repeatedly step opposite the slope to reduce error.'
          ],
          sections: [
            { heading: 'Slope you can feel', body: 'Ride a bicycle up a hill: gradient tells you how much height you gain per metre forward. For f(x) = x², near x = 3 the curve climbs steeply; near x = 0 it is almost flat. The derivative f\u2032(x) = 2x captures this: at x = 3 the slope is 6, at x = 0 it is 0, and for negative x the slope is negative — the curve descends as x increases toward zero.' },
            { heading: 'Why AI cares', body: 'Training a model means adjusting its parameters to reduce an error function. The gradient — the derivative with respect to every parameter at once — points in the direction of steepest increase in error, so stepping the opposite way (gradient descent) reduces it. Every neural network you will ever train is, at heart, this one idea repeated millions of times.' },
            { heading: 'A tiny worked example', body: 'Suppose error E(w) = (w − 4)², minimised at w = 4. The derivative is 2(w − 4). Start at w = 0: derivative −8, so step w by +0.1 × 8 = 0.8 → w = 0.8. Repeat and w walks toward 4, steps shrinking as the slope flattens. The 0.1 is the learning rate: too big and you overshoot forever, too small and training crawls.' }
          ],
          quiz: [
            { question: 'For f(x) = x², the slope at x = 5 is…', options: ['5', '10', '25'], answerIndex: 1, explanation: 'f\u2032(x) = 2x, so at x = 5 the slope is 10.' },
            { question: 'Gradient descent steps…', options: ['Along the gradient', 'Opposite the gradient', 'Randomly'], answerIndex: 1, explanation: 'The gradient points uphill in error; we want downhill.' }
          ]
        }
      },
      {
        id: 'node_math_02', node_order: 2, slug: 'vectors-matrices',
        title: 'Vectors & Matrices as Data', location_type: 'LINEAR ALGEBRA LAB', estimated_minutes: 12,
        description: 'A vector is a list of numbers with direction; a matrix transforms vectors. That is most of ML\u2019s data plumbing.',
        lesson: {
          id: 'lesson_math_02', title: 'Vectors and Matrices, Practically', reading_time_minutes: 6,
          summary: 'A student record [age, marks, attendance] is a vector. A matrix is a grid that can rotate, scale and mix such vectors — exactly what a neural layer does.',
          key_takeaways: [
            'A vector is an ordered list of numbers; dimension = how many.',
            'Dot product multiplies matching entries and adds them — a similarity score.',
            'Matrix × vector: each output entry is a dot product of a matrix row with the vector.'
          ],
          sections: [
            { heading: 'Data as vectors', body: 'Represent anything measurable as a list of numbers and it becomes a point in a space: a house as [area, rooms, age], a word embedding as 300 numbers capturing meaning. Distance between points then means similarity, which powers recommendations and search.' },
            { heading: 'The dot product', body: 'For a = [2, 3] and b = [4, 1], the dot product is 2·4 + 3·1 = 11. Geometrically it is large when vectors point the same way, zero when perpendicular, negative when opposed. A neuron computes a dot product of inputs with weights, adds a bias, and passes it through an activation — that is the whole unit.', code: 'a = [2, 3]\nb = [4, 1]\ndot = sum(x * y for x, y in zip(a, b))  # 11' },
            { heading: 'Matrices transform', body: 'Multiplying a matrix by a vector produces a new vector whose entries are dot products of each row with the input. Stack such transformations with non-linearities between them and you have a deep network: each layer re-expresses the data in a more useful coordinate system.' }
          ],
          quiz: [
            { question: 'Dot product of [1, 2] and [3, 4] is…', options: ['10', '11', '14'], answerIndex: 1, explanation: '1·3 + 2·4 = 3 + 8 = 11.' },
            { question: 'A single neuron\u2019s core computation is…', options: ['Sorting its inputs', 'Dot product of inputs and weights, plus bias', 'Averaging its weights'], answerIndex: 1, explanation: 'Weighted sum (dot product) + bias, then an activation function.' }
          ]
        }
      }
    ]
  },
  {
    subject: {
      id: 'sub_dsa', slug: 'data-structures', name: 'Data Structures & Algorithms',
      description: 'Arrays, linked lists, stacks, queues and trees — choosing the right container for the job.',
      syllabus_code: 'PC-CS301', building_id: 'bld_dsa', building_slug: 'dsa-building',
      building_name: 'Data Structures Building', district_name: 'Programming District', district_color: '#80D8FF'
    },
    nodes: [
      {
        id: 'node_dsa_01', node_order: 1, slug: 'arrays-linked-lists',
        title: 'Arrays vs Linked Lists', location_type: 'MEMORY LAB', estimated_minutes: 12,
        description: 'Contiguous memory vs chained nodes: why indexing is instant in one and insertion is cheap in the other.',
        lesson: {
          id: 'lesson_dsa_01', title: 'Arrays and Linked Lists', reading_time_minutes: 6,
          summary: 'An array stores items side by side in memory, so item i lives at a computable address. A linked list scatters nodes and chains them with pointers.',
          key_takeaways: [
            'Array index access is O(1): address = base + i × item size.',
            'Inserting into the middle of an array shifts everything after it — O(n).',
            'Linked-list insertion is O(1) once you hold the node, but reaching it is O(n).'
          ],
          sections: [
            { heading: 'Why arrays index instantly', body: 'Because elements are contiguous and equal-sized, the computer computes any element\u2019s address with one multiplication and addition — no searching. The price is rigidity: inserting at the front means moving every existing element one slot over, and growing beyond capacity means copying the whole array to a bigger block.' },
            { heading: 'Chains of nodes', body: 'A linked-list node holds a value and a pointer to the next node. Nodes can live anywhere in memory. Splicing a new node between two known nodes is just rewiring two pointers, but finding the 500th element means walking 500 pointers — there is no address arithmetic to shortcut it.', code: 'class Node:\n    def __init__(self, value, next=None):\n        self.value = value\n        self.next = next\n\nhead = Node(10, Node(20, Node(30)))' },
            { heading: 'Choosing', body: 'Reach for an array (Python list, JS array) by default: cache-friendly, indexable, and inserts at the end are amortised O(1). Linked structures earn their keep inside other structures — hash-table buckets, LRU caches, graph adjacency — where splicing matters more than indexing.' }
          ],
          quiz: [
            { question: 'Accessing array[500] costs…', options: ['O(1)', 'O(log n)', 'O(n)'], answerIndex: 0, explanation: 'Address arithmetic jumps straight to the element.' },
            { question: 'Inserting at the front of a large array is…', options: ['O(1)', 'O(n) — everything shifts', 'Impossible'], answerIndex: 1, explanation: 'Contiguity forces every element to move one slot.' }
          ]
        }
      },
      {
        id: 'node_dsa_02', node_order: 2, slug: 'stacks-queues-trees',
        title: 'Stacks, Queues & Trees', location_type: 'STRUCTURES HALL', estimated_minutes: 12,
        description: 'Last-in-first-out, first-in-first-out, and branching hierarchies — three shapes behind undo buttons, job queues and file systems.',
        lesson: {
          id: 'lesson_dsa_02', title: 'Stacks, Queues and Trees', reading_time_minutes: 6,
          summary: 'Restrict how items enter and leave and you get predictable behaviour: stacks undo, queues schedule fairly, trees organise hierarchies.',
          key_takeaways: [
            'Stack = LIFO: push/pop at one end. Powers undo and function calls.',
            'Queue = FIFO: enqueue at back, dequeue at front. Powers task scheduling.',
            'A tree node has children; a binary search tree keeps left < node < right for O(log n) search.'
          ],
          sections: [
            { heading: 'Stacks: the pile of plates', body: 'You add and remove from the top only. Browsers keep a stack of visited pages for Back; editors stack actions for Undo; and every function call pushes a frame onto the call stack, popped when it returns. Checking balanced brackets is the classic stack exercise: push openers, and each closer must match the top.' },
            { heading: 'Queues: the fair line', body: 'First come, first served. Print jobs, message queues and breadth-first search all process in arrival order. Implement with a deque (double-ended queue) so removing from the front is O(1) — popping index 0 of a plain array shifts everything and quietly turns your queue O(n) per operation.' },
            { heading: 'Trees: hierarchy with rules', body: 'A tree is nodes with parent/child links and no cycles: file systems, HTML DOM, organisation charts. A binary search tree adds an ordering rule — everything in the left subtree is smaller, everything in the right is larger — so each comparison discards half the remaining tree, giving O(log n) search when the tree stays balanced.', code: '# Searching a BST: go left if target < node, else right\ndef contains(node, target):\n    while node:\n        if target == node.value:\n            return True\n        node = node.left if target < node.value else node.right\n    return False' }
          ],
          quiz: [
            { question: 'Undo history is naturally a…', options: ['Queue', 'Stack', 'Tree'], answerIndex: 1, explanation: 'Most recent action is undone first — LIFO.' },
            { question: 'In a BST, values smaller than a node live in its…', options: ['Right subtree', 'Left subtree', 'Parent'], answerIndex: 1, explanation: 'Left < node < right is the BST invariant.' }
          ]
        }
      }
    ]
  },
  {
    subject: {
      id: 'sub_sql_local', slug: 'sql-basics', name: 'SQL & Relational Databases',
      description: 'Tables, SELECT queries, filtering and JOINs — asking structured questions of structured data.',
      syllabus_code: 'PC-CS401', building_id: 'bld_sql', building_slug: 'sql-building',
      building_name: 'SQL Building', district_name: 'Database District', district_color: '#FF80AB'
    },
    nodes: [
      {
        id: 'node_sql_01', node_order: 1, slug: 'select-where',
        title: 'SELECT & WHERE: Asking Questions', location_type: 'QUERY LAB', estimated_minutes: 10,
        description: 'Read rows from a table, filter them, and sort the result — the 80% of SQL you use daily.',
        lesson: {
          id: 'lesson_sql_01', title: 'Your First Queries', reading_time_minutes: 5,
          summary: 'SQL is declarative: you describe the rows you want, the database figures out how to fetch them.',
          key_takeaways: [
            'SELECT chooses columns, FROM chooses the table, WHERE filters rows.',
            'ORDER BY sorts; LIMIT caps how many rows come back.',
            'Text values use single quotes; = compares, LIKE pattern-matches with %.'
          ],
          sections: [
            { heading: 'The shape of a query', body: 'Read a query as a sentence: "From the students table, give me name and xp, for rows where xp is at least 200, sorted by xp descending, top 5." Each clause has one job, and the database is free to execute them in whatever order is fastest.', code: "SELECT name, xp\nFROM students\nWHERE xp >= 200\nORDER BY xp DESC\nLIMIT 5;" },
            { heading: 'Filtering precisely', body: 'WHERE conditions combine with AND/OR and parentheses. BETWEEN covers ranges, IN covers lists, IS NULL finds missing values (note: = NULL never matches anything, because NULL means "unknown"). LIKE \'A%\' matches names starting with A; % is the wildcard.' }
          ],
          quiz: [
            { question: 'Which clause filters rows?', options: ['SELECT', 'WHERE', 'ORDER BY'], answerIndex: 1, explanation: 'WHERE keeps only rows satisfying its condition.' },
            { question: 'To find rows where email is missing you write…', options: ['email = NULL', 'email IS NULL', 'email == ""'], answerIndex: 1, explanation: 'NULL comparisons need IS NULL; = NULL is never true.' }
          ]
        }
      },
      {
        id: 'node_sql_02', node_order: 2, slug: 'joins',
        title: 'JOINs: Connecting Tables', location_type: 'RELATIONS HALL', estimated_minutes: 12,
        description: 'Split data across tables to avoid duplication, then stitch it back together at query time.',
        lesson: {
          id: 'lesson_sql_02', title: 'JOINs Without the Headache', reading_time_minutes: 6,
          summary: 'Students in one table, enrolments in another, courses in a third. A JOIN matches rows across tables on a shared key.',
          key_takeaways: [
            'Foreign keys (student_id in enrolments) link tables without duplicating data.',
            'INNER JOIN keeps only matches; LEFT JOIN keeps every left row, NULLs where unmatched.',
            'Always qualify columns (students.name) when both tables share column names.'
          ],
          sections: [
            { heading: 'Why split tables at all?', body: 'Storing a student\u2019s name on every enrolment row means renaming them requires updating many rows — miss one and your data disagrees with itself. Instead, students holds each person once, enrolments holds (student_id, course_id) pairs, and queries join them when a combined view is needed.' },
            { heading: 'Matching rows', body: 'JOIN … ON states how rows correspond. The result is a wider virtual table combining matched rows from both sides.', code: 'SELECT students.name, courses.title\nFROM enrolments\nJOIN students ON students.id = enrolments.student_id\nJOIN courses  ON courses.id  = enrolments.course_id;' },
            { heading: 'INNER vs LEFT', body: 'An inner join drops students with no enrolments. A LEFT JOIN starting FROM students keeps every student, filling course columns with NULL where there is no match — exactly what you want for "show all students and their courses, if any".' }
          ],
          quiz: [
            { question: 'LEFT JOIN from students to enrolments keeps…', options: ['Only students with enrolments', 'All students, NULLs where no enrolment', 'Only enrolments'], answerIndex: 1, explanation: 'LEFT JOIN preserves every row of the left table.' },
            { question: 'The ON clause specifies…', options: ['Sort order', 'How rows match across tables', 'Which columns to hide'], answerIndex: 1, explanation: 'ON is the matching condition, usually key equality.' }
          ]
        }
      }
    ]
  }
];

// ── Wave 2 merge: new courses + extension lessons (moreCourses.js) ─────
for (const course of EXTRA_COURSES) LOCAL_COURSES.push(course);
// ── Wave 3 merge: TypeScript + Docker courses (wave3Courses.js) ────────
for (const course of WAVE3_COURSES) LOCAL_COURSES.push(course);
for (const [slug, extraNodes] of Object.entries(EXTRA_NODES_BY_COURSE)) {
  const course = LOCAL_COURSES.find((c) => c.subject.slug === slug);
  if (course) course.nodes.push(...extraNodes);
}
for (const course of LOCAL_COURSES) {
  course.nodes.sort((a, b) => a.node_order - b.node_order);
}

// ── Lookups ──────────────────────────────────────────────────────────────
const norm = (v) => String(v || '').trim().toLowerCase();

export function getLocalCourse(identifier) {
  const key = norm(identifier);
  if (!key) return null;
  return (
    LOCAL_COURSES.find(
      (c) =>
        norm(c.subject.id) === key ||
        norm(c.subject.slug) === key ||
        norm(c.subject.building_id) === key ||
        norm(c.subject.building_slug) === key
    ) || null
  );
}

/** Roadmap in the API shape: { subject, nodes, quest, source: 'local' } */
export function getLocalRoadmap(identifier) {
  const course = getLocalCourse(identifier);
  if (!course) return null;
  return {
    subject: course.subject,
    nodes: course.nodes.map((n) => ({
      id: n.id,
      subject_id: course.subject.id,
      node_order: n.node_order,
      slug: n.slug,
      title: n.title,
      location_type: n.location_type,
      description: n.description,
      estimated_minutes: n.estimated_minutes,
      status: 'NOT_STARTED',
      has_lesson: Boolean(n.lesson)
    })),
    quest: null,
    source: 'local'
  };
}

/** Node detail in the API shape: { node, lesson, problems, subject } */
export function getLocalNode(nodeId) {
  for (const course of LOCAL_COURSES) {
    const node = course.nodes.find((n) => n.id === nodeId);
    if (node) {
      return {
        node: {
          id: node.id,
          subject_id: course.subject.id,
          node_order: node.node_order,
          slug: node.slug,
          title: node.title,
          location_type: node.location_type,
          description: node.description,
          estimated_minutes: node.estimated_minutes,
          subject_name: course.subject.name,
          building_name: course.subject.building_name,
          building_slug: course.subject.building_slug,
          status: 'NOT_STARTED'
        },
        lesson: node.lesson || null,
        problems: [],
        subject: course.subject,
        source: 'local'
      };
    }
  }
  return null;
}

export function buildingLessonCount(building) {
  if (!building) return 0;
  const course = getLocalCourse(building.slug || building.id);
  return course ? course.nodes.filter((n) => n.lesson).length : 0;
}

export function totalLocalLessons() {
  return LOCAL_COURSES.reduce((sum, c) => sum + c.nodes.filter((n) => n.lesson).length, 0);
}

/**
 * Search courses and lessons by typing. Returns
 * [{ type:'course'|'lesson', title, subtitle, building, node? }]
 */
// Search text normalisation: case/diacritic-insensitive, punctuation
// splits tokens so "node.js", "docker-compose" and "css-grid" type the
// way people expect.
export function normalizeSearchText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9+#]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}
export function searchTokens(query) {
  return normalizeSearchText(query).split(' ').filter(Boolean);
}

export function searchCatalog(query, limit = 8) {
  const tokens = searchTokens(query);
  if (!tokens.length) return [];
  const matches = (text) => {
    const haystack = ` ${normalizeSearchText(text)} `;
    return tokens.every((t) => haystack.includes(t));
  };
  const results = [];
  for (const course of LOCAL_COURSES) {
    const building = {
      id: course.subject.building_id,
      slug: course.subject.building_slug,
      name: course.subject.building_name,
      district_id: null
    };
    if (matches(`${course.subject.name} ${course.subject.building_name} ${course.subject.description}`)) {
      results.push({
        type: 'course',
        title: course.subject.name,
        subtitle: `${course.subject.building_name} • ${course.nodes.length} lessons`,
        building,
        subject: course.subject
      });
    }
    for (const node of course.nodes) {
      if (matches([
        // Course/building names included so multi-token queries like
        // "typescript union" or "docker volumes" find the lesson.
        course.subject.name, course.subject.building_name,
        node.title, node.description, node.lesson?.title,
        node.lesson?.summary, ...(node.lesson?.key_takeaways || [])
      ].filter(Boolean).join(' '))) {
        results.push({
          type: 'lesson',
          title: node.lesson?.title || node.title,
          subtitle: `${course.subject.name} • Lesson ${node.node_order}`,
          building,
          subject: course.subject,
          node: { id: node.id, node_order: node.node_order, title: node.title }
        });
      }
    }
  }
  // Lessons first when the query looks specific, courses first otherwise is
  // over-engineering: keep catalog order, cap the list.
  return results.slice(0, limit);
}

/** Progress for one course given a Set of completed node ids. */
export function courseProgress(course, completedIds = new Set()) {
  const total = course.nodes.filter((n) => n.lesson).length;
  const done = course.nodes.filter((n) => n.lesson && completedIds.has(n.id)).length;
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
}

/**
 * District -> course -> lesson tree for navigation UI. Districts with no
 * written lessons are included with empty courses so the tree can show
 * honest coming-soon branches; pass a query to filter to matches only.
 */
export function getCourseTree(completedIds = new Set(), query = '') {
  const tokens = searchTokens(query);
  const matches = (text) => !tokens.length
    || tokens.every((t) => normalizeSearchText(text).includes(t));
  return LOCAL_DISTRICTS.map((district) => {
    const courses = LOCAL_COURSES
      .filter((c) => LOCAL_BUILDINGS.find((b) => b.id === c.subject.building_id)?.district_id === district.id)
      .map((course) => {
        const courseMatches = matches(
          `${course.subject.name} ${course.subject.building_name} ${course.subject.description}`);
        const lessons = course.nodes
          .filter((n) => n.lesson)
          // Course name included: "typescript union" must keep the
          // TypeScript branch (token 1 matches the course, token 2 the lesson).
          .filter((n) => courseMatches || matches(
            `${course.subject.name} ${course.subject.building_name} ${n.title} ${n.lesson.title} ${n.description}`))
          .map((n) => ({
            id: n.id, node_order: n.node_order, title: n.lesson.title,
            nodeTitle: n.title, completed: completedIds.has(n.id)
          }));
        return {
          subject: course.subject,
          building: {
            id: course.subject.building_id, slug: course.subject.building_slug,
            name: course.subject.building_name, district_id: district.id
          },
          progress: courseProgress(course, completedIds),
          lessons,
          matches: courseMatches || lessons.length > 0
        };
      })
      .filter((c) => !tokens.length || c.matches);
    const buildings = LOCAL_BUILDINGS.filter((b) => b.district_id === district.id);
    return {
      district,
      courses,
      comingSoonBuildings: buildings.filter((b) => !getLocalCourse(b.slug || b.id)),
      lessonCount: courses.reduce((sum, c) => sum + c.progress.total, 0),
      doneCount: courses.reduce((sum, c) => sum + c.progress.done, 0)
    };
  }).filter((branch) => !tokens.length || branch.courses.length > 0);
}

/** Local curriculum fallback for the semester modal (API shape). */
export function getLocalCurriculum() {
  const bySlug = (slug) => LOCAL_COURSES.find((c) => c.subject.slug === slug);
  const entry = (slug, title, credits = 3) => {
    const c = bySlug(slug);
    if (!c) return null;
    return {
      id: `local_${c.subject.id}`,
      subject_id: c.subject.id,
      subject_slug: c.subject.slug,
      subject_title: title || c.subject.name,
      name: c.subject.name,
      credits,
      building_id: c.subject.building_id,
      building_slug: c.subject.building_slug,
      building_name: c.subject.building_name
    };
  };
  const semesters = [
    [entry('html-foundations'), entry('python-basics'), entry('maths-for-ai', 'Engineering Mathematics I', 4)],
    [entry('css-mastery'), entry('sql-basics')],
    [entry('data-structures', null, 4), entry('javascript-core')],
    [entry('react-basics'), entry('nodejs-apis'), entry('typescript-basics')],
    [entry('docker-basics')],
    [], [], []
  ].map((courses, i) => ({
    semesterNumber: i + 1,
    yearNumber: Math.ceil((i + 1) / 2),
    courses: courses.filter(Boolean)
  }));
  return { degree: 'B.Tech CSE', semesters, source: 'local' };
}

/** Next lesson in the same course, or null at the end / unknown node. */
export function getNextLocalNode(nodeId) {
  for (const course of LOCAL_COURSES) {
    const idx = course.nodes.findIndex((n) => n.id === nodeId);
    if (idx === -1) continue;
    const next = course.nodes[idx + 1];
    if (!next) return null;
    return {
      node: { id: next.id, node_order: next.node_order, title: next.title },
      subject: course.subject,
      building: {
        id: course.subject.building_id, slug: course.subject.building_slug,
        name: course.subject.building_name, district_id: null
      }
    };
  }
  return null;
}

// ── Local progress (until server progress covers local node ids) ────────
const PROGRESS_KEY = 'costudy.completedNodes.v1';

export function getCompletedNodeIds() {
  try {
    const raw = globalThis.localStorage?.getItem(PROGRESS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string' && id) : []);
  } catch {
    return new Set();
  }
}

/**
 * Merge server-side completed node ids (GET /api/v1/costudy/progress)
 * into local progress, so completion syncs across devices. Union only:
 * local completions are never removed by a server response.
 */
export function mergeCompletedNodeIds(nodeIds) {
  try {
    const done = getCompletedNodeIds();
    for (const id of Array.isArray(nodeIds) ? nodeIds : []) {
      if (typeof id === 'string' && id) done.add(id);
    }
    globalThis.localStorage?.setItem(PROGRESS_KEY, JSON.stringify([...done]));
    return done;
  } catch {
    return getCompletedNodeIds();
  }
}

export function markNodeCompletedLocally(nodeId) {
  try {
    const done = getCompletedNodeIds();
    done.add(nodeId);
    globalThis.localStorage?.setItem(PROGRESS_KEY, JSON.stringify([...done]));
    return done;
  } catch {
    return getCompletedNodeIds();
  }
}

/** Every node id in the catalog (the only ids the server seed knows). */
export function knownNodeIds() {
  return new Set(LOCAL_COURSES.flatMap((c) => c.nodes.map((n) => n.id)));
}

/**
 * Plan a guest→account / cross-device progress merge.
 *
 * Guest completions live only in local storage; signing in must not lose
 * them, and a second device must see them afterwards. Given the local
 * ids and the ids the server already has, returns:
 *   merged — union (what this device should show), known ids only
 *   toPush — local-only ids that still need POSTing to the account
 * Unknown/stale ids (removed lessons, junk in storage) are dropped from
 * both, so we never POST ids the server would 404. Union only: a merge
 * never un-completes a lesson on either side.
 */
export function planProgressMerge(localIds, serverIds) {
  const known = knownNodeIds();
  const clean = (ids) => [...new Set(
    (Array.isArray(ids) || ids instanceof Set ? [...ids] : [])
      .filter((id) => typeof id === 'string' && known.has(id))
  )];
  const local = clean(localIds);
  const server = new Set(clean(serverIds));
  return {
    merged: [...new Set([...local, ...server])].sort(),
    toPush: local.filter((id) => !server.has(id)).sort()
  };
}

/**
 * Push local-only completions to the signed-in account, then merge the
 * server set back into local storage. Injectable fetch for tests.
 * Failures are reported per node and never throw: local progress stays
 * intact and the next sign-in retries whatever did not land.
 * Returns { merged:Set, pushed:string[], failed:string[] }.
 */
export async function syncLocalProgressToServer({
  fetchFn, apiBase = '', accessToken, serverNodeIds = [], localIds
} = {}) {
  const local = localIds ? [...localIds] : [...getCompletedNodeIds()];
  const { merged, toPush } = planProgressMerge(local, serverNodeIds);
  const pushed = [];
  const failed = [];
  if (typeof fetchFn === 'function' && accessToken) {
    for (const nodeId of toPush) {
      try {
        const res = await fetchFn(`${apiBase}/api/v1/costudy/nodes/${nodeId}/complete`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`
          },
          credentials: 'include',
          // Guest quiz scores are not stored locally; completion itself
          // is what merges (same payload shape LessonStage posts).
          body: JSON.stringify({ status: 'COMPLETED', score: 100, masteryPct: 100 })
        });
        if (res && res.ok) pushed.push(nodeId);
        else failed.push(nodeId);
      } catch {
        failed.push(nodeId);
      }
    }
  } else {
    failed.push(...toPush);
  }
  return { merged: mergeCompletedNodeIds(merged), pushed, failed };
}
