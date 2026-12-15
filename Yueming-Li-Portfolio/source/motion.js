// Geometry, path following and end-effector control, independent of the renderer.
const Mission = (() => {
  'use strict';
  const {sin,cos,atan2,hypot,PI,abs,min,max}=Math;
  const diff=(a,b)=>atan2(sin(a-b),cos(a-b));
  const clamp=(x,a,b)=>max(a,min(x,b));
  const step=(v,t,s)=>v+clamp(t-v,-s,s);
  const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z);
  const facing=(a,b)=>atan2(a.z-b.z,b.x-a.x);

  // Eight-connected grid with an inflated body footprint. Endpoints stay continuous.
  class NavGrid {
    constructor(world){
      this.w=world;
      this.cols=1+2*Math.floor(4*world.bounds[0]);
      this.rows=1+2*Math.floor(4*world.bounds[1]);
      this.points=Array.from({length:this.cols*this.rows},(_,i)=>{
        const x=(i%this.cols-(this.cols-1)/2)/4,z=(Math.floor(i/this.cols)-(this.rows-1)/2)/4;
        return this.clear(x,z,.42)?{x,z,id:i}:null;
      }).filter(Boolean);
    }
    clear(x,z,r=.37){
      const {bounds,obstacles}=this.w;
      return abs(x)<=bounds[0] && abs(z)<=bounds[1] &&
        !obstacles.some(o=>abs(x-o.x)<o.a+r && abs(z-o.z)<o.b+r);
    }
    direct(a,b){
      const n=Math.ceil(distance(a,b)/.065);
      for(let i=1;i<=n;i++){
        if(!this.clear(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n,.383))return false;
      }
      return true;
    }
    closest(pt,from=false){
      let best=Infinity,found;
      for(const cell of this.points){
        const d=distance(pt,cell);
        if(d<best && (!from || d<.36 || this.direct(pt,cell))){best=d;found=cell}
      }
      return found;
    }
    route(start,finish){
      if(this.direct(start,finish))return [finish];
      const src=this.closest(start,true),dst=this.closest(finish);
      if(!src||!dst)return [];
      // A* with Euclidean edge costs and heuristic; no diagonal corner cuts.
      const available=this.cells??=new Map(this.points.map(q=>[q.id,q]));
      const open=new Set([src]),cost=new Map([[src,0]]),prev=new Map();
      while(open.size){
        let here,score=Infinity;
        for(const q of open){
          const f=cost.get(q)+distance(q,dst);
          if(f<score){score=f;here=q}
        }
        if(here===dst)break;
        open.delete(here);
        for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
          const next=available.get(here.id+i*this.cols+j);
          if(!next||!distance(next,here)||distance(next,here)>.36)continue;
          if(i&&j&&(!available.has(here.id+j)||!available.has(here.id+i*this.cols)))continue;
          const g=cost.get(here)+distance(next,here);
          if(g>=(cost.get(next)??Infinity))continue;
          prev.set(next,here);cost.set(next,g);open.add(next);
        }
      }
      if(!cost.has(dst))return [];
      const raw=[];
      for(let q=dst;q;q=prev.get(q))raw.unshift(q);
      if(this.direct(dst,finish))raw.push(finish);
      const path=[];
      for(let i=0;i<raw.length;){
        let k=raw.length-1;
        while(k>i && !this.direct(path.at(-1)??start,raw[k]))k--;
        path.push(raw[k]);i=k+1;
      }
      return path;
    }
  }

  class Mission {
    constructor(w) {
      this.world=w;
      this.mode=w.mode;
      this.grid=w.grid??=new NavGrid(w);
      this.bot={
        x:w.mode?0:-.98,z:w.mode?8.16:1,
        yaw:w.mode?PI/2:0,phase:0,walk:0,
        arm:{yaw:0,reach:w.mode?.53:.94,lift:w.mode?.86:.74,closed:w.mode===1?1:0}
      };
      this.path=[];this.clock=0;this.index=0;this.holding=w.mode===1;
      this.auto=false;this.done=false;this.waiting=false;this.aligning=false;
      this.action='';this.pause=0;this.tip=0;this.flash=0;this.transition=0;
      this.people=w.people.map(q=>({x:q.x,z:q.z,lane:q.z,speed:q.speed,sign:q.sign,t:q.t}));
      this.restCube=w.mode===0?{...w.pick,y:.55}:{...w.goals.at(-1),y:w.targetHeight};
    }
    get goal(){
      const w=this.world;
      return this.mode?w.goals[this.index]:(this.holding||this.done||this.action==="lift"?w.place:w.pick);
    }
    get station(){return !this.mode||this.index===this.world.goals.length-1}
    get range(){return distance(this.bot,this.goal)}
    get inReach(){return this.station && this.range<=1.15 && this.range>=.48}
    get showArm(){return !this.mode||(!this.done&&this.station&&(this.range<1.42 || !!this.action))}
    get ground(){
      const p=this.bot,c=cos(p.yaw),s=sin(p.yaw),h=this.world.floor;
      const y=(x,z)=>h(p.x+c*x+s*z,p.z-s*x+c*z);
      return (y(.28,0)+y(-.28,0)+y(0,.23)+y(0,-.23))*.25;
    }
    get hand(){
      const p=this.bot,a=p.arm,theta=p.yaw+a.yaw;
      return {x:p.x+cos(theta)*a.reach,z:p.z-sin(theta)*a.reach,y:this.ground+a.lift};
    }
    get error(){
      const hand=this.hand;
      return hypot(distance(hand,this.goal),hand.y-this.world.targetHeight);
    }
    get ready(){return this.station&&!this.done&&!this.action&&this.error<.042}
    cancel(){
      this.path=[];this.auto=false;this.aligning=false;this.pause=0;this.tip=0;
    }
    go(point){
      if(this.action)return;
      this.cancel();
      if(!this.done&&this.station && distance(this.goal,point)<.56){this.align();return}
      this.path=this.grid.route(this.bot,point);
    }
    // Select the nearest free stance from a ring of reachable end-effector poses.
    approach(){
      if(!this.station){this.path=this.grid.route(this.bot,this.goal);return}
      this.aligning=true;
      if(this.inReach){this.path=[];return}
      const p=this.bot,q=this.goal;
      let best=Infinity,stance;
      for(let i=0;i<48;i++){
        const a=i*PI/24;
        const s={x:q.x+.98*cos(a),z:q.z-.98*sin(a)};
        const dy=this.world.targetHeight-this.world.floor(s.x,s.z);
        if(!this.grid.clear(s.x,s.z,.45)||dy<.47||dy>1.06)continue;
        const score=distance(p,s)+(this.mode===1?abs(s.x-q.x)*2:0);
        if(score<best){stance=s;best=score}
      }
      this.path=this.grid.route(p,stance??q);
    }
    align(){
      if(this.done||this.action)return;
      this.cancel();
      this.approach();
    }
    toggleAuto(){
      if(this.auto){this.cancel();return}
      this.cancel();this.auto=true;
      if(!this.action)this.approach();
    }
    adjust(axis,n){
      if(this.action)return;
      this.cancel();this.bot.arm[axis]=n;this.limitHeight();
    }
    limitHeight(){
      const a=this.bot.arm;
      if(a.reach<.58)a.lift=max(a.lift,.795);
      if(this.station&&distance(this.hand,this.goal)<.41){
        a.lift=max(a.lift,this.world.targetHeight-this.ground-.004);
      }
      if(!this.mode && distance(this.hand,this.world.pick)<.4)a.lift=max(a.lift,.55);
      a.lift=clamp(a.lift,.43,1.09);
    }
    grip(){
      if(this.done||this.action)return;
      this.cancel();
      if(!this.ready){this.tip=2.5;return}
      this.beginGrip();
    }
    beginGrip(){
      this.tip=0;this.aligning=false;
      this.action=this.holding?'release':'grasp';
    }
    armStep(dt){
      const p=this.bot,a=p.arm,q=this.goal;
      const level=this.world.targetHeight-this.ground;
      if(this.action==='lift'){
        a.lift=step(a.lift,max(.88,level+.14),dt*.4);
        if(a.lift>=max(.88,level+.14)-.001){
          this.action='';
          if(this.mode||!this.holding)this.complete();
          else if(this.auto)this.approach();
        }
        return;
      }
      if(this.action){
        a.closed=step(a.closed,this.holding?0:1,dt*2.6);
        if(a.closed===0||a.closed===1){
          this.holding=!this.holding;
          if(!this.holding)this.restCube={...q,y:this.world.targetHeight};
          this.action='lift';
        }
        return;
      }
      if(!this.aligning)return;
      if(!this.inReach || level>1.09 || level<.43){
        this.approach();return;
      }
      const aim=diff(facing(p,q),p.yaw);
      const rotate=diff(aim,a.yaw);
      if(abs(rotate)>.01||abs(a.reach-this.range)>.002){
        const clear=max(.84,level+.1);
        if(abs(rotate)>.22||abs(a.reach-this.range)>.12){
          a.lift=step(a.lift,clear,dt*.52);
          if(a.lift<clear-.01)return;
        }
        a.yaw=diff(a.yaw+clamp(rotate,-dt*2.3,dt*2.3),0);
        a.reach=step(a.reach,this.range,dt*.68);
      }else{
        a.yaw=aim;a.reach=this.range;
        a.lift=step(a.lift,level,dt*.39);
        if(this.error<.001){
          this.aligning=false;
          if(this.auto)this.beginGrip();
        }
      }
    }
    complete(){this.done=true;this.cancel()}
    walkPeople(dt){
      const p=this.bot;
      for(const human of this.people){
        // Walk around a stationary robot, then merge back into the crossing lane.
        if(human.x*human.sign>=4.64)human.sign*=-1;
        const gap=abs(human.x-p.x),dz=human.lane-p.z;
        const bypass=clamp((1.65-gap)*1.24,0,1)*max(0,.94-abs(dz));
        if(!human.side && gap<1.6 && abs(dz)<1.1)human.side=human.z<p.z?-1:1;
        if(gap>1.63)human.side=0;
        const other=this.people.find(h=>h!==human&&h.lane===human.lane);
        const split=(other?.sign===-human.sign)?clamp(1.5-abs(other.x-human.x),0,1):0;
        const target=human.lane+(human.side||1)*bypass+.296*human.sign*split;
        let next=step(human.z,target,dt*1.18);
        const x=human.x+human.sign*human.speed*dt;
        if(!this.grid.clear(x,next,.19))next=step(human.z,human.lane,dt);
        const lateral=x-p.x, buffer=.685;
        if(hypot(lateral,next-p.z)<buffer){
          const z=p.z+Math.sqrt(buffer*buffer-lateral*lateral)*(human.side||(human.z<p.z?-1:1));
          if(this.grid.clear(x,z,.18))next=z;
          else human.sign*=-1;
        }
        human.x=x;human.z=next;human.t+=dt*human.speed*5.9;
      }
    }
    tick(dt,mx,mz){
      this.clock+=dt;
      this.tip=max(0,this.tip-dt);
      this.flash=max(0,this.flash-dt);
      this.waiting=false;
      const p=this.bot,a=p.arm;
      this.walkPeople(dt);
      const manual=hypot(mx,mz);
      if(manual>.05 && !this.action)this.cancel();
      const hasInput=manual>.05&&!this.action;
      let length=0;
      if(hasInput||this.path.length){
        let dx=mx,dz=mz,dist=1;
        if(!hasInput){
          const waypoint=this.path[0];dist=distance(p,waypoint);
          dx=(waypoint.x-p.x)/(dist||1);dz=(waypoint.z-p.z)/(dist||1);
        }
        let speed=this.mode===1?1.55:this.mode===2?1.67:1.08;
        // Lift before transport and keep the arm tucked close to the chassis.
        if(a.lift<.79){
          speed=0;
          a.lift=step(a.lift,.84,.57*dt);
        } else {
          a.yaw=step(a.yaw,0,dt*2.2);
          a.reach=step(a.reach,this.mode?.52:.61,dt*.63);
        }
        const turn=diff(atan2(-dz,dx),p.yaw);
        if(dist>.001 && a.lift>=.79)p.yaw=diff(p.yaw+clamp(turn,-dt*4.6,dt*4.6),0);
        speed*=clamp(1.33-abs(turn),.12,1);
        // Yield only for approaching or crossing people in the direction of travel.
        for(const h of this.people){
          const along=(h.x-p.x)*dx+(h.z-p.z)*dz;
          if(along<.012)continue;
          const separation=distance(h,p);
          const upcoming=hypot(h.x+h.sign*h.speed*.28-(p.x+dx*.43),h.z-(p.z+dz*.43));
          if(separation<.84||upcoming<.78){this.waiting=true;speed=0}
          else if(upcoming<1.06)speed=min(speed,.67);
        }
        const stride=min(dist,speed*dt);
        let x=p.x+dx*stride,z=p.z+dz*stride;
        if(!this.grid.clear(x,z)){
          if(this.grid.clear(x,p.z))z=p.z;
          else if(this.grid.clear(p.x,z))x=p.x;
          else {x=p.x;z=p.z}
        }
        if(this.people.some(h=>hypot(h.x-x,h.z-z)<.658)){x=p.x;z=p.z;this.waiting=true}
        length=hypot(p.x-x,p.z-z);p.x=x;p.z=z;
        if(!hasInput&&distance(p,this.path[0])<.008)this.path.shift();
      }else{
        this.armStep(dt);
      }
      p.walk=step(p.walk,min(1,length/dt*1.35),dt*8);
      p.phase=(p.phase+length*PI*2/.752)%(PI*2);
      if(!this.station && this.range<.49){
        this.index++;this.flash=1.25;
        if(this.auto)this.approach();
      }
      if(this.station && this.mode && this.inReach && !this.done && !this.action && !hasInput &&
          !this.path.length&&!this.aligning&&!this.ready && !this.auto && this.tip<=0 && !this.visited){
        this.visited=true;this.aligning=true;
      }
      this.transition=step(this.transition,this.station&&this.range<1.42?1:0,dt*1.7);
    }
  }
  return Mission;
})();
