// scripts/app.js
// منفصل عن index.html: إدارة المنشورات، حفظها على الخادم (عبر واجهة REST افتراضية) وتنظيف/تعقيم المخرجات قبل العرض.

const API_BASE = '/api/posts'; // عدّل هذا المسار حسب API الخادم الفعلي
let isAdmin = false;
let posts = [];

// --- أدوات مساعدة ---
function stripTags(input) {
  if (!input) return '';
  // يزيل الوسوم البسيطة (لا تستخدم في حالات HTML معقدة)
  return String(input).replace(/<[^>]*>/g, '').trim();
}

function escapeForText(input) {
  // نستخدم stripTags ثم نحد من الطول لمنع تفجر المحتوى
  const s = stripTags(input);
  return s.length > 1000 ? s.slice(0, 1000) + '...' : s;
}

function isValidUrl(url) {
  try {
    new URL(url);
    return true;
  } catch (e) {
    return false;
  }
}

async function fetchPostsFromServer() {
  try {
    const res = await fetch(API_BASE, { cache: 'no-store' });
    if (!res.ok) throw new Error('server error');
    const data = await res.json();
    if (Array.isArray(data)) {
      posts = data;
      // حفظ مؤقت محلي كنسخة احتياطية
      localStorage.setItem('myPosts_v5', JSON.stringify(posts));
      render();
      return;
    }
  } catch (err) {
    // فشل في الخادم -> استخدم النسخة المحلية
    console.warn('تعذر جلب المنشورات من الخادم، استخدام localStorage:', err);
    posts = JSON.parse(localStorage.getItem('myPosts_v5')) || [];
    render();
  }
}

async function postToServer(post) {
  try {
    const res = await fetch(API_BASE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(post)
    });
    if (!res.ok) throw new Error('failed to post');
    return await res.json();
  } catch (err) {
    console.warn('تعذّر النشر على الخادم؛ سيتم حفظ محلياً:', err);
    // في حالة فشل الخادم، نعيد id محلي
    return null;
  }
}

async function deleteFromServer(id) {
  try {
    const res = await fetch(`${API_BASE}/${encodeURIComponent(id)}`, { method: 'DELETE' });
    return res.ok;
  } catch (err) {
    console.warn('فشل الحذف من الخادم:', err);
    return false;
  }
}

// --- الواجهة ---
function createCardElement(p) {
  const card = document.createElement('div');
  card.className = 'card';

  const delBtn = document.createElement('button');
  delBtn.className = 'delete-btn';
  delBtn.textContent = '×';
  delBtn.style.display = isAdmin ? 'block' : 'none';
  delBtn.addEventListener('click', async () => {
    if (!confirm('حذف المنشور؟')) return;
    // محاولة حذف من الخادم أولاً
    const ok = await deleteFromServer(p.id);
    // إذا نجح أو إذا لم يكن هناك خادم، احذف محلياً
    posts = posts.filter(x => x.id !== p.id);
    localStorage.setItem('myPosts_v5', JSON.stringify(posts));
    render();
  });

  const img = document.createElement('img');
  img.alt = escapeForText(p.title || '');
  img.src = isValidUrl(p.img) ? p.img : 'https://via.placeholder.com/300x170/1e293b/f8fafc?text=NusurTech';

  const body = document.createElement('div');
  body.className = 'card-body';

  const badge = document.createElement('span');
  badge.className = 'category-badge';
  badge.textContent = escapeForText(p.cat || '');

  const h3 = document.createElement('h3');
  h3.className = 'card-title';
  h3.textContent = escapeForText(p.title || 'بدون عنوان');

  const pd = document.createElement('p');
  pd.className = 'card-desc';
  pd.textContent = escapeForText(p.desc || '');

  const a = document.createElement('a');
  a.className = 'download-link';
  a.textContent = 'تحميل الآن';
  if (isValidUrl(p.url)) {
    a.href = p.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  } else {
    a.href = '#';
    a.addEventListener('click', (e) => { e.preventDefault(); alert('رابط التحميل غير صالح'); });
  }

  body.appendChild(badge);
  body.appendChild(h3);
  body.appendChild(pd);
  body.appendChild(a);

  card.appendChild(delBtn);
  card.appendChild(img);
  card.appendChild(body);

  return card;
}

