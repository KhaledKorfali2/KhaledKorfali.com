// Project list with category metadata. Order matters: the first FEATURED_COUNT are
// shown as "Featured" on the home page.
const FEATURED_COUNT = 9;
const projects = [
  {
    name: "Breach",
    description: "Learn cybersecurity by doing: capture flags from simulated websites, packet captures, logs and code, across 17 tracks mapped to ten certifications from ISC2 CC and Security+ up to CISSP.",
    image: "screenshots/breach.webp",
    path: "./projects/breach/index.html",
    category: "security"
  },
  {
    name: "Breakpoint",
    description: "Learn debugging by fixing real programs: download a broken Python or C file, find the bug with pdb, gdb, VS Code or Neovim, and the fixed program prints your flag. Seventeen challenges from tracebacks to watchpoints and AddressSanitizer.",
    image: "screenshots/breakpoint.webp",
    path: "./projects/breakpoint/index.html",
    category: "programming"
  },
  {
    name: "Quarry",
    description: "Learn databases by doing: write real queries in live consoles and capture a flag for every skill. A full MySQL course from your first SELECT to production data fixes, plus PostgreSQL, SQLite, pandas, document databases, key-value caching, data warehousing, application code and vector search.",
    image: "screenshots/quarry.webp",
    path: "./projects/quarry/index.html",
    category: "programming"
  },
  {
    name: "Datum",
    description: "Learn CAD by building the part: sketch, extrude, cut, fillet and shell on a real CAD kernel until your solid matches the target, then export it for 3D printing.",
    image: "screenshots/datum.webp",
    path: "./projects/datum/index.html",
    category: "programming"
  },
  {
    name: "Pattern Trace",
    description: "A 16-week DSA study plan for 150+ LeetCode problems: a guided solve routine, pattern notes, scheduled re-solves and mock interviews.",
    image: "screenshots/interview-prep.webp",
    path: "./projects/interview-prep/index.html",
    category: "programming"
  },
  {
    name: "Arabic Foundations",
    description: "Qur'anic Arabic from the ground up: 24 short lessons on how words are built and how sentences work, practice after each one, and about 190 core words that come back for review.",
    image: "screenshots/arabic-foundations.webp",
    path: "./projects/arabic-foundations/index.html",
    category: "arabic"
  },
  {
    name: "EPA 608 Prep",
    description: "Study for the EPA Section 608 refrigerant certification from zero: 28 lessons from how refrigeration works through Core and Types I, II and III, practice after each one, and four 25-question practice exams.",
    image: "screenshots/epa-608.webp",
    path: "./projects/epa-608/index.html",
    category: "tools"
  },
  {
    name: "Babel",
    description: "A library of every page that could ever be written. Type anything and find the exact room, shelf and page where it has always been.",
    image: "screenshots/babel.webp",
    path: "./projects/babel/index.html",
    category: "experiment"
  },
  {
    name: "Singularity",
    description: "A gravity sandbox: drop planets, stars and black holes into space and watch them orbit, collide and merge, while each black hole bends the light around it.",
    image: "screenshots/singularity.webp",
    path: "./projects/singularity/index.html",
    category: "experiment"
  },
  {
    name: "Slingshot",
    description: "Orbital golf: aim a probe, launch it, and let gravity do the rest. Twelve levels of planets, moons, black holes and barriers, with three stars to collect on each.",
    image: "screenshots/slingshot.webp",
    path: "./projects/slingshot/index.html",
    category: "game"
  },
  {
    name: "Lumen",
    description: "A puzzle of light: place mirrors, splitters, prisms and filters on a grid to light every target in its colour. Twenty puzzles where every piece is needed.",
    image: "screenshots/lumen.webp",
    path: "./projects/lumen/index.html",
    category: "game"
  },
  {
    name: "Endemic",
    description: "Trivia where the rare answer wins. Each answer walks a lantern-bearer out of town: the less known it is, the further into the dark they go. Four packs: biology, Islamic knowledge, agriculture and Lebanon. 128 prompts, over 4,000 answers.",
    image: "screenshots/endemic.webp",
    path: "./projects/endemic/index.html",
    category: "game"
  },
  {
    name: "Ink",
    description: "A real fluid you stir with your finger. Drag through it and coloured dye curls into whirlpools, simulated live on your graphics card.",
    image: "screenshots/ink.webp",
    path: "./projects/ink/index.html",
    category: "simulation"
  },
  {
    name: "Petri",
    description: "Thousands of coloured particles follow one small table of attractions and organise into things that look alive. Change the rules and watch a new world form.",
    image: "screenshots/petri.webp",
    path: "./projects/petri/index.html",
    category: "simulation"
  },
  {
    name: "Prism",
    description: "A light sandbox: drag beams, mirrors, lenses and prisms and watch thousands of rays bend, bounce and split into rainbows.",
    image: "screenshots/prism.webp",
    path: "./projects/prism/index.html",
    category: "experiment"
  },
  {
    name: "Epicycles",
    description: "Draw any shape and watch a chain of spinning circles learn to redraw it: a Fourier series you can play with.",
    image: "screenshots/epicycles.webp",
    path: "./projects/epicycles/index.html",
    category: "experiment"
  },
  {
    name: "Lamha",
    description: "Read Arabic at a glance: flash drills for every vowel mark, syllables, word shapes and whole words, plus English words spelled in Arabic letters. The flash shortens as you improve.",
    image: "screenshots/lamha.webp",
    path: "./projects/lamha/index.html",
    category: "arabic"
  },
  {
    name: "Review",
    description: "One review queue for every course here. Flashcards return just before you'd forget them, you can add your own, and all your progress backs up to a single file.",
    image: "screenshots/review.webp",
    path: "./projects/review/index.html",
    category: "tools"
  },
  {
    name: "Falling Sand Simulator",
    description: "A particle sandbox of sand, water, fire and smoke interacting cell by cell.",
    image: "screenshots/falling-sand.webp",
    path: "./projects/falling-sand/index.html",
    category: "simulation"
  },
  {
    name: "Boid Simulator",
    description: "Flocking behaviour from three simple rules: separation, alignment, cohesion.",
    image: "screenshots/boid-simulator.webp",
    path: "./projects/boid-simulator/index.html",
    category: "simulation"
  },
  {
    name: "Vim System",
    description: "An interactive course that teaches Vim motions and operators in the browser.",
    image: "screenshots/vim-sim.webp",
    path: "./projects/cs-courses/vim-sim-index.html",
    category: "programming"
  },
  {
    name: "Arabic Letter Quiz",
    description: "Drill the 28 letters of the Arabic alphabet and their forms.",
    image: "screenshots/arabic-letter-quiz.webp",
    path: "./projects/arabic-letter-quiz/index.html",
    category: "arabic"
  },
  {
    name: "Linux File System",
    description: "Learn the shell by navigating a simulated Linux file system.",
    image: "screenshots/fs-sim.webp",
    path: "./projects/cs-courses/fs-sim-index.html",
    category: "programming"
  },
  {
    name: "Git System",
    description: "See commits, branches and merges take shape as you type git commands.",
    image: "screenshots/git-sim.webp",
    path: "./projects/cs-courses/git-sim-index.html",
    category: "programming"
  },
  {
    name: "Sorting Algorithm Simulator",
    description: "Step through sorting algorithms and watch every comparison and swap.",
    image: "screenshots/sorting-alg.webp",
    path: "./projects/sorting-simulator/index.html",
    category: "programming"
  },
  {
    name: "Graph Algorithm Simulator",
    description: "Build a graph and watch BFS, Dijkstra, A*, Kruskal and more run step by step.",
    image: "screenshots/graph-sim.webp",
    path: "./projects/graph-simulator/index.html",
    category: "programming"
  },
  {
    name: "Frontend Playground",
    description: "Guided HTML, CSS and JavaScript lessons with a live preview.",
    image: "screenshots/css-playground.webp",
    path: "./projects/frontend-playground/index.html",
    category: "programming"
  },
  {
    name: "Logic Gate Simulator",
    description: "Wire up logic gates and watch signals propagate through the circuit.",
    image: "screenshots/gatevis.webp",
    path: "./projects/gatevis/index.html",
    category: "programming"
  },
  {
    name: "Facepaint",
    description: "Draw with your face using your webcam: open your mouth to paint.",
    image: "screenshots/facepaint.webp",
    path: "./projects/facepaint/index.html",
    category: "simulation"
  },
  {
    name: "Noosphere",
    description: "An interactive particle field that responds to your cursor or touch.",
    image: "screenshots/noosphere.webp",
    path: "./projects/noosphere/index.html",
    category: "programming"
  },
  {
    name: "Conway's Game of Life",
    description: "The classic cellular automaton: draw a pattern and let it evolve.",
    image: "screenshots/game-of-life.webp",
    path: "./projects/game-of-life/index.html",
    category: "simulation"
  },
  {
    name: "Wire: How Networks Work",
    description: "An interactive networking course: watch real packets as you learn TCP, TLS, HTTP/2, HTTP/3 and more.",
    image: "screenshots/web-protocol-comparer.webp",
    path: "./projects/web-protocol-comparer/index.html",
    category: "programming"
  },
  {
    name: "Arabic Flashcards",
    description: "Flip through Arabic letters and their isolated, initial, medial and final forms.",
    image: "screenshots/arabic-flashcards.webp",
    path: "./projects/arabic-flashcards/index.html",
    category: "arabic"
  },
  {
    name: "Arabic Word Guess",
    description: "A Wordle-style game for guessing Qur'anic Arabic words letter by letter.",
    image: "screenshots/arabic-word-guess.webp",
    path: "./projects/arabic-word-guess/index.html",
    category: "arabic"
  },
  {
    name: "Arabic Word Breakdown",
    description: "Paste or scan Arabic text and hear it broken down letter by letter.",
    image: "screenshots/arabic-breakdown.webp",
    path: "./projects/arabic-breakdown/index.html",
    category: "arabic"
  },
  {
    name: "Surah Quiz",
    description: "Test your knowledge of the 114 surahs: names, numbers and order.",
    image: "screenshots/surah-quiz.webp",
    path: "./projects/surah-quiz/index.html",
    category: "arabic"
  },
];

