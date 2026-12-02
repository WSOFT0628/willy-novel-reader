
'use strict';
const validText = (value, max) => typeof value === 'string' && value.length <= max;
const validId = value => typeof value === 'string' && /^[a-z0-9-]{1,80}$/.test(value);
function isValidLibrary(books) {
  return Array.isArray(books) && books.length <= 100 && new Set(books.map(book => book?.id)).size === books.length &&
    books.every(book => book && validId(book.id) && validText(book.title, 100) && book.title.trim() &&
      validText(book.genre, 40) && validText(book.summary, 2000) && [0,1,2].includes(book.cover) &&
      typeof book.live === 'boolean' && Array.isArray(book.chapters) && book.chapters.length <= 500 &&
      new Set(book.chapters.map(chapter => chapter?.id)).size === book.chapters.length &&
      book.chapters.every(chapter => chapter && validId(chapter.id) && validText(chapter.title, 100) &&
        chapter.title.trim() && validText(chapter.body, 50000) && typeof chapter.live === 'boolean' &&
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
function changed() { dirty = true; status('有尚未儲存的修改。'); }
window.addEventListener('beforeunload',event => {if (dirty) event.preventDefault();});
function drawStudio() {
  const book = currentBook();
  const chapter = currentChapter();
  app.innerHTML = `<div class="studio-head">
    <div><h1>作者工作台</h1><p>${studioBooks.length} 部作品 · ${studioBooks.reduce((n,item)=>n+item.chapters.length,0)} 章</p></div>
    <div class="row studio-actions"><button data-action="theme">日夜模式</button><details class="tools-menu"><summary class="button">備份</summary><div class="panel"><button data-action="backup">匯出 JSON</button>
      <button data-action="import">匯入備份</button><input type="file" id="import" accept=".json,application/json" hidden></div></details><button data-action="publish">發布到公開書架</button>
      <button class="primary" data-action="save" ${saving?'disabled':''}>儲存修改</button></div>
  </div>
  <p class="notice" role="status">${escape(message || '草稿儲存在目前的瀏覽器。')}</p>
  <div class="studio">
    <aside class="panel side" aria-label="作品與章節導覽">
      <div class="row space"><strong>我的作品</strong><button data-action="add-book">新增作品</button></div>
      ${studioBooks.map(item=>`<button class="book-choice ${item.id===bookId?'selected':''}" data-book="${item.id}" aria-pressed="${item.id===bookId}"><strong>${escape(item.title || '未命名作品')}</strong><br><span class="muted">${escape(item.genre || '未分類')} · ${item.chapters.length} 章</span></button>`).join('')}
      ${book ? `<div class="chapter"><div class="row space"><strong>章節目錄</strong><button data-action="add-chapter">新增章節</button></div>
      <label class="chapter-filter">搜尋章節<input type="search" id="chapter-filter" placeholder="輸入章名"></label><p id="chapter-search-empty" class="muted" hidden>沒有符合的章節。</p><ul class="list">${book.chapters.map((item,index)=>`<li><button class="${item.id===chapterId?'selected':''}" data-chapter="${item.id}" aria-pressed="${item.id===chapterId}">${index+1}. ${escape(item.title || '未命名章節')}</button></li>`).join('')}</ul>
      ${book.chapters.length?'':'<p class="muted">尚無章節</p>'}</div>` : ''}
    </aside>
    ${book ? `<section class="workspace">
      <div class="cover work-cover" data-cover="${book.cover}"><div><span>${escape(book.genre || '小說')}</span><h2>${escape(book.title)}</h2></div><button data-action="preview-book">預覽閱讀頁</button></div>
      <details class="panel meta" ${chapter?'':'open'}><summary>作品設定</summary>
        <div class="form meta-grid"><label>作品名稱<input maxlength="100" data-field="title" value="${escape(book.title)}"></label>
        <label>類型<input maxlength="40" data-field="genre" value="${escape(book.genre)}"></label>
        <label>作品簡介<textarea rows="3" maxlength="2000" data-field="summary">${escape(book.summary)}</textarea></label>
        <label>封面色系<select data-field="cover">${['霧紫','墨藍','赭紅'].map((name,index)=>`<option value="${index}" ${book.cover===index?'selected':''}>${name}</option>`).join('')}</select></label>
        <div><button data-action="delete-book">刪除作品</button></div></div>
      </details>
      ${chapter ? `<section class="panel form editor">
        <div class="row space"><h2>正文</h2><div class="row"><button data-action="focus" aria-pressed="${app.classList.contains('focused-writing')}">${app.classList.contains('focused-writing')?'結束專注':'專注寫作'}</button><button data-action="preview-chapter">預覽章節</button></div></div>
        <label>章名<input maxlength="100" data-chapter-field="title" value="${escape(chapter.title)}"></label>
        <label>正文<textarea rows="16" maxlength="50000" data-chapter-field="body">${escape(chapter.body)}</textarea></label>
        <div class="row space"><span id="word-count" class="muted">${countText(chapter.body)} 字元</span><div class="row"><button data-action="chapter-up">往上移</button><button data-action="chapter-down">往下移</button><button data-action="delete-chapter">刪除章節</button></div></div>
      </section>` : '<section class="panel"><p>從左側選擇章節，或新增一章開始寫作。</p></section>'}
    </section>` : '<section class="panel">新增一部作品，開始編寫章節。</section>'}
  </div>
  <dialog id="studio-dialog"><form method="dialog"><button aria-label="關閉視窗">關閉</button></form><div id="dialog-content"></div></dialog>`;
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
  frame.src = './index.html?preview=studio&layout=20261202-design#/book/'+book.id+(chapterKey?'/'+chapterKey:'');
  body.replaceChildren(frame);
  const layout = document.createElement('button');
  layout.type = 'button';
  layout.dataset.action = 'preview-layout';
  layout.setAttribute('aria-pressed','false');
  layout.textContent = '切換手機版';
  dialog.querySelector('form').prepend(layout);
  dialog.addEventListener('close',()=>{
    dialog.classList.remove('reading-preview');
    layout.remove();
    body.replaceChildren();
  },{once:true});
  dialog.showModal();
}
function publicCatalog(books) {
  return books.filter(book=>book.live).map(({id,title,genre,summary,cover,chapters})=>({
    id,title,genre,summary,cover,
    chapters:chapters.filter(chapter=>chapter.live).map(({id,title,body})=>({id,title,body}))
  }));
}
app.addEventListener('input',event=>{
  if (event.target.id==='chapter-filter') {
    const query=event.target.value.trim().toLocaleLowerCase();
    const rows=[...app.querySelectorAll('.side .list li')];
    rows.forEach(row=>{row.hidden=!row.textContent.toLocaleLowerCase().includes(query);});
    app.querySelector('#chapter-search-empty').hidden=!query||rows.some(row=>!row.hidden);
    return;
  }
  const field = event.target;
  const record = field.dataset.field ? currentBook() : field.dataset.chapterField ? currentChapter() : null;
  const key = field.dataset.field || field.dataset.chapterField;
  if (!record || !key) return;
  record[key] = field.type === 'checkbox' ? field.checked : key === 'cover' ? Number(field.value) : field.value;
  if (key === 'body') document.querySelector('#word-count').textContent = countText(field.value)+' 字元';
  changed();
});
app.addEventListener('change',async event=>{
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
  if (button.dataset.book) {bookId=button.dataset.book; chapterId=''; drawStudio(); return;}
  if (button.dataset.chapter) {chapterId=button.dataset.chapter; drawStudio(); return;}
  const book = currentBook();
  const chapter = currentChapter();
  if (action === 'import') {
    app.querySelector('#import').click();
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
    openReaderPreview(book, chapter?.id || book.chapters[0]?.id || '');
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
      if (readLibrary().revision !== revision) throw new Error('另一個分頁已更新書庫，請重新整理後再發布。');
      const nextRevision=crypto.randomUUID();
      localStorage.setItem(storageKey,JSON.stringify({books:selection,revision:nextRevision}));
      studioBooks=selection;
      revision=nextRevision;
    } catch (error) {
      document.querySelector('#release-error').textContent=error.message;
      return;
    }
    document.querySelector('#dialog-content').innerHTML='<h2>確認公開內容</h2><p>將以 '+catalog.length+' 部作品、'+chapters+' 章更新公開書架。</p><p>複製發布資料，到 GitHub 貼上取代原內容，再按 Commit changes。提交並部署後才會公開。</p><textarea id="release-content" rows="7" readonly aria-label="公開書架資料">'+escape(JSON.stringify(catalog,null,2))+'</textarea><div class="row"><button data-action="copy-release">複製發布資料</button><a class="button primary" href="https://github.com/WSOFT0628/willy-novel-reader/edit/main/docs/catalog.json" target="_blank" rel="noopener noreferrer">前往 GitHub 提交</a></div><p id="copy-result" role="status"></p>';
    return;
  }
  if (action === 'copy-release') {
    const field = document.querySelector('#release-content');
    try {
      await navigator.clipboard.writeText(field.value);
      document.querySelector('#copy-result').textContent = '已複製發布資料。';
    } catch {
      field.select();
      document.querySelector('#copy-result').textContent = '請手動複製選取的資料。';
    }
    return;
  }
  if (action === 'save') {
    if (saving) return;
    saving = true;
    button.disabled = true;
    status('儲存中…');
    const snapshot = JSON.stringify(studioBooks);
    try {
      const existing = readLibrary();
      if (existing.revision !== revision) throw new Error('另一個分頁已儲存。請先匯出備份，再重新整理。');
      const data = {books:JSON.parse(snapshot),revision:crypto.randomUUID()};
      if (!isValidLibrary(data.books)) throw new Error('請確認作品和章節都已填寫名稱。');
      localStorage.setItem(storageKey, JSON.stringify(data));
      revision = data.revision; dirty = snapshot !== JSON.stringify(studioBooks); status(dirty?'已儲存前一批修改，仍有新修改尚未儲存。':'已儲存。');
    } catch(error) {status(error.message);}
    finally {saving=false; drawStudio();}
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
  changed(); drawStudio();
});

const storageKey = 'wsoft0628:willy-novel-reader:studio-v1';
const starterBooks = [
  {id:'smoke-frost',title:'煙火與霜',genre:'都市奇幻',summary:'',cover:0,live:false,chapters:[]},
  {id:'romantic-log',title:'Log 裡的浪漫連線',genre:'職場故事',summary:'',cover:1,live:false,chapters:[]}
];
function readLibrary() {
  const raw = localStorage.getItem(storageKey);
  if (raw === null) return {books:structuredClone(starterBooks),revision:null};
  const data = JSON.parse(raw);
  if (!data || !isValidLibrary(data.books)) throw new Error('無法讀取已儲存書庫。請保留瀏覽器資料以便復原。');
  return data;
}
try {
  const data = readLibrary();
  studioBooks = data.books;
  revision = data.revision;
  bookId = studioBooks[0]?.id || '';
  drawStudio();
} catch (error) {
  app.textContent = error.message;
} finally {
  app.removeAttribute('aria-busy');
}