function render() {
  const grids = ['master-grid', 'grid-apps', 'grid-games', 'grid-courses'];
  grids.forEach(g => {
    const el = document.getElementById(g);
    if (el) el.innerHTML = '';
  });

  posts.forEach(p => {
    const card = createCardElement(p);
    document.getElementById('master-grid').appendChild(card);

    const catGrid = document.getElementById('grid-' + p.cat);
    if (catGrid) {
      // استنساخ بصري (cloneNode) لتجنب فقدان مراجع الأحداث
      catGrid.appendChild(card.cloneNode(true));
    }
  });
}

// --- تحكم المشرف ---
function activateAdmin() {
  isAdmin = true;
  document.body.classList.add('admin-active');
  const lockIcon = document.getElementById('lock-icon');
  if (lockIcon) lockIcon.className = 'fas fa-plus';
  const btn = document.getElementById('admin-lock-btn');
  if (btn) btn.style.background = 'var(--admin-green)';
  document.querySelectorAll('.editable').forEach(e => e.contentEditable = true);
  const modal = document.getElementById('admin-modal');
  if (modal) modal.style.display = 'flex';
  render();
}

function closeModal() { const modal = document.getElementById('admin-modal'); if (modal) modal.style.display = 'none'; }

// --- إنشاء منشور جديد ---
async function handleCreate() {
  const title = document.getElementById('post-title').value.trim();
  const img = document.getElementById('post-img').value.trim() || '';
  const desc = document.getElementById('post-desc').value.trim();
  const url = document.getElementById('post-url').value.trim();
  const cat = document.getElementById('post-cat').value;

  if (!title || !url) return alert('الرجاء إدخال الاسم والرابط');

  const newPost = { title: stripTags(title), img: img || '', desc: stripTags(desc), url: url, cat };

  // جرب الإرسال للخادم
  const created = await postToServer(newPost);
  if (created && created.id) {
    posts.unshift(created);
  } else {
    // إذا لم ينجح، أنشئ id محلي
    newPost.id = Date.now();
    posts.unshift(newPost);
    localStorage.setItem('myPosts_v5', JSON.stringify(posts));
  }

  render();
  closeModal();
  alert('تم النشر!');
}

// --- حفظ نصوص الواجهة (تبقى محلياً) ---
function handleSaveTexts() {
  const ui = {
    logo: document.getElementById('txt-logo').innerText,
    ht: document.getElementById('txt-hero-title').innerText,
    hd: document.getElementById('txt-hero-desc').innerText,
    st: document.getElementById('txt-side-title').innerText,
    sd: document.getElementById('txt-side-desc').innerText
  };
  localStorage.setItem('interface_v5', JSON.stringify(ui));
  alert('تم حفظ نصوص الواجهة!');
}

function loadInterface() {
  const saved = JSON.parse(localStorage.getItem('interface_v5'));
  if (saved) {
    document.getElementById('txt-logo').innerText = saved.logo;
    document.getElementById('txt-hero-title').innerText = saved.ht;
    document.getElementById('txt-hero-desc').innerText = saved.hd;
    document.getElementById('txt-side-title').innerText = saved.st;
    document.getElementById('txt-side-desc').innerText = saved.sd;
  }
}

// --- تهيئة عند التحميل ---
window.addEventListener('load', () => {
  // ربط زر المشرف
  const adminBtn = document.getElementById('admin-lock-btn');
  if (adminBtn) {
    adminBtn.addEventListener('click', () => {
      if (!isAdmin) {
        const p = prompt('كلمة السر:');
        if (p === '2006') {
          activateAdmin();
        } else { alert('خطأ!'); }
      } else {
        const modal = document.getElementById('admin-modal');
        if (modal) modal.style.display = 'flex';
      }
    });
  }

  // تعريض الدوال المستخدمة من HTML
  window.handleCreate = handleCreate;
  window.handleSaveTexts = handleSaveTexts;

  // جلب المنشورات من الخادم أو من المحلي
  fetchPostsFromServer();
  loadInterface();
});
