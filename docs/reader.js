'use strict';
const app = document.querySelector('#app');
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
let readerBooks = [];
let reading = null;
let readingMode = localStorage.getItem('willy-reader-mode') === 'page' ? 'page' : 'scroll';

let fontSize = Math.max(16,Math.min(30,Number(localStorage.getItem('novel-font')) || 18));
document.body.dataset.mode = localStorage.getItem('novel-mode') || 'day';

function resumeChapter(book) {
  if (embeddedPreview) return null;
  const last=localStorage.getItem('willy-last-chapter:'+book.id);
  return book.chapters.find(chapter=>chapter.id===last) || null;
}
function drawReader(view,id,key) {
  document.body.classList.toggle('chapter-view',Boolean(key));
  if (!view) {
    app.innerHTML = '<section class="hero"><h1>小說書房</h1><p>Willy 的原創小說與連載。</p></section><section><div class="section-title"><h2>作品書架</h2></div>'+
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
    const last=resumeChapter(book);
    const entry=last||book.chapters[0];
    const readLink=entry?'<a class="button primary" href="'+toc+'/'+entry.id+'">'+(last?'繼續閱讀':'開始閱讀')+'</a>':'';
    app.innerHTML = '<article class="reader work-detail"><a class="context-link" href="#/">作品書架</a><div class="work-intro"><h1>'+escape(book.title)+'</h1><p class="muted">'+escape(book.genre)+' · '+book.chapters.length+' 章</p><p class="work-summary">'+escape(book.summary)+'</p>'+readLink+'</div><h2>章節目錄</h2>'+
      (book.chapters.length ? '<ol class="list">'+book.chapters.map(item=>'<li><a href="'+toc+'/'+item.id+'">'+escape(item.title)+'</a></li>').join('')+'</ol>' : '<p class="muted">目前尚無公開章節。</p>')+'</article>'; return;
  }
  const chapter = book.chapters[index];
  if (!embeddedPreview) localStorage.setItem('willy-last-chapter:'+book.id,chapter.id);
  app.innerHTML = '<article class="reader chapter-reader"><div class="row space reader-tools"><a class="context-link" href="'+toc+'">'+escape(book.title)+' · 目錄</a><details class="reader-settings"><summary class="button">閱讀設定</summary><div class="row panel"><button data-action="smaller" aria-label="縮小字級">小字</button><button data-action="larger" aria-label="放大字級">大字</button><button data-action="reader-mode">'+(readingMode==='page'?'連續捲動':'左右翻頁')+'</button><button data-action="theme">切換日夜模式</button></div></details></div><h1>'+
    escape(chapter.title)+'</h1><div class="row space reading-control"><button data-action="page-back" hidden>上一頁</button><output id="reading-progress" aria-label="閱讀進度"></output><button data-action="page-next" hidden>下一頁</button></div><div class="prose" tabindex="0" aria-label="章節正文" style="--reading-size:'+fontSize+'px">'+escape(chapter.body)+'</div><nav class="row space" aria-label="章節導覽">'+
    (index>0 ? chapterLink(book.chapters[index-1],'上一章') : '')+'<a class="button" href="'+toc+'">目錄</a>'+
    (index+1<book.chapters.length ? chapterLink(book.chapters[index+1],'下一章'):'')+'</nav></article>';
  const prose = app.querySelector('.prose');
  reading = {prose, key:'willy-progress:'+id+':'+key};
  prose.addEventListener('scroll',updateProgress,{passive:true});
  applyReadingMode(embeddedPreview ? 0 : Number(localStorage.getItem(reading.key)) || 0);
}

function render() {
  reading = null;
  const [view,id,key] = location.hash.slice(1).split('/').filter(Boolean);
  drawReader(view,id,key);
}
function metrics() {
  const {prose} = reading;
  if (readingMode==='page') return {offset:prose.scrollLeft,limit:Math.max(0,prose.scrollWidth-prose.clientWidth)};
  const top = prose.getBoundingClientRect().top+scrollY;
  return {offset:scrollY-top,limit:Math.max(0,prose.offsetHeight-innerHeight+80),top};
}
function currentProgress() {
  const {offset,limit}=metrics();
  return limit ? Math.max(0,Math.min(1,offset/limit)) : 0;
}
function updateProgress() {
  if (!reading) return;
  const value=currentProgress();
  const {prose}=reading;
  const output=app.querySelector('#reading-progress');
  if (readingMode==='page') {
    const step=prose.clientWidth;
    const total=Math.max(1,Math.ceil((prose.scrollWidth-2)/step));
    const page=Math.min(total,Math.round(prose.scrollLeft/step)+1);
    output.textContent=page+' / '+total+' 頁';
    app.querySelector('[data-action="page-back"]').disabled=page===1;
    app.querySelector('[data-action="page-next"]').disabled=page===total;
  } else output.textContent=Math.round(value*100)+'%';
  if (!embeddedPreview) localStorage.setItem(reading.key,String(value));
}
function applyReadingMode(progress) {
  const {prose}=reading;
  const paged=readingMode==='page';
  prose.classList.toggle('reading-pages',paged);
  app.querySelectorAll('[data-action^="page-"]').forEach(button=>{button.hidden=!paged;});
  const {limit,top}=metrics();
  if (paged) {
    prose.scrollLeft=Math.round(progress*limit/prose.clientWidth)*prose.clientWidth;
    window.scrollTo(0,0);
  } else {
    prose.scrollLeft=0;
    window.scrollTo(0,progress ? top+progress*limit : 0);
  }
  updateProgress();
}
function turnPage(direction) {
  if (!reading || readingMode!=='page') return;
  const {prose}=reading;
  prose.scrollLeft=(Math.round(prose.scrollLeft/prose.clientWidth)+direction)*prose.clientWidth;
  updateProgress();
}
window.addEventListener('scroll',()=>{
  if (readingMode==='scroll') updateProgress();
},{passive:true});
window.addEventListener('resize',updateProgress);
window.addEventListener('keydown',event=>{
  if (!reading || readingMode!=='page' || !['ArrowLeft','ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  turnPage(event.key==='ArrowLeft'?-1:1);
});
app.addEventListener('click',event=>{
  const action = event.target.closest('button')?.dataset.action;
  if (action === 'reader-mode' && reading) {
    const progress=currentProgress();
    readingMode=readingMode==='page'?'scroll':'page';
    if (!embeddedPreview) localStorage.setItem('willy-reader-mode',readingMode);
    event.target.closest('button').textContent=readingMode==='page'?'連續捲動':'左右翻頁';
    applyReadingMode(progress);
    return;
  }
  if (action==='page-back' || action==='page-next') turnPage(action==='page-back'?-1:1);
  if (action === 'theme') {
    document.body.dataset.mode = document.body.dataset.mode === 'night' ? 'day' : 'night';
    localStorage.setItem('novel-mode',document.body.dataset.mode); return;
  }
  if (action === 'smaller' || action === 'larger') {
    const progress=reading ? currentProgress() : 0;
    fontSize = Math.max(16,Math.min(30,fontSize+(action==='larger'?2:-2)));
    localStorage.setItem('novel-font',fontSize);
    document.querySelector('.prose').style.setProperty('--reading-size',fontSize+'px');
    if (reading) applyReadingMode(progress);
    return;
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
