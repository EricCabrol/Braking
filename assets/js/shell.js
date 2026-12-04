// Shared page shell: language (FR/EN), header, prerequisites banner, previous/next chapter, progress.
// Every page calls initPage() once. Page text lives in text.fr.json / text.en.json next to the page
// and fills the elements marked data-i18n="key" (HTML and TeX allowed in the values).

const ROOT = new URL('../../', import.meta.url);
export const rootUrl = p => new URL(p, ROOT).href;

const UI = {
  fr: {
    brand: 'Freinage', course: 'Parcours', chapter: 'Chapitre', minutes: 'min', soon: 'Bientôt',
    prev: 'Précédent', next: 'Suivant', start: 'Commencer', seen: 'Vu', prereq: 'À voir avant',
    prereqNote: 'Ce chapitre se lit seul, mais il s’appuie sur :',
    tag_road: 'Tourisme', tag_track: 'Piste',
    footer: 'Module de formation au freinage des véhicules de tourisme et de compétition.',
  },
  en: {
    brand: 'Braking', course: 'Course', chapter: 'Chapter', minutes: 'min', soon: 'Coming soon',
    prev: 'Previous', next: 'Next', start: 'Start', seen: 'Seen', prereq: 'Read first',
    prereqNote: 'This chapter stands on its own, but it builds on:',
    tag_road: 'Road cars', tag_track: 'Track',
    footer: 'Training module on braking for passenger and performance cars.',
  },
};
const LANGS = ['fr', 'en'];
const KEY_LANG = 'braking.lang', KEY_SEEN = 'braking.visited';

const st = { lang: 'fr', page: {}, course: null, chapterId: null, listeners: [] };

function pickLang() {
  const q = new URLSearchParams(location.search).get('lang');
  if (LANGS.includes(q)) return q;
  const saved = localStorage.getItem(KEY_LANG);
  if (LANGS.includes(saved)) return saved;
  return (navigator.language || 'fr').toLowerCase().startsWith('fr') ? 'fr' : 'en';
}
async function getJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}

export const ui = k => UI[st.lang][k] ?? k;
export const t = k => st.page[k] ?? `⟦${k}⟧`;
export const lang = () => st.lang;
export const loc = obj => (obj && (obj[st.lang] ?? obj.fr)) || '';
export const fmt = (x, digits = 0) =>
  new Intl.NumberFormat(st.lang, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(x);
export const onLang = fn => st.listeners.push(fn);
export const seen = () => new Set(JSON.parse(localStorage.getItem(KEY_SEEN) || '[]'));
export const chapters = () => st.course.chapters;
export const chapterNumber = id => String(st.course.chapters.findIndex(c => c.id === id) + 1).padStart(2, '0');

function chapterHref(c) { return rootUrl(c.path); }

function renderHeader() {
  const el = document.getElementById('site-header');
  if (!el) return;
  el.className = 'site-header';
  el.innerHTML = `<div class="wrap">
    <a class="wordmark" href="${rootUrl('index.html')}">${ui('brand')}</a>
    <a class="nav-link" href="${rootUrl('index.html')}#chapters">${ui('course')}</a>
    <span class="spacer"></span>
    <div class="lang" role="group" aria-label="Language">
      ${LANGS.map(l => `<button type="button" data-lang="${l}" aria-pressed="${l === st.lang}">${l.toUpperCase()}</button>`).join('')}
    </div></div>`;
  el.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', () => setLang(b.dataset.lang)));
}

function renderFooter() {
  const el = document.getElementById('site-footer');
  if (!el) return;
  el.className = 'site-footer';
  el.innerHTML = `<div class="wrap"><p>${ui('footer')}</p>${el.dataset.extra ? `<p>${t(el.dataset.extra)}</p>` : ''}</div>`;
}

function renderChapterBits() {
  const list = st.course.chapters, i = list.findIndex(c => c.id === st.chapterId);
  if (i < 0) return;
  const c = list[i];

  const pre = document.getElementById('prereq');
  if (pre) {
    const done = seen();
    const missing = (c.prerequisites || []).map(id => list.find(x => x.id === id)).filter(x => x && !done.has(x.id));
    pre.innerHTML = missing.length
      ? `<div class="prereq"><span class="label red">${ui('prereq')}</span><span>${ui('prereqNote')} ${missing
          .map(x => x.status === 'ready' ? `<a href="${chapterHref(x)}">${loc(x.title)}</a>` : `${loc(x.title)} (${ui('soon').toLowerCase()})`)
          .join(', ')}</span></div>`
      : '';
  }

  const nav = document.getElementById('chapter-nav');
  if (nav) {
    nav.className = 'chapter-nav';
    const cell = (x, cls, word) => {
      if (!x) return `<span class="${cls}"></span>`;
      const inner = `<span class="label">${cls === 'prev' ? '← ' : ''}${word} · ${ui('chapter')} ${chapterNumber(x.id)}${cls === 'next' ? ' →' : ''}</span><div class="t">${loc(x.title)}</div>`;
      return x.status === 'ready'
        ? `<a class="${cls}" href="${chapterHref(x)}">${inner}</a>`
        : `<span class="${cls}">${inner}<span class="label">${ui('soon')}</span></span>`;
    };
    nav.innerHTML = cell(list[i - 1], 'prev', ui('prev')) + cell(list[i + 1], 'next', ui('next'));
  }

  document.querySelectorAll('[data-chapter-number]').forEach(e => (e.textContent = chapterNumber(c.id)));
}

async function typeset() {
  const MJ = window.MathJax;
  if (!MJ || !MJ.typesetPromise) return;
  await MJ.startup.promise;
  MJ.typesetClear();
  await MJ.typesetPromise();
}

function applyTexts() {
  document.querySelectorAll('[data-i18n]').forEach(e => (e.innerHTML = t(e.dataset.i18n)));
  document.querySelectorAll('[data-i18n-attr]').forEach(e =>
    e.dataset.i18nAttr.split(';').forEach(pair => {
      const [attr, key] = pair.split(':');
      e.setAttribute(attr.trim(), t(key.trim()));
    }));
  document.querySelectorAll('[data-ui]').forEach(e => (e.textContent = ui(e.dataset.ui)));
  if (st.page['meta.title']) document.title = st.page['meta.title'];
}

export async function setLang(l) {
  st.lang = l;
  localStorage.setItem(KEY_LANG, l);
  document.documentElement.lang = l;
  st.page = await getJson(new URL(`text.${l}.json`, location.href));
  renderHeader();
  applyTexts();
  renderFooter();
  if (st.chapterId) renderChapterBits();
  st.listeners.forEach(fn => fn(l));
  await typeset();
}

export async function initPage({ chapter = null } = {}) {
  st.chapterId = chapter;
  st.course = await getJson(rootUrl('course.json'));
  await setLang(pickLang());
  if (chapter) {
    const s = seen(); s.add(chapter);
    localStorage.setItem(KEY_SEEN, JSON.stringify([...s]));
  }
}
