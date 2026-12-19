/**
 * CoStudy Wave 2 content: 2 new courses (React, Node.js) + extension
 * lessons for existing courses. All text is original writing for
 * CoGether. Merged into LOCAL_COURSES by localCatalog.js; shapes match
 * the existing catalog exactly (subject / nodes / lesson / quiz).
 */

function node(id, node_order, slug, title, location_type, estimated_minutes, description, lesson) {
  return { id, node_order, slug, title, location_type, estimated_minutes, description, lesson };
}
function lesson(id, title, reading_time_minutes, summary, key_takeaways, sections, quiz, sandbox_starter_code) {
  const out = { id, title, reading_time_minutes, summary, key_takeaways, sections, quiz };
  if (sandbox_starter_code) out.sandbox_starter_code = sandbox_starter_code;
  return out;
}
function q(question, options, answerIndex, explanation) {
  return { question, options, answerIndex, explanation };
}

export const EXTRA_COURSES = [
  {
    subject: {
      id: 'sub_react_local', slug: 'react-basics', name: 'React Basics',
      description: 'Components, props, state and lists — building interfaces from small, reusable pieces.',
      syllabus_code: 'CS-WEB301', building_id: 'bld_react', building_slug: 'react-building',
      building_name: 'React Building', district_name: 'Web District', district_color: '#CCFF00'
    },
    nodes: [
      node('node_react_01', 1, 'components-props', 'Components & Props', 'COMPONENT STUDIO', 12,
        'A component is a function that returns UI; props are its inputs.',
        lesson('lesson_react_01', 'Thinking in Components', 6,
          'React interfaces are trees of components. Each component receives data through props and describes what should appear on screen for that data.',
          [
            'A component is a JavaScript function whose name starts with a capital letter and which returns JSX.',
            'Props flow one way: parent to child. A child never edits its props.',
            'Small components that do one thing are easier to reuse, test and debug than one giant page component.'
          ],
          [
            { heading: 'UI as a function of data', body: 'In plain DOM code you write instructions: find this element, change its text, hide that one. In React you describe the result: "given these props, the screen looks like this." When the data changes, React works out which DOM updates are needed. This shift — from step-by-step instructions to a description — is the whole idea of React.' },
            { heading: 'Props are inputs', body: 'A component receives a single props object. Destructuring it in the parameter list is the common style. Because props are read-only, the same component always renders the same output for the same props, which makes behaviour predictable.', code: 'function LessonCard({ title, minutes, done }) {\n  return (\n    <article className="card">\n      <h3>{title}</h3>\n      <p>{minutes} mins {done ? "· ✓ done" : ""}</p>\n    </article>\n  );\n}\n\n// Usage:\n<LessonCard title="Flexbox" minutes={14} done={true} />' },
            { heading: 'Composition beats configuration', body: 'Instead of one mega-component with twenty optional props, nest small components: a Page contains a Header and a LessonList, which contains LessonCards. The special children prop lets a wrapper component render whatever is placed inside it, like a Card that frames any content.' }
          ],
          [
            q('Props in React flow…', ['Child to parent', 'Parent to child, read-only', 'Both ways automatically'], 1,
              'Data flows down through props; children communicate upward by calling callback props.'),
            q('A React component must…', ['Be a class', 'Return JSX (or null) and start with a capital letter', 'Manipulate the DOM directly'], 1,
              'Capitalised function components returning JSX are the standard form.')
          ])),
      node('node_react_02', 2, 'state-events', 'State & Events with useState', 'STATE LAB', 14,
        'useState gives a component memory; events update that memory and React re-renders.',
        lesson('lesson_react_02', 'State: A Component\u2019s Memory', 7,
          'Props come from outside; state is data a component owns and changes over time — a counter, a typed search query, whether a panel is open.',
          [
            'const [value, setValue] = useState(initial) declares state; call the setter to change it.',
            'Never mutate state directly — pass a new value (for objects/arrays, a new copy).',
            'Updating state re-renders the component with the new value.'
          ],
          [
            { heading: 'Why a plain variable is not enough', body: 'If you store a count in a normal let variable and increment it on click, nothing tells React to redraw, so the screen keeps showing the old number. useState solves both halves: it preserves the value between renders and schedules a re-render when the setter is called.' },
            { heading: 'Events and updates', body: 'Attach handlers with onClick, onChange and friends, passing a function — not calling it. For updates that depend on the previous value, pass a function to the setter so rapid clicks cannot read a stale value.', code: 'function Counter() {\n  const [count, setCount] = useState(0);\n  return (\n    <button onClick={() => setCount((c) => c + 1)}>\n      Clicked {count} times\n    </button>\n  );\n}' },
            { heading: 'State lives at the lowest common owner', body: 'When two sibling components must share a value — a search box and a results list — lift the state up to their parent and pass it down as props. Keeping state as low as possible avoids re-rendering the whole tree for every keystroke.' }
          ],
          [
            q('To add an item to a state array you should…', ['items.push(x)', 'setItems([...items, x])', 'items = [...items, x]'], 1,
              'State must be replaced with a new array so React detects the change.'),
            q('onClick={handleClick()} is wrong because…', ['It calls the function during render instead of on click', 'React needs strings', 'It is actually correct'], 0,
              'Pass the function itself: onClick={handleClick} or onClick={() => handleClick()}.')
          ],
          '<button id="btn">Clicked 0 times</button>\n<script>\n  // Vanilla version of the React counter idea:\n  // one source of truth (count), re-render from it.\n  let count = 0;\n  const btn = document.querySelector("#btn");\n  btn.addEventListener("click", () => {\n    count += 1;\n    btn.textContent = `Clicked ${count} times`;\n  });\n</script>')),
      node('node_react_03', 3, 'lists-keys-effects', 'Lists, Keys & Effects', 'DATA HALL', 14,
        'Render arrays with map, identify rows with stable keys, and fetch data with useEffect.',
        lesson('lesson_react_03', 'Lists, Keys and Side Effects', 7,
          'Most real screens are lists of data. React renders them with map, tracks rows with keys, and runs side effects like fetching inside useEffect.',
          [
            'array.map(item => <Row key={item.id} ... />) is the standard list pattern.',
            'Keys must be stable and unique among siblings — use data ids, not array indexes, when items can reorder.',
            'useEffect(fn, [deps]) runs after render and re-runs when a dependency changes.'
          ],
          [
            { heading: 'Keys tell React which row is which', body: 'When a list changes, React compares old and new rows by key to decide what moved, was added or removed. Index keys break when items are inserted at the front: every row appears to change identity, so inputs and local state end up attached to the wrong item. A database id is the ideal key.' },
            { heading: 'Effects are for synchronising with the outside world', body: 'Fetching data, subscribing to a socket, or setting document.title are side effects — things outside React\u2019s render. useEffect runs them after the screen updates. The dependency array declares what the effect reads; an empty array means "once, on mount".', code: 'function LessonList({ courseId }) {\n  const [lessons, setLessons] = useState([]);\n  useEffect(() => {\n    let cancelled = false;\n    fetch(`/api/courses/${courseId}/lessons`)\n      .then((r) => r.json())\n      .then((data) => { if (!cancelled) setLessons(data); });\n    return () => { cancelled = true; }; // cleanup\n  }, [courseId]);\n  return lessons.map((l) => <p key={l.id}>{l.title}</p>);\n}' },
            { heading: 'Cleanup prevents ghosts', body: 'The function an effect returns runs before the effect re-runs and when the component unmounts. Use it to cancel subscriptions and ignore stale fetch responses — otherwise a slow response for an old course can overwrite the new course\u2019s lessons.' }
          ],
          [
            q('The best key for a list of lessons from an API is…', ['The array index', 'lesson.id', 'Math.random()'], 1,
              'Stable ids preserve row identity across reorders; random keys remount every row each render.'),
            q('useEffect(fn, []) runs…', ['On every render', 'Once after the first render', 'Never'], 1,
              'An empty dependency array means mount-only (plus cleanup on unmount).')
          ]))
    ]
  },
  {
    subject: {
      id: 'sub_nodejs_local', slug: 'nodejs-apis', name: 'Node.js & APIs',
      description: 'Run JavaScript on the server: HTTP requests, JSON responses, routing and environment config.',
      syllabus_code: 'CS-WEB302', building_id: 'bld_nodejs', building_slug: 'nodejs-building',
      building_name: 'Node.js Building', district_name: 'Web District', district_color: '#CCFF00'
    },
    nodes: [
      node('node_node_01', 1, 'http-server', 'Your First HTTP Server', 'SERVER LAB', 12,
        'Node\u2019s built-in http module: request in, response out.',
        lesson('lesson_node_01', 'HTTP Without a Framework', 6,
          'Every web API is a program that listens for HTTP requests and sends back responses. Node can do this with no dependencies at all.',
          [
            'createServer receives a handler called for every request with (req, res).',
            'A response needs a status code, headers and a body — then res.end().',
            'req.method and req.url tell you what the client asked for.'
          ],
          [
            { heading: 'Request, response, repeat', body: 'A browser or app opens a connection and sends text like "GET /lessons HTTP/1.1" plus headers. Your handler inspects that request and writes a response: a status line (200 OK, 404 Not Found), headers describing the body, and the body itself. That contract is all HTTP is.' },
            { heading: 'A minimal server', body: 'This server answers JSON on /health and 404 elsewhere. Frameworks like Express add routing and middleware on top of exactly this foundation.', code: "const http = require('node:http');\n\nconst server = http.createServer((req, res) => {\n  if (req.url === '/health') {\n    res.writeHead(200, { 'Content-Type': 'application/json' });\n    res.end(JSON.stringify({ ok: true }));\n  } else {\n    res.writeHead(404, { 'Content-Type': 'application/json' });\n    res.end(JSON.stringify({ error: 'not found' }));\n  }\n});\nserver.listen(3000, () => console.log('listening on :3000'));" },
            { heading: 'One thread, many requests', body: 'Node runs your JavaScript on a single thread with an event loop: while one request waits on a database, others are processed. The catch is that CPU-heavy synchronous work blocks everyone — keep handlers short and delegate heavy computation.' }
          ],
          [
            q('A 404 status means…', ['Server crashed', 'The requested resource was not found', 'Login required'], 1,
              '404 = Not Found; 401/403 cover authentication/authorisation, 500 is a server error.'),
            q('Node handles many concurrent requests mainly by…', ['A thread per request', 'Non-blocking I/O on an event loop', 'Running only one request at a time'], 1,
              'Waiting on I/O does not block the thread, so other requests proceed.')
          ])),
      node('node_node_02', 2, 'rest-json', 'REST APIs & JSON', 'API WORKSHOP', 12,
        'Resources, verbs and status codes: designing endpoints other developers can guess.',
        lesson('lesson_node_02', 'Designing a REST API', 6,
          'REST maps operations onto HTTP verbs and resource URLs, so GET /lessons/42 reads exactly like what it does.',
          [
            'GET reads, POST creates, PUT/PATCH updates, DELETE removes.',
            'URLs name resources (nouns), verbs say what to do — avoid /getLessons.',
            'Return meaningful status codes: 201 created, 400 bad input, 404 missing, 500 your bug.'
          ],
          [
            { heading: 'Resources and verbs', body: 'Model your API around things: /courses, /courses/7/lessons, /lessons/42. The verb supplies the action, so one URL supports several operations. This predictability is why REST APIs feel familiar even when you have never seen them before.' },
            { heading: 'JSON in, JSON out', body: 'Clients send JSON bodies with Content-Type: application/json; the server parses, validates, and replies with JSON. Validation is not optional: never trust that a field exists, is the right type, or is within range just because your own frontend sends it correctly.', code: "// POST /lessons  { \"title\": \"Flexbox\", \"minutes\": 14 }\napp.post('/lessons', (req, res) => {\n  const { title, minutes } = req.body || {};\n  if (!title || typeof minutes !== 'number') {\n    return res.status(400).json({ error: 'title and numeric minutes required' });\n  }\n  const lesson = createLesson({ title, minutes });\n  res.status(201).json(lesson);\n});" },
            { heading: 'Errors are part of the API', body: 'A good error response has a stable shape — for example { error: "message" } — and a status code that says whose fault it is: 4xx means the client sent something wrong, 5xx means the server failed. Clients code against these shapes, so changing them casually breaks integrations.' }
          ],
          [
            q('Creating a new lesson should use…', ['GET /createLesson', 'POST /lessons', 'DELETE /lessons'], 1,
              'POST to the collection URL creates a member of that collection.'),
            q('The client sends minutes as a string "abc". Correct response:', ['201', '400 with an error message', '500'], 1,
              'Invalid input is a client error: 400 Bad Request.')
          ])),
      node('node_node_03', 3, 'env-config-security', 'Config, Secrets & Safe Defaults', 'OPS CORNER', 10,
        'Environment variables, never committing secrets, and validating input at the boundary.',
        lesson('lesson_node_03', 'Configuration and Secrets', 5,
          'The same code runs on your laptop and in production; what changes is configuration. Secrets belong in environment variables, never in the repository.',
          [
            'Read config from process.env with sensible local defaults for non-secret values.',
            'API keys and passwords must never be committed to git — history remembers forever.',
            'Fail fast at startup if a required variable is missing, not at 3 a.m. on first use.'
          ],
          [
            { heading: 'Twelve-factor config', body: 'Database URLs, ports and feature flags differ per environment, so they live outside the code. Locally a .env file (git-ignored) supplies them; in production the host injects them. Code reads process.env.DATABASE_URL the same way in both places.' },
            { heading: 'Secrets are not config you can share', body: 'A leaked database password in a public repo will be found by scanners within minutes. If a secret is ever committed, rotating it (issuing a new one) is the only real fix — deleting the line does not erase git history.', code: "const port = Number(process.env.PORT || 3000);\nconst dbUrl = process.env.DATABASE_URL;\nif (!dbUrl) {\n  console.error('DATABASE_URL is required');\n  process.exit(1);\n}" },
            { heading: 'Validate at the boundary', body: 'Treat everything from the network as untrusted: check types and lengths, use parameterised queries instead of string-built SQL, and hash passwords with a dedicated algorithm (argon2/bcrypt) rather than storing or encrypting them reversibly.' }
          ],
          [
            q('You accidentally committed an API key. First step:', ['Delete the line and push', 'Rotate/revoke the key, then clean history', 'Rename the variable'], 1,
              'The key must be treated as compromised; only rotation makes it useless.'),
            q('process.env is used for…', ['Storing user sessions', 'Environment-specific configuration', 'Caching'], 1,
              'Environment variables carry per-environment config and secrets.')
          ]))
    ]
  }
];

