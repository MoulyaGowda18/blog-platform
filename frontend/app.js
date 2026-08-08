// ---------------------------------------------------------------------------
// Dispatch — frontend SPA (vanilla JS, hash routing, fetch against the API)
// ---------------------------------------------------------------------------

const API_BASE = '/api';

const state = {
  token: localStorage.getItem('dispatch_token') || null,
  user: JSON.parse(localStorage.getItem('dispatch_user') || 'null'),
};

function setAuth(token, user) {
  state.token = token;
  state.user = user;
  if (token) {
    localStorage.setItem('dispatch_token', token);
    localStorage.setItem('dispatch_user', JSON.stringify(user));
  } else {
    localStorage.removeItem('dispatch_token');
    localStorage.removeItem('dispatch_user');
  }
  renderNav();
}

function isLoggedIn() { return !!state.token; }

// ---- API helper ----
async function api(path, { method = 'GET', body, auth = false } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth && state.token) headers['Authorization'] = `Bearer ${state.token}`;

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  let data = {};
  try { data = await res.json(); } catch (e) { /* no body */ }

  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

// ---- Toast ----
let toastTimer = null;
function toast(message, isError = false) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.toggle('error', isError);
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3200);
}

// ---- Helpers ----
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}

function timeAgo(isoLike) {
  const then = new Date(isoLike.replace(' ', 'T') + 'Z').getTime();
  const diff = Math.max(0, Date.now() - then);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  const d = new Date(isoLike.replace(' ', 'T') + 'Z');
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function initials(username) {
  return (username || '?').slice(0, 2).toUpperCase();
}

function excerpt(content, len = 180) {
  const clean = content.replace(/\s+/g, ' ').trim();
  return clean.length > len ? clean.slice(0, len).trim() + '…' : clean;
}

function requireLoginOrRedirect() {
  if (!isLoggedIn()) {
    toast('Please log in to continue.', true);
    location.hash = '#/login';
    return false;
  }
  return true;
}

// ---- Nav ----
function renderNav() {
  const nav = document.getElementById('nav');
  if (isLoggedIn()) {
    nav.innerHTML = `
      <a href="#/new">New post</a>
      <span class="nav-user">${escapeHtml(state.user.username)}</span>
      <button class="linklike" id="logout-btn">Log out</button>
    `;
    document.getElementById('logout-btn').addEventListener('click', () => {
      setAuth(null, null);
      toast('Logged out.');
      location.hash = '#/';
    });
  } else {
    nav.innerHTML = `
      <a href="#/login">Log in</a>
      <a href="#/register">Register</a>
    `;
  }
}

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------

const app = document.getElementById('app');

async function viewHome(params) {
  const page = parseInt(params.get('page') || '1', 10);
  const search = params.get('search') || '';

  app.innerHTML = `
    <h1 class="page-title">Dispatch</h1>
    <p class="page-sub">A small, honest blog. Register to write; anyone can read.</p>
    <div class="toolbar">
      <input type="text" id="search-input" placeholder="Search posts…" value="${escapeHtml(search)}" />
      <button class="btn btn-ghost" id="search-btn">Search</button>
    </div>
    <div id="list-slot"><p class="spinner-text">Loading posts…</p></div>
  `;

  document.getElementById('search-btn').addEventListener('click', () => {
    const q = document.getElementById('search-input').value.trim();
    location.hash = q ? `#/?search=${encodeURIComponent(q)}` : '#/';
  });
  document.getElementById('search-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') document.getElementById('search-btn').click();
  });

  try {
    const qs = new URLSearchParams({ page, limit: 10 });
    if (search) qs.set('search', search);
    const { posts, pagination } = await api(`/posts?${qs.toString()}`);
    const slot = document.getElementById('list-slot');

    if (posts.length === 0) {
      slot.innerHTML = `
        <div class="empty-state">
          <span class="empty-icon">✎</span>
          ${search ? `No posts match "${escapeHtml(search)}".` : 'No posts yet — be the first to write one.'}
        </div>`;
      return;
    }

    slot.innerHTML = `
      <ul class="post-list">
        ${posts.map(postListItem).join('')}
      </ul>
      <div class="pagination">
        ${pagination.page > 1 ? `<a href="#/?${pageQs(params, pagination.page - 1)}">← Newer</a>` : '<span></span>'}
        <span>Page ${pagination.page} of ${pagination.totalPages}</span>
        ${pagination.page < pagination.totalPages ? `<a href="#/?${pageQs(params, pagination.page + 1)}">Older →</a>` : '<span></span>'}
      </div>
    `;
  } catch (err) {
    document.getElementById('list-slot').innerHTML = `<p class="spinner-text">Couldn't load posts: ${escapeHtml(err.message)}</p>`;
  }
}

