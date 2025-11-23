// Lightweight Instagram-like client-side UI with simple auth gating
const readJSON = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const writeJSON = (key, value) => localStorage.setItem(key, JSON.stringify(value));

/* ----------------- Utilities ----------------- */
function escapeHtml(str) { if (str === 0) return '0'; if (!str) return ''; return String(str).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", "&#39;"); }
function fmtTime(ts) { const d = new Date(ts); return d.toLocaleString(); }

/* ----------------- Rendering ----------------- */
function renderStories() {
    const list = readJSON('stories') || [];
    const el = document.getElementById('storiesList'); if (!el) return; el.innerHTML = '';
    if (list.length === 0) { el.innerHTML = '<div class="muted">No stories yet — upload from top-right</div>'; return }
    list.slice().reverse().forEach(s => {
        const node = document.createElement('div'); node.className = 'story'; node.tabIndex = 0;
        node.innerHTML = `<img src="${s.data}" alt="story" loading="lazy"><div class="name">${escapeHtml(s.author)}</div>`;
        node.addEventListener('click', () => openModal(`<img src="${s.data}" style="max-width:100%">`, true));
        el.appendChild(node);
        requestAnimationFrame(() => { node.classList.add('enter'); node.addEventListener('animationend', () => node.classList.remove('enter'), { once: true }); });
    })
}

function renderAvatar(name) { if (!name) return ''; const initials = name.split(' ').map(s => s[0] || '').slice(0, 2).join('').toUpperCase(); return `<span class="avatar-circle">${escapeHtml(initials)}</span>`; }

function renderPosts() {
    const posts = readJSON('posts') || [];
    const container = document.getElementById('posts'); if (!container) return; container.innerHTML = '';
    if (posts.length === 0) { container.innerHTML = '<div class="muted center">No posts yet — be the first!</div>'; return }
    // small skeleton for pleasant UX
    container.innerHTML = '<div class="center" style="padding:18px"><div class="skeleton-grid" style="width:100%;height:120px;background:linear-gradient(90deg,#eee,#f8f8f8);border-radius:12px"></div></div>';
    setTimeout(() => {
        container.innerHTML = '';
        posts.forEach(p => {
            const card = document.createElement('article'); card.className = 'post-card';
            // build media with optional captions
            let mediaWithCaptions = '';
            if (p.media && p.media.length > 0) {
                mediaWithCaptions = p.media.map(m => {
                    const tag = m.type && m.type.startsWith('video') ? `<video controls src="${m.src}"></video>` : `<img src="${m.src}"/>`;
                    const cap = m.caption ? `<div class="muted" style="padding:8px 12px 0;font-size:13px">${escapeHtml(m.caption)}</div>` : '';
                    return `<div class="post-media">${tag}${cap}</div>`;
                }).join('');
            }
            const meta = `<div class="post-body"><div class="post-meta"><span class="avatar">${renderAvatar(p.author)}</span> <strong>${escapeHtml(p.author)}</strong> · <span class="muted">${fmtTime(p.createdAt)}</span></div>`;
            const caption = `<div class="mb-2">${escapeHtml(p.text || '')}</div>`;
            const owner = (p.author === (localStorage.getItem('userName') || ''));
            const ownerActions = owner ? `<button class="badge" data-del="${p.id}" aria-label="delete">🗑️</button>` : '';
            const actions = `<div class="post-actions"><button class="badge" data-id="${p.id}" aria-label="like">❤️${p.likes ? p.likes.length : 0}</button> ${ownerActions}</div>`;
            card.innerHTML = mediaWithCaptions + meta + caption + actions + '</div>';
            card.querySelectorAll('button[data-id]').forEach(btn => btn.addEventListener('click', () => { btn.classList.add('liked'); setTimeout(() => btn.classList.remove('liked'), 300); toggleLike(p.id); }));
            card.querySelectorAll('button[data-del]').forEach(btn => btn.addEventListener('click', (e) => { const id = e.currentTarget.dataset.del; deletePost(Number(id)); }));
            const mediaEl = card.querySelector('.post-media'); if (mediaEl) mediaEl.addEventListener('click', () => openModal(buildPostModal(p)));
            container.appendChild(card);
            requestAnimationFrame(() => { card.classList.add('enter'); card.addEventListener('animationend', () => card.classList.remove('enter'), { once: true }); });
        });
    }, 220);
}


function buildPostModal(post) {
    const media = (post.media || []).map(m => m.type.startsWith('video') ? `<video controls src="${m.src}" style="max-width:100%"></video>` : `<img src="${m.src}" style="max-width:100%">`).join('');
    const html = `<div><div class="post-meta"><strong>${escapeHtml(post.author)}</strong> · <span class="muted">${fmtTime(post.createdAt)}</span></div><div style="margin:10px 0">${media}</div><div>${escapeHtml(post.text || '')}</div></div>`;
    return html;
}

/* ----------------- Modal ----------------- */
function openModal(content, isStory) { const modal = document.getElementById('modal'); if (!modal) return; document.getElementById('modalBody').innerHTML = content; modal.classList.add('show'); modal.setAttribute('aria-hidden', 'false'); }
function closeModal() { const modal = document.getElementById('modal'); if (!modal) return; modal.classList.remove('show'); modal.setAttribute('aria-hidden', 'true'); document.getElementById('modalBody').innerHTML = ''; }

/* ----------------- Posts & Stories management ----------------- */
async function filesToDataEntries(files) {
    const arr = Array.from(files || []);
    const results = [];
    for (const f of arr) {
        // if image and large, resize first
        if (f.type.startsWith('image/') && f.size > 800 * 1024) {
            try {
                const data = await resizeImageFile(f, 1280, 1280, 0.78);
                results.push({ type: f.type, src: data });
                continue;
            } catch (e) { /* fallback to normal read */ }
        }
        results.push(await new Promise(res => {
            const r = new FileReader(); r.onload = () => res({ type: f.type, src: r.result }); r.readAsDataURL(f);
        }))
    }
    return results;
}

// Resize image file using canvas to limit memory and data size
function resizeImageFile(file, maxW = 1280, maxH = 1280, quality = 0.8) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
            let w = img.width, h = img.height;
            const ratio = Math.min(maxW / w, maxH / h, 1);
            w = Math.round(w * ratio); h = Math.round(h * ratio);
            const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
            const ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0, w, h);
            try {
                const data = canvas.toDataURL('image/jpeg', quality);
                resolve(data);
            } catch (err) { reject(err); }
        };
        img.onerror = reject;
        // read original file as dataURL then set src
        const fr = new FileReader(); fr.onload = () => { img.src = fr.result; }; fr.onerror = reject; fr.readAsDataURL(file);
    });
}