const CATEGORY_LABELS = {
  security: "Security",
  experiment: "Experiments",
  game: "Games",
  tools: "Tools",
  simulation: "Simulation",
  arabic: "Arabic Learning",
  programming: "Programming"
};

function categoryLabel(c) {
  return CATEGORY_LABELS[c] || "Programming";
}

/* ── One project card (image, category, name, description), used by both pages ── */
function projectCard(project, i, eager) {
  const li = document.createElement("li");
  li.className = "grid-item scroll-reveal";
  li.style.transitionDelay = Math.min(i * 0.055, 0.4) + "s";
  li.innerHTML =
    '<a>' +
      '<div class="card-image-wrap">' +
        '<img alt="" decoding="async" width="640" height="360">' +
        '<div class="card-image-overlay"></div>' +
        '<div class="card-arrow" aria-hidden="true">' +
          '<svg width="14" height="14" viewBox="0 0 14 14" fill="none">' +
            '<path d="M1 7h12M7 1l6 6-6 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>' +
          '</svg>' +
        '</div>' +
      '</div>' +
      '<div class="card-body">' +
        '<span class="card-tag"></span>' +
        '<span class="card-name"></span>' +
        '<span class="card-desc"></span>' +
      '</div>' +
    '</a>';
  li.querySelector("a").href = project.path;
  const img = li.querySelector("img");
  if (!eager) img.loading = "lazy";
  img.src = project.image;
  const tag = li.querySelector(".card-tag");
  tag.classList.add(project.category);
  tag.textContent = categoryLabel(project.category);
  li.querySelector(".card-name").textContent = project.name;
  li.querySelector(".card-desc").textContent = project.description;
  return li;
}