function pageQs(params, page) {
  const qs = new URLSearchParams(params);
  qs.set('page', page);
  return qs.toString();
}

function postListItem(post) {
  return `
    <li class="post-item">
      <h2 class="post-item-title"><a href="#/post/${post.id}">${escapeHtml(post.title)}</a></h2>
      <div class="post-meta">
        <span>${escapeHtml(post.author_username)}</span>
        <span class="dot"></span>
        <span>${timeAgo(post.created_at)}</span>
        <span class="dot"></span>
        <span>${post.comment_count} comment${post.comment_count === 1 ? '' : 's'}</span>
      </div>
      <p class="post-excerpt">${escapeHtml(excerpt(post.content))}</p>
    </li>
  `;
}

async function viewPost(id) {
  app.innerHTML = `<p class="spinner-text">Loading post…</p>`;
  try {
    const [{ post }, { comments }] = await Promise.all([
      api(`/posts/${id}`),
      api(`/posts/${id}/comments`),
    ]);

    const isOwner = isLoggedIn() && state.user.id === post.author_id;

    app.innerHTML = `
      <div class="post-meta">
        <span>${escapeHtml(post.author_username)}</span>
        <span class="dot"></span>
        <span>${timeAgo(post.created_at)}</span>
        ${post.updated_at !== post.created_at ? '<span class="dot"></span><span>edited</span>' : ''}
      </div>
      <h1 class="post-detail-title">${escapeHtml(post.title)}</h1>
      <p class="post-detail-body">${escapeHtml(post.content)}</p>
      ${isOwner ? `
        <div class="post-actions">
          <a class="btn btn-ghost" href="#/edit/${post.id}">Edit</a>
          <button class="btn btn-danger" id="delete-post-btn">Delete</button>
        </div>` : ''}

      <div class="comments-section">
        <h2 class="comments-heading">${comments.length} Comment${comments.length === 1 ? '' : 's'}</h2>
        ${isLoggedIn() ? `
          <form class="comment-form" id="comment-form">
            <textarea id="comment-input" placeholder="Add a comment…" required></textarea>
            <button class="btn" type="submit">Post</button>
          </form>
        ` : `<p class="form-hint"><a href="#/login">Log in</a> to leave a comment.</p>`}
        <ul class="comment-thread" id="comment-thread">
          ${comments.map(c => commentItem(c, post)).join('')}
        </ul>
      </div>
    `;

    if (isOwner) {
      document.getElementById('delete-post-btn').addEventListener('click', async () => {
        if (!confirm('Delete this post? This cannot be undone.')) return;
        try {
          await api(`/posts/${post.id}`, { method: 'DELETE', auth: true });
          toast('Post deleted.');
          location.hash = '#/';
        } catch (err) {
          toast(err.message, true);
        }
      });
    }

    const form = document.getElementById('comment-form');
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const input = document.getElementById('comment-input');
        const content = input.value.trim();
        if (!content) return;
        try {
          await api(`/posts/${post.id}/comments`, { method: 'POST', auth: true, body: { content } });
          input.value = '';
          viewPost(id);
        } catch (err) {
          toast(err.message, true);
        }
      });
    }

    document.querySelectorAll('.comment-delete').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!confirm('Delete this comment?')) return;
        try {
          await api(`/comments/${btn.dataset.id}`, { method: 'DELETE', auth: true });
          viewPost(id);
        } catch (err) {
          toast(err.message, true);
        }
      });
    });

  } catch (err) {
    app.innerHTML = `<p class="spinner-text">Couldn't load post: ${escapeHtml(err.message)}</p>`;
  }
}

function commentItem(c, post) {
  const canDelete = isLoggedIn() && (state.user.id === c.author_id || state.user.id === post.author_id);
  return `
    <li class="comment-item">
      <div class="stamp">${escapeHtml(initials(c.author_username))}</div>
      <div class="comment-body">
        <div class="comment-meta">
          <span>${escapeHtml(c.author_username)}</span>
          <span>${timeAgo(c.created_at)}</span>
          ${canDelete ? `<button class="comment-delete" data-id="${c.id}">Remove</button>` : ''}
        </div>
        <p class="comment-text">${escapeHtml(c.content)}</p>
      </div>
    </li>
  `;
}

