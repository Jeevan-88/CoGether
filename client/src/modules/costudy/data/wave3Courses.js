/**
 * CoStudy Wave 3 content: 2 new courses (TypeScript, Docker) filling
 * buildings that previously showed honest "coming soon". All text is
 * original writing for CoGether. Merged into LOCAL_COURSES by
 * localCatalog.js; shapes match the existing catalog exactly
 * (subject / nodes / lesson / quiz).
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

export const WAVE3_COURSES = [
  {
    subject: {
      id: 'sub_typescript_local', slug: 'typescript-basics', name: 'TypeScript Basics',
      description: 'Types that catch bugs before runtime: annotations, interfaces, unions and narrowing.',
      syllabus_code: 'CS-WEB303', building_id: 'bld_typescript', building_slug: 'typescript-building',
      building_name: 'TypeScript Building', district_name: 'Web District', district_color: '#CCFF00'
    },
    nodes: [
      node('node_ts_01', 1, 'why-types', 'Why Types? Annotations & Inference', 'TYPE LAB', 12,
        'TypeScript checks your JavaScript before it runs; inference means you annotate less than you expect.',
        lesson('lesson_ts_01', 'Catching Bugs Before They Run', 6,
          'JavaScript happily adds a number to a string and calls a function with the wrong arguments. TypeScript adds a checking layer on top so those mistakes surface in your editor, not in production.',
          [
            'TypeScript is JavaScript plus a type checker; it compiles away to plain JavaScript.',
            'Annotate function parameters and return values; let inference handle local variables.',
            'A type error is a compile-time warning about a runtime bug you have not shipped yet.'
          ],
          [
            { heading: 'The bug types prevent', body: 'In plain JavaScript, greet(42) when greet expects a name fails silently or produces "Hello 42". Nothing complains until a user sees it. With a parameter annotation, the editor underlines the call immediately and the build can refuse to ship it. The earlier a bug is caught, the cheaper it is to fix.' },
            { heading: 'Inference does most of the work', body: 'You rarely annotate variables: const count = 0 is already known to be a number, and count = "three" is an error. Annotate the boundaries — function inputs, API responses, shared data shapes — and let the checker propagate types through the rest of the code.', code: 'function greet(name: string): string {\n  return `Hello, ${name}`;\n}\n\ngreet("Asha"); // fine\ngreet(42);     // error: number is not assignable to string\n\nconst scores = [10, 20, 30]; // inferred: number[]\nscores.push("forty");        // error' },
            { heading: 'Types are erased', body: 'Annotations never reach the browser: the compiler strips them and emits ordinary JavaScript, so there is no runtime cost and no new behaviour to learn. That also means types cannot validate data arriving at runtime — an API response still needs real checks before you trust its shape.' }
          ],
          [
            q('TypeScript annotations at runtime…', ['Slow the page down', 'Are erased; plain JavaScript runs', 'Are checked by the browser'], 1,
              'Types exist only at compile time and are stripped from the emitted JavaScript.'),
            q('Which annotation is usually unnecessary?', ['Function parameter types', 'const count: number = 0', 'API response shapes'], 1,
              'Inference already knows count is a number from its initial value.'),
            q('Data from an API still needs runtime validation because…', ['Types are erased, so nothing checks incoming JSON', 'APIs are always typed', 'JSON has no strings'], 0,
              'The checker trusts your annotation; only runtime code can verify real data.')
          ])),
      node('node_ts_02', 2, 'interfaces-objects', 'Interfaces & Object Shapes', 'SHAPE STUDIO', 12,
        'Describe records with interfaces: required, optional and readonly fields.',
        lesson('lesson_ts_02', 'Describing Objects with Interfaces', 6,
          'Most real data is objects — a lesson, a user, a room. An interface names the shape once so every function that touches that data agrees on its fields.',
          [
            'interface Lesson { id: string; title: string } declares a reusable object shape.',
            'A trailing ? makes a field optional; readonly prevents reassignment after creation.',
            'Structural typing: an object fits if it has the required fields, whatever its origin.'
          ],
          [
            { heading: 'One shape, many uses', body: 'Without a shared shape, one function reads lesson.name while another writes lesson.title, and the bug hides until data flows between them. An interface is the contract both sides are checked against, and renaming a field flags every place that still uses the old name.', code: 'interface Lesson {\n  readonly id: string;\n  title: string;\n  minutes: number;\n  sandbox?: string; // optional\n}\n\nfunction label(lesson: Lesson): string {\n  return `${lesson.title} (${lesson.minutes} mins)`;\n}' },
            { heading: 'Optional does not mean undefined-proof', body: 'An optional field may be absent, so reading it gives string | undefined and the checker makes you handle the missing case before using it as a string. That nudge is the point: "sometimes present" data is where crashes breed, and the type forces the check you might have skipped.' },
            { heading: 'Structural, not nominal', body: 'TypeScript compares shapes, not names: any object with the right fields satisfies the interface, even if it was created as a plain literal somewhere else. This matches how JavaScript data actually moves — JSON in, objects passed around — while still catching missing or mistyped fields.' }
          ],
          [
            q('lesson.sandbox where sandbox is optional has type…', ['string', 'string | undefined', 'any'], 1,
              'Optional fields must be checked before use because they may be absent.'),
            q('readonly id: string means…', ['The field is hidden', 'It cannot be reassigned after creation', 'It is always empty'], 1,
              'readonly is a compile-time guard against accidental mutation.'),
            q('Structural typing means an object fits an interface when…', ['It was created with that interface name', 'It has the required fields with the right types', 'It has no extra fields ever'], 1,
              'Shape compatibility is what matters, not where the object came from.')
          ])),
      node('node_ts_03', 3, 'unions-narrowing', 'Union Types & Narrowing', 'DECISION HALL', 14,
        'A value that can be one of several shapes, and the checks that tell them apart safely.',
        lesson('lesson_ts_03', 'Unions: One of Several Shapes', 7,
          'Real states are alternatives: loading or loaded or failed, a guest or a signed-in user. Union types model "one of these" exactly, and narrowing proves which one you are holding.',
          [
            'type Status = "loading" | "ready" | "error" allows only those three strings.',
            'Discriminated unions add a shared tag field so a switch can narrow safely.',
            'Narrowing: typeof, in, and equality checks refine a union inside a branch.'
          ],
          [
            { heading: 'Literal unions beat loose strings', body: 'A status typed as string accepts "laoding" without complaint, and the typo becomes a screen that never updates. A union of string literals rejects anything outside the list at compile time and gives you autocomplete for the valid values everywhere the type is used.' },
            { heading: 'Discriminated unions model state machines', body: 'Give each variant a common tag field with a distinct literal value. Inside a branch that checks the tag, TypeScript narrows the value to that variant, so variant-specific fields become available — and accessing another variant\u2019s fields is an error.', code: 'type FetchState =\n  | { kind: "loading" }\n  | { kind: "ready"; lessons: string[] }\n  | { kind: "error"; message: string };\n\nfunction render(state: FetchState): string {\n  switch (state.kind) {\n    case "loading": return "Loading…";\n    case "ready":   return `${state.lessons.length} lessons`;\n    case "error":   return `Failed: ${state.message}`;\n  }\n}' },
            { heading: 'Exhaustiveness is free regression protection', body: 'When every variant is handled, the value left over in a default branch has type never. Add a fourth variant later and any switch that forgets it stops compiling — the checker hands you a to-do list of every place that must learn about the new state.' }
          ],
          [
            q('type Dir = "left" | "right" rejects…', ['"left"', '"up"', 'Both'], 1,
              'Only the listed literal values are assignable to the union.'),
            q('In the "ready" branch, state.lessons is accessible because…', ['Narrowing refined the union by its kind tag', 'All variants have lessons', 'TypeScript guesses'], 0,
              'Checking the discriminant narrows the type inside that branch.'),
            q('Adding a new variant to a discriminated union…', ['Breaks nothing silently', 'Flags switches that do not handle it', 'Requires rewriting the type'], 1,
              'Exhaustive switches stop compiling until the new case is handled.')
          ]))
    ]
  },
  {
    subject: {
      id: 'sub_docker_local', slug: 'docker-basics', name: 'Docker & Containers',
      description: 'Package an app with everything it needs: images, containers, Dockerfiles and volumes.',
      syllabus_code: 'CS-CLOUD101', building_id: 'bld_docker', building_slug: 'docker-building',
      building_name: 'Docker Building', district_name: 'Cloud District', district_color: '#B9F6CA'
    },
    nodes: [
      node('node_docker_01', 1, 'images-containers', 'Images vs Containers', 'CONTAINER YARD', 12,
        'An image is a frozen recipe; a container is one running instance of it.',
        lesson('lesson_docker_01', 'Images, Containers and "Works on My Machine"', 6,
          'Docker packages your app together with its runtime and libraries, so the thing you tested on your laptop is byte-for-byte the thing that runs on the server.',
          [
            'An image is an immutable snapshot: filesystem layers plus a start command.',
            'A container is a running (or stopped) instance of an image, isolated from the host.',
            'Containers share the host kernel, so they start in milliseconds unlike virtual machines.'
          ],
          [
            { heading: 'The problem containers solve', body: '"Works on my machine" happens because machines differ: Node versions, system libraries, environment variables. A container image carries the app and its dependencies together, so those differences disappear — the server runs the same filesystem you built and tested locally.' },
            { heading: 'Layers and caching', body: 'An image is built in layers, one per instruction, and layers are cached. If only your source changed, the dependency layer is reused and the rebuild takes seconds. Ordering instructions from least to most frequently changed is the single biggest build-speed habit.', code: '# List images and running containers\ndocker images\ndocker ps\n\n# Run a throwaway container that prints and exits\ndocker run --rm alpine echo "hello from a container"' },
            { heading: 'Containers are disposable', body: 'A container\u2019s writable layer vanishes when it is removed. That is a feature: you never patch a running container by hand, you build a new image and replace it. Anything that must survive — database files, uploads — belongs in a volume or an external service, not inside the container.' }
          ],
          [
            q('An image is best described as…', ['A running process', 'An immutable snapshot you can start containers from', 'A virtual machine'], 1,
              'Images are the frozen template; containers are instances of them.'),
            q('Data written inside a container (no volume)…', ['Persists forever', 'Is lost when the container is removed', 'Syncs to the image'], 1,
              'The writable layer is disposable; use volumes for data that must survive.'),
            q('Containers start faster than VMs mainly because they…', ['Share the host kernel instead of booting an OS', 'Skip loading the app', 'Use more RAM'], 0,
              'No guest operating system to boot — just isolated processes.')
          ])),
      node('node_docker_02', 2, 'dockerfile', 'Writing a Dockerfile', 'BUILD WORKSHOP', 14,
        'FROM, WORKDIR, COPY, RUN, CMD — and keeping secrets and bloat out of the image.',
        lesson('lesson_docker_02', 'The Dockerfile, Line by Line', 7,
          'A Dockerfile is a recipe the builder executes top to bottom. A good one is small, cache-friendly, runs as a non-root user, and never bakes secrets into the image.',
          [
            'Copy dependency manifests and install before copying source, so the install layer caches.',
            'CMD is the default start command; one container, one main process.',
            'Never COPY .env or keys into an image — anyone with the image can read them.'
          ],
          [
            { heading: 'A small Node Dockerfile', body: 'Start from a slim official base, set a working directory, install dependencies from the lockfile, then copy the source. The .dockerignore file keeps node_modules, .git and local env files out of the build context entirely.', code: 'FROM node:20-alpine\nWORKDIR /app\nCOPY package.json package-lock.json ./\nRUN npm ci --omit=dev\nCOPY . .\nUSER node\nEXPOSE 3000\nCMD ["node", "server.js"]' },
            { heading: 'Cache order matters', body: 'Because each layer is cached until its inputs change, copying package.json before the source means editing a route does not reinstall every dependency. Copying everything first (COPY . .) before installing throws that cache away on every code change — the most common slow-build mistake.' },
            { heading: 'Secrets stay out', body: 'An image is a file anyone can unpack; a secret copied in is a secret published to everyone who can pull the image, and deleting it in a later layer does not remove it from earlier layers. Pass secrets as environment variables at run time from your host\u2019s secret store instead.' }
          ],
          [
            q('Why copy package.json before the rest of the source?', ['Alphabetical order', 'So the dependency-install layer stays cached when only code changes', 'Docker requires it'], 1,
              'Layer caching keys on inputs; manifests change far less often than source.'),
            q('A secret copied into an image and deleted in a later layer is…', ['Gone', 'Still readable in the earlier layer', 'Encrypted'], 1,
              'Layers are immutable history — treat baked-in secrets as published.'),
            q('CMD in a Dockerfile defines…', ['The build steps', 'The default command when a container starts', 'The image name'], 1,
              'CMD is the container\u2019s main process unless overridden at run time.')
          ])),
      node('node_docker_03', 3, 'ports-volumes-compose', 'Ports, Volumes & Compose', 'OPS DECK', 14,
        'Publishing ports, persisting data with volumes, and running app + database together.',
        lesson('lesson_docker_03', 'Running Real Services', 7,
          'A container nobody can reach and that forgets its data is a demo, not a service. Port publishing, volumes and Compose turn single containers into a working stack.',
          [
            '-p 8080:3000 maps host port 8080 to container port 3000; EXPOSE alone publishes nothing.',
            'Named volumes persist data across container replacement; bind mounts mirror a host folder.',
            'Compose declares several services, their networks and volumes in one file.'
          ],
          [
            { heading: 'Ports: inside vs outside', body: 'Your app listens on port 3000 inside the container\u2019s private network. Publishing maps a host port to it: docker run -p 8080:3000 makes the app reachable at localhost:8080. EXPOSE in the Dockerfile is documentation only — a frequent source of "container runs but site does not load".', code: 'docker run -d --name web -p 8080:3000 my-app\n# now reachable at http://localhost:8080\ndocker logs web        # what the app printed\ndocker stop web        # graceful shutdown signal' },
            { heading: 'Volumes keep the data', body: 'A named volume is storage Docker manages outside any container\u2019s lifecycle: remove and recreate the database container and the volume — with your data — is still there to reattach. Bind mounts instead mirror a folder from your machine, which is handy in development for live code reloads but ties the container to that machine\u2019s layout.' },
            { heading: 'Compose describes the stack', body: 'Real apps are several containers: web, database, cache. A compose file declares each service, which ports it publishes, which volumes it mounts, and that services reach each other by service name (the database is simply host "db"). One command starts the whole stack the same way on every machine — the development twin of how you will deploy it.', code: 'services:\n  web:\n    build: .\n    ports: ["8080:3000"]\n    environment:\n      DATABASE_URL: postgres://app:${DB_PASSWORD}@db:5432/app\n  db:\n    image: postgres:16-alpine\n    volumes: ["db-data:/var/lib/postgresql/data"]\nvolumes:\n  db-data:' }
          ],
          [
            q('-p 8080:3000 means…', ['Container 8080 to host 3000', 'Host 8080 forwards to container 3000', 'Both ports inside the container'], 1,
              'The format is hostPort:containerPort.'),
            q('EXPOSE 3000 in a Dockerfile…', ['Publishes the port', 'Documents the port; publishing still needs -p', 'Opens the firewall'], 1,
              'EXPOSE is metadata only — a classic gotcha.'),
            q('In Compose, the web service reaches the database at host…', ['localhost', 'The service name, e.g. "db"', 'The host machine IP'], 1,
              'Compose gives each service DNS by its service name on the shared network.')
          ]))
    ]
  }
];
