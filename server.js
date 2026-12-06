const express = require('express');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const DATA_DIR = path.join(__dirname, 'data');
const REVIEWS_FILE = path.join(DATA_DIR, 'reviews.json');
const STYLES_DIR = path.join(__dirname, 'styles');
const CSS_OUTPUT = path.join(STYLES_DIR, 'tailwind.min.css');
const CSS_INPUT = path.join(__dirname, 'src', 'input.css');
const TAILWIND_CONFIG = path.join(__dirname, 'tailwind.config.js');
const INDEX_HTML = path.join(__dirname, 'index.html');

const BASE_RATING = 4.9;
const BASE_COUNT = 125;
const ALLOWED_GOALS = new Set([
  '',
  'Weight Loss',
  'Muscle Building',
  'Strength Training',
  'CrossFit',
  'General Fitness',
]);

let cachedTailwindCss = null;

function ensureTailwindCss() {
  try {
    const outStat = fs.existsSync(CSS_OUTPUT) ? fs.statSync(CSS_OUTPUT) : null;
    const latestInputMtime = Math.max(
      fs.existsSync(INDEX_HTML) ? fs.statSync(INDEX_HTML).mtimeMs : 0,
      fs.existsSync(CSS_INPUT) ? fs.statSync(CSS_INPUT).mtimeMs : 0,
      fs.existsSync(TAILWIND_CONFIG) ? fs.statSync(TAILWIND_CONFIG).mtimeMs : 0
    );

    if (!outStat || outStat.size === 0 || outStat.mtimeMs < latestInputMtime) {
      fs.mkdirSync(STYLES_DIR, { recursive: true });
      const cliPath = require.resolve('tailwindcss/lib/cli.js');
      execFileSync(
        process.execPath,
        [cliPath, '-i', CSS_INPUT, '-o', CSS_OUTPUT, '--minify'],
        { cwd: __dirname, stdio: 'inherit' }
      );
    }

    if (fs.existsSync(CSS_OUTPUT)) {
      cachedTailwindCss = fs.readFileSync(CSS_OUTPUT, 'utf8');
    }
  } catch (err) {
    console.error('Failed to build Tailwind CSS:', err.message);
  }
}

ensureTailwindCss();

app.use(express.json({ limit: '16kb' }));

app.use((req, res, next) => {
  const blocked = ['/data', '/scripts', '/public', '/server.js', '/package.json', '/package-lock.json', '/bun.lock', '/tailwind.config.js', '/vercel.json', '/src/input.css', '/api/reviews.js'];
  if (blocked.some((prefix) => req.path === prefix || req.path.startsWith(prefix + '/'))) {
    return res.status(404).send('Not found');
  }
  next();
});

app.get('/styles/tailwind.min.css', (req, res) => {
  if (!fs.existsSync(CSS_OUTPUT)) {
    ensureTailwindCss();
  }
  if (fs.existsSync(CSS_OUTPUT)) {
    return res.type('text/css').sendFile(CSS_OUTPUT);
  }
  if (cachedTailwindCss) {
    return res.type('text/css').send(cachedTailwindCss);
  }
  return res.status(404).send('Stylesheet not found');
});

app.use(express.static(__dirname));

function readReviews() {
  try {
    if (!fs.existsSync(REVIEWS_FILE)) {
      return [];
    }
    const raw = fs.readFileSync(REVIEWS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeReviews(reviews) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(REVIEWS_FILE, JSON.stringify(reviews, null, 2), 'utf8');
}

function buildSummary(reviews) {
  const extraSum = reviews.reduce((sum, r) => sum + (Number(r.rating) || 0), 0);
  const totalCount = BASE_COUNT + reviews.length;
  const averageRating = Number(((BASE_RATING * BASE_COUNT + extraSum) / totalCount).toFixed(1));
  return { reviews, averageRating, totalCount };
}

app.get('/api/reviews', (req, res) => {
  const reviews = readReviews();
  res.json(buildSummary(reviews));
});

app.post('/api/reviews', (req, res) => {
  const body = req.body || {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const comment = typeof body.comment === 'string' ? body.comment.trim() : '';
  const goalRaw = typeof body.goal === 'string' ? body.goal.trim() : '';
  const rating = Number(body.rating);

  if (name.length < 2 || name.length > 60) {
    return res.status(400).json({ error: 'Please enter a valid name (2–60 characters).' });
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ error: 'Please select a star rating between 1 and 5.' });
  }
  if (comment.length < 5 || comment.length > 500) {
    return res.status(400).json({ error: 'Please enter a review between 5 and 500 characters.' });
  }

  const goal = ALLOWED_GOALS.has(goalRaw) ? goalRaw : '';
  const newReview = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    rating,
    goal,
    comment,
    createdAt: new Date().toISOString(),
  };

  const reviews = [newReview, ...readReviews()].slice(0, 200);
  writeReviews(reviews);

  res.status(201).json({ review: newReview, ...buildSummary(reviews) });
});

app.get('*', (req, res) => {
  if (path.extname(req.path)) {
    return res.status(404).send('Not found');
  }
  res.sendFile(INDEX_HTML);
});

app.listen(PORT, HOST, () => {
  console.log(`Server running at http://${HOST}:${PORT}`);
});