async function createPostFromInputs() {
    const text = document.getElementById('postText').value.trim();
    // gather media from preview list (preferred) else from file input
    const previews = window._composerPreviews || [];
    let media = [];
    if (previews.length > 0) { media = previews.map(p => ({ type: p.type, src: p.src, caption: p.caption || '' })); }
    else {
        const fileInput = document.getElementById('composerFile');
        const files = fileInput.files;
        media = await filesToDataEntries(files);
        // no per-media captions when using file input directly
        media = media.map(m => ({ type: m.type, src: m.src, caption: '' }));
    }
    const posts = readJSON('posts') || [];
    const author = localStorage.getItem('userName') || 'You';
    const p = { id: Date.now(), author, text, media, likes: [], comments: [], createdAt: Date.now() };
    posts.unshift(p); writeJSON('posts', posts);
    document.getElementById('postText').value = '';
    const fileInputEl = document.getElementById('composerFile'); if (fileInputEl) fileInputEl.value = '';
    renderPosts();
    // clear previews
    window._composerPreviews = [];
    const prevList = document.getElementById('previewList'); if (prevList) prevList.innerHTML = '';
    // show snackbar with undo option
    schedulePostUndo(p.id);
}

async function handleTopUpload(ev) {
    const files = ev.target.files; if (!files || files.length === 0) return;
    // show top upload preview/progress in modal-like small flow
    const entries = await filesToDataEntries(files);
    const stories = readJSON('stories') || [];
    const posts = readJSON('posts') || [];
    const author = localStorage.getItem('userName') || 'You';
    for (const e of entries) {
        stories.push({ id: Date.now() + Math.random(), author, data: e.src, createdAt: Date.now() });
        posts.unshift({ id: Date.now() + Math.random(), author, text: '', media: [{ type: e.type, src: e.src }], likes: [], comments: [], createdAt: Date.now() });
    }
    writeJSON('stories', stories); writeJSON('posts', posts); renderStories(); renderPosts();
    ev.target.value = '';
}

function toggleLike(postId) { const posts = readJSON('posts') || []; const idx = posts.findIndex(p => p.id === postId); if (idx === -1) return; const u = localStorage.getItem('userName') || 'anon'; posts[idx].likes = posts[idx].likes || []; const i = posts[idx].likes.indexOf(u); if (i === -1) posts[idx].likes.push(u); else posts[idx].likes.splice(i, 1); writeJSON('posts', posts); renderPosts(); }

/* ----------------- Post undo & delete ----------------- */
let _lastUndo = null;
function schedulePostUndo(postId) {
    clearPostUndo();
    const snackbar = document.getElementById('snackbar'); const text = document.getElementById('snackbarText'); const undoBtn = document.getElementById('snackbarUndo');
    if (!snackbar || !text || !undoBtn) return;
    text.textContent = 'Post created'; snackbar.style.display = 'flex';
    const timeout = setTimeout(() => { clearPostUndo(); }, 6000);
    _lastUndo = { postId, timeout };
    undoBtn.onclick = () => { if (_lastUndo) { undoPost(_lastUndo.postId); clearPostUndo(); } };
}

