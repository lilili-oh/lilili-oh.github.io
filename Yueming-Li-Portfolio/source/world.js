// Three local scenes, all dimensions expressed in metres.
const buildWorld = (() => {
  'use strict';
  const T=THREE, {group,at,box,oval,drum,shape,paint,lit,glow,shade,texture,fuse,val}=RobotKit;
  const PI=Math.PI;
  let seed=7238;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const graphite=paint(0x252e37,.39),trim=paint(0x8996a0,.58),black=paint(0x131a21,.33),amber=paint(0xff6708,.41);
  const bright=lit(0xffefd9), gold=lit(0xff8e2a);
  function paving(rock,lab) {
    const tex=texture(512,(ctx,n)=>{
      const img=ctx.createImageData(n,n);
      const levels=[2,4,8,16,32,64,128,256].map(k=>Float32Array.from({length:k*k},()=>random()-.5));
      for(let y=0;y<n;y++)for(let x=0;x<n;x++){
        let v=0;
        levels.forEach((grid,i)=>{
          const k=2<<i, u=x*k/n, w=y*k/n, a=u%1, b=w%1;
          const l=Math.floor(u), r=(l+1)%k, row=Math.floor(w)*k, next=(row+k)%(k*k);
          v+=((grid[row+l]*(1-a)+grid[row+r]*a)*(1-b)+(grid[next+l]*(1-a)+grid[next+r]*a)*b)/(1+i*.27);
        });
        const tone=rock ? 112+v*59+random()*57 : (lab?79:101)+v*24+random()*16;
        const j=(x+y*n)*4;
        img.data[j]=tone+(rock?9:-4);
        img.data[j+1]=tone+(rock?0:2);
        img.data[j+2]=tone+(rock?-12:8);
        img.data[j+3]=255;
      }
      ctx.putImageData(img,0,0);
      if(!rock) {
        for(let y=0;y<n;y+=128)for(let x=0;x<n;x+=lab?128:256) {
          ctx.fillStyle='rgba(0,0,0,'+random()*.1+')';
          ctx.fillRect(x,y,lab?128:256,128);
          ctx.strokeStyle='#0a0d1490';ctx.lineWidth=1.6;ctx.strokeRect(x,y,lab?128:256,128);
          ctx.strokeStyle='#e6dfd533';ctx.lineWidth=.8;ctx.strokeRect(x+1.5,y+1.5,lab?125:253,125);
          if(lab)for(let side of [5,123])for(let top of [5,123]){
            ctx.fillStyle='#24282e';ctx.beginPath();ctx.arc(x+side,y+top,1.15,0,PI*2);ctx.fill();
          }
        }
      }
    });
    tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(9,9);tex.anisotropy=4;
    return new T.MeshStandardMaterial({map:tex,bumpMap:tex,bumpScale:rock?.095:.025,metalness:rock?.03:.26,roughness:rock?.78:lab?.37:.31});
  }
  function platform(shell,x,z,w,h,d) {
    const g=group(shell,x,0,z);
    box(g,black,0,.055,0,w*.93,.11,d*.93,.025);
    box(g,graphite,0,h/2,0,w,h-.035,d,.033);
    box(g,trim,0,h-.026,0,w,.052,d,.019);
    box(g,graphite,0,h-.004,0,w-.06,.01,d-.06);
    for(const i of [-1,1]) for(const j of [-1,1]){
      box(g,amber,i*(w*.5-.024),h-.084,j*(d*.5-.024),.052,.132,.052,.011);
      drum(g,black,i*(w*.5-.065),h+.002,j*(d*.5-.065),.013,.006);
    }
    for(const i of [-1,1]){
      box(g,black,0,h-.166,i*d*.5,w*.25,.055,.012,.005);
      box(g,trim,0,h-.166,i*d*.51,w*.18,.013,.015);
    }
  }
  function rigLighting(scene,mode) {
    const lab=mode===0,plaza=mode===1;
    const sky=new T.HemisphereLight(plaza?0xc8dcff:0xdce8ff,lab?0x8c735e:0x927765,lab?1.1:1.58);
    scene.add(sky);
    const light=at(scene,new T.DirectionalLight(lab?0xffecd5:plaza?0xffd19b:0xffe3b0,lab?2.05:plaza?1.87:2.7),lab?4:-8,10,lab?-4:-9);
    light.castShadow=true;const k=lab?7:15;
    Object.assign(light.shadow.camera,{left:-k,right:k,top:k,bottom:-k,far:56});
    light.shadow.mapSize.set(1024,1024); light.shadow.normalBias=.016;light.shadow.bias=-.00035;
    at(scene,new T.DirectionalLight(0xb2d0ff,lab?1.24:.72),-4,4,4);
  }
  function skyline(scene,city) {
    const image=document.getElementById('horizons');
    // Some browsers isolate images opened from different local files. In that
    // case use a procedural sky. The standalone HTML carries a data URI.
    let texture;
    if(location.protocol==='file:'&&!image.src.startsWith('data:')){
      const canvas=document.createElement('canvas');canvas.width=8;canvas.height=512;
      const ctx=canvas.getContext('2d'),grad=ctx.createLinearGradient(0,0,0,512);
      ['#486489','#d9e4f0','#374f66','#182c52','#4973b6','#f8ac91','#303b56'].forEach((color,i)=>
        grad.addColorStop([0,.26,.49,.5,.78,.92,1][i],color));
      ctx.fillStyle=grad;ctx.fillRect(0,0,8,512);texture=new T.CanvasTexture(canvas);
    }else{
      texture=new T.Texture(image);
      if(!image.complete)image.addEventListener('load',()=>texture.needsUpdate=true,{once:true});
    }
    texture.colorSpace=T.SRGBColorSpace;
    texture.wrapS=T.MirroredRepeatWrapping;texture.repeat.set(3,.484);
    texture.offset.y=city?.008:.508;
    texture.needsUpdate=true;
    const shell=new T.CylinderGeometry(55,55,73,80,1,true);
    const wall=new T.Mesh(shell,new T.MeshBasicMaterial({map:texture,fog:false,side:T.BackSide}));
    at(scene,wall,0,city?22:-3,0);
    wall.rotation.y=-PI*.36;
  }
  function pin(scene) {
    const g=group(scene);
    const ring=shape(g,new T.TorusGeometry(.46,.018,8,64),lit(0xffb93d),0,.04,0);
    ring.rotation.x=PI/2;
    const inner=shape(g,new T.TorusGeometry(.39,.008,6,64),gold,0,.039,0);
    inner.rotation.x=PI/2;
    shade(g,0,.035,0,2.3,2.3,0xff6205,.95);
    const beam=texture(64,(c,s)=>{
      const l=c.createLinearGradient(0,0,0,s);l.addColorStop(0,'#ffffff00');l.addColorStop(1,'#ffffffe9');
      c.fillStyle=l;c.fillRect(0,0,s,s);
    });
    const material=new T.MeshBasicMaterial({map:beam,blending:T.AdditiveBlending,color:0xff7c19,side:T.DoubleSide,transparent:true,depthWrite:false,opacity:.35});
    const tower=shape(g,new T.CylinderGeometry(.115,.115,2.7,12,1,true),material,0,1.35,0);
    tower.castShadow=false;
    const spark=glow(g,0,.07,0,.81);
    const light=at(g,new T.PointLight(0xff6808,2,2),0,.28,0);
    return {g,tower,ring,inner,spark,light};
  }
  function lab(w) {
    const {scene,solid,obstacle}=w;
    scene.background=new T.Color(0x151d24);
    for(let i=0;i<4;i++){
      const side=group(solid);side.rotation.y=i*PI/2;
      box(side,0x283039,0,3,-7,14,6,.25);
      for(let j=-6;j<=6;j+=3) {
        box(side,0x3a424a,j,2,-6.83,2.935,4.06,.09);
        box(side,graphite,j,1.9,-6.684,2.6,3.4,.11);
        box(side,black,j-1.45,3,-6.7,.16,6,.28);
        box(side,black,j,2.96,-6.56,1.43,.121,.14);
        box(side,i%2?bright:gold,j,2.96,-6.481,1.3,.054,.04);
        box(side,black,j,.18,-6.55,.78,.25,.18,.03);
        box(side,bright,j,.2,-6.455,.65,.117,.024);
        const vx=-6.41*Math.sin(side.rotation.y)+j*Math.cos(side.rotation.y), vz=-6.41*Math.cos(side.rotation.y)-j*Math.sin(side.rotation.y);
        glow(scene,vx,.22,vz,1.41,0xff9738,.8);
        shade(scene,vx*.917,.012,vz*.917,1.25,1.25,0xff8735,.34);
        for(let n=0;n<4;n++) box(side,black,j,2.04+.073*n,-6.61,.8,.02,.05);
      }
      for(let j=-5;j<5;j+=.62)box(side,0xe68a1b,j,.009,-5.48,.28,.012,.15).rotation.y=.54;
      box(side,trim,0,.01,-5.62,11.25,.005,.017);
      box(side,graphite,0,4.1,-6.2,14,.5,.43);
    }
    for(let n=-4;n<=4;n+=2) {
      box(solid,black,n,4.7,0,.24,.2,14);box(solid,bright,n,4.59,0,.1,.04,9.4);
    }
    box(solid,0x151b22,0,5,0,15,.3,15);
    for(const side of [-1,1]) {
      for(let j=0;j<4;j++)platform(solid,side*(3.4+j*.64),-5.84,.61,.57+.28*(j%3),.65);
      for(let j=0;j<3;j++)platform(solid,side*5.9,j*1.25+.4,.74,.93,1.1);
    }
    at(scene,new T.PointLight(0xff9c50,14,7),2.1,2,-3.25);
    at(scene,new T.PointLight(0xdbe9ff,18,8),-3,3.25,2);
    w.bounds=[4.9,4.9];
    w.pick={x:0,z:1};w.place={x:2.02,z:-1.85};
    for(const p of [w.pick,w.place]) {
      platform(solid,p.x,p.z,.67,.48,.67);
      obstacle(p.x,p.z,.67,.67);
      shade(scene,p.x,.012,p.z,1.88,1.88);
    }
    w.cube=group(scene);
    box(w.cube,paint(0xff6906,.19),0,0,0,.14,.14,.14,.009);
    for(let i of [-1,1])for(let j of [-1,1])drum(w.cube,0x5b3619,.053*i,.071,.053*j,.004,.003);
    fuse(w.cube);
    w.cube.position.set(w.pick.x,.55,w.pick.z);
    const receiver=shape(scene,new T.TorusGeometry(.182,.007,6,40),bright,w.place.x,.484,w.place.z);
    receiver.rotation.x=PI/2;
    w.marker.g.scale.set(.366,.07,.366);
    w.marker.light.intensity=.22;
  }
  function city(w) {
    const {scene,solid,obstacle}=w;
    w.bounds=[7.25,10];
    scene.background=new T.Color(0x526379);
    scene.fog=new T.FogExp2(0x5b728c,.025);
    skyline(scene,true);
    const glowing=[0x866b53,0x4f5557,0x262e3c,0x353e45,0xc49a64,0x806452,0xffcb87];
    // Shop windows and the recessed colonnades lining the pedestrian square.
    for(let side of [-1,1]) {
      const g=group(solid);
      g.scale.x=side;
      for(let i=-4;i<=4;i++){
        const z=i*4.5;
        box(g,0x253444,10.35,4.8,z,3.2,10,4.45);
        box(g,0x172129,8.56,1.6,z,1.01,3.22,4.48);
        box(g,black,7.98,3.03,z,1.95,.24,4.51);
        box(g,bright,7.2,2.916,z,.06,.029,4.49);
        for(let j=0;j<4;j++) {
          const p=z-1.66+j*1.11;
          box(g,graphite,8.03,1.63,p-.524,.095,3.26,.064);
          box(g,lit([0x99714e,0x705138,0x674630,0x926540][(i+8+j)%4]),8.046,1.59,p,.016,2.83,1.055);
          box(g,lit(0xffc876),8,2.48,p,.02,.045,1.08);
          for(let k=0;k<4;k++){
            box(g,lit(glowing[Math.floor(random()*glowing.length)]),8.724,4.24+k*1.46,p,.09,1.14,1);
            box(g,0x20313f,8.656,3.76+k*1.46,p,.13,.052,1.1);
          }
          for(let k=0;k<4;k++)box(g,0x382b23,7.94,.32+.55*random(),p-.39+.22*k,.12,.56,.17);
          box(g,0x53443a,7.916,.94,p,.21,.058,1.12);
        }
        box(g,0x455160,7.9,1.38,z-2.16,.46,3.1,.28);
        box(g,0x364354,8.16,3.4,z,1.4,.36,4.38);
        if(i%2===0)shade(scene,side*7,.018,z,3.45,4.1,0xff9c35,.38);
        for(let j=0;j<4;j++)glow(scene,side*7.9,2.4,z-1.54+j,1.2,0xffa44d,.28);
      }
      // Preserve winding for the mirrored building.
      if(side===-1){g.scale.x=1;g.rotation.y=PI;}
      for(let j=0;j<5;j++) {
        const z=-9.7+j*4.8,x=side*5.93;
        box(solid,0x555a61,x,.36,z,1.65,.72,2.4,.05);
        box(solid,graphite,x,.72,z,1.43,.05,2.25);
        obstacle(x,z,1.72,2.45);
        drum(solid,0x503b2b,x,2.3,z,.17,3.3,'y',.09);
        for(let k=0;k<17;k++){
          const a=6.28*random(),r=random()*1.4;
          const o=shape(solid,new T.DodecahedronGeometry(.64+random()*.42,0),[0x294438,0x375340,0x37583c][k%3],x+Math.cos(a)*r,3.8+1.4*random(),z+Math.sin(a)*r);
          o.rotation.x=k;
        }
        for(let k=0;k<18;k++)oval(solid,0x385437,x+random()*1.36-.68,.81,z+random()*1.94-.97,.28,.21,.27,6);
        box(solid,gold,x-side*.836,.20,z,.026,.034,2.19);
        shade(scene,x-side,.017,z,1.6,3.35,0xffa048,.35);
        const lx=side*5.34;
        drum(solid,black,lx,1.67,z+1.5,.061,3.34,'y',.046,10);
        drum(solid,bright,lx,3.06,z+1.5,.082,.55);
        drum(solid,black,lx,3.39,z+1.5,.129,.12);
        glow(scene,lx,3.04,z+1.5,2,0xffba6e,.95);
        obstacle(lx,z+1.5,.16,.16);
        if(j<4) {
          for(let k=0;k<5;k++)box(solid,0x9c6740,x+(k-2)*.109,.46,z+2.44,.098,.064,1.42);
          for(let k of [-1,1])box(solid,black,x,.22,z+2.44+k*.56,.48,.44,.089);
          obstacle(x,z+2.44,.6,1.46);
        }
      }
    }
    for (const [x,z] of [[-2.7,2.75],[2.75,-2.7],[-3.7,-6.45]]) {
      box(solid,0x69727a,x,.27,z,2.18,.54,1.64,.05);
      box(solid,gold,x,.36,z,2.205,.033,1.66);
      obstacle(x,z,2.22,1.68);
      for(let k=0;k<19;k++)oval(solid,0x375135,x+random()*1.8-.9,.6,z+random()*1.28-.64,.25,.24,.21,6);
      shade(scene,x,.013,z,4,3);
    }
    for(let side of [-1,1]){
      box(solid,trim,side*4.62,.007,0,.039,.008,36);
      for(let j=-2;j<=2;j++)box(solid,lit(0xffba61),side*4.62,.017,j*4.55,.062,.015,1);
      at(scene,new T.PointLight(0xffa357,17,9),side*4.85,2.6,-side*4);
    }
    // Guardrail around the urban overlook.
    for(const end of [-1,1]){
      box(solid,0x343d46,0,.22,12.6*end,16,.44,.25);
      box(solid,trim,0,.99,12.6*end,16,.07,.072);
      box(solid,gold,0,.32,12.456*end,16,.016,.02);
      for(let i=-8;i<=8;i++)box(solid,black,i,.66,12.6*end,.046,.66,.046);
    }
    // Paired crossing lanes are kept clear of benches and planters.
    const lanes=[-6.8,-5.0,-4.3,-1.05,-.14,1.02,4.42,5.46,6.3];
    lanes.forEach((z,i)=>{
      const sign=i%2===0?1:-1;
      for(let j=0;j<2;j++) {
        const actor=RobotKit.pedestrian(scene,i+5*j);
        w.people.push({...actor,x:-4.6+((i*3.114+5.26*j+1.38)%10.5),z,speed:.69+(i%4)*.093,sign,t:i*.7+j*2,lane:i});
      }
    });
    w.recipient=RobotKit.pedestrian(scene,6,true);
    w.recipient.base.position.set(1.35,0,-9.18);
    w.recipient.base.rotation.y=-PI/2;
    obstacle(1.35,-9.18,.38,.38);
    w.goals=[{x:1.35,z:-8.53}];
  }
  function trail(w) {
    const {scene,solid,obstacle}=w;
    w.bounds=[6.75,10];
    scene.background=new T.Color(0xa6b8c7);
    scene.fog=new T.FogExp2(0x88949a,.032);
    skyline(scene,false);
    // First crossing is a timber bridge. Six treads lead to a second plateau.
    function base(x,z){
      const blend=val((Math.abs(z-4.1)-1.32)*1.7,0,1)*val((Math.abs(z+1.18)-1.3)*1.75,0,1);
      return val((-z-4.35)/3.1,0,1)*1.58+blend*(.051*Math.sin(2*x+z)+.028*Math.sin(3*z-x)+.02*Math.cos(x*4-2*z));
    }
    function grade(x,z){
      const bank=z<5.45&&z>2.75?-.7:0;
      return base(x,z)+.84*val(-z/2.29,0,1)+bank;
    }
    w.floor=(x,z)=>{
      if(z<5.55&&z>2.65&&Math.abs(x+2.7)<1.42)return .061+.16*(1-Math.pow((z-4.1)/1.46,2));
      if(z<=0&&z>=-2.32&&Math.abs(x-1.9)<1.6)return Math.min(6,Math.floor(-z/.385)+1)*.14;
      return grade(x,z);
    };
    const geo=new T.PlaneGeometry(36,36,190,190);
    geo.rotateX(-PI/2);
    const pts=geo.attributes.position;
    const colors=[];
    for(let i=0;i<pts.count;i++){
      const x=pts.getX(i),z=pts.getZ(i);
      const aside=val((Math.abs(x)-6.88)*.4,0,1);
      pts.setY(i,grade(x,z)+aside*(1.9+Math.sin(z)*.9+Math.sin(x*.76)+random()*.3)-.018);
      const t=1.13-.52*aside-.12*random();
      colors.push(t,t*.92,t*.86);
    }
    geo.computeVertexNormals();geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    const ground=paving(true,false);ground.vertexColors=true;
    shape(solid.parent,geo,ground,0,0,0).castShadow=false;
    // Water, bridge, cliff steps, and approach markings.
    const river=texture(256,(ctx,n)=>{
      ctx.fillStyle='#2b6779';ctx.fillRect(0,0,n,n);
      for(let j=0;j<540;j++){
        const a=Math.sin(j*14.531),b=Math.cos(j*3.071);
        ctx.fillStyle=j%4?'#b4dfea21':'#11162423';
        ctx.fillRect((a*.5+.5)*n,(b*.5+.5)*n,4+7*a*b,1.4);
      }
    });
    river.wrapS=river.wrapT=T.RepeatWrapping;river.repeat.set(9,1);
    w.river=river;
    const surface=shape(scene,new T.PlaneGeometry(36,2.95),new T.MeshStandardMaterial({map:river,roughness:.21,metalness:.28}),0,-.29,4.1);
    surface.rotation.x=-PI/2;surface.castShadow=false;
    shade(scene,-2.7,-.28,4.1,5.2,4.7,0,.82);
    for(let j=0;j<15;j++){
      const z=2.716+j*.198, y=w.floor(-2.7,z);
      box(solid,j%2?0x966b44:0x825b3b,-2.7,y-.067,z,2.72,.134,.192,.009);
    }
    for(let j of [-1,1]){
      const x=-2.7+j*1.3;
      for(let k=0;k<3;k++) {
        const z=2.84+k*1.25;
        drum(solid,0x442e20,x,.28,z,.061,1.27);
        box(solid,bright,x,.89,z,.134,.09,.14);
      }
      box(solid,0x83512d,x,.74,4.09,.1,.094,2.8);
    }
    obstacle(-6.1,4.1,4.38,2.96);
    obstacle(3.36,4.1,9.66,2.96);
    for(let i=0;i<6;i++){
      const top=(i+1)*.14;
      box(solid,0x878482,1.9,top-.145,-.1925-i*.385,3.19,.29,.39,.017);
      box(solid,0xc9b599,1.9,top+.006,-.018-i*.385,3,.009,.023);
    }
    obstacle(-3.75,-1.16,8.15,2.32);obstacle(5.43,-1.16,3.98,2.32);
    for(let side of [-1,1]){
      const x=1.9+1.64*side;
      box(solid,0x595957,x,.48,-1.15,.24,.28,2.55).rotation.x=.345;
    }
    const stoneColors=[0x554f49,0x41444a,0x706b61,0x646361,0x615f5a];
    // Contact shading is baked into the ground vertices so it also works on low-end devices.
    function darken(x,z,r){
      const attr=geo.attributes.color;
      const u=(x+18)*190/36,v=(z+18)*190/36,radius=r*190/36;
      for(let iz=Math.max(0,Math.floor(v-radius));iz<=Math.min(190,v+radius);iz++){
        for(let ix=Math.max(0,Math.floor(u-radius));ix<=Math.min(190,u+radius);ix++){
          const idx=iz*191+ix,amount=1-.61*Math.pow(Math.max(0,1-((ix-u)**2+(iz-v)**2)/(radius*radius)),1.6);
          attr.setXYZ(idx,attr.getX(idx)*amount,attr.getY(idx)*amount,attr.getZ(idx)*amount);
        }
      }
    }
    function rock(x,z,s,level) {
      const geoRock=new T.DodecahedronGeometry(1,s>.6?1:0);
      if(s>.32){
        const xyz=geoRock.attributes.position;
        for(let i=0;i<xyz.count;i++){
          const a=xyz.getX(i),b=xyz.getY(i),c=xyz.getZ(i);
          const irregular=1+.109*Math.sin(7*a+5*b+z)*Math.cos(5*c+3*b+x);
          xyz.setXYZ(i,a*irregular,b*irregular,c*irregular);
        }
        geoRock.computeVertexNormals();
        darken(x,z,1.71*s);
      }else darken(x,z,s*3.6);
      const o=shape(solid,geoRock,stoneColors[Math.floor(random()*5)],x,level??grade(x,z),z);
      o.scale.set(s*(.73+random()*.32),s*(.55+random()*.55),s*.8);
      o.rotation.set(random(),random()*6,random());
    }
    // Conifers built as layered clusters of tapering branches.
    function tree(x,z,h) {
      const y=grade(x,z);
      drum(solid,0x372720,x,y+h*.35,z,.15,h*.75,'y',.07,8);
      for(let k=0;k<7;k++){
        const size=.197*h*(1-k*.106);
        const o=drum(solid,[0x172f29,0x293f33,0x344a39][k%3],x,y+h*(.34+k*.095),z,size,.31*h,'y',.027,11);
        o.rotation.y=random()*3;
        const arr=o.geometry.attributes.position;
        for(let k=0;k<arr.count;k++)if(arr.getY(k)<0)arr.setY(k,arr.getY(k)+.21*Math.cos(17*arr.getX(k)));
        o.geometry.computeVertexNormals();
      }
    }
    for(let i=0;i<2;i++)for(let j=0;j<37;j++){
      const side=i?1:-1,z=-15+random()*29;
      rock(side*(7.6+random()*2.55),z,.65+random()*1.55);
      tree(side*(7.88+random()*5),-14+random()*28,3+random()*5);
    }
    for(let j=0;j<28;j++) {
      const x=-7+j*.52;
      if (x<-.48||x>4.3)rock(x,-1.07,1.19+random()*.39);
      if(x<-4.6||x>-.74)rock(x,4.16,.38+random()*.17,-.3);
    }
    for(const [x,z,r] of [[-3,7.6,.84],[2.8,6.45,1.1],[4.85,1.83,1.1],[-5.53,1.3,1.05],[-2.6,-4.7,1.24],[4,-6.31,1.62],[-4.97,-8.4,.97],[.68,-7.8,.72]]){
      rock(x,z,r);obstacle(x,z,r*1.83,r*1.77);if(r>1)tree(x+.1,z,3.8);
    }
    for(let j=0;j<360;j++){
      const x=(random()-.5)*18,z=(random()-.5)*24;
      if(Math.abs(z-4.1)<1.6||Math.abs(z+1.18)<1.3) continue;
      const s=.021+random()*.088;
      rock(x,z,s);
      if(j%3===0) for(let k=0;k<6;k++){
        const stalk=drum(solid,[0x535431,0x90693b,0x9c8946][k%3],x+random()*.28,grade(x,z)+.04,z+random()*.18,.022,.11+.11*random(),'y',0,4);
        stalk.rotation.x=.6-random()*1.2;
      }
    }
    for(const [x,z] of [[-4.3,5.9],[-1.19,5.91],[.18,.36],[3.6,.32],[.15,-2.57],[3.66,-2.56],[3.3,-4.68],[-.8,-4.8],[-3.3,-7.3],[.25,-7.22]]){
      const y=grade(x,z);
      darken(x,z,.4);
      drum(solid,black,x,y+.31,z,.069,.64);
      drum(solid,gold,x,y+.66,z,.064,.15);
      glow(scene,x,y+.7,z,.78);
      obstacle(x,z,.15,.15);
    }
    for(let n=0;n<13;n++)rock(n*1.21-7,-11.7,1.25);
    darken(-1.36,-8.86,.88);
    w.goals=[{x:-2.7,z:1.88},{x:1.9,z:-3.33},{x:-1.36,z:-8.86}];
  }
  // Project a small, softened reflection onto the varnished floor. It is optional
  // so the controller and every goal behave identically on slower graphics chips.
  function reflection(scene,plaza){
    const base=T.Reflector.ReflectorShader;
    const shader={...base,fragmentShader:base.fragmentShader.replace(
      'vec4 base = texture2DProj( tDiffuse, vUv );',
      `vec2 uv = vUv.xy / vUv.w;
       float grain=fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
       vec2 dx=vec2(.0028,0.);
       vec2 dy=vec2(0.,.006);
       uv += vec2(.0008,.007)*(grain-.5);
       vec4 base=.32*texture2D(tDiffuse,uv);
       base += .17*(texture2D(tDiffuse,uv+dy)+texture2D(tDiffuse,uv-dy));
       base += .17*(texture2D(tDiffuse,uv+dx)+texture2D(tDiffuse,uv-dx));`
    ).replace('color ), 1.0','color ), '+(plaza?'0.25':'0.19'))};
    const mirror=new T.Reflector(new T.PlaneGeometry(36,36),{
      color:0xb9c0cb,textureWidth:480,textureHeight:288,multisample:0,clipBias:.001,shader
    });
    mirror.material.transparent=true;mirror.material.depthWrite=false;
    mirror.rotation.x=-PI/2;mirror.renderOrder=-1;
    return at(scene,mirror,0,.002,0);
  }
  return function(mode,reflect=false){
    seed=410+mode;
    const scene=new T.Scene(),solid=group(scene);
    const w={scene,solid,mode,obstacles:[],people:[],floor:()=>0,marker:pin(scene)};
    w.obstacle=(x,z,width,depth)=>w.obstacles.push({x,z,a:width*.5,b:depth*.5});
    rigLighting(scene,mode);
    if(mode!==2){
      const floor=shape(scene,new T.PlaneGeometry(36,36),paving(false,mode===0),0,0,0);
      floor.rotation.x=-PI/2;floor.castShadow=false;
      if(reflect)w.mirror=reflection(scene,mode===1);
    }
    [lab,city,trail][mode](w);
    // The final stop is a reachable counter or sample station.
    if(mode!==0){
      const dest=w.goals[w.goals.length-1];
      const h=mode===1?.74:.56;
      const level=w.floor(dest.x,dest.z);
      const stand=group(solid,0,level,0);
      platform(stand,dest.x,dest.z,.62,h,.62);
      w.obstacle(dest.x,dest.z,.62,.62);
      w.targetHeight=level+h+.07;
      w.cube=group(scene);
      box(w.cube,mode===1?0xd9984b:0xea5004,0,0,0,mode===1?.205:.14,.14,.14,.012);
      box(w.cube,mode===1?0xf8dcb4:0x333333,0,0,0,.035,.143,.143);
      box(w.cube,bright,.049,.071,0,.033,.002,.064);
      fuse(w.cube);
      w.cube.position.set(dest.x,w.targetHeight,dest.z);
    } else w.targetHeight=.55;
    fuse(solid);
    w.robot=RobotKit.dog(scene,mode);
    w.ping=shape(scene,new T.TorusGeometry(.21,.017,6,36),bright,0,0,0);
    w.ping.rotation.x=PI/2;w.ping.visible=false;
    return w;
  };
})();