const prefersReducedMotion =
  window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ── Shared hero particle field ──
   Pauses when the hero is off-screen or the tab is hidden, renders at the
   device pixel ratio, and draws a single static frame for reduced motion. */
function startParticles(canvas, hero, opts) {
  const ctx = canvas.getContext("2d");
  const mouse = { x: -9999, y: -9999 };
  let W = 0, H = 0, particles = [], rafId = 0, visible = true;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = hero.offsetWidth;
    H = hero.offsetHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!rafId) draw(false);
  }
  function mkParticle() {
    const a = Math.random() * Math.PI * 2;
    const s = opts.speed * (0.4 + Math.random() * 0.6);
    return { x: Math.random() * W, y: Math.random() * H,
             vx: Math.cos(a) * s, vy: Math.sin(a) * s,
             r: opts.radius + Math.random() * 1.2 };
  }

  function draw(move) {
    ctx.clearRect(0, 0, W, H);
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (move) {
        const dx = p.x - mouse.x, dy = p.y - mouse.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < opts.repel && d > 0) {
          const f = (opts.repel - d) / opts.repel * 0.55;
          p.vx += (dx / d) * f; p.vy += (dy / d) * f;
        }
        const spd = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
        if (spd > opts.speed * 3) { p.vx *= 0.96; p.vy *= 0.96; }
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0) p.x = W; if (p.x > W) p.x = 0;
        if (p.y < 0) p.y = H; if (p.y > H) p.y = 0;
      }

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(232,84,26," + opts.alpha + ")";
      ctx.fill();

      for (let j = i + 1; j < particles.length; j++) {
        const q = particles[j];
        const ex = p.x - q.x, ey = p.y - q.y;
        const ld = Math.sqrt(ex * ex + ey * ey);
        if (ld < opts.link) {
          ctx.beginPath();
          ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y);
          ctx.strokeStyle = "rgba(232,84,26," + ((1 - ld / opts.link) * opts.lineAlpha) + ")";
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
      }
    }
  }

  function tick() {
    draw(true);
    rafId = requestAnimationFrame(tick);
  }
  function start() {
    if (rafId || prefersReducedMotion || !visible || document.hidden) return;
    rafId = requestAnimationFrame(tick);
  }
  function stop() {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }

  hero.addEventListener("pointermove", function (e) {
    const r = canvas.getBoundingClientRect();
    mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
  });
  hero.addEventListener("pointerleave", function () { mouse.x = -9999; mouse.y = -9999; });
  window.addEventListener("resize", resize, { passive: true });
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) stop(); else start();
  });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible) start(); else stop();
    }).observe(hero);
  }

  resize();
  // Fewer particles on small screens keeps the O(n²) link pass cheap.
  const count = W < 600 ? Math.round(opts.count * 0.5) : opts.count;
  for (let k = 0; k < count; k++) particles.push(mkParticle());
  draw(false);
  start();
}

/* ── Text scramble on an element, settling into its original text ── */
function scrambleText(el, frames, delay) {
  if (!el || prefersReducedMotion) return;
  const CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#";
  const orig = el.textContent;
  let f = 0;
  function step() {
    if (f >= frames) { el.textContent = orig; return; }
    const p = f / frames;
    let out = "";
    for (let i = 0; i < orig.length; i++) {
      if (orig[i] === " ") { out += " "; continue; }
      out += i / orig.length < p ? orig[i] : CHARS[Math.floor(Math.random() * CHARS.length)];
    }
    el.textContent = out; f++;
    setTimeout(step, 40);
  }
  setTimeout(step, delay);
}

/* ── Scroll-reveal: adds .revealed once an element enters the viewport ── */
function makeRevealer(threshold) {
  if (prefersReducedMotion || !("IntersectionObserver" in window)) {
    return function (el) { el.classList.add("revealed"); };
  }
  const obs = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { e.target.classList.add("revealed"); obs.unobserve(e.target); }
    });
  }, { threshold: threshold });
  return function (el) { obs.observe(el); };
}
