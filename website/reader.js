const root = document.body.dataset.root;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const tabs = [...document.querySelectorAll('[data-tab]')];
const books = [...document.querySelectorAll('[data-book]')];
// A restored chapter can be served as static HTML after its original library document was evicted.
if (document.querySelector('.chapter-view') && !books.length) {
  const chapterPath = location.pathname;
  addEventListener('popstate', () => {
    if (location.pathname !== chapterPath) location.reload();
  });
}
function updateBook() {
  const target = document.getElementById(location.hash.slice(1));
  const active = target?.closest('[data-book]') || books.find(b=>!b.hidden) || books[0];
  for(const book of books){
    book.hidden=book!==active;
    book.classList.toggle('is-active',!book.hidden);
  }
  for(const tab of tabs){
    if(tab.dataset.tab===active?.dataset.book) tab.setAttribute('aria-current','true');
    else tab.removeAttribute('aria-current');
  }
}
if(books.length){
  updateBook();
  addEventListener('libraryshown',()=>{updateBook();updateRails();});
  for(const tab of tabs) tab.addEventListener('click',event=>{
    if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey) return;
    event.preventDefault();
    if(tab.hash!==location.hash)history.pushState(null,'',tab.hash);
    updateBook();
    requestAnimationFrame(updateRails);
  });
  addEventListener('hashchange',event=>{
    if(new URL(event.oldURL).pathname !== new URL(event.newURL).pathname)return;
    updateBook();
    requestAnimationFrame(()=>{updateRails();document.getElementById(location.hash.slice(1))?.scrollIntoView({behavior:'instant'});});
  });
  if(location.hash) requestAnimationFrame(()=>document.getElementById(location.hash.slice(1))?.scrollIntoView({behavior:'instant'}));
}
if (books.length && 'IntersectionObserver' in window) {
  const visibleCards = new IntersectionObserver(entries => {
    for (const entry of entries) entry.target.classList.toggle('in-view', entry.isIntersecting);
  });
  for (const card of document.querySelectorAll('.chapter-card')) visibleCards.observe(card);
}

const catalog = document.getElementById('library');
if (catalog) {
  let card, art, artRect, pointerX, pointerY, frame = 0;
  function invalidateArtRect() { artRect = null; }
  function releaseShimmer() {
    card?.classList.remove('shimmer-hover');
    cancelAnimationFrame(frame);
    card = null;
    artRect = null;
    frame = 0;
  }
  function positionShimmer() {
    frame = 0;
    const rect = artRect || (artRect = art.getBoundingClientRect());
    if (!rect.width || !rect.height) return;
    const clamp = n => Math.max(-1,Math.min(1,n));
    // Measure against the stationary artwork area while the cover itself floats.
    const dx = (pointerX - rect.left - rect.width / 2) / (rect.height * .32);
    const dy = (pointerY - rect.top - rect.height / 2) / (rect.height * .43);
    art.style.setProperty('--shimmer-x',clamp(dx).toFixed(3));
    art.style.setProperty('--shimmer-y',clamp(dy).toFixed(3));
  }
  function trackShimmer(event) {
    const next = event.pointerType === 'touch' ? null : event.target.closest('.chapter-card');
    if (next !== card) {
      releaseShimmer();
      if (!next) return;
      card = next;
      art = card.querySelector('.art');
      artRect = null;
      card.classList.add('shimmer-hover');
    }
    if (!card || reduced.matches) return;
    pointerX = event.clientX;
    pointerY = event.clientY;
    if (!frame) frame = requestAnimationFrame(positionShimmer);
  }
  catalog.addEventListener('pointerover',trackShimmer,{passive:true});
  catalog.addEventListener('pointermove',trackShimmer,{passive:true});
  catalog.addEventListener('pointerleave',releaseShimmer);
  catalog.addEventListener('pointercancel',releaseShimmer);
  window.addEventListener('scroll',invalidateArtRect,{passive:true});
  window.addEventListener('resize',invalidateArtRect,{passive:true});
  window.addEventListener('blur',releaseShimmer);
}