function viewPostForm(existingId) {
  if (!requireLoginOrRedirect()) return;

  const isEdit = !!existingId;
  app.innerHTML = `
    <h1 class="page-title">${isEdit ? 'Edit post' : 'New post'}</h1>
    <p class="page-sub">${isEdit ? 'Make your changes and save.' : 'Write something worth reading.'}</p>
    <div id="form-error"></div>
    <form class="form-card" id="post-form">
      <div class="form-field">
        <label for="title">Title</label>
        <input class="title-input" type="text" id="title" required maxlength="200" />
      </div>
      <div class="form-field">
        <label for="content">Content</label>
        <textarea id="content" required></textarea>
      </div>
      <button class="btn" type="submit">${isEdit ? 'Save changes' : 'Publish post'}</button>
    </form>
  `;

  const form = document.getElementById('post-form');

  if (isEdit) {
    api(`/posts/${existingId}`).then(({ post }) => {
      if (state.user.id !== post.author_id) {
        toast('You can only edit your own posts.', true);
        location.hash = `#/post/${existingId}`;
        return;
      }
      document.getElementById('title').value = post.title;
      document.getElementById('content').value = post.content;
    }).catch(err => toast(err.message, true));
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = document.getElementById('title').value.trim();
    const content = document.getElementById('content').value.trim();
    const errSlot = document.getElementById('form-error');
    errSlot.innerHTML = '';

    try {
      if (isEdit) {
        await api(`/posts/${existingId}`, { method: 'PUT', auth: true, body: { title, content } });
        toast('Post updated.');
        location.hash = `#/post/${existingId}`;
      } else {
        const { post } = await api('/posts', { method: 'POST', auth: true, body: { title, content } });
        toast('Post published.');
        location.hash = `#/post/${post.id}`;
      }
    } catch (err) {
      errSlot.innerHTML = `<div class="form-error">${escapeHtml(err.message)}</div>`;
    }
  });
}

function viewLogin() {
  app.innerHTML = `
    <h1 class="page-title">Log in</h1>
    <p class="page-sub">Welcome back.</p>
    <div id="form-error"></div>
    <form class="form-card" id="login-form">
      <div class="form-field">
        <label for="email">Email</label>
        <input type="email" id="email" required />
      </div>
      <div class="form-field">
        <label for="password">Password</label>
        <input type="password" id="password" required />
      </div>
      <button class="btn" type="submit">Log in</button>
    </form>
    <p class="form-hint">No account yet? <a href="#/register">Register here</a>.</p>
  `;

  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const errSlot = document.getElementById('form-error');
    errSlot.innerHTML = '';
    try {
      const { token, user } = await api('/auth/login', { method: 'POST', body: { email, password } });
      setAuth(token, user);
      toast(`Welcome back, ${user.username}.`);
      location.hash = '#/';
    } catch (err) {
      errSlot.innerHTML = `<div class="form-error">${escapeHtml(err.message)}</div>`;
    }
  });
}

function viewRegister() {
  app.innerHTML = `
    <h1 class="page-title">Register</h1>
    <p class="page-sub">Create an account to write posts and comment.</p>
    <div id="form-error"></div>
    <form class="form-card" id="register-form">
      <div class="form-field">
        <label for="username">Username</label>
        <input type="text" id="username" required minlength="3" />
      </div>
      <div class="form-field">
        <label for="email">Email</label>
        <input type="email" id="email" required />
      </div>
      <div class="form-field">
        <label for="password">Password</label>
        <input type="password" id="password" required minlength="6" />
      </div>
      <button class="btn" type="submit">Create account</button>
    </form>
    <p class="form-hint">Already have an account? <a href="#/login">Log in</a>.</p>
  `;

  document.getElementById('register-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('username').value.trim();
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const errSlot = document.getElementById('form-error');
    errSlot.innerHTML = '';
    try {
      const { token, user } = await api('/auth/register', { method: 'POST', body: { username, email, password } });
      setAuth(token, user);
      toast(`Welcome, ${user.username}.`);
      location.hash = '#/';
    } catch (err) {
      errSlot.innerHTML = `<div class="form-error">${escapeHtml(err.message)}</div>`;
    }
  });
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

function router() {
  const hash = location.hash || '#/';
  const [pathPart, queryPart] = hash.slice(1).split('?');
  const params = new URLSearchParams(queryPart || '');
  const segments = pathPart.split('/').filter(Boolean);

  window.scrollTo(0, 0);

  if (segments.length === 0) return viewHome(params);
  if (segments[0] === 'post' && segments[1]) return viewPost(segments[1]);
  if (segments[0] === 'new') return viewPostForm(null);
  if (segments[0] === 'edit' && segments[1]) return viewPostForm(segments[1]);
  if (segments[0] === 'login') return viewLogin();
  if (segments[0] === 'register') return viewRegister();

  app.innerHTML = `<div class="empty-state">Page not found. <a href="#/">Go home</a>.</div>`;
}

window.addEventListener('hashchange', router);
window.addEventListener('DOMContentLoaded', () => {
  renderNav();
  router();
});
