const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const DATA_DIR = path.join(__dirname, 'data');
const REVIEWS_FILE = path.join(DATA_DIR, 'reviews.json');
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

app.use(express.json({ limit: '16kb' }));

app.use((req, res, next) => {
  const blocked = ['/data', '/server.js', '/package.json', '/package-lock.json', '/bun.lock', '/tailwind.config.js', '/src/input.css'];
  if (blocked.some((prefix) => req.path === prefix || req.path.startsWith(prefix + '/'))) {
    return res.status(404).send('Not found');
  }
  next();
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
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Server running at http://${HOST}:${PORT}`);
});