function clearPostUndo() { const snackbar = document.getElementById('snackbar'); if (snackbar) snackbar.style.display = 'none'; if (_lastUndo && _lastUndo.timeout) clearTimeout(_lastUndo.timeout); _lastUndo = null; }

function undoPost(postId) {
    const posts = readJSON('posts') || []; const idx = posts.findIndex(p => p.id === postId); if (idx === -1) return;
    posts.splice(idx, 1); writeJSON('posts', posts); renderPosts();
}

function deletePost(postId) {
    if (!confirm('Delete this post?')) return;
    const posts = readJSON('posts') || []; const idx = posts.findIndex(p => p.id === postId); if (idx === -1) return;
    posts.splice(idx, 1); writeJSON('posts', posts); renderPosts();
}

/* ----------------- Drag & Drop + Preview UI ----------------- */
function setupDropZone() {
    const dz = document.getElementById('dropZone');
    if (!dz) return;
    const previewList = document.getElementById('previewList');
    window._composerPreviews = window._composerPreviews || [];

    function handleFilesList(files) {
        const arr = Array.from(files || []);
        arr.forEach(async (f) => {
            const id = Math.random().toString(36).slice(2, 9);
            const item = document.createElement('div'); item.className = 'preview-item'; item.dataset.id = id;
            const remove = document.createElement('div'); remove.className = 'preview-remove'; remove.textContent = '✕';
            remove.addEventListener('click', () => { window._composerPreviews = window._composerPreviews.filter(x => x.id !== id); item.remove(); });
            const info = document.createElement('div'); info.className = 'preview-info muted'; info.textContent = f.name.split('.').pop().toUpperCase();
            const prog = document.createElement('div'); prog.className = 'progress-bar';
            item.appendChild(remove);
            // placeholder media element
            const mediaEl = document.createElement(f.type.startsWith('video') ? 'video' : 'img');
            mediaEl.setAttribute('playsinline', ''); mediaEl.setAttribute('muted', ''); mediaEl.style.display = 'none';
            item.appendChild(mediaEl);
            item.appendChild(info);
            item.appendChild(prog);
            previewList.appendChild(item);

            // Simulate progress while processing
            let progress = 6; prog.style.width = progress + '%';
            const int = setInterval(() => { progress = Math.min(90, progress + Math.random() * 12); prog.style.width = progress + '%'; }, 200);

            try {
                let src;
                if (f.type.startsWith('image/') && f.size > 800 * 1024) {
                    src = await resizeImageFile(f, 1280, 1280, 0.78);
                } else {
                    src = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
                }
                // set media preview
                mediaEl.src = src; mediaEl.style.display = 'block';
                prog.style.width = '100%';
                clearInterval(int);
                setTimeout(() => { prog.style.width = '0%'; prog.remove(); }, 500);
                window._composerPreviews.push({ id, type: f.type, src });
            } catch (err) { clearInterval(int); prog.style.width = '0%'; prog.remove(); item.remove(); console.warn('preview failed', err); }
        });
    }

    dz.addEventListener('dragenter', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
    dz.addEventListener('dragover', (e) => { e.preventDefault(); });
    dz.addEventListener('dragleave', (e) => { e.preventDefault(); dz.classList.remove('dragover'); });
    dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('dragover'); handleFilesList(e.dataTransfer.files); });

    // wire composer file input
    const composerFile = document.getElementById('composerFile'); if (composerFile) composerFile.addEventListener('change', (ev) => { handleFilesList(ev.target.files); ev.target.value = ''; });
}

/* ----------------- Theme ----------------- */
function setTheme(t) { if (t === 'dark') document.documentElement.classList.add('dark'); else document.documentElement.classList.remove('dark'); localStorage.setItem('theme', t); const btn = document.getElementById('themeToggle'); if (btn) btn.textContent = t === 'dark' ? '☀️' : '🌙'; }
function toggleTheme() { const cur = localStorage.getItem('theme') || 'light'; setTheme(cur === 'dark' ? 'light' : 'dark'); }

/* ----------------- Simple Auth & UI gating ----------------- */
function showAuthScreen() { const a = document.getElementById('authScreen'); const m = document.getElementById('appMain'); if (a) a.style.display = 'flex'; if (m) m.style.display = 'none'; const lb = document.getElementById('logoutBtn'); if (lb) lb.style.display = 'none'; }
function showAppScreen() { const a = document.getElementById('authScreen'); const m = document.getElementById('appMain'); if (a) a.style.display = 'none'; if (m) m.style.display = 'block'; const lb = document.getElementById('logoutBtn'); if (lb) lb.style.display = 'inline-block'; }