const railUpdates=[];
function updateRails(){for(const fn of railUpdates)fn();}
const hasScrollEnd = 'onscrollend' in window;
for(const shelf of document.querySelectorAll('.shelf')){
  const rail=shelf.querySelector('.rail');
  const controls=shelf.querySelector('.rail-controls');
  const [prev,next]=controls.querySelectorAll('button');
  let maxScroll = 0, railWidth = 0, scrollTimer = 0;
  function syncButtons(){
    if(!railWidth)return;
    prev.disabled=rail.scrollLeft<2;
    next.disabled=rail.scrollLeft>maxScroll-2;
  }
  function measure(){
    railWidth=rail.clientWidth;
    if(!railWidth)return;
    maxScroll=rail.scrollWidth-railWidth;
    controls.hidden=maxScroll<3;
    syncButtons();
  }
  controls.addEventListener('click',e=>{
    const step=e.target.closest('[data-step]')?.dataset.step;
    if(step){
      rail.scrollBy({left:railWidth*.91*Number(step),behavior:reduced.matches?'instant':'smooth'});
      if(reduced.matches)syncButtons();
    }
  });
  if(hasScrollEnd){
    rail.addEventListener('scrollend',syncButtons,{passive:true});
  }else{
    rail.addEventListener('scroll',()=>{clearTimeout(scrollTimer);scrollTimer=setTimeout(syncButtons,100);},{passive:true});
  }
  new ResizeObserver(measure).observe(rail);
  railUpdates.push(measure);
}
updateRails();

document.addEventListener('click', event => {
  const btn = event.target.closest('.video-facade');
  if (!btn) return;
  const iframe = document.createElement('iframe');
  const src = new URL(btn.dataset.embed);
  src.searchParams.set('autoplay', '1');
  iframe.src = src.href;
  iframe.title = btn.dataset.title || '';
  iframe.referrerPolicy = 'strict-origin-when-cross-origin';
  iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  iframe.allowFullscreen = true;
  btn.replaceWith(iframe);
  iframe.focus();
});

const open=document.querySelector('.search-open');
const dialog=document.getElementById('search-dialog');
const input=document.getElementById('query');
const results=document.getElementById('results');
const status=document.getElementById('status');
let rows,loading;
const normalize=s=>s.normalize('NFC').toLocaleLowerCase('ta').replace(/[௦-௯]/g,d=>String(d.charCodeAt(0)-0x0be6)).trim();
function showResults(){
  results.replaceChildren();
  if(!rows)return;
  const q=normalize(input.value);
  if(!q){status.textContent='குறள் எண் அல்லது தமிழ்ச் சொல்லை உள்ளிடுக.';return;}
  const numeric=/^\d+$/.test(q);
  const matches=rows.filter(([n,,,haystack])=>numeric?n===Number(q):haystack.includes(q));
  status.textContent=matches.length===1?'1 முடிவு':matches.length?matches.length>35?`${matches.length} முடிவுகள் · முதல் 35`:`${matches.length} முடிவுகள்`:'முடிவுகள் இல்லை';
  for(const [id,chapter,verse] of matches.slice(0,35)){
    const link=document.createElement('a'), label=document.createElement('small');
    label.textContent='குறள் '+id+' · '+chapter;
    link.href=root+'kural/'+id+'/';
    link.append(label,document.createTextNode(verse));
    results.append(link);
  }
}
async function searchOpen(){
  if(!dialog.open)dialog.showModal();
  input.focus();
  if(rows){showResults();return;}
  status.textContent='தேடல் தயாராகிறது…';
  try{
    const searchPath = document.body.dataset.search || 'assets/search.json';
    loading??=fetch(root+searchPath).then(r=>{if(!r.ok)throw Error('search');return r.json();});
    const data=await loading;
    if(Array.isArray(data)){
      rows=data.map(([id,chapter,verse])=>[id,chapter,verse,normalize(chapter+' '+verse)]);
    }else{
      const normChapters=data.c.map(normalize);
      rows=data.v.map((verse,i)=>{
        const ci=Math.floor(i/10);
        return [i+1,data.c[ci],verse,normChapters[ci]+' '+normalize(verse)];
      });
    }
    showResults();
  }catch{
    loading=null;status.textContent='தேடலை ஏற்ற முடியவில்லை. மூடிவிட்டு மீண்டும் திறக்கவும்.';
  }
}
open.addEventListener('click',searchOpen);
dialog.querySelector('[data-close]').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',event=>{if(event.target===dialog){const b=dialog.getBoundingClientRect();if(event.clientX<b.left||event.clientX>b.right||event.clientY<b.top||event.clientY>b.bottom)dialog.close();}});
input.addEventListener('input',showResults);
input.addEventListener('keydown',event=>{const first=results.querySelector('a');if(first&&event.key==='Enter')first.click();if(first&&event.key==='ArrowDown'){event.preventDefault();first.focus();}});
document.addEventListener('keydown',event=>{if(event.key==='/'&&!event.altKey&&!event.metaKey&&!event.ctrlKey&&!['INPUT','TEXTAREA'].includes(event.target.tagName)){event.preventDefault();searchOpen();}});

