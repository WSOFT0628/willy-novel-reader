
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
  app.innerHTML = '<div class="row space top"><div><h1 style="margin:0">作者工作台</h1><p class="muted" style="margin:.2rem 0">草稿儲存在目前的瀏覽器。換裝置或清除瀏覽資料前，請先匯出備份。</p></div><div class="row"><button data-action="backup">匯出備份</button><label class="button">匯入備份<input type="file" id="import" accept=".json,application/json" hidden></label><button class="primary" data-action="save" '+(saving?'disabled':'')+'>'+(saving?'儲存中…':'儲存修改')+'</button></div></div><p class="notice" role="status">'+escape(message)+'</p><div class="studio"><aside class="panel side"><div class="row space"><strong>我的作品</strong><button data-action="add-book" style="width:auto">新增作品</button></div>'+
    studioBooks.map(item=>'<button class="'+(item.id===bookId?'selected':'')+'" data-book="'+item.id+'">'+escape(item.title || '未命名作品')+'<br><span class="muted">'+'草稿'+' · '+item.chapters.length+' 章</span></button>').join('')+'</aside>'+
    (book ? '<section class="panel"><div class="form"><label>作品名稱<input maxlength="100" data-field="title" value="'+escape(book.title)+'"></label><label>類型<input maxlength="40" data-field="genre" value="'+escape(book.genre)+'"></label><label>作品簡介<textarea rows="3" maxlength="2000" data-field="summary">'+escape(book.summary)+'</textarea></label><label>封面色系<select data-field="cover">'+['霧紫','墨藍','赭紅'].map((name,index)=>'<option value="'+index+'" '+(book.cover===index?'selected':'')+'>'+name+'</option>').join('')+'</select></label></div><div class="chapter"><div class="row space"><h2>章節</h2><button data-action="add-chapter">新增章節</button></div><ul class="list">'+
    book.chapters.map((item,index)=>'<li><button class="'+(item.id===chapterId?'selected':'')+'" data-chapter="'+item.id+'">'+(index+1)+'. '+escape(item.title || '未命名章節')+'</button></li>').join('')+'</ul>'+
    (chapter ? '<div class="form chapter"><label>章名<input maxlength="100" data-chapter-field="title" value="'+escape(chapter.title)+'"></label><label>正文<textarea rows="15" maxlength="50000" data-chapter-field="body">'+escape(chapter.body)+'</textarea></label><div class="row"><button data-action="chapter-up">往上移</button><button data-action="chapter-down">往下移</button><button data-action="delete-chapter">刪除章節</button></div></div>':'')+
    '</div><div class="chapter"><button data-action="delete-book">刪除此作品</button></div></section>' : '<section class="panel">新增一部作品，開始編寫章節。</section>')+'</div>';
}
app.addEventListener('input',event=>{
  const field = event.target;
  const record = field.dataset.field ? currentBook() : field.dataset.chapterField ? currentChapter() : null;
  const key = field.dataset.field || field.dataset.chapterField;
  if (!record || !key) return;
  record[key] = field.type === 'checkbox' ? field.checked : key === 'cover' ? Number(field.value) : field.value;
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
