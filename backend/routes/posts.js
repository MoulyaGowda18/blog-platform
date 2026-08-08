const express = require('express');
const db = require('../db/database');
const { requireAuth, optionalAuth } = require('../middleware/auth');

const router = express.Router();

function serializePost(row) {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    author_id: row.author_id,
    author_username: row.author_username,
    created_at: row.created_at,
    updated_at: row.updated_at,
    comment_count: row.comment_count,
  };
}

const POST_SELECT = `
  SELECT p.*, u.username AS author_username,
    (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comment_count
  FROM posts p
  JOIN users u ON u.id = p.author_id
`;

// GET /api/posts?page=1&limit=10&search=term&author=username
router.get('/', (req, res) => {
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
  const offset = (page - 1) * limit;
  const search = (req.query.search || '').trim();
  const author = (req.query.author || '').trim();

  let where = [];
  let params = [];

  if (search) {
    where.push('(p.title LIKE ? OR p.content LIKE ?)');
    params.push(`%${search}%`, `%${search}%`);
  }
  if (author) {
    where.push('u.username = ?');
    params.push(author);
  }

  const whereClause = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const rows = db
    .prepare(`${POST_SELECT} ${whereClause} ORDER BY p.created_at DESC LIMIT ? OFFSET ?`)
    .all(...params, limit, offset);

  const totalRow = db
    .prepare(`SELECT COUNT(*) AS count FROM posts p JOIN users u ON u.id = p.author_id ${whereClause}`)
    .get(...params);

  res.json({
    posts: rows.map(serializePost),
    pagination: {
      page,
      limit,
      total: totalRow.count,
      totalPages: Math.ceil(totalRow.count / limit) || 1,
    },
  });
});

// GET /api/posts/:id
router.get('/:id', (req, res) => {
  const row = db.prepare(`${POST_SELECT} WHERE p.id = ?`).get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Post not found.' });
  res.json({ post: serializePost(row) });
});

// POST /api/posts
router.post('/', requireAuth, (req, res) => {
  const { title, content } = req.body || {};

  if (!title || !title.trim()) {
    return res.status(400).json({ error: 'Title is required.' });
  }
  if (!content || !content.trim()) {
    return res.status(400).json({ error: 'Content is required.' });
  }

  const info = db
    .prepare('INSERT INTO posts (title, content, author_id) VALUES (?, ?, ?)')
    .run(title.trim(), content.trim(), req.user.id);

  const row = db.prepare(`${POST_SELECT} WHERE p.id = ?`).get(info.lastInsertRowid);
  res.status(201).json({ post: serializePost(row) });
});

// PUT /api/posts/:id
router.put('/:id', requireAuth, (req, res) => {
  const existing = db.prepare('SELECT * FROM posts WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Post not found.' });
  if (existing.author_id !== req.user.id) {
    return res.status(403).json({ error: 'You can only edit your own posts.' });
  }

  const { title, content } = req.body || {};
  const newTitle = title !== undefined && title.trim() ? title.trim() : existing.title;
  const newContent = content !== undefined && content.trim() ? content.trim() : existing.content;

  db.prepare(
    `UPDATE posts SET title = ?, content = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(newTitle, newContent, req.params.id);

  const row = db.prepare(`${POST_SELECT} WHERE p.id = ?`).get(req.params.id);
  res.json({ post: serializePost(row) });
});

// DELETE /api/posts/:id
router.delete('/:id', requireAuth, (req, res) => {
  const existing = db.prepare('SELECT * FROM posts WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Post not found.' });
  if (existing.author_id !== req.user.id) {
    return res.status(403).json({ error: 'You can only delete your own posts.' });
  }

  db.prepare('DELETE FROM posts WHERE id = ?').run(req.params.id);
  res.json({ message: 'Post deleted.' });
});

// ---- Comments nested under a post ----

// GET /api/posts/:id/comments
router.get('/:id/comments', (req, res) => {
  const post = db.prepare('SELECT id FROM posts WHERE id = ?').get(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found.' });

  const comments = db
    .prepare(
      `SELECT c.*, u.username AS author_username
       FROM comments c JOIN users u ON u.id = c.author_id
       WHERE c.post_id = ? ORDER BY c.created_at ASC`
    )
    .all(req.params.id);

  res.json({ comments });
});

// POST /api/posts/:id/comments
router.post('/:id/comments', requireAuth, (req, res) => {
  const post = db.prepare('SELECT id FROM posts WHERE id = ?').get(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found.' });

  const { content } = req.body || {};
  if (!content || !content.trim()) {
    return res.status(400).json({ error: 'Comment content is required.' });
  }

  const info = db
    .prepare('INSERT INTO comments (content, post_id, author_id) VALUES (?, ?, ?)')
    .run(content.trim(), req.params.id, req.user.id);

  const comment = db
    .prepare(
      `SELECT c.*, u.username AS author_username
       FROM comments c JOIN users u ON u.id = c.author_id WHERE c.id = ?`
    )
    .get(info.lastInsertRowid);

  res.status(201).json({ comment });
});

module.exports = router;
