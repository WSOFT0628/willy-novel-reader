'use strict';
const app = document.querySelector('#app');
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const validCoverImage = value => typeof value==='string' && value.length<=180000 &&
  /^data:image\/(?:webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
let readerBooks = [];
function coverMarkup(book) {
  const artwork=validCoverImage(book.coverImage)?'<img src="'+book.coverImage+'" alt="">':'<span>'+escape(book.title)+'</span>';
  return '<div class="portrait-cover" data-cover="'+book.cover+'">'+artwork+'</div>';
}
const formatCount = new Intl.NumberFormat('zh-TW');
const countBody = chapter => Array.from((chapter.body || '').replace(/\s/g,'')).length;
const totalWords = book => formatCount.format(book.chapters.reduce((total,chapter)=>total+countBody(chapter),0))+' 字';
function shelfCard(book, featured) {
  const href='#/book/'+book.id;
  const last=resumeChapter(book);
  const first=book.chapters[0];
  const newest=book.chapters.at(-1);
  const tags=book.genre.split(/[、，,／/]+/).filter(Boolean).slice(0,4);
  const excerpt=Array.from(book.summary.trim()).slice(0,160).join('');
  return '<article class="shelf-work'+(featured?' shelf-feature':'')+'"><a class="work-art" href="'+href+'" aria-label="'+escape(book.title)+'">'+coverMarkup(book)+'</a>'+
    '<div class="shelf-copy"><h2><a href="'+href+'">'+escape(book.title)+'</a></h2><p class="book-meta">正文 '+totalWords(book)+'</p>'+
    (tags.length?'<ul class="genre-tags" aria-label="作品類型">'+tags.map(tag=>'<li>'+escape(tag.trim())+'</li>').join('')+'</ul>':'')+
    (excerpt?'<p class="shelf-summary">'+escape(excerpt)+'</p>':'')+'<div class="row shelf-actions">'+
    '<a class="button primary" href="'+href+'/contents">完整目錄（'+book.chapters.length+' 章）</a>'+
    (first?'<a class="button" href="'+href+'/'+first.id+'">從第一章開始</a>':'')+
    (last && last!==first?'<a class="button" href="'+href+'/'+last.id+'">繼續閱讀</a>':'')+
    '</div>'+
    (newest?'<p class="latest-link"><span>最新一章</span> <a href="'+href+'/'+newest.id+'">'+escape(newest.title)+'</a></p>':'')+
    '</div></article>';
}

let reading = null;
let readingMode = localStorage.getItem('willy-reader-mode') === 'page' ? 'page' : 'scroll';

let fontSize = Math.max(16,Math.min(30,Number(localStorage.getItem('novel-font')) || 18));
document.body.dataset.mode = localStorage.getItem('novel-mode') || 'day';

function resumeChapter(book) {
  if (embeddedPreview) return null;
  const last=localStorage.getItem('willy-last-chapter:'+book.id);
  return book.chapters.find(chapter=>chapter.id===last) || null;
}
function setupDirectory(book,toc) {
  const search=app.querySelector('#chapter-search');
  const order=app.querySelector('#chapter-order');
  const list=app.querySelector('#chapter-list');
  let reverse=false;
  const paint=()=>{
    const query=search.value.trim().toLocaleLowerCase();
    const chapters=book.chapters.filter(chapter=>chapter.title.toLocaleLowerCase().includes(query));
    if (reverse) chapters.reverse();
    const last=resumeChapter(book);
    list.innerHTML=chapters.map(chapter=>'<li><a href="'+toc+'/'+chapter.id+'"><span>'+escape(chapter.title)+'</span>'+
      '<small class="chapter-meta">'+(chapter===last?'上次閱讀 · ':'')+formatCount.format(countBody(chapter))+' 字</small></a></li>').join('');
    app.querySelector('#chapter-empty').hidden=Boolean(chapters.length);
  };
  search.addEventListener('input',paint);
  order.addEventListener('click',()=>{
    reverse=!reverse;
    order.textContent=reverse?'由新到舊':'由舊到新';
    paint();
  });
  paint();
}
const themes={day:'淡雅白',parchment:'羊皮卷',green:'護眼綠',blue:'煙雨青',pink:'櫻花粉',night:'夜間'};
function drawReader(view,id,key) {
  document.body.classList.toggle('chapter-view',Boolean(key));
  if (!view) {
    app.innerHTML = '<section class="shelf-heading"><h1>作品書架</h1></section>'+
      (readerBooks.length ? '<section class="shelf-list">'+readerBooks.map((book,index)=>shelfCard(book,index===0)).join('')+'</section>' :
        '<p class="panel muted">作品上架後會出現在這裡。</p>');
    return;
  }
  const book = readerBooks.find(item => item.id === id);
  const index = book?.chapters.findIndex(item => item.id === key);
  if (view !== 'book' || !book || (key && index < 0)) {
    app.innerHTML = '<p class="panel">找不到這部作品或章節。 <a href="#/">回作品書架</a></p>'; return;
  }
  const toc = '#/book/'+book.id;
  const chapterLink = (item,label,place) => '<a class="button" data-place="'+place+'" href="'+toc+'/'+item.id+'">'+label+'</a>';
  if (!key) {
    const last=resumeChapter(book);
    const entry=last||book.chapters[0];
    const readLink=entry?'<a class="button primary" href="'+toc+'/'+entry.id+'">'+(last?'繼續閱讀':'開始閱讀')+'</a>':'';
    app.innerHTML = '<article class="reader work-detail"><a class="context-link" href="#/">作品書架</a><div class="work-intro">'+coverMarkup(book)+'<div class="work-intro-copy"><h1>'+escape(book.title)+'</h1><p class="muted">'+escape(book.genre)+'</p><p class="work-count">正文 '+totalWords(book)+'</p>'+readLink+'</div></div>'+
      '<section class="synopsis"><h2>作品簡介</h2><p class="work-summary">'+escape(book.summary)+'</p></section>'+
      '<section class="directory" id="chapter-directory"><h2>完整章節目錄（'+book.chapters.length+' 章）</h2>'+
      (book.chapters.length ? '<div class="directory-tools"><input type="search" id="chapter-search" placeholder="搜尋章名" aria-label="搜尋章名"><button id="chapter-order" type="button">由舊到新</button></div><ol id="chapter-list" class="list"></ol><p id="chapter-empty" class="muted" hidden>找不到相符章節。</p>' : '<p class="muted">目前尚無公開章節。</p>')+'</section></article>';
    if (book.chapters.length) setupDirectory(book,toc);
    return;
  }
  const chapter = book.chapters[index];
  const jumpOptions=book.chapters.map(item=>'<option value="'+item.id+'"'+(item===chapter?' selected':'')+'>'+escape(item.title)+'</option>').join('');
  if (!embeddedPreview) localStorage.setItem('willy-last-chapter:'+book.id,chapter.id);
  document.body.dataset.readerTheme=Object.hasOwn(themes,localStorage.getItem('willy-reader-theme')) ?
    localStorage.getItem('willy-reader-theme') : (document.body.dataset.mode==='night'?'night':'day');
  const themeOptions=Object.entries(themes).map(([id,label])=>'<button type="button" data-theme-choice="'+id+'" aria-pressed="'+(document.body.dataset.readerTheme===id)+'">'+label+'</button>').join('');
  app.innerHTML = '<article class="reader chapter-reader"><div class="reader-tools">'+
    '<div class="reader-toolbar-row"><a class="reader-work-link" href="'+toc+'" aria-label="返回《'+escape(book.title)+'》作品首頁">'+escape(book.title)+'</a>'+
    '<nav aria-label="閱讀快捷操作">'+
    (index>0 ? chapterLink(book.chapters[index-1],'上一章','previous') : '<button disabled>上一章</button>')+
    '<a class="button" href="'+toc+'/contents">目錄</a>'+
    (index+1<book.chapters.length ? chapterLink(book.chapters[index+1],'下一章','next') : '<button disabled>下一章</button>')+
    '<button data-action="settings" aria-haspopup="dialog">閱讀設定</button></nav></div>'+
    '<label class="jump-label">跳至章節 <select id="chapter-jump">'+jumpOptions+'</select></label>'+
    '<progress id="chapter-meter" max="1" value="0" aria-label="本章閱讀進度"></progress></div>'+
    '<h1>'+escape(chapter.title)+'</h1><p class="chapter-size">'+formatCount.format(countBody(chapter))+' 字</p>'+
    '<dialog class="reader-dialog" aria-labelledby="reader-settings-title"><form method="dialog"><h2 id="reader-settings-title">閱讀設定</h2><button>關閉</button></form>'+
    '<fieldset><legend>主題</legend><div class="theme-choices">'+themeOptions+'</div></fieldset>'+
    '<label class="type-size" for="reader-font">字級 <output id="reader-font-value">'+fontSize+' px</output></label>'+
    '<input id="reader-font" type="range" min="16" max="30" step="1" value="'+fontSize+'">'+
    '<button data-action="reader-mode">閱讀方式：'+(readingMode==='page'?'左右翻頁':'連續捲動')+'</button></dialog>'+
    '<div class="row space reading-control" hidden><button data-action="page-back" hidden>上一頁</button><output id="reading-progress" aria-label="閱讀進度"></output><button data-action="page-next" hidden>下一頁</button></div><div class="prose" tabindex="0" aria-label="章節正文" style="--reading-size:'+fontSize+'px">'+escape(chapter.body)+'</div><nav class="row space" aria-label="章節導覽">'+
    (index>0 ? chapterLink(book.chapters[index-1],'上一章','previous') : '')+'<a class="button" data-place="directory" href="'+toc+'">目錄</a>'+
    (index+1<book.chapters.length ? chapterLink(book.chapters[index+1],'下一章','next'):'')+'</nav></article>';
  app.querySelector('#chapter-jump').addEventListener('change',event=>{location.hash=toc+'/'+event.target.value;});
  const prose = app.querySelector('.prose');
  reading = {prose, key:'willy-progress:'+id+':'+key};
  prose.addEventListener('scroll',updateProgress,{passive:true});
  applyReadingMode(embeddedPreview ? 0 : Number(localStorage.getItem(reading.key)) || 0);
}

function render() {
  reading = null;
  const [view,id,key] = location.hash.slice(1).split('/').filter(Boolean);
  const directory = view === 'book' && key === 'contents' && !readerBooks.find(book=>book.id===id)?.chapters.some(chapter=>chapter.id===key);
  drawReader(view,id,directory ? undefined : key);
  if (directory) app.querySelector('#chapter-directory')?.scrollIntoView();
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
  app.querySelector('#chapter-meter').value=value;
  if (readingMode==='page') {
    const step=prose.clientWidth;
    const total=Math.max(1,Math.ceil((prose.scrollWidth-2)/step));
    const page=Math.min(total,Math.round(prose.scrollLeft/step)+1);
    output.textContent=page+' / '+total+' 頁';
    app.querySelector('[data-action="page-back"]').disabled=page===1;
    app.querySelector('[data-action="page-next"]').disabled=page===total;
  } else output.textContent='';
  if (!embeddedPreview) localStorage.setItem(reading.key,String(value));
}
function applyReadingMode(progress) {
  const {prose}=reading;
  const paged=readingMode==='page';
  prose.classList.toggle('reading-pages',paged);
  app.querySelector('.reading-control').hidden=!paged;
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
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.target.closest?.('input,select,textarea,button,summary,[contenteditable]')) return;
  event.preventDefault();
  turnPage(event.key==='ArrowLeft'?-1:1);
});
app.addEventListener('input',event=>{
  if (!reading || event.target.id!=='reader-font') return;
  const progress=currentProgress();
  fontSize=Number(event.target.value);
  if (!embeddedPreview) localStorage.setItem('novel-font',fontSize);
  app.querySelector('#reader-font-value').textContent=fontSize+' px';
  reading.prose.style.setProperty('--reading-size',fontSize+'px');
  applyReadingMode(progress);
});
app.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if (!reading || !button) return;
  const {action,themeChoice}=button.dataset;
  if (action==='settings') app.querySelector('.reader-dialog').showModal();
  if (Object.hasOwn(themes,themeChoice)) {
    document.body.dataset.readerTheme=themeChoice;
    if (!embeddedPreview) localStorage.setItem('willy-reader-theme',themeChoice);
    app.querySelectorAll('[data-theme-choice]').forEach(choice=>{
      choice.setAttribute('aria-pressed',String(choice===button));
    });
  }
  if (action==='reader-mode') {
    const progress=currentProgress();
    readingMode=readingMode==='page'?'scroll':'page';
    if (!embeddedPreview) localStorage.setItem('willy-reader-mode',readingMode);
    button.textContent='閱讀方式：'+(readingMode==='page'?'左右翻頁':'連續捲動');
    applyReadingMode(progress);
  }
  if (action==='page-back' || action==='page-next') turnPage(action==='page-back'?-1:1);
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
}
window.addEventListener('hashchange',()=>{window.scrollTo(0,0);render();});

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
