(() => {
  'use strict';
  const $=s=>document.querySelector(s);
  const tt=(en,zh)=>document.documentElement.lang==='en'?en:zh;
  const {sin,cos,min,max,hypot,PI}=Math;
  const clamp=(n,low,high)=>min(high,max(low,n));
  const dialog=$('#demo'),launch=$('.launch'),sim=$('.sim'),planner=$('#planner');
  const stage=$('#stage'),radar=$('#radar'),arm=$('#arm'),stick=$('.stick');
  const auto=$('.auto'),grip=$('.grip'),align=$('.align'),views=$('.camera');
  const bars=['yaw','reach','lift'].map(id=>({
    slider:$('#'+id),value:$('output[for="'+id+'"]'),id,scale:id==='yaw'?180/PI:100
  }));
  const tabs=[...document.querySelectorAll('[data-scene]')];
  const keys=new Set(),worlds=[],pad={x:0,z:0};
  let mode=-1,m,w,cam,renderer,raf=0,prev=0,software=false,disabled=false;
  let az=0,el=0,zoom=1,overview=false,pan=null,padId=null,quality=1,slow=0;
  const write=(node,value)=>{if(node.textContent!==value)node.textContent=value};
  function size(){
    if(!renderer||sim.hidden||!dialog.open)return;
    const width=max(stage.clientWidth,1),height=max(stage.clientHeight,1);
    const limit=(software?478000:2050000)*quality;
    const scale=min(devicePixelRatio||1,Math.sqrt(limit/(width*height)));
    cam.aspect=width/height;
    renderer.setSize(Math.round(width*scale),Math.round(height*scale),false);
  }
  function initGraphics(){
    if(renderer)return;
    const gl=stage.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'});
    if(!gl)throw new Error('WebGL 2 unavailable');
    const info=gl.getExtension('WEBGL_debug_renderer_info');
    software=!!info && /swiftshader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
    renderer=new THREE.WebGLRenderer({canvas:stage,context:gl,antialias:true});
    renderer.shadowMap.enabled=!software;
    renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    cam=new THREE.PerspectiveCamera(49,1,.025,122);
  }
  function moveCamera(){
    const p=m.bot,level=m.ground;
    const portrait=cam.aspect<1;
    const d=cam.aspect<1?1.39:.99;
    const heading=az+(mode?m.transition*(mode===1?-.65:.48):0);
    let focusX=p.x+(mode?0:.33);
    let focusZ=p.z-(mode?.68:0);
    let focusY=level+(mode?.79:.78);
    let tilt=el,dist=(mode?4.06:3.14)*zoom*d;
    if(mode && m.transition>0){
      focusX+=m.transition*(m.goal.x-p.x)*.48;
      focusZ+=m.transition*(.68+.48*(m.goal.z-p.z));
      dist-=m.transition*.64;
    }
    cam.fov=portrait?54:49;
    if(overview){
      dist=(mode?10.2:3.98)*(portrait?1.22:1);
      focusX=p.x;focusZ=p.z;tilt=1.39;
      if(!mode){dist=3.86;focusY=.39;cam.fov=portrait?94:77}
    }
    // Keep the orbit camera inside the workshop when driving up to a wall.
    const dy=dist*sin(tilt),dx=sin(heading)*dist*cos(tilt),dz=cos(heading)*dist*cos(tilt);
    if(!mode){
      focusX=clamp(focusX,-4.86,4.86);focusZ=clamp(focusZ,-4.86,4.86);
      cam.position.set(clamp(focusX+dx,-6.18,6.18),min(4.39,focusY+dy),clamp(focusZ+dz,-6.18,6.18));
    }else{
      const cx=focusX+dx,cz=focusZ+dz;
      cam.position.set(cx,max(focusY+dy,w.floor(cx,cz)+.66),cz);
    }
    cam.lookAt(focusX,focusY,focusZ);
    cam.updateProjectionMatrix();
  }
  function drawRadar(){
    const c=radar.getContext('2d'),p=m.bot;
    const angle=az+m.transition*(mode===1?-.65:.48),k=overview?8:12.7;
    c.clearRect(0,0,260,260);
    c.save();c.translate(130,130);
    c.beginPath();c.arc(0,0,128,0,2*PI);c.clip();
    for(const r of [43,86,125]){
      c.strokeStyle='#edf6ff36';c.lineWidth=1.5;
      c.beginPath();c.arc(0,0,r,0,PI*2);c.stroke();
    }
    c.rotate(angle);
    c.fillStyle='#99adbc69';
    for(const o of w.obstacles)c.fillRect((o.x-p.x-o.a)*k,(o.z-p.z-o.b)*k,2*o.a*k,2*o.b*k);
    c.lineWidth=3;c.strokeStyle='#acbdcf88';
    c.strokeRect((-p.x-w.bounds[0])*k,(-p.z-w.bounds[1])*k,w.bounds[0]*2*k,w.bounds[1]*2*k);
    for(const h of m.people){
      c.beginPath();c.fillStyle='#e3efff';c.arc((h.x-p.x)*k,(h.z-p.z)*k,4.9,0,2*PI);c.fill();
    }
    if(m.path.length){
      c.beginPath();c.moveTo(0,0);c.strokeStyle='#ffa150';c.lineWidth=3;
      for(const q of m.path)c.lineTo((q.x-p.x)*k,(q.z-p.z)*k);
      c.setLineDash([7,4]);c.stroke();c.setLineDash([]);
    }
    const factor=min(k,111/max(.01,m.range)),x=(m.goal.x-p.x)*factor,z=(m.goal.z-p.z)*factor;
    c.fillStyle=c.strokeStyle=m.done?'#65f1a7':'#ff7514';
    c.beginPath();c.arc(x,z,7,0,PI*2);c.fill();
    c.beginPath();c.arc(x,z,11.5+2*sin(m.clock*5),0,PI*2);c.stroke();
    c.rotate(-p.yaw);c.fillStyle='#fff';c.strokeStyle='#0a1118';c.lineWidth=2;
    c.beginPath();c.moveTo(15,0);c.lineTo(-11,11);c.lineTo(-6,0);c.lineTo(-11,-11);c.closePath();c.fill();c.stroke();c.restore();
  }
  const titles=[
    [tt=>tt('Pick up the orange cube','抓取橙色方块'),tt=>tt('Place the cube on the ring','将方块放进光圈')],
    [tt=>tt('Deliver the parcel','穿过人群递送包裹')],
    [tt=>tt('1 / 3  Cross the bridge','1 / 3  通过木桥'),tt=>tt('2 / 3  Climb the stairs','2 / 3  登上台阶'),tt=>tt('3 / 3  Retrieve the sample','3 / 3  抓取山顶样本')]
  ];
  function hud(){
    const active=m.showArm;
    arm.hidden=!active;radar.hidden=active;
    $('.viewport').classList.toggle('has-arm',active);
    $('.objective').classList.toggle('done',m.done);
    const title=m.done?tt('Mission complete','任务完成'):titles[mode][mode?m.index:+m.holding](tt);
    const distance=m.range.toFixed(1)+' m';
    let note=tt('Follow the orange beacon','前往橙色光标')+' · '+distance;
    if(mode===1)note=tt('Find the person waving in orange','前往穿橙色衣服、正在招手的人身边')+' · '+distance;
    if(active){
      if(m.range>1.15)note=tt('Move closer or press Align','走近目标，或按「对准」自动靠近')+' · '+distance;
      else if(m.ready)note=m.holding?tt('On target. Press Release.','已对准，按「放下」'):tt('On target. Press Grip.','已对准，按「抓取」');
      else note=tt('Adjust the arm or press Align.','调整机械臂，或按「对准」');
      if(m.tip>0)note=tt('Align the jaws with the target first.','请先将夹爪对准目标');
      if(m.aligning)note=m.path.length?tt('Moving into reach…','正在靠近目标…'):tt('Aligning the gripper…','正在对准夹爪…');
      if(m.action)note=({grasp:tt('Closing the gripper…','正在抓取…'),release:tt('Opening the gripper…','正在放下…'),lift:tt('Raising the arm…','正在抬起机械臂…')})[m.action];
    }
    if(m.waiting)note=tt('Yielding to pedestrians','正在礼让行人')+' · '+distance;
    if(m.done)note=[tt('The cube is on the second platform.','方块已放至第二个平台'),tt('The parcel is on the collection desk.','包裹已放到收件台'),tt('Sample secured at the summit.','山顶样本已抓取')][mode];
    write($('.objective strong'),title);write($('.objective span'),note);
    write($('.auto span'),m.done?tt('Replay','重新演示'):m.auto?tt('Stop','停止演示'):tt('Autopilot','自动演示'));
    write($('.camera span'),overview?tt('Follow','跟随'):tt('Overview','俯视'));
    auto.setAttribute('aria-pressed',String(m.auto));
    if(active){
      for(const {slider,value,id,scale} of bars){
        const n=Math.round(m.bot.arm[id]*scale);
        if(+slider.value!==n)slider.value=n;
        write(value,n+(id==='yaw'?'°':' cm'));
        slider.disabled=!!m.action;
      }
      write($('.grip span'),m.holding?tt('Release','放下'):tt('Grip','抓取'));
      grip.classList.toggle('ready',m.ready);
      grip.disabled=align.disabled=m.done||!!m.action;
    }else drawRadar();
  }
  function avoidOcclusion(){
    if(mode!==1)return;
    const p=m.bot,c=cam.position,dx=c.x-p.x,dz=c.z-p.z,len=hypot(dx,dz);
    for(const actor of w.people){
      const x=actor.base.position.x-p.x,z=actor.base.position.z-p.z;
      const t=clamp((x*dx+z*dz)/(len*len||1),0,1);
      const gap=hypot(x-dx*t,z-dz*t);
      const height=.63+(c.y-.63)*t;
      const alpha=clamp(.13+max(0,gap-.36,height-1.78,.49-len*t)*2.8,.13,1);
      if(alpha>=1&&!actor.surface)continue;
      if(!actor.surface){
        const copies=new Map();
        actor.base.traverse(o=>{
          if(!o.isMesh||o.material.transparent)return;
          if(!copies.has(o.material))copies.set(o.material,o.material.clone());
          o.material=copies.get(o.material);
        });
        actor.surface=[...copies.values()];
      }
      for(const mat of actor.surface){
        if(mat.transparent!==(alpha<1)){
          mat.transparent=alpha<1;mat.depthWrite=alpha===1;mat.needsUpdate=true;
        }
        mat.opacity=alpha;
      }
    }
  }
  function paint(){
    const p=m.bot,q=m.goal,clock=m.clock;
    if(w.mirror)w.mirror.visible=quality>.76;
    if(w.river)w.river.offset.x=(clock*.096)%1;
    w.robot.pose(p,w.floor);
    if(mode===1){
      w.people.forEach((actor,i)=>{
        const h=m.people[i];
        actor.base.position.set(h.x,0,h.z);
        actor.base.rotation.y=h.sign>0?0:PI;
        actor.pose(h.t,1,false);
      });
      w.recipient.pose(clock,0,true);
    }
    const cube=m.holding?m.hand:m.restCube;
    w.cube.position.set(cube.x,cube.y,cube.z);
    w.cube.rotation.y=m.holding?p.yaw+p.arm.yaw:0;
    const pin=w.marker;
    const pad=mode===0?w.place:q;
    const level=m.station?w.targetHeight-.064:w.floor(q.x,q.z)+.024;
    pin.g.position.set(pad.x,level,pad.z);
    pin.g.visible=!m.done;
    const scale=mode===0?.366:m.showArm?.51:1;
    pin.g.scale.set(scale,m.showArm?.065:1,scale);
    pin.ring.scale.setScalar(1+.067*sin(clock*4));
    pin.tower.material.opacity=.3+.12*sin(clock*4);
    pin.light.intensity=m.showArm?.37:2;
    const last=m.path.at(-1);
    w.ping.visible=!!last&&!m.auto&&!m.aligning;
    if(last)w.ping.position.set(last.x,w.floor(last.x,last.z)+.046,last.z);
    moveCamera();avoidOcclusion();hud();renderer.render(w.scene,cam);
  }
  function loop(t){
    if(!dialog.open || sim.hidden || disabled)return;
    const elapsed=prev?max(0,(t-prev)/1000):0;prev=t;
    if(elapsed>.076)slow++;else slow=max(0,slow-1);
    if(slow>12&&quality>(software?.71:.52)){quality*=.74;size();slow=0}
    let dt=document.hidden?0:min(.34,elapsed);
    let mx=pad.x+(keys.has('d')||keys.has('arrowright'))-(keys.has('a')||keys.has('arrowleft'));
    let mz=pad.z+(keys.has('s')||keys.has('arrowdown'))-(keys.has('w')||keys.has('arrowup'));
    const angle=az+(mode?m.transition*(mode===1?-.65:.48):0),n=max(1,hypot(mx,mz));
    const dx=(mx*cos(angle)+mz*sin(angle))/n,dz=(-mx*sin(angle)+mz*cos(angle))/n;
    while(dt>0){
      const delta=min(dt,1/60);
      m.tick(delta,dx,dz);
      dt-=delta;
    }
    paint();raf=requestAnimationFrame(loop);
  }
  function reset(){
    clearInputs();
    m=new Mission(w);
    az=mode===2?.42:mode===1?-.305:.32;
    el=mode===2?.254:mode===1?.355:.235;
    zoom=1;overview=false;prev=0;slow=0;
    stage.setAttribute('aria-label',tt('Robot simulation. Use WASD or arrow keys to move.','机器狗仿真，请用 WASD 或方向键移动。'));
    paint();
  }
  function leave(){
    clearInputs();cancelAnimationFrame(raf);
    if(mode===3)planner.dispatchEvent(new Event('leave'));
  }
  function selectScene(next){
    leave();mode=disabled?3:next;
    sim.hidden=mode===3;planner.hidden=!sim.hidden;
    tabs.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===mode)));
    if(mode===3){
      planner.dispatchEvent(new Event('enter'));
    }else{
      try{
        initGraphics();size();
        const reflect=!software&&!!renderer.getContext().getExtension('EXT_color_buffer_float');
        w=worlds[mode]??=buildWorld(mode,reflect);
        reset();raf=requestAnimationFrame(loop);
      }catch(err){
        disabled=true;
        $('#unsupported').hidden=false;
        tabs.slice(0,3).forEach(tab=>tab.disabled=true);
        console.warn(err.message);
        selectScene(3);
      }
    }
  }
  tabs.forEach((tab,i)=>tab.addEventListener('click',()=>{if(mode!==i)selectScene(i)}));
  launch.hidden=false;
  launch.addEventListener('click',()=>{
    dialog.showModal();
    selectScene(Number(launch.dataset.mode));
  });
  $('.close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{leave();mode=-1});
  $('.restart').onclick=reset;
  auto.onclick=()=>{clearInputs();if(m.done)reset();m.toggleAuto();hud()};
  views.onclick=()=>{overview=!overview;hud()};
  align.onclick=()=>{clearInputs();m.align();hud()};
  grip.onclick=()=>{clearInputs();m.grip();hud()};
  bars.forEach(({slider,id,scale})=>{
    slider.oninput=()=>{m.adjust(id,Number(slider.value)/scale);hud()};
  });
  // A fast tap after a touch drag can lose its synthetic click. Activate once on
  // touchend and cancel the compatibility event, leaving native keyboard clicks intact.
  const touches=new Map();
  dialog.addEventListener('touchstart',e=>{
    const button=e.target.closest('button');
    if(!button||button.disabled)return;
    for(const t of e.changedTouches)touches.set(t.identifier,{button,x:t.clientX,y:t.clientY});
  },{passive:true});
  dialog.addEventListener('touchcancel',()=>touches.clear());
  dialog.addEventListener('touchend',e=>{
    for(const t of e.changedTouches){
      const start=touches.get(t.identifier);
      touches.delete(t.identifier);
      if(!start||!e.cancelable||start.button.disabled)continue;
      const {x,y,button}=start;
      if(hypot(x-t.clientX,y-t.clientY)>13)continue;
      if(!button.contains(document.elementFromPoint(t.clientX,t.clientY)))continue;
      e.preventDefault();
      button.click();
    }
  },{passive:false});
  function stopPad(){
    pad.x=pad.z=0;padId=null;stick.firstElementChild.style.transform='';
  }
  function clearInputs(){keys.clear();stopPad();pan=null;prev=0}
  addEventListener('blur',clearInputs);
  document.addEventListener('visibilitychange',clearInputs);
  new ResizeObserver(size).observe(stage);
  dialog.addEventListener('keydown',e=>{
    const key=e.key.toLowerCase();
    if(sim.hidden||e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.target.tagName==='INPUT' && key.startsWith('arrow'))return;
    if(['w','a','s','d','arrowup','arrowleft','arrowdown','arrowright'].includes(key)){
      e.preventDefault();keys.add(key);
    }
  });
  document.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
  function steer(e){
    if(e.pointerId!==padId)return;
    const box=stick.getBoundingClientRect();
    const dx=e.clientX-box.left-box.width/2,dz=e.clientY-box.top-box.height/2;
    const radius=box.width*.31,n=max(radius,hypot(dx,dz));
    pad.x=dx/n;pad.z=dz/n;
    stick.firstElementChild.style.transform='translate('+pad.x*radius+'px,'+pad.z*radius+'px)';
  }
  stick.onpointerdown=e=>{padId=e.pointerId;stick.setPointerCapture(e.pointerId);steer(e)};
  stick.onpointermove=steer;
  stick.onlostpointercapture=stopPad;
  stage.onpointerdown=e=>{
    if(pan||e.button!==0)return;
    stage.focus({preventScroll:true});
    pan={id:e.pointerId,x:e.clientX,y:e.clientY,az,el,drag:false};
    stage.setPointerCapture(e.pointerId);
  };
  stage.onpointermove=e=>{
    if(pan?.id!==e.pointerId)return;
    const x=e.clientX-pan.x,y=e.clientY-pan.y;
    if(!pan.drag && hypot(x,y)<5)return;
    pan.drag=true;
    az=pan.az-x*.007;
    if(!overview)el=clamp(pan.el+y*.005,.07,1.27);
  };
  function tap(e){
    const b=stage.getBoundingClientRect();
    const ray=new THREE.Raycaster();
    ray.setFromCamera({x:(e.clientX-b.left)/b.width*2-1,y:1-(e.clientY-b.top)/b.height*2},cam);
    const v=new THREE.Vector3();
    if(!m.done&&m.station){
      v.set(m.goal.x,w.targetHeight,m.goal.z);
      if(ray.ray.distanceToPoint(v)<.48){m.align();return}
    }
    // Trace against the same height field that drives foot placement, including the bridge.
    for(let i=.08;i<=38;i+=.04){
      ray.ray.at(i,v);
      if(v.y<=w.floor(v.x,v.z)+.01){m.go({x:v.x,z:v.z});return}
    }
  }
  stage.onpointerup=e=>{
    if(pan?.id===e.pointerId&&!pan.drag)tap(e);
    pan=null;
  };
  stage.onlostpointercapture=()=>pan=null;
  stage.addEventListener('wheel',e=>{
    e.preventDefault();if(overview)return;
    zoom=clamp(zoom*Math.exp(e.deltaY*.0012),.58,1.77);
  },{passive:false});
  stage.addEventListener('webglcontextlost',e=>{
    e.preventDefault();disabled=true;$('#unsupported').hidden=false;
    if(dialog.open)selectScene(3);
  });
  stage.addEventListener('webglcontextrestored',()=>{
    disabled=false;$('#unsupported').hidden=true;tabs.forEach(tab=>tab.disabled=false);
  });
})();
