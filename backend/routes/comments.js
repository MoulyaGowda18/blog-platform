const express = require('express');
const db = require('../db/database');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// DELETE /api/comments/:id
router.delete('/:id', requireAuth, (req, res) => {
  const existing = db.prepare('SELECT * FROM comments WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Comment not found.' });

  // Comment owner OR the post's author can remove a comment.
  const post = db.prepare('SELECT author_id FROM posts WHERE id = ?').get(existing.post_id);
  const isCommentOwner = existing.author_id === req.user.id;
  const isPostOwner = post && post.author_id === req.user.id;

  if (!isCommentOwner && !isPostOwner) {
    return res.status(403).json({ error: 'You can only delete your own comments.' });
  }

  db.prepare('DELETE FROM comments WHERE id = ?').run(req.params.id);
  res.json({ message: 'Comment deleted.' });
});

module.exports = router;
