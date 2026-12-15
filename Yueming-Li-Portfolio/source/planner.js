// This small grid planner demonstrates A*. It does not load a research model.
(() => {
  'use strict';
  const panel = document.querySelector('#planner');
  const launch = document.querySelector('.launch');
  const map = panel.querySelector('#map');
  const flag = panel.querySelector('#flag');
  const robot = panel.querySelector('#robot');
  const route = panel.querySelector('#route');
  const run = panel.querySelector('.run');
  const message = panel.querySelector('[role=status]');
  const width = 720, height = 288, step = 6;
  const columns = width / step + 1, rows = height / step + 1;
  const start = {x: 54, y: 198};
  const goal = {x: 666, y: 120};
  const initial = [[126,24,114,60],[204,132,114,78],[450,66,126,84],[378,210,144,60]];
  const blocks = initial.map(([x,y,w,h],i) => {
    const el = document.createElementNS(map.namespaceURI, 'rect');
    const props = {width:w, height:h, rx:8, tabindex:0, class:'movable', role:'group', 'aria-describedby':'key-tips'};
    for (const [key,val] of Object.entries(props)) el.setAttribute(key,val);
    map.querySelector('#blocks').append(el);
    return {x,y,w,h,el};
  });
  const text = (en,zh) => document.documentElement.lang === 'en' ? en : zh;
  const within = (v,min,max) => Math.min(max, Math.max(min,v));
  const toGrid = x => Math.round(x / step) * step;
  const distance = (a,b) => Math.hypot(b.x - a.x, b.y - a.y);
  const inside = (p,b,padding) => p.x > b.x-padding && p.x < b.x+b.w+padding &&
                                 p.y > b.y-padding && p.y < b.y+b.h+padding;
  const id = p => (p.y / step) * columns + p.x / step;
  const point = n => ({x: (n % columns)*step, y: Math.floor(n/columns)*step});
  const directions = [[1,0],[0,1],[-1,0],[0,-1],[1,1],[-1,1],[-1,-1],[1,-1]];

  // Allow clearance for the robot. A diagonal move must pass both side cells.
  function findRoute() {
    const count = columns * rows, source = id(start), target = id(goal);
    const state = new Uint8Array(count); // 0 unseen, 1 frontier, 2 settled, 3 blocked
    const prev = new Int32Array(count);
    const cost = new Float64Array(count).fill(Infinity);
    const score = new Float64Array(count);
    const frontier = [source];
    for (let i=0; i<count; i++) {
      const p = point(i);
      if (p.x<18 || p.y<18 || p.x>width-18 || p.y>height-18 || blocks.some(b=>inside(p,b,18))) state[i] = 3;
    }
    state[source] = 1;
    cost[source] = 0;
    while (frontier.length) {
      let best = 0;
      for (let i=1; i<frontier.length; i++) {
        if (score[frontier[i]] < score[frontier[best]]) best = i;
      }
      const n = frontier[best];
      frontier[best] = frontier[frontier.length-1];
      frontier.pop();
      if (n === target) {
        const path = [];
        for (let k=n; k!==source; k=prev[k]) path.push(point(k));
        return [start,...path.reverse()];
      }
      state[n] = 2;
      for (const [dx,dy] of directions) {
        const next = n + dx + dy*columns;
        if (state[next] >= 2) continue;
        if (dx && dy && (state[n+dx]===3 || state[n+dy*columns]===3)) continue;
        const trial = cost[n] + step * (dx && dy ? Math.SQRT2 : 1);
        if (trial >= cost[next]) continue;
        prev[next] = n;
        cost[next] = trial;
        score[next] = trial + distance(point(next),goal);
        if (!state[next]) frontier.push(next);
        state[next] = 1;
      }
    }
    return [];
  }
  // Skip unnecessary waypoints only if the full straight segment is safe.
  function clear(a,b) {
    const samples = Math.ceil(distance(a,b)/2);
    for (let i=0; i<=samples; i++) {
      if (blocks.some(box=>inside(interpolate(a,b,i/samples),box,18))) return false;
    }
    return true;
  }
  function interpolate(a,b,t) { return {x:a.x+(b.x-a.x)*t, y:a.y+(b.y-a.y)*t}; }
  const xy = p => p.x + ' ' + p.y;
  function routeData(points) {
    if (!points.length) return '';
    const corners = [points[0]];
    for (let i=0; i<points.length-1;) {
      let j=points.length-1;
      while (j > i+1 && !clear(points[i], points[j])) j--;
      corners.push(points[j]);
      i=j;
    }
    let d = 'M' + xy(start);
    for (let i=1; i<corners.length-1; i++) {
      const a=corners[i-1], b=corners[i], c=corners[i+1];
      let radius=Math.min(42,distance(a,b)*.45,distance(b,c)*.45);
      while (radius>0.5) {
        const from=interpolate(b,a,radius/distance(a,b)), to=interpolate(b,c,radius/distance(b,c));
        let safe=true;
        for (let k=1; k<32 && safe; k++) {
          const t=k/32;
          const p=interpolate(interpolate(from,b,t),interpolate(b,to,t),t);
          safe=!blocks.some(box=>inside(p,box,16));
        }
        if (safe) {
          d+=' L'+xy(from)+' Q'+xy(b)+' '+xy(to);
          break;
        }
        radius/=2;
      }
      if (radius<=.5) d+=' L'+xy(b);
    }
    return d+' L'+xy(goal);
  }

  let state='ready', length=0, progress=0, frame=0, lastTime=0;
  function show(next) {
    const statuses = {
      ready: ['Route ready','路线已生成'], blocked: ['No route · Move a block','无法通过，请移动障碍物'],
      running: ['Moving','行进中'], paused: ['Paused','已暂停'], finished: ['Goal reached','已到达终点']
    };
    const labels = {running:['Pause','暂停'], paused:['Resume','继续'], finished:['Replay','重播']};
    state=next;
    message.textContent = text(...statuses[next]);
    run.disabled = next==='blocked';
    run.querySelector('use').setAttribute('href',next==='running'?'#pause':'#play');
    run.querySelector('span').textContent=text(...(labels[next] || ['Run','运行']));
  }
  function drawRobot() {
    const p=length ? route.getPointAtLength(progress) : start;
    const prev=length ? route.getPointAtLength(Math.max(0,progress-1)) : start;
    const next=length ? route.getPointAtLength(Math.min(progress+1,length)) : goal;
    const angle=Math.atan2(next.y-prev.y,next.x-prev.x)*180/Math.PI;
    robot.setAttribute('transform','translate('+xy(p)+') rotate('+angle+')');
  }
  function replan() {
    cancelAnimationFrame(frame);
    blocks.forEach((b,i)=>{
      b.el.setAttribute('x',b.x);
      b.el.setAttribute('y',b.y);
      b.el.setAttribute('aria-label',text('Obstacle '+(i+1),'障碍物 '+(i+1))+' ('+b.x+', '+b.y+')');
    });
    flag.setAttribute('transform','translate('+xy(goal)+')');
    flag.setAttribute('aria-label',text('Goal','终点')+' ('+goal.x+', '+goal.y+')');
    const d=routeData(findRoute());
    route.setAttribute('d',d);
    length=d ? route.getTotalLength() : 0;
    progress=0;
    drawRobot();
    show(length ? 'ready':'blocked');
  }
  function reset() {
    blocks.forEach((b,i)=>{[b.x,b.y]=initial[i];});
    Object.assign(goal,{x:666,y:120});
    replan();
  }
  function advance(time) {
    if (state!=='running') return;
    progress=Math.min(length, progress+Math.min(60,time-lastTime)*.175);
    lastTime=time;
    drawRobot();
    if (progress>=length) show('finished');
    else frame=requestAnimationFrame(advance);
  }
  run.addEventListener('click',()=>{
    if (state==='running') {
      cancelAnimationFrame(frame);
      show('paused');
      return;
    }
    if (state==='finished') progress=0;
    lastTime=performance.now();
    show('running');
    frame=requestAnimationFrame(advance);
  });

  // Keep the start and goal clear, even when a wall splits the scene.
  function move(object,x,y) {
    const pos=object===goal ?
      {x:within(toGrid(x),18,690), y:within(toGrid(y),36,270)} :
      {x:within(toGrid(x),0,width-object.w), y:within(toGrid(y),0,height-object.h)};
    if (pos.x===object.x && pos.y===object.y) return;
    if (object===goal) {
      if (distance(start,pos)<30 || blocks.some(b=>inside(pos,b,18))) return;
    } else {
      const box={...object,...pos};
      if (inside(goal,box,18) || inside(start,box,18)) return;
      if (blocks.some(b=>b!==object && box.x<b.x+b.w && box.x+box.w>b.x &&
                        box.y<b.y+b.h && box.y+box.h>b.y)) return;
    }
    Object.assign(object,pos);
    replan();
  }
  const coordinates = event => new DOMPoint(event.clientX,event.clientY).matrixTransform(map.getScreenCTM().inverse());
  const item = node => blocks.find(b=>b.el===node) || goal;
  let drag;
  map.addEventListener('pointerdown',event=>{
    if (drag || event.button!==0 || !event.isPrimary) return;
    const p=coordinates(event);
    const handle=event.target.closest('.movable');
    const object=item(handle);
    if (!handle) move(goal,p.x,p.y);
    drag={object, id:event.pointerId, x:handle?p.x-object.x:0, y:handle?p.y-object.y:0};
    map.setPointerCapture(event.pointerId);
  });
  map.addEventListener('pointermove',event=>{
    if (event.pointerId!==drag?.id) return;
    const p=coordinates(event);
    move(drag.object,p.x-drag.x,p.y-drag.y);
  });
  map.addEventListener('lostpointercapture',()=>{drag=null;});
  map.addEventListener('keydown',event=>{
    const dir={ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowRight:[1,0],ArrowDown:[0,1]}[event.key];
    if (!dir) return;
    event.preventDefault();
    const object=item(event.target);
    move(object,object.x+dir[0]*step,object.y+dir[1]*step);
  });
  panel.querySelector('.reset').addEventListener('click',reset);
  panel.addEventListener('enter', reset);
  panel.addEventListener('leave',()=>{cancelAnimationFrame(frame);drag=null;});
})();
