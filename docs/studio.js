
'use strict';
const validCoverImage = value => typeof value==='string' && value.length<=180000 &&
  /^data:image\/(?:webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
const validText = (value, max) => typeof value === 'string' && value.length <= max;
const validId = value => typeof value === 'string' && /^[a-z0-9-]{1,80}$/.test(value);
function isValidLibrary(books) {
  return Array.isArray(books) && books.length <= 100 && new Set(books.map(book => book?.id)).size === books.length &&
    books.every(book => book && validId(book.id) && validText(book.title, 100) && book.title.trim() &&
      validText(book.genre, 40) && validText(book.summary, 2000) && [0,1,2].includes(book.cover) && (book.coverImage===undefined || validCoverImage(book.coverImage)) &&
      typeof book.live === 'boolean' && Array.isArray(book.chapters) && book.chapters.length <= 500 &&
      new Set(book.chapters.map(chapter => chapter?.id)).size === book.chapters.length &&
      book.chapters.every(chapter => chapter && validId(chapter.id) && validText(chapter.title, 100) &&
        chapter.title.trim() && typeof chapter.body === 'string' && typeof chapter.live === 'boolean' &&
        (!chapter.live || chapter.body.trim())));
}
const app = document.querySelector('#app');
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
let studioBooks = null;
let revision = null;
let bookId = '';
let chapterId = '';
let dirty = false;
let saving = false;
let message = '';
document.body.dataset.mode = localStorage.getItem('novel-mode') || 'day';
const uid = () => crypto.randomUUID();
const currentBook = () => studioBooks?.find(book => book.id === bookId);
const currentChapter = () => currentBook()?.chapters.find(chapter => chapter.id === chapterId);
function status(text) {
  message = text;
  const node = document.querySelector('.notice');
  if (node) node.textContent = text;
}
function changed() { dirty = true; status('有尚未儲存的修改。'); queueCloudSave(); }
window.addEventListener('beforeunload',event => {if (dirty) event.preventDefault();});
let mobileChaptersOpen = false;
const chineseDigits={零:0,〇:0,一:1,二:2,兩:2,两:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9};
const chineseUnits={十:10,百:100,千:1000};
function chineseNumber(text) {
  if (![...text].some(char=>char in chineseUnits)) return Number([...text].map(char=>chineseDigits[char]).join(''));
  let total=0, current=0;
  for (const char of text) {
    if (char in chineseDigits) current=chineseDigits[char];
    else { total+=(current||1)*chineseUnits[char]; current=0; }
  }
  return total+current;
}
// 「第 12 章」「第十二章」都回傳 12；沒有章號回傳 null
function chapterNumber(title) {
  const match=String(title).normalize('NFKC').match(/^\s*第\s*(\d+|[零〇一二兩两三四五六七八九十百千]+)\s*章/);
  if (!match) return null;
  return /^\d+$/.test(match[1]) ? Number(match[1]) : chineseNumber(match[1]);
}
function sortChaptersByNumber(chapters) {
  const numbered = chapters.flatMap((chapter,index)=>{
    const number = chapterNumber(chapter.title);
    return number===null ? [] : [{chapter,index,number}];
  });
  const ordered = [...numbered].sort((a,b)=>a.number-b.number || a.index-b.index);
  const result = [...chapters];
  numbered.forEach(({index},position)=>{result[index]=ordered[position].chapter;});
  return result;
}

// 從 .docx / .txt / .md 匯入章節（全部在瀏覽器內處理，不上傳到任何地方）
const wordNamespace='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
async function readZipEntry(file, wanted) {
  const bytes=new Uint8Array(await file.arrayBuffer());
  const view=new DataView(bytes.buffer);
  let end=-1;
  for (let i=bytes.length-22; i>=Math.max(0,bytes.length-65557); i--) {
    if (view.getUint32(i,true)===0x06054b50) { end=i; break; }
  }
  if (end<0) throw new Error('不是有效的 Word 檔');
  let pointer=view.getUint32(end+16,true);
  const total=view.getUint16(end+10,true);
  for (let n=0; n<total; n++) {
    if (view.getUint32(pointer,true)!==0x02014b50) break;
    const method=view.getUint16(pointer+10,true), size=view.getUint32(pointer+20,true);
    const nameLength=view.getUint16(pointer+28,true), extraLength=view.getUint16(pointer+30,true), commentLength=view.getUint16(pointer+32,true);
    const local=view.getUint32(pointer+42,true);
    const name=new TextDecoder().decode(bytes.subarray(pointer+46,pointer+46+nameLength));
    if (name===wanted) {
      const start=local+30+view.getUint16(local+26,true)+view.getUint16(local+28,true);
      const data=bytes.subarray(start,start+size);
      if (method===0) return new TextDecoder().decode(data);
      if (method===8 && 'DecompressionStream' in window) {
        const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        return new TextDecoder().decode(await new Response(stream).arrayBuffer());
      }
      throw new Error('這個瀏覽器無法解壓 Word 檔，請改用 .txt');
    }
    pointer+=46+nameLength+extraLength+commentLength;
  }
  throw new Error('Word 檔裡找不到正文');
}
function wordParagraphText(paragraph) {
  let text='';
  const walk=node=>{
    for (const child of node.childNodes) {
      if (child.nodeType!==1) continue;
      if (child.localName==='Fallback') continue;
      if (child.namespaceURI===wordNamespace) {
        const name=child.localName;
        if (name==='t') text+=child.textContent;
        else if (name==='tab') text+='\t';
        else if (name==='br' || name==='cr') text+='\n';
        else if (name==='noBreakHyphen') text+='-';
        else if (!['p','del','instrText','rPr','pPr'].includes(name)) walk(child);
      } else walk(child);
    }
  };
  walk(paragraph);
  return text;
}
async function readDocxText(file) {
  const xml=await readZipEntry(file,'word/document.xml');
  const doc=new DOMParser().parseFromString(xml,'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('Word 檔內容無法讀取');
  const body=doc.getElementsByTagNameNS(wordNamespace,'body')[0];
  if (!body) throw new Error('Word 檔裡找不到正文');
  const insideFallback=node=>{for (let up=node.parentNode; up; up=up.parentNode) if (up.localName==='Fallback') return true; return false;};
  return [...body.getElementsByTagNameNS(wordNamespace,'p')].filter(p=>!insideFallback(p))
    .map(wordParagraphText).map(line=>line.replace(/\s+$/,'')).filter(line=>line.trim()).join('\n\n');
}
async function readPlainText(file) {
  const bytes=await file.arrayBuffer();
  try { return new TextDecoder('utf-8',{fatal:true}).decode(bytes); }
  catch { return new TextDecoder('big5').decode(bytes); }
}
function tidyChapterBody(text) {
  let body=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/[ \t\u3000]+$/gm,'');
  if (!body.includes('\n\n')) body=body.replace(/\n/g,'\n\n');
  return body.replace(/\n{3,}/g,'\n\n').replace(/^\n+|\s+$/g,'');
}
async function readChapterFile(file) {
  if (file.size>20000000) throw new Error('檔案太大');
  const lower=file.name.toLowerCase();
  let text;
  if (lower.endsWith('.docx')) text=await readDocxText(file);
  else if (lower.endsWith('.txt') || lower.endsWith('.md') || file.type.startsWith('text/')) text=await readPlainText(file);
  else if (lower.endsWith('.doc')) throw new Error('舊版 .doc 不支援，請另存成 .docx');
  else throw new Error('只支援 .docx、.txt');
  const fileTitle=file.name.replace(/\.[^.]+$/,'').replace(/\s*\(\d+\)$/,'').trim();
  let body=tidyChapterBody(text);
  let title=fileTitle;
  const firstLine=body.split('\n',1)[0].trim();
  if (firstLine && firstLine.length<=100 && (chapterNumber(firstLine)!==null || firstLine===fileTitle)) {
    title=firstLine;
    body=body.slice(body.indexOf('\n')===-1?body.length:body.indexOf('\n')).replace(/^\n+/,'');
  }
  title=Array.from(title.trim() || '未命名章節').slice(0,100).join('');
  if (!body.trim()) throw new Error('沒有正文');
  return {title,body};
}
const titleKey = title => String(title).normalize('NFKC').replace(/\s+/g,'');
async function importChapterFiles(book, files) {
  const results=await Promise.all(files.map(file=>readChapterFile(file).then(chapter=>({file,chapter}),error=>({file,error}))));
  const skipped=results.filter(item=>item.error).map(item=>item.file.name+'（'+(item.error.message||'無法讀取')+'）');
  const read=results.filter(item=>item.chapter).map(item=>item.chapter)
    .sort((a,b)=>(chapterNumber(a.title)??Infinity)-(chapterNumber(b.title)??Infinity) || a.title.localeCompare(b.title,'zh-Hant',{numeric:true}));
  if (!read.length) { status('沒有匯入任何章節：'+skipped.join('、')); return; }
  const sameTitle=read.filter(item=>book.chapters.some(chapter=>titleKey(chapter.title)===titleKey(item.title)));
  let replace=false;
  if (sameTitle.length) {
    replace=confirm('有 '+sameTitle.length+' 章和現有章節同名：\n'+sameTitle.slice(0,8).map(item=>'・'+item.title).join('\n')+(sameTitle.length>8?'\n…':'')+
      '\n\n按「確定」用檔案內容取代這些章節，按「取消」略過它們，其餘章節照常匯入。');
  }
  const added=[], replaced=[];
  for (const item of read) {
    const existing=book.chapters.find(chapter=>titleKey(chapter.title)===titleKey(item.title));
    if (existing) {
      if (replace) { existing.body=item.body; replaced.push(existing); }
      else skipped.push(item.title+'（同名，已略過）');
      continue;
    }
    const number=chapterNumber(item.title);
    const blank=number===null ? null : book.chapters.find(chapter=>!chapter.body.trim() && chapterNumber(chapter.title)===number);
    if (blank) { blank.title=item.title; blank.body=item.body; replaced.push(blank); continue; }
    if (book.chapters.length>=500) { skipped.push(item.title+'（已達 500 章上限）'); continue; }
    const chapter={id:uid(),title:item.title,body:item.body,live:false};
    let at=book.chapters.length;
    if (number!==null) {
      let last=-1;
      book.chapters.forEach((other,index)=>{const n=chapterNumber(other.title); if (n!==null && n<=number) last=index;});
      const firstNumbered=book.chapters.findIndex(other=>chapterNumber(other.title)!==null);
      at=last>=0 ? last+1 : firstNumbered>=0 ? firstNumbered : at;
    }
    book.chapters.splice(at,0,chapter);
    added.push(chapter);
  }
  const touched=[...added,...replaced];
  if (!touched.length) { status('沒有匯入任何章節：'+skipped.join('、')); return; }
  chapterId=touched[0].id;
  mobileChaptersOpen=false;
  changed();
  drawStudio({resetChapterFilter:true});
  status('已匯入 '+added.length+' 章'+(replaced.length?'、更新 '+replaced.length+' 章':'')+'，新章節都是草稿。請按「儲存」，確認內容後再到「發布」勾選上架。'+
    (skipped.length?' 未匯入：'+skipped.join('、'):''));
}

function drawStudio({resetChapterFilter=false,focusChapterTitle=false} = {}) {
  const pageTop = window.scrollY;
  const previousList = app.querySelector('.side-list');
  const sideTop = previousList?.scrollTop || 0;
  const filter = resetChapterFilter ? '' : app.querySelector('#chapter-filter')?.value || '';
  const active = document.activeElement;
  const focusKey = previousList?.contains(active) && active?.dataset.chapter;
  const focusAdd = active?.dataset.action === 'add-chapter';
  const metaOpen = app.querySelector('.meta')?.open;
  const book = currentBook();
  const chapter = currentChapter();
  const focused = app.classList.contains('focused-writing');
  const chapterIndex = book && chapter ? book.chapters.indexOf(chapter) : -1;
  app.innerHTML = `<header class="studio-head">
    <div class="studio-heading">
      <p class="studio-brand"><a class="brand" href="./index.html" target="_blank" rel="noopener">Willy 小說書房</a><span>作者工作台</span></p>
      <p id="active-draft">${escape(book?.title || '作品管理')}${chapter?' ／ '+escape(chapter.title):''}</p>
    </div>
    <p class="notice" role="status">${escape(message || '草稿儲存在目前的瀏覽器。')}</p>
    <div class="studio-actions">
      <button class="mobile-chapters" data-action="mobile-chapters" aria-controls="studio-sidebar" aria-expanded="${mobileChaptersOpen}">章節</button>
      ${chapter?'<button data-action="preview-chapter">預覽本章</button>':''}
      ${chapter?`<button data-action="focus" aria-pressed="${focused}">${focused?'結束專注':'專注寫作'}</button>`:''}
      <button class="primary" data-action="save" ${saving?'disabled':''}>儲存</button>
      <button class="publish" data-action="publish">發布</button>
      <details class="tools-menu"><summary class="button" aria-label="更多功能">更多</summary><div class="panel">
      <button data-action="cloud">雲端存稿</button><button data-action="theme">日夜模式</button><button data-action="copy-shelf">複製公開書架連結</button>
      <button data-action="backup">匯出 JSON</button><button data-action="import">匯入備份</button>
      <input type="file" id="import" accept=".json,application/json" hidden></div></details>
    </div>
  </header>
  <div class="studio">
    <aside id="studio-sidebar" class="side${mobileChaptersOpen?' mobile-open':''}" aria-label="作品與章節導覽">
      <div class="side-actions">
        <label class="studio-book-select">目前作品<select id="studio-book">${studioBooks.length?studioBooks.map(item=>`<option value="${item.id}" ${item.id===bookId?'selected':''}>${escape(item.title || '未命名作品')}</option>`).join(''):'<option value="">尚無作品</option>'}</select></label>
        <div class="side-buttons">${book?'<button class="add-chapter" data-action="add-chapter">＋ 新增章節</button><button data-action="import-chapters" title="選擇 Word（.docx）或文字檔（.txt），可一次選多個">匯入章節</button>':''}<button data-action="add-book">新增作品</button></div>
        ${book?'<input type="file" id="chapter-files" accept=".docx,.txt,.md,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document" multiple hidden>':''}
        ${book?`<label class="chapter-filter"><span class="visually-hidden">搜尋章節</span><input type="search" id="chapter-filter" placeholder="搜尋章節" value="${escape(filter)}"></label>
        <div class="side-label"><span>${book.chapters.length} 章 · <i class="dot live" aria-hidden="true"></i>已選上架 <i class="dot" aria-hidden="true"></i>草稿</span><button data-action="sort-chapters">依章號排序</button></div>`:''}
      </div>
      <div class="side-list">
      ${book ? `<p id="chapter-search-empty" class="muted" hidden>沒有符合的章節。</p><ol class="list">${book.chapters.map(item=>{
        const live=book.live && item.live;
        return `<li><button class="${item.id===chapterId?'selected':''}" data-chapter="${item.id}" aria-pressed="${item.id===chapterId}"><i class="dot${live?' live':''}" aria-hidden="true"></i><span class="chapter-name">${escape(item.title || '未命名章節')}</span><small class="chapter-state"><span class="visually-hidden">${live?'已選上架':'草稿'}，</span>${countText(item.body)} 字</small></button></li>`;
      }).join('')}</ol>
      ${book.chapters.length?'':'<p class="muted">尚無章節</p>'}` : ''}
      </div>
    </aside>
    ${book ? `<section class="workspace">
      ${chapter ? `<section class="editor form" aria-label="章節編輯">
        <label class="chapter-title-field"><span>第 ${chapterIndex+1} / ${book.chapters.length} 章 · 章名</span><input maxlength="100" data-chapter-field="title" value="${escape(chapter.title)}"></label>
        <div class="editor-tools" role="toolbar" aria-label="插入標點">
          <button type="button" data-insert="「」" title="插入對話引號（選取文字會被包起來）">「」對話</button>
          <button type="button" data-insert="『』" title="插入雙引號">『』</button>
          <button type="button" data-insert="——" title="插入破折號">——</button>
          <button type="button" data-insert="……" title="插入刪節號">……</button>
          <button type="button" data-insert="scene" title="插入場景分隔">＊＊＊ 分隔</button>
        </div>
        <label class="body-field"><span class="visually-hidden">正文</span><textarea rows="16" data-chapter-field="body" spellcheck="false">${escape(chapter.body)}</textarea></label>
        <div class="editor-foot"><span><b id="word-count">${countText(chapter.body)}</b> 字元</span><span class="${book.live&&chapter.live?'state-live':'state-draft'}">${book.live&&chapter.live?'已選上架':'草稿'}</span>
          <div class="row"><button data-action="chapter-up" ${chapterIndex<=0?'disabled':''}>往上移</button><button data-action="chapter-down" ${chapterIndex>=book.chapters.length-1?'disabled':''}>往下移</button><button class="danger" data-action="delete-chapter">刪除章節</button></div></div>
      </section>` : '<section class="panel empty-editor"><h2>選一章開始寫</h2><p class="muted">從左側選擇章節，或按「新增章節」開始寫作。</p></section>'}
    </section>
    <aside class="inspector" aria-label="作品設定">
      <div class="work-card">
        <div class="portrait-cover" data-cover="${book.cover}">${validCoverImage(book.coverImage)?'<img src="'+book.coverImage+'" alt="目前的作品封面">':'<span>'+escape(book.title)+'</span>'}</div>
        <div class="work-card-copy"><h2>${escape(book.title)}</h2><p>${book.chapters.length} 章 · ${countText(book.chapters.map(item=>item.body).join(''))} 字</p><button data-action="preview-book">預覽作品頁</button></div>
      </div>
      <details class="panel meta" ${resetChapterFilter||metaOpen===undefined||metaOpen?'open':''}><summary>作品設定</summary>
        <div class="form meta-grid"><label>作品名稱<input maxlength="100" data-field="title" value="${escape(book.title)}"></label>
        <label>類型<input maxlength="40" data-field="genre" value="${escape(book.genre)}" placeholder="以「、」分隔"></label>
        <label>作品簡介<textarea rows="6" maxlength="2000" data-field="summary">${escape(book.summary)}</textarea></label>
        <div class="cover-editor"><strong>作品封面</strong><p class="muted">建議直式 2:3，支援 JPG、PNG、WebP，會自動縮圖。</p>
          <div class="row"><button data-action="pick-cover">${book.coverImage?'更換封面':'上傳封面'}</button>${book.coverImage?'<button data-action="clear-cover">移除封面</button>':''}</div><input id="cover-upload" type="file" accept="image/jpeg,image/png,image/webp" hidden></div>
        <label>預設封面色系<select data-field="cover">${['霧紫','墨藍','赭紅'].map((name,index)=>`<option value="${index}" ${book.cover===index?'selected':''}>${name}</option>`).join('')}</select></label>
        <div><button class="danger" data-action="delete-book">刪除作品</button></div></div>
      </details>
    </aside>` : '<section class="panel empty-editor"><h2>還沒有作品</h2><p class="muted">按左側「新增作品」開始。</p></section>'}
  </div>
  <dialog id="studio-dialog"><form method="dialog"><button aria-label="關閉視窗">關閉</button></form><div id="dialog-content"></div></dialog>`;
  const search = app.querySelector('#chapter-filter');
  if (search) filterChapters(search.value);
  const focusTarget = focusAdd ? app.querySelector('[data-action="add-chapter"]') :
    focusKey ? app.querySelector('[data-chapter="'+focusKey+'"]') : null;
  focusTarget?.focus({preventScroll:true});
  const list = app.querySelector('.side-list');
  if (list) list.scrollTop = sideTop;
  window.scrollTo({top:pageTop,behavior:'instant'});
  if (focusChapterTitle) app.querySelector('[data-chapter-field="title"]')?.focus({preventScroll:true});
}
async function copyPublicShelf() {
  const url = new URL('./',location.href).href;
  try {
    await navigator.clipboard.writeText(url);
    status('已複製公開書架連結。');
  } catch {
    window.prompt('複製公開書架連結',url);
  }
}
const countText = body => Array.from(body.replace(/\s/g,'')).length.toLocaleString('zh-TW');
function showDialog(content) {
  const dialog = document.querySelector('#studio-dialog');
  dialog.querySelector('#dialog-content').innerHTML = content;
  dialog.showModal();
}
function openReaderPreview(book, chapterKey) {
  const dialog = document.querySelector('#studio-dialog');
  dialog.classList.add('reading-preview');
  const body = dialog.querySelector('#dialog-content');
  const frame = document.createElement('iframe');
  frame.id = 'reader-preview';
  frame.title = '小說公開閱讀版面預覽';
  frame.addEventListener('load',()=>{
    frame.contentWindow.postMessage({type:'willy-studio-preview',books:[book]},location.origin);
  },{once:true});
  frame.src = './index.html?preview=studio&layout=20261203-reader-refresh#/book/'+book.id+(chapterKey?'/'+chapterKey:'');
  body.replaceChildren(frame);
  const layout = document.createElement('button');
  layout.type = 'button';
  layout.dataset.action = 'preview-layout';
  layout.setAttribute('aria-pressed','false');
  layout.textContent = '切換手機版';
  const label = document.createElement('strong');
  label.className = 'preview-label';
  label.textContent = chapterKey ? '讀者預覽 · 章節' : '讀者預覽 · 作品與目錄';
  dialog.querySelector('form').prepend(label,layout);
  dialog.addEventListener('close',()=>{
    dialog.classList.remove('reading-preview');
    label.remove();
    layout.remove();
    body.replaceChildren();
  },{once:true});
  dialog.showModal();
}
const githubRepository = 'https://api.github.com/repos/WSOFT0628/willy-novel-reader';
const githubCatalog = githubRepository+'/contents/docs/catalog.json';

function showReleaseConfirmation(catalog, chapters) {
  const content=document.querySelector('#dialog-content');
  content.innerHTML='<h2>確認公開內容</h2><p>本次公開書架將包含 '+catalog.length+' 部作品、'+chapters+' 章。</p>'+
    '<ul>'+catalog.map(book=>'<li>'+escape(book.title)+'<ul>'+book.chapters.map(chapter=>'<li>'+escape(chapter.title)+'</li>').join('')+'</ul></li>').join('')+'</ul>'+
    '<form id="github-release"><label>GitHub 發布權杖 <input name="token" type="password" required autocomplete="off" spellcheck="false"></label>'+
    '<button class="primary" type="submit">確認發布</button></form>'+
    '<details><summary>首次設定發布權杖</summary><p>在 GitHub 建立 Fine-grained token。Resource owner 選 WSOFT0628，Repository access 選 Only select repositories，指定 willy-novel-reader，Contents 設為 Read and write。把產生的權杖貼到上方欄位。</p>'+
    '<a target="_blank" rel="noopener noreferrer" href="https://github.com/settings/personal-access-tokens/new">開啟 GitHub 權杖設定</a></details>'+
    '<p id="release-result" role="status"></p>';
  content.querySelector('#github-release').addEventListener('submit',event=>submitRelease(event,catalog));
}

async function readPublishedCatalog(headers) {
  const metadata=await fetch(githubCatalog+'?ref=main',{
    headers:{...headers,Accept:'application/vnd.github.object+json'},cache:'no-store',redirect:'error'
  });
  if (!metadata.ok) throw new Error(githubReleaseError(metadata.status));
  const file=await metadata.json();
  if (file.type!=='file' || !/^[a-f0-9]{40}$/.test(file.sha)) {
    throw new Error('無法辨識目前的公開書架檔案。');
  }
  const raw=await fetch(githubRepository+'/git/blobs/'+file.sha,{
    headers:{...headers,Accept:'application/vnd.github.raw+json'},redirect:'error'
  });
  if (!raw.ok) throw new Error(githubReleaseError(raw.status));
  const published=await raw.json();
  if (!Array.isArray(published)) throw new Error('目前的公開書架格式無法辨識。');
  return {published,sha:file.sha};
}
function encodeCatalog(value) {
  const bytes=new TextEncoder().encode(JSON.stringify(value,null,2)+'\n');
  if (bytes.length>100*1024*1024) throw new Error('公開書架檔案超過 GitHub 的單檔 100 MiB 上限，需要將正文拆檔。');
  let binary='';
  for (let offset=0;offset<bytes.length;offset+=8192) {
    binary+=String.fromCharCode(...bytes.subarray(offset,offset+8192));
  }
  return btoa(binary);
}
async function submitRelease(event, catalog) {
  event.preventDefault();
  const form=event.currentTarget;
  const field=form.elements.namedItem('token');
  const submit=form.querySelector('button');
  const result=document.querySelector('#release-result');
  const dialog=document.querySelector('#studio-dialog');
  const token=field.value.trim();
  if (submit.disabled) return;
  if (!/^github_pat_[A-Za-z0-9_]+$/.test(token)) {
    result.textContent='請輸入 GitHub 的 Fine-grained 發布權杖。';
    return;
  }
  const headers={Accept:'application/vnd.github+json',Authorization:'Bearer '+token};
  submit.disabled=true;
  field.disabled=true;
  const close=dialog.querySelector('button[aria-label="關閉視窗"]');
  close.disabled=true;
  const preventClose=event=>event.preventDefault();
  dialog.addEventListener('cancel',preventClose);
  result.textContent='正在核對 GitHub 上的公開書架…';
  try {
    const encoded=encodeCatalog(catalog);
    const {published,sha}=await readPublishedCatalog(headers);
    if (JSON.stringify(published)===JSON.stringify(catalog)) {
      showDeploymentStatus(result,catalog,'GitHub 已經是這個版本。');
      return;
    }
    const omitted=published.flatMap(book=>book.chapters.filter(chapter=>
      !catalog.find(candidate=>candidate.id===book.id)?.chapters.some(candidate=>candidate.id===chapter.id)
    ).map(chapter=>book.title+'／'+chapter.title));
    if (omitted.length && !confirm('以下 '+omitted.length+' 章會從公開書架下架：\n'+omitted.slice(0,8).join('\n')+(omitted.length>8?'\n…':'')+'\n確定繼續？')) {
      result.textContent='已取消發布。';
      return;
    }
    result.textContent='正在提交公開書架…';
    const write=await fetch(githubCatalog,{method:'PUT',headers:{...headers,'Content-Type':'application/json'},redirect:'error',
      body:JSON.stringify({message:'Publish Willy novel bookshelf',branch:'main',sha,content:encoded})});
    if (!write.ok) throw new Error(githubReleaseError(write.status));
    showDeploymentStatus(result,catalog,'已提交 GitHub。');
  } catch (error) {
    result.textContent=error instanceof TypeError?'連線中斷。請再按一次確認，系統會先核對 GitHub 是否已收到提交。':error.message;
  } finally {
    field.value='';
    field.disabled=false;
    submit.disabled=false;
    close.disabled=false;
    dialog.removeEventListener('cancel',preventClose);
  }
}
function githubReleaseError(statusCode) {
  if ([401,403,404].includes(statusCode)) return 'GitHub 拒絕存取。請確認權杖有效，且 willy-novel-reader 已授予 Contents 讀寫權限。';
  if ([409,422].includes(statusCode)) return 'GitHub 暫時拒絕這次提交。若有人同時更新公開書架，請重新核對章節再發布。';
  return 'GitHub 暫時無法處理發布（HTTP '+statusCode+'）。';
}
function showDeploymentStatus(result,catalog,message) {
  result.textContent=message+' 正在等待 GitHub Pages 更新。';
  const check=document.createElement('button');
  check.type='button';
  check.textContent='檢查是否已上線';
  result.parentElement.querySelector('[data-deployment-check]')?.remove();
  check.dataset.deploymentCheck='';
  result.after(check);
  const verify=async()=>{
    try {
      const response=await fetch('./catalog.json?verify='+Date.now(),{cache:'no-store'});
      if (response.ok && JSON.stringify(await response.json())===JSON.stringify(catalog)) {
        result.textContent='已上線，讀者現在可以看到這個版本。';
        check.remove();
        return;
      }
    } catch {}
    result.textContent=message+' 公開書架尚未更新，可稍後再檢查。';
  };
  check.addEventListener('click',verify);
  verify();
  for (const delay of [15000,30000,60000]) {
    setTimeout(()=>{if (check.isConnected) verify();},delay);
  }
}
function publicCatalog(books) {
  return books.filter(book=>book.live).map(({id,title,genre,summary,cover,coverImage,chapters})=>({
    id,title,genre,summary,cover,...(validCoverImage(coverImage)?{coverImage}:{}),
    chapters:chapters.filter(chapter=>chapter.live).map(({id,title,body})=>({id,title,body}))
  }));
}
function filterChapters(value) {
  const query=value.trim().toLocaleLowerCase();
  const rows=[...app.querySelectorAll('.side .list li')];
  rows.forEach(row=>{row.hidden=!row.textContent.toLocaleLowerCase().includes(query);});
  app.querySelector('#chapter-search-empty').hidden=!query||rows.some(row=>!row.hidden);
}
app.addEventListener('input',event=>{
  if (event.target.id==='chapter-filter') {
    filterChapters(event.target.value);
    return;
  }
  const field = event.target;
  const record = field.dataset.field ? currentBook() : field.dataset.chapterField ? currentChapter() : null;
  const key = field.dataset.field || field.dataset.chapterField;
  if (!record || !key) return;
  record[key] = field.type === 'checkbox' ? field.checked : key === 'cover' ? Number(field.value) : field.value;
  if (key === 'title') app.querySelector('#active-draft').textContent=currentBook().title+(currentChapter()?' ／ '+currentChapter().title:'');
  if (key === 'body') document.querySelector('#word-count').textContent = countText(field.value);
  changed();
});
async function resizeCover(file) {
  if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>12000000) {
    throw new Error('請選擇 12 MB 以下的 JPG、PNG 或 WebP 圖片。');
  }
  const image=await createImageBitmap(file);
  try {
    const canvas=document.createElement('canvas');
    const context=canvas.getContext('2d',{alpha:false});
    if (!context) throw new Error('瀏覽器無法處理封面圖片。');
    for (const edge of [800,640,480,320]) {
      const scale=Math.min(1,edge/Math.max(image.width,image.height));
      canvas.width=Math.max(1,Math.round(image.width*scale));
      canvas.height=Math.max(1,Math.round(image.height*scale));
      context.fillStyle='#f1ede3';
      context.fillRect(0,0,canvas.width,canvas.height);
      context.drawImage(image,0,0,canvas.width,canvas.height);
      const data=canvas.toDataURL('image/webp',0.82);
      if (validCoverImage(data)) return data;
    }
    throw new Error('這張封面無法縮到可發布的大小。');
  } finally { image.close(); }
}
app.addEventListener('change',async event=>{
  if (event.target.id==='studio-book') {
    bookId=event.target.value;
    chapterId='';
    drawStudio({resetChapterFilter:true});
    app.querySelector('#studio-book')?.focus({preventScroll:true});
    return;
  }
  if (event.target.id==='cover-upload') {
    const book=currentBook();
    const file=event.target.files[0];
    if (!book || !file) return;
    const previous=book.coverImage;
    status('正在處理封面…');
    try {
      const cover=await resizeCover(file);
      if (!studioBooks.includes(book) || book.coverImage!==previous) return;
      book.coverImage=cover;
      changed();
      if (currentBook()===book) drawStudio();
    } catch (error) { status(error.message || '無法讀取這張封面。'); }
    finally { event.target.value=''; }
    return;
  }
  if (event.target.id==='chapter-files') {
    const book=currentBook();
    const files=[...event.target.files];
    if (!book || !files.length) return;
    status('正在讀取 '+files.length+' 個檔案…');
    try { await importChapterFiles(book,files); }
    catch (error) { status(error.message || '無法匯入章節。'); }
    finally { event.target.value=''; }
    return;
  }
  if (event.target.id !== 'import' || !event.target.files[0]) return;
  try {
    const file = event.target.files[0];
    if (file.size > 16000000) throw new Error('備份檔太大。');
    const data = JSON.parse(await file.text());
    if (data?.format !== 'novel-shelf-v1' || !isValidLibrary(data.books)) throw new Error('請選擇本書房匯出的備份。');
    if (!confirm('以備份取代工作台目前內容？按下儲存後才會更新本機書庫。')) return;
    studioBooks = data.books; bookId = studioBooks[0]?.id || ''; chapterId = ''; changed(); drawStudio();
  } catch(error) {status(error.message || '無法匯入備份。');}
  finally {event.target.value = '';}
});
app.addEventListener('click',async event=>{
  const button = event.target.closest('button');
  if (!button) return;
  const action = button.dataset.action;
  if (button.dataset.insert) {
    const area = app.querySelector('[data-chapter-field="body"]');
    if (!area) return;
    const {selectionStart:from, selectionEnd:to, value} = area;
    const picked = value.slice(from,to);
    const kind = button.dataset.insert;
    let text = kind, caret;
    if (kind === '「」' || kind === '『』') { text = kind[0]+picked+kind[1]; caret = from+1+picked.length; }
    else if (kind === 'scene') { text = '\n\n＊　＊　＊\n\n'; }
    area.focus();
    area.setRangeText(text,from,to,'end');
    if (caret !== undefined) area.setSelectionRange(caret,caret);
    area.dispatchEvent(new Event('input',{bubbles:true}));
    return;
  }
  if (action === 'mobile-chapters') {
    mobileChaptersOpen = !mobileChaptersOpen;
    app.querySelector('#studio-sidebar')?.classList.toggle('mobile-open',mobileChaptersOpen);
    button.setAttribute('aria-expanded',String(mobileChaptersOpen));
    return;
  }
  if (action === 'copy-shelf') {await copyPublicShelf();return;}
  if (button.dataset.chapter) {chapterId=button.dataset.chapter; if (matchMedia('(max-width:720px)').matches) mobileChaptersOpen=false; drawStudio(); return;}
  const book = currentBook();
  const chapter = currentChapter();
  if (action === 'sort-chapters' && book) {
    const ordered = sortChaptersByNumber(book.chapters);
    if (ordered.every((item,index)=>item===book.chapters[index])) {
      status('章節已依章號排列。');
      return;
    }
    book.chapters=ordered;
    changed();
    status('已依章號排序。未編號章節保留原位。');
    drawStudio();
    app.querySelector('[data-action="sort-chapters"]')?.focus({preventScroll:true});
    return;
  }
  if (action === 'pick-cover' && book) { app.querySelector('#cover-upload').click(); return; }
  if (action === 'clear-cover' && book) { delete book.coverImage; changed(); drawStudio(); return; }
  if (action === 'import') {
    app.querySelector('#import').click();
    return;
  }
  if (action === 'import-chapters' && book) {
    app.querySelector('#chapter-files').click();
    return;
  }
  if (action === 'focus') {
    const focused=app.classList.toggle('focused-writing');
    button.textContent=focused?'結束專注':'專注寫作';
    button.setAttribute('aria-pressed',String(focused));
    return;
  }
  if (action === 'theme') {
    document.body.dataset.mode = document.body.dataset.mode === 'night' ? 'day' : 'night';
    localStorage.setItem('novel-mode',document.body.dataset.mode);
    return;
  }
  if (book && (action === 'preview-book' || (action === 'preview-chapter' && chapter))) {
    openReaderPreview(book, action === 'preview-chapter' ? chapter.id : '');
    return;
  }
  if (action === 'preview-layout') {
    const frame = document.querySelector('#reader-preview');
    const mobile = frame.classList.toggle('phone');
    button.setAttribute('aria-pressed',String(mobile));
    button.textContent = mobile ? '切換桌面版' : '切換手機版';
    return;
  }
  if (action === 'publish') {
    if (dirty) {status('請先儲存修改，再發布。'); return;}
    const options = studioBooks.map((book,bookIndex)=>'<fieldset><legend>'+escape(book.title)+'</legend>'+
      (book.chapters.map((chapter,index)=>'<label class="release-choice"><input type="checkbox" data-release-book="'+bookIndex+'" data-release-chapter="'+index+'" '+(book.live&&chapter.live?'checked':'')+' '+(!chapter.body.trim()?'disabled':'')+'> '+escape(chapter.title)+(!chapter.body.trim()?'（尚無正文）':'')+'</label>').join('')||'<p>尚無章節</p>')+'</fieldset>').join('');
    showDialog('<h2>發布到公開書架</h2><p>選擇要讓讀者看到的章節。勾選章節後，作品會一併上架。取消勾選的章節會在此次提交後下架。</p>'+options+'<button class="primary" data-action="prepare-release">確認公開內容</button><p id="release-error" role="status"></p>');
    return;
  }
  if (action === 'prepare-release') {
    const selection = structuredClone(studioBooks);
    selection.forEach(book=>{book.live=false;book.chapters.forEach(chapter=>{chapter.live=false;});});
    document.querySelectorAll('[data-release-book]:checked').forEach(field=>{
      const book=selection[Number(field.dataset.releaseBook)];
      book.live=true;
      book.chapters[Number(field.dataset.releaseChapter)].live=true;
    });
    const catalog=publicCatalog(selection);
    const chapters=catalog.reduce((n,item)=>n+item.chapters.length,0);
    if (!chapters && !confirm('這次未選任何章節。若繼續並提交，公開書架將清空。確定繼續？')) return;
    try {
      const nextRevision=crypto.randomUUID();
      await writeLibrary({books:selection,revision:nextRevision},revision);
      studioBooks=selection;
      revision=nextRevision;
    } catch (error) {
      document.querySelector('#release-error').textContent=error.message;
      return;
    }
    showReleaseConfirmation(catalog, chapters);
    return;
  }
  if (action === 'cloud') { showCloudPanel(); return; }
  if (action === 'cloud-login') { await cloudAction(signInCloud); return; }
  if (action === 'cloud-upload') { await cloudAction(seedCloud); return; }
  if (action === 'cloud-load') { await cloudAction(loadCloudVersion); return; }
  if (action === 'cloud-retry') { await cloudAction(syncCloud); return; }
  if (action === 'cloud-logout') { await cloudAction(signOutCloud); return; }
  if (action === 'save') {
    if (saving) return;
    saving = true;
    button.disabled = true;
    status('儲存中…');
    const snapshot = JSON.stringify(studioBooks);
    try {
      const data = {books:JSON.parse(snapshot),revision:crypto.randomUUID()};
      if (!isValidLibrary(data.books)) throw new Error('請確認作品和章節都已填寫名稱。');
      await writeLibrary(data,revision);
      revision = data.revision; dirty = snapshot !== JSON.stringify(studioBooks); status(dirty?'已儲存前一批修改，仍有新修改尚未儲存。':'已存到此裝置。');
      if (cloudReady) await syncCloud();
    } catch(error) {status(error.message);}
    finally {saving=false; const save=app.querySelector('[data-action="save"]'); if (save) save.disabled=false;}
    return;
  }
  if (action === 'backup') {
    const link = document.createElement('a');
    link.href=URL.createObjectURL(new Blob([JSON.stringify({format:'novel-shelf-v1',books:studioBooks},null,2)],{type:'application/json'}));
    link.download='Novel-Shelf-Backup.json'; link.click(); setTimeout(()=>URL.revokeObjectURL(link.href),1000); return;
  }
  if (action === 'add-book') {
    bookId=uid(); chapterId=''; studioBooks.push({id:bookId,title:'新作品',genre:'',summary:'',cover:2,live:false,chapters:[]});
  } else if (action === 'add-chapter' && book) {
    mobileChaptersOpen=false;
    chapterId=uid(); book.chapters.push({id:chapterId,title:'第 '+(book.chapters.length+1)+' 章',body:'',live:false});
  } else if (action === 'delete-book' && book && confirm('刪除《'+book.title+'》與所有章節？儲存後生效。')) {
    studioBooks=studioBooks.filter(item=>item.id!==bookId); bookId=studioBooks[0]?.id||''; chapterId='';
  } else if (action === 'delete-chapter' && chapter && confirm('刪除這一章？儲存後生效。')) {
    book.chapters=book.chapters.filter(item=>item.id!==chapterId); chapterId='';
  } else if ((action === 'chapter-up' || action === 'chapter-down') && chapter) {
    const i=book.chapters.indexOf(chapter), j=i+(action==='chapter-up'?-1:1);
    if(j<0 || j>=book.chapters.length) return;
    [book.chapters[i],book.chapters[j]]=[book.chapters[j],book.chapters[i]];
  } else return;
  changed(); drawStudio({resetChapterFilter:action==='add-chapter'||action==='add-book'||action==='delete-book',focusChapterTitle:action==='add-chapter'});
});

