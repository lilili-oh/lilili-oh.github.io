// Model space uses metres. Forward is +X, up is +Y, lateral is +Z.
const RobotKit = (() => {
  'use strict';
  const T=THREE, PI=Math.PI, TAU=2*PI;
  const val=(a,lo,hi)=>Math.min(hi,Math.max(lo,a));
  const materials=new Map();
  function paint(color,metal=.15,rough=.54) {
    if (color?.isMaterial) return color;
    const key=[color,metal,rough].join('/');
    if (!materials.has(key)) materials.set(key,new T.MeshStandardMaterial({color,metalness:metal,roughness:rough}));
    return materials.get(key);
  }
  function lit(color) {
    if (!materials.has(color)) materials.set(color,new T.MeshBasicMaterial({color}));
    return materials.get(color);
  }
  function at(parent,o,x=0,y=0,z=0) {
    parent.add(o);o.position.set(x,y,z);return o;
  }
  function group(...args) {const [parent,...pos]=args;return at(parent,new T.Group(),...pos)}
  function shape(parent,geometry,material,x,y,z) {
    const o=at(parent,new T.Mesh(geometry,paint(material)),x,y,z);
    o.castShadow=true;o.receiveShadow=true;return o;
  }
  function box(g,m,x,y,z,a,b,c,r=0) {
    return shape(g,r?new T.RoundedBoxGeometry(a,b,c,1,r):new T.BoxGeometry(a,b,c),m,x,y,z);
  }
  function drum(g,m,x,y,z,r,h,axis='y',t=r,n=18) {
    const o=shape(g,new T.CylinderGeometry(t,r,h,n),m,x,y,z);
    if(axis==='z')o.rotation.x=PI/2;
    if(axis==='x')o.rotation.z=-PI/2;
    return o;
  }
  function oval(g,m,x,y,z,a,b=a,c=a,n=10) {
    const o=shape(g,new T.SphereGeometry(1,n,Math.max(5,Math.floor(n*.65))),m,x,y,z);
    o.scale.set(a,b,c);return o;
  }
  // Merge static parts of each rigid link. Use vertex tint to retain panel colors.
  const combined=new Map();
  function fuse(g) {
    const sets=new Map();
    g.updateWorldMatrix(true,true);
    const inv=g.matrixWorld.clone().invert();
    g.traverse(o=>{
      if (!o.isMesh) return;
      const m=o.material;
      const basic=!!m.isMeshBasicMaterial;
      const key=basic?'light':Math.round(m.metalness*3);
      if (!combined.has(key)) combined.set(key,basic ? new T.MeshBasicMaterial({vertexColors:true}):
        new T.MeshStandardMaterial({vertexColors:true,roughness:key===0?.77:.44-key*.041,metalness:key/3}));
      if(!sets.has(key)) sets.set(key,[]);
      const part=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
      part.applyMatrix4(inv.clone().multiply(o.matrixWorld));
      const palette=new Float32Array(part.attributes.position.count*3);
      for(let i=0;i<palette.length;i+=3) m.color.toArray(palette,i);
      part.setAttribute('color',new T.Float32BufferAttribute(palette,3));
      part.deleteAttribute('uv');
      sets.get(key).push(part);
      o.geometry.dispose();
    });
    g.clear();
    sets.forEach((parts,key)=>{
      const joined=T.mergeGeometries(parts,false);
      const body=shape(g,joined,combined.get(key),0,0,0);
      if (key==='light') body.castShadow=body.receiveShadow=false;
      parts.forEach(p=>p.dispose());
    });
    return g;
  }
  function texture(size,draw) {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=size; draw(canvas.getContext('2d'),size);
    const tex=new T.CanvasTexture(canvas);
    tex.colorSpace=T.SRGBColorSpace;
    return tex;
  }
  const soft=texture(128,(c,s)=>{
    const grad=c.createRadialGradient(64,64,0,64,64,64);
    grad.addColorStop(0,'#fff');grad.addColorStop(.16,'#ffffffa8');grad.addColorStop(.5,'#ffffff37');grad.addColorStop(1,'#ffffff00');
    c.fillStyle=grad;c.fillRect(0,0,s,s);
  });
  function glow(g,x,y,z,size,color=0xff7713,opacity=.74) {
    const o=at(g,new T.Sprite(new T.SpriteMaterial({color,map:soft,transparent:true,opacity,blending:T.AdditiveBlending,depthWrite:false})),x,y,z);
    o.scale.setScalar(size);return o;
  }
  function shade(g,x,y,z,w,d,color=0,opacity=.85) {
    const m=new T.MeshBasicMaterial({map:soft,color,opacity,transparent:true,depthWrite:false,blending:color?T.AdditiveBlending:T.NormalBlending});
    const o=at(g,new T.Mesh(new T.PlaneGeometry(w,d),m),x,y,z);
    o.rotation.x=-PI/2;
    return o;
  }
  const white=paint(0xe0e4e7,.42), gun=paint(0x343d4a,.52), black=paint(0x151921,.32), joints=paint(0x262e39,.55),
      steel=paint(0xa6b1bf,.47),rubber=paint(0x101218,.01),brass=paint(0xff6408,.22), bulb=lit(0xffaf36),shine=lit(0xffefcf);
  function actuator(g,x,y,z,r,w) {
    drum(g,joints,x,y,z,r,w,'z',r,24);
    for(const side of [-1,1]){
      drum(g,gun,x,y,z+side*w*.41,r*1.023,w*.1,'z');
      drum(g,black,x,y,z+side*w*.51,r*.9,w*.06,'z');
      drum(g,steel,x,y,z+side*w*.56,r*.51,w*.055,'z');
      drum(g,gun,x,y,z+side*w*.60,r*.42,w*.05,'z');
      for (let j=0;j<5;j++)drum(g,steel,x+.72*r*Math.sin(j*TAU/5),y+.72*r*Math.cos(j*TAU/5),z+side*w*.56,r*.055,.004,'z',r*.055,6);
    }
  }
  function chassis(g) {
    box(g,black,0,0,0,.81,.198,.32,.047);
    box(g,white,0,.036,0,.82,.157,.327,.05);
    box(g,gun,-.015,-.064,0,.75,.094,.314,.035);
    box(g,black,.397,.002,0,.12,.145,.287,.038);
    box(g,steel,.421,.079,0,.077,.022,.243,.009);
    box(g,black,0,.114,0,.458,.03,.258,.014);
    box(g,brass,.12,.10,0,.062,.043,.322,.008);
    for(const side of [-1,1]){
      box(g,white,-.015,.013,.159*side,.381,.143,.036,.017);
      box(g,brass,.117,.021,.18*side,.043,.128,.01).rotation.z=-.18;
      for(let j=0;j<4;j++) box(g,gun,-.157+j*.022,.022,.178*side,.009,.058,.014).rotation.z=-.3;
      for(const d of [-1,1]){
        box(g,gun,d*.277,-.019,.187*side,.165,.146,.134,.035);
        drum(g,black,d*.277,-.019,.223*side,.089,.059,'z');
        drum(g,steel,d*.277,-.019,.247*side,.072,.031,'z');
      }
      box(g,bulb,.459,.005,.127*side,.015,.063,.016,.006);
      box(g,black,-.408,.008,0,.035,.134,.28,.012);
      box(g,bulb,-.428,-.025,.07*side,.01,.015,.077,.004);
      box(g,brass,-.203,.126,.115*side,.053,.022,.042);
    }
    for(const z of [-.078,0,.078]){
      const r=z?.029:.035;
      drum(g,steel,.458,.008,z,r,.009,'x');
      drum(g,black,.464,.008,z,r*.89,.007,'x');
      drum(g,paint(0x0c243b,.6),.47,.008,z,r*.6,.006,'x');
      oval(g,lit(0xbad9ed),.474,.015,z+.005,.0025,.004,.004);
    }
    box(g,bulb,.411,-.091,0,.045,.016,.121);
    fuse(g);
    for(const side of [-1,1]){
      glow(g,.474,.005,.127*side,.15);
      glow(g,-.442,-.023,.071*side,.126);
    }
  }
  // Rigid links point along +X. All controls are solved in the vertical plane of the shoulder.
  function linkMesh(g,len,w,arm=false,shin=false) {
    const r=w*.52;
    box(g,gun,len*.5,0,0,len,w*.8,w*.66,r*.27);
    box(g,white,len*.46,0,0,len*.69,w,w*.82,w*.21);
    box(g,black,len*.68,0,0,len*.105,w*1.03,w*.89,w*.1);
    box(g,arm?brass:gun,len*.64,0,0,len*.05,w*1.04,w*.90,w*.12);
    for(const side of [-1,1]){
      box(g,steel,len*.39,0,w*.42*side,len*.37,w*.6,w*.044);
      box(g,shin?bulb:brass,len*.4,0,w*.45*side,len*.245,w*.17,w*.05);
    }
    if(arm) {
      drum(g,rubber,len*.52,w*.57,0,.013,len*.84,'x');
      drum(g,brass,len*.53,w*.58,.014,.006,len*.78,'x');
    }
    actuator(g,0,0,0,r*1.25,w*1.2);
    fuse(g);
  }
  function setLink(g,a,b) {
    g.position.copy(a);
    const v=b.clone().sub(a);
    g.quaternion.setFromUnitVectors(new T.Vector3(1,0,0),v.normalize());
  }
  function manipulator(parent) {
    const root=group(parent,0,.713,0);
    const turret=group(root);
    drum(turret,black,0,0,0,.144,.064);
    drum(turret,brass,0,.029,0,.135,.012);
    drum(turret,steel,0,.063,0,.107,.065);
    box(turret,gun,0,.09,0,.137,.118,.124,.02);
    fuse(turret);
    const a=group(root), b=group(root), head=group(root);
    linkMesh(a,.642,.118,true); linkMesh(b,.652,.097,true);
    actuator(head,0,0,0,.062,.11);
    drum(head,gun,0,-.059,0,.05,.078);
    drum(head,brass,0,-.086,0,.051,.013);
    box(head,black,0,-.115,0,.092,.057,.16,.012);
    box(head,bulb,.047,-.116,0,.006,.012,.054);
    fuse(head);
    const claws=[-1,1].map(side=>{
      const jaw=group(head);
      const h=box(jaw,white,0,-.162,-.014*side,.038,.079,.03,.006);
      h.rotation.x=-.41*side;
      box(jaw,gun,0,-.225,0,.062,.092,.024,.006);
      box(jaw,rubber,0,-.237,-.014*side,.062,.068,.01);
      box(jaw,brass,0,-.226,.014*side,.033,.043,.007);
      return fuse(jaw);
    });
    return (yaw,reach,lift,closed)=>{
      root.rotation.y=yaw;
      const dy=lift+.235-.825;
      const d=Math.hypot(dy,reach), l=.642, m=.652;
      const shoulder=Math.atan2(dy,reach)+Math.acos(val((d*d+l*l-m*m)/(2*d*l),-1,1));
      const elbow=new T.Vector3(l*Math.cos(shoulder),.112+l*Math.sin(shoulder),0);
      const wrist=new T.Vector3(reach,lift+.235-.713,0);
      setLink(a,new T.Vector3(0,.112,0),elbow);
      setLink(b,elbow,wrist);
      head.position.copy(wrist);
      claws.forEach((c,i)=>c.position.z=(i?1:-1)*(.133-.044*closed));
    };
  }
  function dog(parent,mode) {
    const root=group(parent), body=group(root);
    chassis(body);
    const arm=manipulator(root);
    const legs=[];
    const upper=.307, lower=.325;
    for(const side of [-1,1]) for (const end of [-1,1]) {
      const hip=group(root),knee=group(root),foot=group(root);
      linkMesh(hip,upper,.109);
      linkMesh(knee,lower,.073,false,true);
      drum(foot,rubber,0,.028,0,.047,.056,'y',.04);
      drum(foot,gun,0,.054,0,.032,.035);
      drum(foot,brass,0,.049,0,.041,.005);
      fuse(foot);
      const shadow=shade(root,0,0,0,.24,.205,0,.91);
      legs.push({side,end,hip,knee,foot,shadow});
    }
    const under=shade(root,0,.01,0,1.7,1,0,.93);
    const height=.549;
    // Sample the terrain below each foot. Diagonally opposite legs share a support phase.
    function pose(p,floor) {
      const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
      const ground=(x,z)=>floor(p.x+x*c+z*s,p.z-x*s+z*c);
      const front=ground(.28,0),back=ground(-.28,0);
      const base=(front+back+ground(0,.23)+ground(0,-.23))/4;
      root.position.set(p.x,base,p.z);root.rotation.y=p.yaw;
      const pitch=val(Math.atan2(front-back,.56),-.36,.36);
      const roll=val(Math.atan2(ground(0,-.23)-ground(0,.23),.46),-.26,.26);
      body.position.y=height+.013*p.walk*Math.sin(p.phase*2);
      body.rotation.z=pitch; body.rotation.x=roll+.013*Math.cos(p.phase)*p.walk;
      under.rotation.set(-PI/2,0,pitch);
      for (const leg of legs){
        const {hip,knee,foot,shadow,end,side}=leg;
        const cycle=(p.phase+(side*end>0 ? PI:0))%TAU/TAU;
        const swing=cycle>.5;
        const t=swing?(cycle-.5)*2:cycle*2;
        const stride=p.walk*.188*(swing?-Math.cos(t*PI):1-2*t);
        const step=p.walk*(swing?.142*Math.sin(t*PI):0);
        const fx=.277*end+stride+.02, fz=side*.294;
        const fy=ground(fx,fz)-base;
        foot.position.set(fx,fy+step,fz);
        shadow.position.set(fx,fy+.012,fz);
        const hipAt=new T.Vector3(end*.277,-.019,side*.267).applyEuler(body.rotation).add(body.position);
        const ankle=new T.Vector3(fx,fy+step+.056,fz);
        const v=ankle.clone().sub(hipAt),d=v.length(),cos=val((upper*upper+d*d-lower*lower)/(2*upper*d),-1,1);
        const bend=new T.Vector3(v.y,-v.x,0).normalize();
        const joint=hipAt.clone().addScaledVector(v,upper*cos/d).addScaledVector(bend,upper*Math.sqrt(1-cos*cos));
        setLink(hip,hipAt,joint); setLink(knee,joint,ankle);
      }
      if(arm)arm(p.arm.yaw,p.arm.reach,p.arm.lift,p.arm.closed);
    }
    return {root,pose};
  }
  // Small articulated crowd. Profiles give each garment a different silhouette.
  function profile(g,m,layers,depth=1) {
    const geo=new T.LatheGeometry(layers.map(([r,h])=>new T.Vector2(r,h)),12);
    const o=shape(g,geo,m,0,0,0);o.scale.x=depth;
    return o;
  }
  function pedestrian(parent,i,recipient=false) {
    const base=group(parent), torso=group(base);
    const shirt=recipient?0xf06a16:[0x5d819c,0xdbc5a1,0x963d2e,0x344151,0xc1c2ba,0x448579,0x937361,0x4e6276][i%8];
    const skin=[0xc9936e,0xb57f5a,0xe1b190,0x8d5e42,0xedba95][i%5];
    const hair=[0x241e1a,0x211d1e,0x62402c,0x1c1b1d][i%4];
    const pants=[0x343943,0x4a5260,0x313748,0x8a7e68][i%4];
    const shoes=i%3?0xb8b5ac:0x282526;
    const jacket=i%3===1;
    const coat=paint(shirt,0);
    profile(torso,coat,[[.003,-.09],[.192,-.09],[.187,.13],[.217,.34],[.215,.422],[.17,.463],[.085,.495],[0,.485]],.64);
    if (jacket) box(torso,0x493725,.13,.2,0,.009,.539,.014);
    drum(torso,skin,0,.516,0,.067,.14);
    drum(torso,coat,0,.475,0,.115,.057);
    oval(torso,skin,.005,.643,0,.108,.142,.103,12);
    oval(torso,hair,-.015,.714,0,.122,.103,.114,12);
    oval(torso,hair,-.059,.659,0,.07,.127,.107);
    oval(torso,skin,.106,.637,0,.022,.025,.019);
    for(const side of [-1,1]){
      oval(torso,hair,.1,.66,side*.042,.009,.012,.009);
      oval(torso,skin,-.004,.631,.103*side,.021,.034,.018);
    }
    if(i%3===0){
      box(torso,0x292e36,-.167,.191,0,.148,.413,.292,.051);
      box(torso,0x444852,-.23,.123,0,.061,.2,.248,.021);
      for(const side of [-1,1])box(torso,0x282421,.09,.303,side*.129,.036,.335,.042,.012);
    } else if (i%3===1) {
      oval(torso,hair,-.114,.596,0,.078,.169,.109);
    }
    fuse(torso);
    const parts=[-1,1].map(side=>{
      const arm=group(torso,0,.383,.2*side),fore=group(arm,0,-.292,0);
      const top=group(arm);
      oval(top,coat,0,0,0,.079,.078,.074);
      drum(top,coat,0,-.143,0,.059,.291,'y',.078,10);
      fuse(top);
      drum(fore,coat,0,-.112,0,.05,.26,'y',.065,10);
      oval(fore,skin,0,-.302,0,.043,.078,.04);
      fuse(fore);
      const leg=group(base,0,.895,.097*side),calf=group(leg,0,-.431,0),thigh=group(leg);
      drum(thigh,pants,0,-.201,0,.073,.464,'y',.1,10);
      oval(thigh,pants,0,-.42,0,.074,.071,.075);
      fuse(thigh);
      drum(calf,pants,0,-.194,0,.059,.408,'y',.079,10);
      box(calf,shoes,.055,-.416,0,.248,.097,.124,.031);
      box(calf,0x242226,.055,-.458,0,.253,.022,.128);
      fuse(calf);
      return {arm,fore,leg,calf,side};
    });
    shade(base,0,.013,0,1.25,.77);
    base.scale.setScalar(.955+((i*7)%9)*.014);
    function pose(t,walking,waving) {
      torso.position.y=.917+Math.sin(2*t+.6)*.022*walking;
      torso.rotation.y=.11*Math.sin(t)*walking;
      for(const {arm,fore,leg,calf,side} of parts) {
        const f=t+(side===1?PI:0);
        leg.rotation.z=.09*walking+.42*Math.sin(f)*walking;
        calf.rotation.z=-.52*Math.pow(Math.max(0,Math.cos(f-.52)),2)*walking;
        arm.rotation.z=-.36*Math.sin(f)*walking-.12;
        fore.rotation.z=.22+.16*Math.sin(f)*walking;
        arm.rotation.x=-side*.10;
        if(waving && side===1){arm.rotation.x=-1.78;arm.rotation.z=.52;fore.rotation.x=-1.17+.32*Math.sin(t*2)}
      }
    }
    return {base,pose};
  }
  return {at,group,box,drum,oval,shape,paint,lit,glow,shade,texture,fuse,dog,pedestrian,val};
})();