function showLogin() { const lb = document.getElementById('loginBox'), sb = document.getElementById('signupBox'); if (!lb || !sb) return; sb.style.display = 'none'; lb.style.display = 'block'; lb.classList.add('auth-animate'); lb.addEventListener('animationend', () => lb.classList.remove('auth-animate'), { once: true }); }
function showSignUp() { const lb = document.getElementById('loginBox'), sb = document.getElementById('signupBox'); if (!lb || !sb) return; lb.style.display = 'none'; sb.style.display = 'block'; sb.classList.add('auth-animate'); sb.addEventListener('animationend', () => sb.classList.remove('auth-animate'), { once: true }); }

function setAuthMessage(id, text, isError) { const el = document.getElementById(id); if (!el) return; el.textContent = text || ''; el.style.color = isError ? 'var(--accent)' : 'var(--muted)'; }

function signUpUser() {
    const name = (document.getElementById('signupName').value || '').trim();
    const email = (document.getElementById('signupEmail').value || '').trim().toLowerCase();
    const password = (document.getElementById('signupPassword').value || '');
    setAuthMessage('signupMsg', '');
    if (!name || !email || !password) { setAuthMessage('signupMsg', 'Please fill all fields', true); return; }
    const key = `user:${email}`;
    if (localStorage.getItem(key)) { setAuthMessage('signupMsg', 'Email already registered', true); return; }
    localStorage.setItem(key, JSON.stringify({ name, email, password }));
    localStorage.setItem('loggedUserEmail', email); localStorage.setItem('userName', name);
    setAuthMessage('signupMsg', 'Account created — welcome!', false);
    // small delay before showing app for UX
    setTimeout(() => { showAppScreen(); renderStories(); renderPosts(); }, 600);
}

function loginUser() {
    const email = (document.getElementById('loginEmail').value || '').trim().toLowerCase();
    const password = (document.getElementById('loginPassword').value || '');
    setAuthMessage('loginMsg', '');
    if (!email || !password) { setAuthMessage('loginMsg', 'Please enter credentials', true); return; }
    const key = `user:${email}`;
    const data = localStorage.getItem(key);
    if (!data) { setAuthMessage('loginMsg', 'User not found', true); return; }
    const user = JSON.parse(data);
    if (user.password !== password) { setAuthMessage('loginMsg', 'Incorrect password', true); return; }
    localStorage.setItem('loggedUserEmail', email); localStorage.setItem('userName', user.name);
    setAuthMessage('loginMsg', 'Login successful', false);
    setTimeout(() => { showAppScreen(); renderStories(); renderPosts(); }, 350);
}

function logoutUser() { localStorage.removeItem('loggedUserEmail'); showAuthScreen(); }

/* ----------------- Init & bindings ----------------- */
function attachUi() {
    const fileInput = document.getElementById('fileInput'); if (fileInput) fileInput.addEventListener('change', handleTopUpload);
    const composerFile = document.getElementById('composerFile'); if (composerFile) composerFile.addEventListener('change', () => { });
    const postBtn = document.getElementById('postBtn'); if (postBtn) postBtn.addEventListener('click', createPostFromInputs);
    const modalEl = document.getElementById('modal'); if (modalEl) modalEl.addEventListener('click', (e) => { if (e.target.classList.contains('modal') || e.target.classList.contains('modal-backdrop')) closeModal(); });
    const closeModalBtn = document.getElementById('closeModal'); if (closeModalBtn) closeModalBtn.addEventListener('click', closeModal);
    const themeBtn = document.getElementById('themeToggle'); if (themeBtn) themeBtn.addEventListener('click', toggleTheme);
    const loginBtn = document.getElementById('loginBtn'); if (loginBtn) loginBtn.addEventListener('click', loginUser);
    const signupBtn = document.getElementById('signupBtn'); if (signupBtn) signupBtn.addEventListener('click', signUpUser);
    const showLoginTab = document.getElementById('showLoginTab'); if (showLoginTab) showLoginTab.addEventListener('click', showLogin);
    const showSignupTab = document.getElementById('showSignupTab'); if (showSignupTab) showSignupTab.addEventListener('click', showSignUp);
    const logoutBtn = document.getElementById('logoutBtn'); if (logoutBtn) logoutBtn.addEventListener('click', logoutUser);
    // setup drag/drop and preview handling for composer
    setupDropZone();
}

function init() {
    if (!localStorage.getItem('userName')) localStorage.setItem('userName', 'You');
    const theme = localStorage.getItem('theme') || 'light'; setTheme(theme);
    attachUi();
    // if logged in, show app; otherwise show auth
    const logged = localStorage.getItem('loggedUserEmail');
    if (logged) { showAppScreen(); renderStories(); renderPosts(); } else { showAuthScreen(); }
}

document.addEventListener('DOMContentLoaded', init);