// Extension lessons appended to existing courses (by subject slug).
export const EXTRA_NODES_BY_COURSE = {
  'css-mastery': [
    node('node_css_03', 3, 'css-grid', 'CSS Grid: Two-Dimensional Layout', 'LAYOUT LAB', 14,
      'Rows and columns together — page shells, galleries and dashboards.',
      lesson('lesson_css_03', 'Grid for Page Layout', 7,
        'Flexbox arranges items along one axis; Grid controls rows and columns at once, which makes it the right tool for overall page structure.',
        [
          'display:grid plus grid-template-columns defines the column tracks.',
          'fr units share leftover space proportionally, like flex-grow for tracks.',
          'repeat(auto-fit, minmax(220px, 1fr)) makes a responsive card grid with no media queries.'
        ],
        [
          { heading: 'Tracks, gaps and fr', body: 'A grid container declares its tracks; children flow into cells. The fr unit distributes free space: 1fr 2fr gives the second column twice the first. gap spaces tracks without margins, exactly like flexbox.' },
          { heading: 'The responsive card grid', body: 'One declaration replaces a stack of breakpoints: auto-fit creates as many columns as fit, minmax stops them shrinking below 220px or stretching beyond an equal share. Cards wrap onto new rows automatically as the viewport narrows.', code: '.cards {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));\n  gap: 16px;\n}' },
          { heading: 'Grid or flexbox?', body: 'Use flexbox when content should decide sizes along a line (navbars, button rows). Use grid when you are imposing a two-dimensional structure (page shell, gallery, dashboard). Real layouts use both: grid for the page, flex inside each cell.' }
        ],
        [
          q('grid-template-columns: 1fr 3fr on a 800px container (no gap) gives…', ['400 / 400', '200 / 600', '800 / 0'], 1,
            'Free space splits 1:3, so 200px and 600px.'),
          q('minmax(220px, 1fr) means each column is…', ['Exactly 220px', 'At least 220px, otherwise an equal share', 'At most 220px'], 1,
            'minmax sets a floor and a ceiling for the track size.')
        ],
        '<style>\n  .cards { display:grid; grid-template-columns:repeat(auto-fit,minmax(140px,1fr)); gap:10px; font-family:sans-serif; }\n  .card { background:#CCFF00; border:2px solid #0B0B0B; padding:18px; font-weight:bold; text-align:center; }\n</style>\n<div class="cards"><div class="card">HTML</div><div class="card">CSS</div><div class="card">JS</div><div class="card">React</div></div>\n<p>Resize the preview — cards wrap by themselves.</p>'))
  ],
  'javascript-core': [
    node('node_js_03', 3, 'async-fetch', 'Async JavaScript & Fetch', 'NETWORK LAB', 14,
      'Promises and async/await: waiting for data without freezing the page.',
      lesson('lesson_js_03', 'Promises and async/await', 7,
        'Network requests take time. Promises represent a future value; async/await lets you write that waiting in straight-line code.',
        [
          'A Promise is pending, then fulfilled with a value or rejected with an error.',
          'await pauses only the async function, never the whole page.',
          'Always handle failure: try/catch around await, and check response.ok for HTTP errors.'
        ],
        [
          { heading: 'Why not just wait?', body: 'JavaScript runs on one thread that also paints the page and responds to clicks. Blocking it for a two-second network request would freeze the interface. Instead, fetch returns a Promise immediately and the browser notifies your code when the response arrives.' },
          { heading: 'async/await in practice', body: 'Mark a function async and await Promises inside it. Two traps: fetch only rejects on network failure, not on 404/500 (check response.ok), and forgetting await gives you a Promise object instead of data.', code: 'async function loadLessons() {\n  try {\n    const res = await fetch("/api/lessons");\n    if (!res.ok) throw new Error(`HTTP ${res.status}`);\n    const lessons = await res.json();\n    return lessons;\n  } catch (err) {\n    console.error("Could not load lessons", err);\n    return [];\n  }\n}' },
          { heading: 'Parallel when independent', body: 'Awaiting requests one after another serialises them. When calls do not depend on each other, start them together and await Promise.all — total time becomes the slowest single request instead of the sum.' }
        ],
        [
          q('fetch() rejects when…', ['The server returns 404', 'The network request itself fails', 'The JSON is empty'], 1,
            'HTTP error statuses still fulfil the Promise; check response.ok yourself.'),
          q('await inside an async function…', ['Blocks the whole browser tab', 'Pauses only that function until the Promise settles', 'Makes the code synchronous for everyone'], 1,
            'Other code and rendering continue while the function waits.')
        ],
        '<p id="out">Loading…</p>\n<script>\n  // Simulated fetch with a Promise that resolves after 800ms.\n  const fakeFetch = () => new Promise((resolve) =>\n    setTimeout(() => resolve({ title: "Async lesson loaded" }), 800));\n  (async () => {\n    const data = await fakeFetch();\n    document.querySelector("#out").textContent = data.title;\n  })();\n</script>'))
  ],
  'python-basics': [
    node('node_py_03', 3, 'dicts-files', 'Dictionaries & Reading Files', 'DATA LAB', 12,
      'Key-value data with dicts, and reading text files safely with with.',
      lesson('lesson_py_03', 'Dictionaries and Files', 6,
        'A dict maps keys to values — the shape of JSON, config and most real-world records. Files are read with a with block that guarantees closing.',
        [
          'student = {"name": "Asha", "xp": 250}; student["xp"] reads, student.get("city", "—") is safe for missing keys.',
          'Iterate with .items() to get key and value together.',
          'with open(path) as f: closes the file automatically, even on error.'
        ],
        [
          { heading: 'Dicts model records', body: 'Where a list is ordered items, a dict is labelled fields. Looking up a key is effectively instant regardless of size, which is why dicts also power counting: counts[word] = counts.get(word, 0) + 1 tallies frequencies in one line.', code: 'student = {"name": "Asha", "xp": 250}\nstudent["xp"] += 50\nfor key, value in student.items():\n    print(key, "=", value)' },
          { heading: 'Reading files safely', body: 'The with statement is a context manager: it opens the file, hands it to your block, and closes it when the block ends — including when an exception interrupts. Reading line by line keeps memory flat for large files.', code: 'with open("notes.txt", encoding="utf-8") as f:\n    for line in f:\n        print(line.strip())' }
        ],
        [
          q('student.get("city", "unknown") when "city" is absent returns…', ['KeyError', '"unknown"', 'None always'], 1,
            'get with a default avoids KeyError for optional fields.'),
          q('The with block guarantees…', ['The file is cached', 'The file is closed afterwards', 'The file is deleted'], 1,
            'Context managers run cleanup even when exceptions occur.')
        ]))
  ],
  'data-structures': [
    node('node_dsa_03', 3, 'big-o-searching', 'Big-O & Binary Search', 'COMPLEXITY HALL', 12,
      'Describe how work grows with input size, and halve the search space each step.',
      lesson('lesson_dsa_03', 'Big-O and Binary Search', 6,
        'Big-O describes growth, not speed: how the number of steps scales as input grows. Binary search is the classic payoff for keeping data sorted.',
        [
          'O(1) constant, O(log n) halving, O(n) linear, O(n²) nested loops — in increasing pain.',
          'Constants are dropped: 3n + 10 steps is O(n).',
          'Binary search needs sorted data and runs in O(log n): a million items take ~20 comparisons.'
        ],
        [
          { heading: 'Growth beats stopwatches', body: 'Timing code on your laptop tells you about your laptop. Big-O tells you about the algorithm: double the input and O(n) work doubles, O(n²) work quadruples, O(log n) work grows by one step. At small sizes anything works; at large sizes growth decides.' },
          { heading: 'Halving the problem', body: 'To find a name in a sorted list, check the middle. Too early? Discard the left half. Too late? Discard the right. Each comparison halves what remains, so 1,000,000 items need at most 20 checks — versus up to a million for linear scan. The precondition is sorted data; sorting once (O(n log n)) pays off if you search many times.', code: 'def binary_search(items, target):\n    lo, hi = 0, len(items) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if items[mid] == target:\n            return mid\n        if items[mid] < target:\n            lo = mid + 1\n        else:\n            hi = mid - 1\n    return -1' }
        ],
        [
          q('A nested loop over n items inside another loop over n items is…', ['O(n)', 'O(n²)', 'O(log n)'], 1,
            'Every outer iteration runs the full inner loop: n × n steps.'),
          q('Binary search on 1024 sorted items needs at most about…', ['1024 comparisons', '10 comparisons', '512 comparisons'], 1,
            'Halving 1024 ten times reaches 1: log2(1024) = 10.')
        ]))
  ]
};