// Cloud access is enabled after the project URL and publishable key are configured.
const cloudConfig=window.willyCloudConfig || {};
let cloudClient;
let cloudUser;
let cloudRevision;
let cloudReady=false;
let cloudConflict=false;
let cloudBusy=false;
let cloudTimer;
let cloudMessage='';
const cloudConfigured=Boolean(cloudConfig.url && cloudConfig.key);
const cloudMarkKey=()=>storageKey+':cloud:'+cloudUser.id;
function cloudComparable(value) {
  return JSON.stringify(value,(_,item)=>item && typeof item==='object' && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map(key=>[key,item[key]])) : item);
}
function sameCloudBooks(a,b) {return cloudComparable(a)===cloudComparable(b);}
function cloudMark() {
  try {return JSON.parse(localStorage.getItem(cloudMarkKey()))||{};} catch {return {};}
}
function markCloud(remote,local) {
  try {localStorage.setItem(cloudMarkKey(),JSON.stringify({remote,local}));} catch {}
}
function cloudStatus(message) {
  cloudMessage=message;
  status(message);
  const field=document.querySelector('#cloud-state');
  if (field) field.textContent=message;
}
function showCloudPanel() {
  let controls='';
  if (cloudConfigured && !cloudUser) controls='<button data-action="cloud-login">使用 GitHub 登入</button>';
  if (cloudUser) {
    controls='<button data-action="cloud-logout">登出</button>';
    if (cloudConflict) controls+='<button data-action="backup">匯出本機稿件</button><button data-action="cloud-load">載入雲端版本</button>';
    else if (cloudReady) controls+='<button data-action="cloud-retry">立即同步</button>';
    else if (cloudRevision===null) controls+='<button data-action="cloud-upload">上傳此裝置書庫</button>';
    else controls+='<button data-action="cloud-load">重新讀取雲端</button>';
  }
  const info=cloudMessage || (cloudConfigured?'登入後可在不同裝置開啟同一份書庫。':'雲端尚未啟用。現有書庫仍可在此裝置編輯與備份。');
  showDialog('<h2>雲端存稿</h2><p id="cloud-state" role="status">'+escape(info)+'</p><div class="row">'+controls+'</div>');
}
async function cloudAction(task) {
  try {
    await task();
    if (document.querySelector('#studio-dialog')?.open) showCloudPanel();
  } catch (error) {cloudStatus(error.message||'雲端暫時無法使用。');}
}
async function initCloud() {
  if (!cloudConfigured) return;
  const {createClient}=await import('https://esm.sh/@supabase/supabase-js@2.49.4?bundle');
  cloudClient=createClient(cloudConfig.url,cloudConfig.key,{
    auth:{flowType:'pkce',storageKey:'willy-novel-reader-author-session'}
  });
  const {data,error}=await cloudClient.auth.getSession();
  if (error) throw error;
  if (!data.session) return;
  const user=await cloudClient.auth.getUser();
  if (user.error) throw user.error;
  if (!user.data.user.identities?.some(identity=>identity.provider==='github'&&String(identity.identity_data?.provider_id??identity.identity_data?.sub)==='100460329')) {
    await cloudClient.auth.signOut({scope:'local'});
    throw new Error('請使用 Willy 小說書房的 GitHub 作者帳號登入。');
  }
  cloudUser=user.data.user;
  await connectCloud();
}
async function signInCloud() {
  if (!cloudClient) throw new Error('登入服務尚未就緒，請重新整理。');
  if (dirty) throw new Error('登入前請先儲存目前的修改。');
  const {error}=await cloudClient.auth.signInWithOAuth({
    provider:'github',options:{redirectTo:new URL('./studio.html',location.href).href}
  });
  if (error) throw error;
}
async function signOutCloud() {
  if (cloudBusy || saving) throw new Error('請等待目前的儲存完成。');
  const {error}=await cloudClient.auth.signOut({scope:'local'});
  if (error) throw error;
  clearTimeout(cloudTimer);
  cloudUser=null;
  cloudReady=false;
  cloudConflict=false;
  cloudStatus('已登出。此裝置的副本仍保留。');
}
async function readCloud() {
  const {data,error}=await cloudClient.from('author_libraries').select('books,revision')
    .eq('owner_id',cloudUser.id).maybeSingle();
  if (error) throw error;
  if (data && !isValidLibrary(data.books)) throw new Error('雲端書庫格式無法辨識，本機稿件已保留。');
  return data;
}
async function cacheCloud(data) {
  if (dirty || saving) throw new Error('本機稿件已更新，請先儲存或匯出備份。');
  const local=crypto.randomUUID();
  await writeLibrary({books:data.books,revision:local},revision);
  revision=local;
  markCloud(data.revision,local);
  if (dirty) throw new Error('載入期間的修改仍在編輯器內，請先匯出備份。');
  studioBooks=data.books;
  if (!currentBook()) bookId=studioBooks[0]?.id || '';
  if (!currentChapter()) chapterId='';
}
async function connectCloud() {
  const data=await readCloud();
  cloudRevision=data?.revision??null;
  if (!data) {cloudStatus('已登入。首次使用請選「上傳此裝置書庫」。');return;}
  const mark=cloudMark();
  if (!dirty && sameCloudBooks(data.books,studioBooks)) {
    markCloud(data.revision,revision);
  } else if (!dirty && (revision===null || revision===mark.local)) {
    await cacheCloud(data);
    if (!document.querySelector('#studio-dialog')?.open) drawStudio();
  } else if (mark.remote!==data.revision || dirty) {
    cloudConflict=true;
    cloudStatus('本機和雲端都有不同版本。可先匯出本機稿件，再載入雲端版本。');
    return;
  }
  cloudReady=true;
  if (cloudMark().local!==revision) await syncCloud();
  else cloudStatus('已同步。');
}
async function seedCloud() {
  if (dirty) throw new Error('請先儲存目前的修改，再上傳書庫。');
  if (cloudRevision!==null || cloudBusy) return;
  if (!confirm('將此裝置的作品與草稿存入你的私人雲端書庫？')) return;
  await syncCloud(true);
}
async function loadCloudVersion() {
  if (dirty || saving || cloudBusy) throw new Error('請先儲存或匯出本機稿件。');
  const data=await readCloud();
  if (!data) throw new Error('目前沒有雲端書庫。');
  if (!sameCloudBooks(data.books,studioBooks)
      && !confirm('用雲端版本取代這台裝置的工作台書庫？如要留存本機版本，請先匯出備份。')) return;
  await cacheCloud(data);
  cloudRevision=data.revision;
  cloudReady=true;
  cloudConflict=false;
  cloudStatus('已載入雲端書庫。');
  document.querySelector('#studio-dialog')?.close();
  drawStudio();
}
async function syncCloud(initial=false) {
  if (!cloudUser || cloudBusy || cloudConflict || (!initial && !cloudReady)) return;
  if (dirty) throw new Error('請先儲存目前的修改。');
  const local=await readLibrary();
  if (!cloudUser || cloudBusy || cloudConflict || dirty) return;
  if (local.revision!==revision) throw new Error('另一個分頁已儲存。請重新整理再同步。');
  if (!initial && cloudMark().local===revision) return;
  cloudBusy=true;
  const nextRevision=crypto.randomUUID();
  cloudStatus('正在同步雲端…');
  try {
    const table=cloudClient.from('author_libraries');
    const payload={books:local.books,revision:nextRevision,updated_at:new Date().toISOString()};
    const request=initial
      ? table.insert({...payload,owner_id:cloudUser.id})
      : table.update(payload).eq('owner_id',cloudUser.id).eq('revision',cloudRevision);
    const {data,error}=await request.select('revision').maybeSingle();
    if (error && error.code!=='23505') throw error;
    if (!data) {
      const remote=await readCloud();
      if (remote && sameCloudBooks(remote.books,local.books)) {
        cloudRevision=remote.revision;
      } else {
        cloudReady=false;
        cloudConflict=true;
        cloudStatus('另一台裝置已更新雲端。這次修改已留在本機，可先匯出備份再載入雲端版本。');
        return;
      }
    } else cloudRevision=data.revision;
    markCloud(cloudRevision,local.revision);
    cloudReady=true;
    cloudStatus(dirty?'上一版已同步，新的修改正在等待儲存。':'已同步。');
  } catch (error) {
    cloudStatus('已存到此裝置，雲端待同步。連線後可按「立即同步」。');
    if (initial) throw error;
  } finally {
    cloudBusy=false;
    if (dirty) queueCloudSave();
  }
}
function queueCloudSave() {
  if (!cloudReady) return;
  clearTimeout(cloudTimer);
  cloudTimer=setTimeout(async()=>{
    if (saving || cloudBusy) {queueCloudSave();return;}
    if (!dirty || !isValidLibrary(studioBooks)) return;
    try {
      const next=crypto.randomUUID();
      const snapshot=JSON.stringify(studioBooks);
      await writeLibrary({books:JSON.parse(snapshot),revision:next},revision);
      revision=next;
      dirty=snapshot!==JSON.stringify(studioBooks);
      if (dirty) queueCloudSave();
      else await syncCloud();
    } catch (error) {cloudStatus(error.message);}
  },1500);
}
window.addEventListener('online',()=>{if(cloudReady&&!dirty) syncCloud().catch(error=>cloudStatus(error.message));});

