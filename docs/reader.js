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
const icon = path => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+path+'</svg>';
const icons = {
  back:icon('<path d="m15 18-6-6 6-6"/>'), next:icon('<path d="m9 18 6-6-6-6"/>'),
  list:icon('<path d="M4 6h16M4 12h16M4 18h10"/>'), type:icon('<path d="M4 7V5h11v2M9.5 5v14M7 19h5M14 12v-1.5h6V12M17 10.5V19M15.5 19h3"/>')
};
const genreTags = book => book.genre.split(/[、，,／/]+/).map(tag=>tag.trim()).filter(Boolean);
const readMinutes = chapter => Math.max(1,Math.round(countBody(chapter)/450));
function savedProgress(book, chapter) {
  if (embeddedPreview) return 0;
  return Math.max(0,Math.min(1,Number(localStorage.getItem('willy-progress:'+book.id+':'+chapter.id)) || 0));
}
function shelfCard(book) {
  const href='#/book/'+book.id;
  const last=resumeChapter(book);
  const first=book.chapters[0];
  const newest=book.chapters.at(-1);
  const tags=genreTags(book).slice(0,4);
  const excerpt=Array.from(book.summary.trim()).slice(0,160).join('');
  return '<article class="shelf-work"><a class="work-art" href="'+href+'" aria-label="'+escape(book.title)+'">'+coverMarkup(book)+'</a>'+
    '<div class="shelf-copy"><h2><a href="'+href+'">'+escape(book.title)+'</a></h2><p class="book-meta">'+totalWords(book)+' · '+book.chapters.length+' 章</p>'+
    (tags.length?'<ul class="genre-tags" aria-label="作品類型">'+tags.map(tag=>'<li>'+escape(tag)+'</li>').join('')+'</ul>':'')+
    (excerpt?'<p class="shelf-summary">'+escape(excerpt)+'</p>':'')+'<div class="shelf-actions">'+
    (last?'<a class="button primary" href="'+href+'/'+last.id+'">繼續閱讀</a>':first?'<a class="button primary" href="'+href+'/'+first.id+'">開始閱讀</a>':'')+
    '<a class="button" href="'+href+'/contents">目錄</a>'+
    '</div>'+
    (newest?'<p class="latest-link"><span>最新一章</span><a href="'+href+'/'+newest.id+'">'+escape(newest.title)+'</a></p>':'')+
    '</div></article>';
}
function continueCard() {
  for (const book of readerBooks) {
    const chapter=resumeChapter(book);
    if (!chapter) continue;
    const href='#/book/'+book.id;
    const percent=Math.round(savedProgress(book,chapter)*100);
    return '<section class="continue" aria-label="繼續閱讀">'+coverMarkup(book)+
      '<div><p class="continue-label">繼續閱讀</p><h2>'+escape(book.title)+'</h2><p class="continue-where">上次讀到　'+escape(chapter.title)+'</p>'+
      '<div class="continue-meter"><span role="img" aria-label="本章已讀 '+percent+'%"><i style="width:'+percent+'%"></i></span><span>'+percent+'%</span></div></div>'+
      '<div class="actions"><a class="button primary" href="'+href+'/'+chapter.id+'">繼續閱讀</a><a class="button" href="'+href+'/contents">目錄</a></div></section>';
  }
  return '';
}

let reading = null;
let readingMode = localStorage.getItem('willy-reader-mode') === 'page' ? 'page' : 'scroll';

