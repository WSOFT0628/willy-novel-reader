'use strict';
const app = document.querySelector('#app');
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
let readerBooks = [];

let fontSize = Math.max(16,Math.min(30,Number(localStorage.getItem('novel-font')) || 18));
document.body.dataset.mode = localStorage.getItem('novel-mode') || 'day';

function drawReader(view,id,key) {
  if (!view) {
    app.innerHTML = '<section class="hero"><h1>小說書房</h1><p>都市奇幻、職場故事與原創連載。</p></section><section><div class="section-title"><h2>作品書架</h2></div>'+
    (readerBooks.length ? '<div class="grid">'+readerBooks.map(book => '<article class="card"><a href="#/book/'+book.id+'"><div class="cover" data-cover="'+book.cover+'">'+escape(book.title)+'</div><div class="cardtext"><p class="muted">'+escape(book.genre || '小說')+' · '+book.chapters.length+' 章</p><p>'+escape(book.summary)+'</p></div></a></article>').join('')+'</div>' : '<p class="panel muted">作品上架後會出現在這裡。</p>')+'</section>';
    return;
  }
  const book = readerBooks.find(item => item.id === id);
  const index = book?.chapters.findIndex(item => item.id === key);
  if (view !== 'book' || !book || (key && index < 0)) {
    app.innerHTML = '<p class="panel">找不到這部作品或章節。 <a href="#/">回作品書架</a></p>'; return;
  }
  const toc = '#/book/'+book.id;
  const chapterLink = (item,label) => '<a class="button" href="'+toc+'/'+item.id+'">'+label+'</a>';
  if (!key) {
    app.innerHTML = '<article class="reader"><a href="#/">作品書架</a><h1>'+escape(book.title)+'</h1><p class="muted">'+escape(book.genre)+'</p><p style="white-space:pre-wrap">'+escape(book.summary)+'</p><h2>章節目錄</h2>'+
      (book.chapters.length ? '<ol class="list">'+book.chapters.map(item=>'<li><a href="'+toc+'/'+item.id+'">'+escape(item.title)+'</a></li>').join('')+'</ol>' : '<p class="muted">目前尚無公開章節。</p>')+'</article>'; return;
  }
  const chapter = book.chapters[index];
  app.innerHTML = '<article class="reader"><div class="row space"><a href="'+toc+'">'+escape(book.title)+' · 目錄</a><div class="row"><button data-action="smaller" aria-label="縮小字級">小字</button><button data-action="larger" aria-label="放大字級">大字</button><button data-action="theme">切換日夜模式</button></div></div><h1>'+
    escape(chapter.title)+'</h1><div class="prose" style="--reading-size:'+fontSize+'px">'+escape(chapter.body)+'</div><nav class="row space" aria-label="章節導覽">'+
    (index>0 ? chapterLink(book.chapters[index-1],'上一章') : '')+'<a class="button" href="'+toc+'">目錄</a>'+
    (index+1<book.chapters.length ? chapterLink(book.chapters[index+1],'下一章'):'')+'</nav></article>';
}

function render() {
  const [view,id,key] = location.hash.slice(1).split('/').filter(Boolean);
  drawReader(view,id,key);
}
app.addEventListener('click',event=>{
  const action = event.target.closest('button')?.dataset.action;
  if (action === 'theme') {
    document.body.dataset.mode = document.body.dataset.mode === 'night' ? 'day' : 'night';
    localStorage.setItem('novel-mode',document.body.dataset.mode); return;
  }
  if (action === 'smaller' || action === 'larger') {
    fontSize = Math.max(16,Math.min(30,fontSize+(action==='larger'?2:-2)));
    localStorage.setItem('novel-font',fontSize);
    document.querySelector('.prose').style.setProperty('--reading-size',fontSize+'px'); return;
  }

});
async function start() {
  try {
    const response = await fetch('./catalog.json',{cache:'no-cache'});
    if (!response.ok) throw new Error('無法讀取作品書架。');
    readerBooks = await response.json();
    showBooks(readerBooks);
  } catch (error) {
    const notice = document.createElement('p');
    notice.className = 'panel';
    notice.textContent = error.message + ' 請稍後重新整理。';
    app.replaceChildren(notice);
  } finally {
    app.removeAttribute('aria-busy');
  }
}
function showBooks(books) {
  readerBooks = books;
    const validId = id => typeof id === 'string' && /^[a-z0-9-]{1,80}$/.test(id);
    if (!Array.isArray(readerBooks) || !readerBooks.every(book => book && validId(book.id) &&
      [0,1,2].includes(book.cover) && Array.isArray(book.chapters) &&
      book.chapters.every(chapter => chapter && validId(chapter.id)))) {
      throw new Error('暫時無法顯示作品書架。');
    }
  render();
  app.removeAttribute('aria-busy');
  window.addEventListener('hashchange',()=>{window.scrollTo(0,0);render();});
}

const embeddedPreview = window.parent !== window && new URLSearchParams(location.search).get('preview') === 'studio';
if (embeddedPreview) {
  document.querySelector('a[href="./studio.html"]')?.remove();
  window.addEventListener('message',event=>{
    if (event.origin !== location.origin || event.source !== window.parent || event.data?.type !== 'willy-studio-preview') return;
    try { showBooks(event.data.books); }
    catch (error) { app.textContent = error.message; app.removeAttribute('aria-busy'); }
  },{once:false});
} else {
  start();
}
