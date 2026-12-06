const fs = require('fs');
const path = require('path');

const REVIEWS_FILE = path.join('/tmp', 'naveens-max-fitness-reviews.json');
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

let memoryReviews = [];

function readReviews() {
  try {
    if (fs.existsSync(REVIEWS_FILE)) {
      const raw = fs.readFileSync(REVIEWS_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        memoryReviews = parsed;
        return parsed;
      }
    }
  } catch {
    // Fall back to in-memory store
  }
  return memoryReviews;
}

function writeReviews(reviews) {
  memoryReviews = reviews;
  try {
    fs.writeFileSync(REVIEWS_FILE, JSON.stringify(reviews, null, 2), 'utf8');
  } catch {
    // Keep in-memory copy if filesystem write fails
  }
}

function buildSummary(reviews) {
  const extraSum = reviews.reduce((sum, r) => sum + (Number(r.rating) || 0), 0);
  const totalCount = BASE_COUNT + reviews.length;
  const averageRating = Number(((BASE_RATING * BASE_COUNT + extraSum) / totalCount).toFixed(1));
  return { reviews, averageRating, totalCount };
}

module.exports = function handler(req, res) {
  if (req.method === 'GET') {
    const reviews = readReviews();
    return res.status(200).json(buildSummary(reviews));
  }

  if (req.method === 'POST') {
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        return res.status(400).json({ error: 'Invalid JSON payload.' });
      }
    }
    body = body || {};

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

    return res.status(201).json({ review: newReview, ...buildSummary(reviews) });
  }

  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ error: 'Method not allowed' });
};