let fontSize = Math.max(16,Math.min(30,Number(localStorage.getItem('novel-font')) || 18));
document.body.dataset.mode = localStorage.getItem('novel-mode') || 'day';
document.body.dataset.readerFont = localStorage.getItem('willy-reader-font')==='sans' ? 'sans' : 'serif';
document.querySelector('#mode-toggle')?.addEventListener('click',event=>{
  const night=document.body.dataset.mode!=='night';
  document.body.dataset.mode=night?'night':'day';
  event.currentTarget.setAttribute('aria-pressed',String(night));
  try { localStorage.setItem('novel-mode',document.body.dataset.mode); } catch {}
});
document.querySelector('#mode-toggle')?.setAttribute('aria-pressed',String(document.body.dataset.mode==='night'));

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
      (chapter===last?'<small class="chapter-meta">上次閱讀</small>':'')+'</a></li>').join('');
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
    const chapterTotal=readerBooks.reduce((total,book)=>total+book.chapters.length,0);
    app.innerHTML = continueCard()+'<section aria-labelledby="shelf-title"><div class="shelf-heading"><h1 id="shelf-title">作品書架</h1>'+
      (readerBooks.length?'<p>'+readerBooks.length+' 部作品 · 共 '+chapterTotal+' 章</p>':'')+'</div>'+
      (readerBooks.length ? '<div class="shelf-list">'+readerBooks.map(book=>shelfCard(book)).join('')+'</div>' :
        '<p class="panel muted empty-shelf">作品上架後會出現在這裡。</p>')+'</section>';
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
    const tags=genreTags(book);
    app.innerHTML = '<article class="reader work-detail"><a class="context-link" href="#/">'+icons.back+'作品書架</a><div class="work-intro">'+coverMarkup(book)+'<div class="work-intro-copy"><h1>'+escape(book.title)+'</h1>'+
      (tags.length?'<ul class="genre-tags" aria-label="作品類型">'+tags.map(tag=>'<li>'+escape(tag)+'</li>').join('')+'</ul>':'')+
      '<p class="work-count">'+totalWords(book)+' · '+book.chapters.length+' 章</p><div class="shelf-actions">'+readLink+(book.chapters.length?'<a class="button" href="'+toc+'/contents">章節目錄</a>':'')+'</div></div></div>'+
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
  const previous=book.chapters[index-1], next=book.chapters[index+1];
  const barLink=(item,place,iconMarkup,label)=>item?
    '<a class="button" data-place="'+place+'" href="'+toc+'/'+item.id+'">'+iconMarkup+'<span>'+label+'</span></a>':
    '<button type="button" disabled>'+iconMarkup+'<span>'+label+'</span></button>';
  const endLink=(item,place,label)=>item?
    '<a class="button" data-place="'+place+'" href="'+toc+'/'+item.id+'"><small>'+label+'</small><b>'+escape(item.title)+'</b></a>':'';
  const fontChoice=document.body.dataset.readerFont==='sans'?'sans':'serif';
  app.innerHTML = '<header class="reader-bar"><div class="reader-bar-inner">'+
    '<a class="reader-back" href="#/" aria-label="回作品書架">'+icons.back+'<span class="label-long">書架</span></a>'+
    '<div class="reader-title"><a class="reader-work-link" href="'+toc+'" aria-label="返回《'+escape(book.title)+'》作品首頁">'+escape(book.title)+'</a>'+
    '<span class="reader-chapter-name">'+escape(chapter.title)+'</span></div>'+
    '<nav class="reader-nav" aria-label="閱讀快捷操作">'+
    barLink(previous,'previous',icons.back,'上一章')+
    '<a class="button" href="'+toc+'/contents">'+icons.list+'<span>目錄</span></a>'+
    '<button type="button" data-action="settings" aria-haspopup="dialog">'+icons.type+'<span class="label-long">閱讀設定</span><span class="label-short">設定</span></button>'+
    barLink(next,'next',icons.next,'下一章')+'</nav></div>'+
    '<progress id="chapter-meter" max="1" value="0" aria-label="本章閱讀進度"></progress></header>'+
    '<article class="reader chapter-reader">'+
    '<p class="chapter-kicker">'+(index+1)+' / '+book.chapters.length+'</p>'+
    '<h1>'+escape(chapter.title)+'</h1><p class="chapter-size"><span>'+formatCount.format(countBody(chapter))+' 字</span><span>約 '+readMinutes(chapter)+' 分鐘</span></p>'+
    '<dialog class="reader-dialog" aria-labelledby="reader-settings-title"><form method="dialog"><h2 id="reader-settings-title">閱讀設定</h2><button>關閉</button></form>'+
    '<fieldset><legend>背景主題</legend><div class="theme-choices">'+themeOptions+'</div></fieldset>'+
    '<label class="type-size" for="reader-font">字級 <output id="reader-font-value">'+fontSize+' px</output></label>'+
    '<input id="reader-font" type="range" min="16" max="30" step="1" value="'+fontSize+'">'+
    '<fieldset><legend>字體</legend><div class="font-choices">'+
    '<button type="button" data-font-choice="serif" aria-pressed="'+(fontChoice==='serif')+'">明體</button>'+
    '<button type="button" data-font-choice="sans" aria-pressed="'+(fontChoice==='sans')+'">黑體</button></div></fieldset>'+
    '<button type="button" data-action="reader-mode">閱讀方式：'+(readingMode==='page'?'左右翻頁':'連續捲動')+'</button>'+
    '<label class="jump-label">跳至章節 <select id="chapter-jump">'+jumpOptions+'</select></label></dialog>'+
    '<div class="reading-control" hidden><button data-action="page-back" hidden>上一頁</button><output id="reading-progress" aria-label="閱讀進度"></output><button data-action="page-next" hidden>下一頁</button></div>'+
    '<div class="prose" tabindex="0" aria-label="章節正文" style="--reading-size:'+fontSize+'px">'+escape(chapter.body)+'</div>'+
    '<nav class="chapter-end-nav" aria-label="章節導覽">'+endLink(previous,'previous','上一章')+
    '<a class="button" data-place="directory" href="'+toc+'/contents">目錄</a>'+endLink(next,'next','下一章')+'</nav></article>';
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
  if (button.dataset.fontChoice) {
    const progress=currentProgress();
    document.body.dataset.readerFont=button.dataset.fontChoice;
    if (!embeddedPreview) localStorage.setItem('willy-reader-font',button.dataset.fontChoice);
    app.querySelectorAll('[data-font-choice]').forEach(choice=>choice.setAttribute('aria-pressed',String(choice===button)));
    applyReadingMode(progress);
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