const storageKey = 'wsoft0628:willy-novel-reader:studio-v1';
const starterBooks = [
  {id:'smoke-frost',title:'煙火與霜',genre:'都市奇幻',summary:'',cover:0,live:false,chapters:[]},
  {id:'romantic-log',title:'Log 裡的浪漫連線',genre:'職場故事',summary:'',cover:1,live:false,chapters:[]}
];
function readLegacyLibrary() {
  const raw = localStorage.getItem(storageKey);
  if (raw === null) return {books:structuredClone(starterBooks),revision:null};
  const data = JSON.parse(raw);
  if (!data || !isValidLibrary(data.books)) throw new Error('無法讀取已儲存書庫。請保留瀏覽器資料以便復原。');
  return data;
}
const database = new Promise((resolve,reject)=>{
  const request=indexedDB.open(storageKey,1);
  request.onupgradeneeded=()=>request.result.createObjectStore('drafts');
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(new Error('無法開啟本機稿件資料庫，請確認瀏覽器允許網站儲存資料。'));
});
async function readLibrary() {
  const db=await database;
  return new Promise((resolve,reject)=>{
    const request=db.transaction('drafts').objectStore('drafts').get('library');
    request.onsuccess=()=>{
      try {resolve(request.result ?? readLegacyLibrary());}
      catch(error) {reject(error);}
    };
    request.onerror=()=>reject(new Error('無法讀取本機稿件。'));
  });
}
async function writeLibrary(data,expectedRevision) {
  const db=await database;
  return new Promise((resolve,reject)=>{
    const transaction=db.transaction('drafts','readwrite');
    const drafts=transaction.objectStore('drafts');
    const request=drafts.get('library');
    let failure;
    request.onsuccess=()=>{
      try {
        const existing=request.result ?? readLegacyLibrary();
        if (existing.revision!==expectedRevision) throw new Error('另一個分頁已更新書庫。請先匯出備份，再重新整理。');
        drafts.put(data,'library');
      } catch(error) {
        failure=error;
        transaction.abort();
      }
    };
    transaction.oncomplete=()=>resolve();
    transaction.onabort=()=>reject(failure ?? new Error('無法儲存本機稿件。請先匯出備份，並確認瀏覽器有可用儲存空間。'));
  });
}
(async()=>{
try {
  const data = await readLibrary();
  studioBooks = data.books;
  revision = data.revision;
  bookId = studioBooks[0]?.id || '';
  drawStudio();
} catch (error) {
  app.textContent = error.message;
} finally {
  app.removeAttribute('aria-busy');
}
if (studioBooks) initCloud().catch(error=>cloudStatus(error.message));
})();
