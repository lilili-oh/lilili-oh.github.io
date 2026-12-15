(() => {
'use strict';

const root = document.documentElement;
const language = document.querySelector('.language');
const navigation = document.querySelector('nav');
const links = [...navigation.querySelectorAll('a')];
const sections = links.map(link => document.querySelector(link.hash)).filter(Boolean);
const header = document.querySelector('header');
const pageTitle = document.title;

function selectLanguage(code) {
  const chinese = code === 'zh-CN';
  root.lang = chinese ? 'zh-CN' : 'en';
  document.title = chinese ? 'Yueming Li · 机器人学习' : pageTitle;
  document.querySelector('#demo').setAttribute('aria-label', chinese?'机器狗任务仿真':'Robot simulations');
  showPhoto(slide);
  navigation.setAttribute('aria-label', chinese ? '页面导航' : 'Sections');
  try { localStorage.setItem('yueming.language', root.lang); } catch { /* File access can be restricted. */ }
}
const gallery = document.querySelector('.gallery');
const launch = document.querySelector('.launch');
const shots = [...document.querySelectorAll('.slide')];
const sceneNames = [['Pick & place','机械臂抓放'],['Plaza delivery','人群递送'],['Trail inspection','山地巡检']];
let slide=0;
function showPhoto(i) {
  slide=(i+shots.length)%shots.length;
  shots.forEach((node,k)=>node.classList.toggle('current', k===slide));
  launch.dataset.mode=slide;
  document.querySelector('#scene-title').textContent=sceneNames[slide][root.lang==='en'?0:1];
  document.querySelector('#number').textContent='0'+(slide+1);
}
gallery.hidden=false;
gallery.querySelector('.next').onclick=()=>showPhoto(slide+1);
gallery.querySelector('.previous').onclick=()=>showPhoto(slide-1);
const photos=document.querySelector('.panorama');
let swipe;
photos.addEventListener('pointerdown', e=>{swipe=e.clientX;photos.setPointerCapture(e.pointerId);});
photos.addEventListener('pointerup',e=>{
  if(Math.abs(e.clientX-swipe)>38) showPhoto(slide+(e.clientX<swipe?1:-1));
});
const menu=document.querySelector('.menu');
function openMenu(show) {
  header.classList.toggle('open',show);
  menu.setAttribute('aria-expanded',show);
  menu.querySelector('path').setAttribute('d',show?'M4 4l16 16M20 4 4 20':'M2 8h20M2 16h20');
}
menu.onclick=()=>openMenu(!header.classList.contains('open'));
document.addEventListener('click',e=>{ if(!menu.contains(e.target)) openMenu(false); });
document.addEventListener('keydown',e=>{
  if(e.key==='Escape') openMenu(false);
  if (document.querySelector('dialog[open]') || scrollY>100) return;
  if (e.key==='ArrowRight') showPhoto(slide+1);
  if (e.key==='ArrowLeft') showPhoto(slide-1);
});
let preference;
try { preference = localStorage.getItem('yueming.language'); } catch { /* English by default. */ }
selectLanguage(preference);
language.hidden = false;
language.addEventListener('click', () => {
  const active = sections.find(section => '#' + section.id === navigation.querySelector('[aria-current]')?.hash);
  const offset = active?.getBoundingClientRect().top;
  selectLanguage(root.lang === 'en' ? 'zh-CN' : 'en');
  if (active && scrollY > 0) window.scrollBy({ top: active.getBoundingClientRect().top - offset, behavior: 'instant' });
  markSection();
});

const papers = [...document.querySelectorAll('#papers details')];
const expand = document.querySelector('.expand-all');
function reflectPapers() {
  expand.classList.toggle('all-open', papers.every(paper => paper.open));
}
expand.hidden = false;
expand.addEventListener('click', () => {
  const open = !papers.every(paper => paper.open);
  papers.forEach(paper => { paper.open = open; });
  reflectPapers();
});
papers.forEach(paper => paper.addEventListener('toggle', reflectPapers));
reflectPapers();

const viewer = document.querySelector('#figure-viewer');
const stage = viewer.querySelector('.figure-stage');
const image = stage.querySelector('img');
const zoom = viewer.querySelector('.zoom');
const control = document.querySelector('#figure-control').content.firstElementChild;
for (const figure of document.querySelectorAll('.paper figure')) {
  const source = figure.querySelector('img');
  const caption = figure.querySelector('figcaption');
  const button = control.cloneNode(true);
  button.setAttribute('aria-describedby', caption.id);
  button.addEventListener('click', () => {
    viewer.querySelector('#figure-title').textContent = caption.innerText;
    image.src = source.src;
    image.alt = source.alt;
    zoom.setAttribute('aria-pressed', 'false');
    viewer.showModal();
  });
  figure.append(button);
}

function toggleZoom(event) {
  const enlarge = zoom.getAttribute('aria-pressed') === 'false';
  // Keep the tapped part of a wide diagram in view at its original size.
  const x = event.target === image ? event.offsetX / image.clientWidth : .5;
  const y = event.target === image ? event.offsetY / image.clientHeight : .5;
  zoom.setAttribute('aria-pressed', String(enlarge));
  if (enlarge) {
    stage.scrollLeft = x * stage.scrollWidth - stage.clientWidth / 2;
    stage.scrollTop = y * stage.scrollHeight - stage.clientHeight / 2;
  }
}
zoom.addEventListener('click', toggleZoom);
image.addEventListener('click', toggleZoom);
stage.addEventListener('click', event => { if (event.target === stage) viewer.close(); });

function markSection() {
  header.classList.toggle("solid",scrollY > 18);
  const line = header.offsetHeight + 58;
  const atEnd = scrollY + innerHeight >= root.scrollHeight - 2;
  const currentSection = sections.filter(section => section.getBoundingClientRect().top <= line).pop() || sections[0];
  const requested = sections.find(section => '#' + section.id === location.hash);
  const pinned = requested && Math.abs(requested.getBoundingClientRect().top-header.offsetHeight)<4;
  const current = atEnd && scrollY > 0 && !pinned ? sections.at(-1) : currentSection;
  for (const link of links) {
    if (link.hash === '#' + current.id) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}
addEventListener('scroll', markSection, { passive: true });
addEventListener('resize', markSection);
addEventListener('pageshow', markSection);
addEventListener('hashchange', markSection);
if ('ResizeObserver' in window) new ResizeObserver(markSection).observe(document.body);
markSection();
// Wind-driven mist and rain. No continuous rendering below the fold.
const air=document.querySelector('#air');
const ctx=air.getContext('2d');
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const particles=Array.from({length:88},()=>[Math.random(),Math.random(),.22+Math.random()*.78]);
let visible=false,frame=0,last=0;
function weather(t) {
  if(!visible || document.hidden || motion.matches || document.querySelector('dialog[open]')) {frame=0;return;}
  frame=requestAnimationFrame(weather);
  if(t-last<33) return;
  last=t;
  if(air.width!==air.clientWidth || air.height!==air.clientHeight) {
    air.width=air.clientWidth;air.height=air.clientHeight;
  }
  const w=air.width,h=air.height;
  ctx.clearRect(0,0,w,h);
  for(const [a,b,k] of particles){
    const x=((a+t*(slide?-.000039:.000012)*k)%1+1)%1*w;
    if(x<w*.35 && w>760) continue;
    const y=((b+t*(slide?.00073:.000060)*k)%1)*h;
    ctx.globalAlpha=(slide?.19:.46)*k*(.63+.35*Math.sin(4*b+t*.004));
    if(slide){
      ctx.strokeStyle='#d3eaff';ctx.lineWidth=.95*k;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-2*k,y+12*k);ctx.stroke();
    }else{
      ctx.fillStyle='#fff5d3';ctx.beginPath();ctx.arc(x,y,1.3*k,0,Math.PI*2);ctx.fill();
    }
  }
}
function wake(){if(!frame)frame=requestAnimationFrame(weather)}
new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;wake()}).observe(air);
document.addEventListener('visibilitychange',wake);
document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('close',wake));
motion.addEventListener?.('change',wake);
})();
