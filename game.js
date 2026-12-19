(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const radar = document.getElementById('radar');
  const rctx = radar.getContext('2d');
  const ui = {
    overlay: document.getElementById('overlay'), start: document.getElementById('start-button'),
    help: document.getElementById('help-panel'), health: document.getElementById('health-bar'),
    healthText: document.getElementById('health-value'), energy: document.getElementById('energy-bar'),
    energyText: document.getElementById('energy-value'), suit: document.getElementById('suit-name'),
    suitDescription: document.getElementById('suit-description'), selector: document.getElementById('suit-selector'),
    count: document.getElementById('enemy-count'), objective: document.getElementById('objective-text'),
    boss: document.getElementById('boss-banner'), bossName: document.getElementById('boss-name'),
    bossBar: document.getElementById('boss-bar'), toast: document.getElementById('toast'),
    pause: document.getElementById('pause-screen'), mission: document.getElementById('mission-text')
  };
  const suits = [
    {name:'AURORA / 01', label:'Aurora', colors:['#e8f4f2','#45c8df','#aadfff'], description:'Balanced flight and firepower', speed:1, damage:1, energy:1},
    {name:'VANGUARD / 02', label:'Vanguard', colors:['#dc4f56','#ffb54d','#ffe2ae'], description:'Heavy armor, built for the front line', speed:.82, damage:1.45, energy:1},
    {name:'PHANTOM / 03', label:'Phantom', colors:['#423e74','#8b8dff','#d7d4ff'], description:'Swift interceptor with a focused beam', speed:1.25, damage:1.12, energy:.9},
    {name:'TIDEBREAK / 04', label:'Tidebreak', colors:['#247c80','#63e5d7','#c5fff3'], description:'Experimental frame with a deep energy reserve', speed:.96, damage:.96, energy:1.35}
  ];
  const world = {w:3000,h:2200, roads:[], buildings:[], trees:[], pickups:[]};
  const player = {x:1500,y:1100,hp:100,energy:100,angle:0,flying:false,suit:0,fireCooldown:0,pulseCooldown:0,invuln:0,kills:0};
  const camera = {x:0,y:0};
  const keys = new Set();
  const pointer = {x:innerWidth/2,y:innerHeight/2,down:false,autoAim:false};
  const virtualMove = {x:0,y:0};
  const moveStick = document.getElementById('move-stick');
  const stickKnob = document.getElementById('stick-knob');
  let enemies=[], shots=[], enemyShots=[], particles=[], boss=null, running=false, paused=false, last=0, toastTimer=0, wave=0;
  const rand=(a,b)=>a+Math.random()*(b-a);
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const currentSuit=()=>suits[player.suit];

  function resize(){
    const dpr=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.floor(innerWidth*dpr); canvas.height=Math.floor(innerHeight*dpr);
    canvas.style.width=innerWidth+'px'; canvas.style.height=innerHeight+'px';
    ctx.setTransform(dpr,0,0,dpr,0,0);
  }
  addEventListener('resize',resize); resize();

  function buildWorld(){
    for(let x=0;x<world.w;x+=300)world.roads.push({x:x+115,w:70,vertical:true});
    for(let y=0;y<world.h;y+=280)world.roads.push({y:y+105,h:56,vertical:false});
    for(let x=30;x<world.w-100;x+=300)for(let y=20;y<world.h-90;y+=280){
      for(let bx=0;bx<2;bx++)for(let by=0;by<2;by++){
        const px=x+bx*105+rand(8,20),py=y+by*90+rand(7,17),w=rand(48,76),h=rand(38,66);
        world.buildings.push({x:px,y:py,w,h,height:rand(22,80),tone:Math.floor(rand(0,4)),roof:Math.random()>.65});
      }
    }
    for(let i=0;i<145;i++)world.trees.push({x:rand(20,world.w-20),y:rand(20,world.h-20),r:rand(5,12)});
    for(let i=0;i<12;i++)world.pickups.push({x:rand(100,world.w-100),y:rand(100,world.h-100),taken:false});
  }
  function spawnEnemy(x,y,type='drone'){
    const heavy=type==='heavy';
    enemies.push({x,y,hp:heavy?64:32,maxHp:heavy?64:32,speed:heavy?48:68,range:heavy?360:290,fire:rand(.8,2),type,r:heavy?17:11,angle:rand(0,6.28),hit:0});
  }
  function spawnStartingPatrol(){
    for(let i=0;i<6;i++){
      const angle=Math.PI*2*i/6+rand(-.18,.18),radius=rand(650,900);
      spawnEnemy(clamp(player.x+Math.cos(angle)*radius,40,world.w-40),clamp(player.y+Math.sin(angle)*radius,40,world.h-40),i===2?'heavy':'drone');
    }
  }
  function spawnWave(){
    wave++;
    const n=6+Math.min(wave,6);
    for(let i=0;i<n;i++){
      let a=rand(0,Math.PI*2),r=rand(420,780);
      spawnEnemy(clamp(player.x+Math.cos(a)*r,40,world.w-40),clamp(player.y+Math.sin(a)*r,40,world.h-40),Math.random()<.2?'heavy':'drone');
    }
    if(wave===2||wave%3===0)spawnBoss();
    showToast(wave===1?'HOSTILE DRONES DETECTED':`SECTOR ${wave} — MORE HOSTILES`);
  }
  function spawnBoss(){
    const a=rand(0,6.28);
    boss={x:clamp(player.x+Math.cos(a)*680,70,world.w-70),y:clamp(player.y+Math.sin(a)*680,70,world.h-70),hp:460,maxHp:460,r:35,speed:31,fire:1.4,angle:0,name:wave%2?'WARDEN UNIT':'SENTINEL PRIME'};
    ui.bossName.textContent=boss.name;ui.boss.classList.add('visible');
    showToast(`${boss.name} ENTERING THE SECTOR`);
  }
  function showToast(message){ui.toast.textContent=message;ui.toast.classList.add('visible');toastTimer=2.2}
  function setSuit(i){
    player.suit=(i+suits.length)%suits.length;const s=currentSuit();
    ui.suit.textContent=s.name;ui.suitDescription.textContent=s.description;
    [...ui.selector.children].forEach((el,j)=>el.classList.toggle('active',j===player.suit));
    showToast(`${s.label.toUpperCase()} FRAME ACTIVE`);
  }
  suits.forEach((s,i)=>{const chip=document.createElement('button');chip.className='suit-chip';chip.title=`${i+1}: ${s.name}`;chip.style.background=s.colors[1];chip.setAttribute('aria-label',`Select ${s.label} armor`);chip.addEventListener('click',()=>setSuit(i));ui.selector.append(chip)});
  setSuit(0);
  buildWorld();
  spawnStartingPatrol();

  function fire(){
    if(player.fireCooldown>0||player.energy<2)return;
    const s=currentSuit();player.fireCooldown=.22;player.energy=Math.max(0,player.energy-1.6);
    const muzzle=24,spread=rand(-.025,.025),angle=player.angle+spread;
    shots.push({x:player.x+Math.cos(angle)*muzzle,y:player.y+Math.sin(angle)*muzzle,vx:Math.cos(angle)*690,vy:Math.sin(angle)*690,life:1.15,damage:20*s.damage,color:s.colors[1]});
    for(let i=0;i<3;i++)particles.push({x:player.x+Math.cos(angle)*muzzle,y:player.y+Math.sin(angle)*muzzle,vx:rand(-30,30)+Math.cos(angle)*rand(20,80),vy:rand(-30,30)+Math.sin(angle)*rand(20,80),life:.2,r:rand(1,3),color:s.colors[1]});
  }
  function pulse(){
    if(player.pulseCooldown>0||player.energy<32)return;
    player.energy-=32;player.pulseCooldown=4.5;
    particles.push({x:player.x,y:player.y,life:.55,max:.55,r:0,pulse:true,color:currentSuit().colors[1]});
    for(const enemy of enemies)if(dist(player,enemy)<175){enemy.hp-=72;enemy.hit=.2}
    if(boss&&dist(player,boss)<220)boss.hp-=85;
    showToast('CORE PULSE RELEASED');
  }
  function aimAtNearestHostile(){
    let target=boss,nearest=boss?dist(player,boss):Infinity;
    for(const enemy of enemies){const d=dist(player,enemy);if(d<nearest){nearest=d;target=enemy}}
    if(target){player.angle=Math.atan2(target.y-player.y,target.x-player.x);pointer.x=target.x-camera.x;pointer.y=target.y-camera.y}
    else{pointer.x=player.x-camera.x+Math.cos(player.angle)*100;pointer.y=player.y-camera.y+Math.sin(player.angle)*100}
  }
  function hurt(amount){
    if(player.invuln>0)return;
    player.hp=Math.max(0,player.hp-amount);player.invuln=.45;
    if(player.hp===0){running=false;paused=false;ui.pause.classList.remove('visible');ui.mission.textContent='SIGNAL LOST';showToast('ARMOR DOWN — REDEPLOYING');setTimeout(resetGame,1500)}
  }
  function resetGame(){
    player.x=1500;player.y=1100;player.hp=100;player.energy=100;player.kills=0;player.invuln=0;
    enemies=[];shots=[];enemyShots=[];particles=[];boss=null;wave=0;ui.boss.classList.remove('visible');
    spawnStartingPatrol();
    ui.mission.textContent='PATROL THE CITY';ui.objective.textContent='Secure the city sector';
    ui.overlay.classList.remove('hidden');ui.start.textContent='REDEPLOY TO CITY →';updateHud();
  }
  function update(dt){
    player.fireCooldown=Math.max(0,player.fireCooldown-dt);player.pulseCooldown=Math.max(0,player.pulseCooldown-dt);player.invuln=Math.max(0,player.invuln-dt);
    const suit=currentSuit();let dx=(keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0)+virtualMove.x;
    let dy=(keys.has('s')||keys.has('arrowdown')?1:0)-(keys.has('w')||keys.has('arrowup')?1:0)+virtualMove.y;
    const len=Math.hypot(dx,dy)||1;dx/=len;dy/=len;
    const boost=keys.has('shift')&&player.energy>0;const speed=(player.flying?260:155)*suit.speed*(boost?1.8:1);
    player.x=clamp(player.x+dx*speed*dt,20,world.w-20);player.y=clamp(player.y+dy*speed*dt,20,world.h-20);
    if(boost)player.energy=Math.max(0,player.energy-24*dt);else player.energy=Math.min(100,player.energy+10*suit.energy*dt);
    if(player.flying&&player.energy<=0)player.flying=false;
    const sx=player.x-camera.x,sy=player.y-camera.y;player.angle=Math.atan2(pointer.y-sy,pointer.x-sx);
    if(pointer.down){if(pointer.autoAim)aimAtNearestHostile();fire()}
    if(keys.has('e')){pulse();keys.delete('e')}
    const damp=Math.max(0,1-dt*3);
    for(const shot of shots){shot.x+=shot.vx*dt;shot.y+=shot.vy*dt;shot.life-=dt}
    for(const shot of enemyShots){shot.x+=shot.vx*dt;shot.y+=shot.vy*dt;shot.life-=dt;if(Math.hypot(shot.x-player.x,shot.y-player.y)<15&&shot.life>0){shot.life=0;hurt(shot.damage)}}
    shots=shots.filter(s=>s.life>0&&s.x>0&&s.y>0&&s.x<world.w&&s.y<world.h);
    enemyShots=enemyShots.filter(s=>s.life>0);
    for(const enemy of enemies){
      const d=dist(enemy,player);enemy.hit=Math.max(0,enemy.hit-dt);
      if(d>enemy.range*.68){enemy.x+=(player.x-enemy.x)/d*enemy.speed*dt;enemy.y+=(player.y-enemy.y)/d*enemy.speed*dt}
      enemy.angle=Math.atan2(player.y-enemy.y,player.x-enemy.x);enemy.fire-=dt;
      if(enemy.fire<=0&&d<enemy.range){enemy.fire=rand(enemy.type==='heavy'?1.1:1.5,enemy.type==='heavy'?1.8:2.5);const a=enemy.angle;enemyShots.push({x:enemy.x+Math.cos(a)*enemy.r,y:enemy.y+Math.sin(a)*enemy.r,vx:Math.cos(a)*(enemy.type==='heavy'?270:230),vy:Math.sin(a)*(enemy.type==='heavy'?270:230),life:2.2,damage:enemy.type==='heavy'?11:7})}
      if(d<enemy.r+13&&player.invuln<=0)hurt(10*dt);
    }
    for(const shot of shots){
      for(const enemy of enemies)if(shot.life>0&&Math.hypot(shot.x-enemy.x,shot.y-enemy.y)<enemy.r+4){enemy.hp-=shot.damage;enemy.hit=.12;shot.life=0;if(enemy.hp<=0){player.kills++;for(let n=0;n<8;n++)particles.push({x:enemy.x,y:enemy.y,vx:rand(-90,90),vy:rand(-90,90),life:rand(.2,.6),r:rand(1,4),color:'#ff9c6e'})}break}
      if(boss&&shot.life>0&&Math.hypot(shot.x-boss.x,shot.y-boss.y)<boss.r+5){boss.hp-=shot.damage;shot.life=0}
    }
    enemies=enemies.filter(e=>e.hp>0);
    if(boss){
      const d=dist(boss,player);boss.angle=Math.atan2(player.y-boss.y,player.x-boss.x);
      if(d>185){boss.x+=(player.x-boss.x)/d*boss.speed*dt;boss.y+=(player.y-boss.y)/d*boss.speed*dt}
      boss.fire-=dt;if(boss.fire<=0){boss.fire=1.15;for(let i=-1;i<=1;i++){const a=boss.angle+i*.22;enemyShots.push({x:boss.x+Math.cos(a)*boss.r,y:boss.y+Math.sin(a)*boss.r,vx:Math.cos(a)*265,vy:Math.sin(a)*265,life:2.5,damage:10})}}
      if(d<boss.r+18&&player.invuln<=0)hurt(18*dt);
      if(boss.hp<=0){boss=null;ui.boss.classList.remove('visible');player.kills+=5;player.hp=Math.min(100,player.hp+30);player.energy=100;showToast('SECTOR BOSS DEFEATED — +30 ARMOR');}
    }
    for(const p of particles){if(p.pulse){p.r+=(220-p.r)*dt*6;p.life-=dt}else{p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=damp;p.vy*=damp;p.life-=dt}}
    particles=particles.filter(p=>p.life>0);
    for(const pickup of world.pickups)if(!pickup.taken&&Math.hypot(player.x-pickup.x,player.y-pickup.y)<24){pickup.taken=true;player.hp=Math.min(100,player.hp+22);player.energy=Math.min(100,player.energy+40);showToast('SUPPLY CACHE — SYSTEMS RESTORED')}
    if(enemies.length<3&&!boss)spawnWave();
    camera.x=clamp(player.x-innerWidth/2,0,world.w-innerWidth);camera.y=clamp(player.y-innerHeight/2,0,world.h-innerHeight);
    if(toastTimer>0){toastTimer-=dt;if(toastTimer<=0)ui.toast.classList.remove('visible')}
    updateHud();
  }
  function updateHud(){
    ui.health.style.width=player.hp+'%';ui.healthText.textContent=Math.ceil(player.hp)+'%';
    ui.energy.style.width=player.energy+'%';ui.energyText.textContent=Math.ceil(player.energy)+'%';
    ui.count.textContent=`${enemies.length+(boss?1:0)} HOSTILES`;
    ui.bossBar.style.width=(boss?Math.max(0,boss.hp/boss.maxHp*100):0)+'%';
    ui.objective.textContent=boss?'Disable the sector commander':`Neutralize hostiles (${player.kills} cleared)`;
  }
  function draw(){
    const w=innerWidth,h=innerHeight;
    ctx.clearRect(0,0,w,h);
    const sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#506773');sky.addColorStop(.52,'#829394');sky.addColorStop(1,'#667b72');
    ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
    ctx.save();ctx.translate(-camera.x,-camera.y);
    ctx.fillStyle='#44574f';ctx.fillRect(0,0,world.w,world.h);
    ctx.fillStyle='#6b7770';ctx.fillRect(35,35,world.w-70,world.h-70);
    for(const road of world.roads){
      ctx.fillStyle='#35434a';
      if(road.vertical){ctx.fillRect(road.x,0,road.w,world.h);ctx.fillStyle='#617078';ctx.fillRect(road.x-5,0,5,world.h);ctx.fillRect(road.x+road.w,0,5,world.h);ctx.strokeStyle='rgba(232,218,162,.42)';ctx.setLineDash([17,19]);ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(road.x+road.w/2,0);ctx.lineTo(road.x+road.w/2,world.h);ctx.stroke();ctx.setLineDash([])}
      else{ctx.fillRect(0,road.y,world.w,road.h);ctx.fillStyle='#617078';ctx.fillRect(0,road.y-5,world.w,5);ctx.fillRect(0,road.y+road.h,world.w,5);ctx.strokeStyle='rgba(232,218,162,.42)';ctx.setLineDash([17,19]);ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,road.y+road.h/2);ctx.lineTo(world.w,road.y+road.h/2);ctx.stroke();ctx.setLineDash([])}
    }
    for(const b of world.buildings){
      const tones=[['#798785','#a4ada5'],['#687b80','#95a3a0'],['#77766d','#a7a28f'],['#697378','#9aa1a0']][b.tone];
      ctx.fillStyle='rgba(18,26,27,.3)';ctx.fillRect(b.x+7,b.y+9,b.w,b.h);
      ctx.fillStyle=tones[0];ctx.fillRect(b.x,b.y,b.w,b.h);
      ctx.fillStyle=tones[1];ctx.fillRect(b.x+5,b.y+5,b.w-10,b.h-10);
      ctx.fillStyle='rgba(35,53,60,.58)';
      for(let wx=b.x+12;wx<b.x+b.w-8;wx+=17)for(let wy=b.y+12;wy<b.y+b.h-8;wy+=15)ctx.fillRect(wx,wy,5,5);
      if(b.roof){ctx.fillStyle='#586866';ctx.fillRect(b.x+b.w*.28,b.y+b.h*.3,b.w*.38,b.h*.33);ctx.fillStyle='rgba(196,216,201,.24)';ctx.fillRect(b.x+3,b.y+3,b.w-6,2)}
    }
    for(const tree of world.trees){ctx.fillStyle='#405d49';ctx.beginPath();ctx.arc(tree.x,tree.y,tree.r,0,Math.PI*2);ctx.fill();ctx.fillStyle='#557456';ctx.beginPath();ctx.arc(tree.x-2,tree.y-2,tree.r*.65,0,Math.PI*2);ctx.fill()}
    for(const p of world.pickups)if(!p.taken){const pulse=1+Math.sin(performance.now()/220)*.15;ctx.save();ctx.translate(p.x,p.y);ctx.rotate(Math.PI/4);ctx.fillStyle='rgba(91,230,255,.2)';ctx.fillRect(-10*pulse,-10*pulse,20*pulse,20*pulse);ctx.fillStyle='#7bf0ff';ctx.fillRect(-5,-5,10,10);ctx.restore()}
    for(const shot of shots)drawShot(shot,false);for(const shot of enemyShots)drawShot(shot,true);
    for(const enemy of enemies)drawEnemy(enemy);
    if(boss)drawBoss(boss);
    for(const p of particles)if(p.pulse){ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.strokeStyle=`rgba(91,230,255,${p.life/p.max*.7})`;ctx.lineWidth=4;ctx.stroke()}else{ctx.globalAlpha=Math.min(1,p.life*2);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1}
    drawPlayer();
    ctx.restore();
    drawRadar();
  }
  function drawShot(s,hostile){
    ctx.save();ctx.strokeStyle=hostile?'#ff8b79':s.color;ctx.shadowColor=ctx.strokeStyle;ctx.shadowBlur=hostile?8:14;ctx.lineWidth=hostile?3:4;ctx.beginPath();ctx.moveTo(s.x,s.y);ctx.lineTo(s.x-s.vx*.028,s.y-s.vy*.028);ctx.stroke();ctx.restore();
  }
  function drawPlayer(){
    const s=currentSuit();ctx.save();ctx.translate(player.x,player.y);ctx.rotate(player.angle);
    if(player.flying){ctx.fillStyle='rgba(91,230,255,.2)';ctx.beginPath();ctx.ellipse(-11,0,24,17,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#ffc77c';ctx.beginPath();ctx.moveTo(-17,-5);ctx.lineTo(-34,0);ctx.lineTo(-17,5);ctx.fill()}
    ctx.globalAlpha=player.invuln>0?.55+Math.sin(performance.now()/30)*.35:1;
    ctx.fillStyle='rgba(2,9,15,.4)';ctx.beginPath();ctx.ellipse(0,8,18,12,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=s.colors[0];ctx.beginPath();ctx.moveTo(17,0);ctx.lineTo(7,-8);ctx.lineTo(-9,-7);ctx.lineTo(-15,-12);ctx.lineTo(-18,-5);ctx.lineTo(-13,0);ctx.lineTo(-18,5);ctx.lineTo(-15,12);ctx.lineTo(-9,7);ctx.lineTo(7,8);ctx.closePath();ctx.fill();
    ctx.fillStyle=s.colors[1];ctx.beginPath();ctx.moveTo(10,-5);ctx.lineTo(2,-4);ctx.lineTo(-4,0);ctx.lineTo(2,4);ctx.lineTo(10,5);ctx.closePath();ctx.fill();
    ctx.fillStyle=s.colors[2];ctx.fillRect(14,-2,7,4);ctx.fillStyle='#e7fcff';ctx.fillRect(17,-1,3,2);
    ctx.fillStyle=s.colors[1];ctx.fillRect(-7,-12,7,5);ctx.fillRect(-7,7,7,5);
    ctx.restore();
  }
  function drawEnemy(e){
    ctx.save();ctx.translate(e.x,e.y);ctx.rotate(e.angle);ctx.fillStyle=e.hit?'#fff':(e.type==='heavy'?'#783c46':'#d46b55');ctx.beginPath();
    if(e.type==='heavy'){ctx.moveTo(15,0);ctx.lineTo(7,-12);ctx.lineTo(-9,-10);ctx.lineTo(-15,0);ctx.lineTo(-9,10);ctx.lineTo(7,12)}else{ctx.moveTo(13,0);ctx.lineTo(0,-9);ctx.lineTo(-9,-5);ctx.lineTo(-9,5);ctx.lineTo(0,9)}
    ctx.closePath();ctx.fill();ctx.fillStyle='#ffb878';ctx.fillRect(7,-2,5,4);ctx.restore();
    ctx.fillStyle='#291e24';ctx.fillRect(e.x-e.r,e.y-e.r-8,e.r*2,3);ctx.fillStyle='#ff7776';ctx.fillRect(e.x-e.r,e.y-e.r-8,e.r*2*Math.max(0,e.hp/e.maxHp),3);
  }
  function drawBoss(b){
    ctx.save();ctx.translate(b.x,b.y);ctx.rotate(b.angle);ctx.shadowColor='#ff586b';ctx.shadowBlur=18;ctx.fillStyle='#394550';ctx.beginPath();ctx.moveTo(38,0);ctx.lineTo(21,-26);ctx.lineTo(-15,-29);ctx.lineTo(-35,-13);ctx.lineTo(-29,0);ctx.lineTo(-35,13);ctx.lineTo(-15,29);ctx.lineTo(21,26);ctx.closePath();ctx.fill();ctx.shadowBlur=0;ctx.strokeStyle='#ff6674';ctx.lineWidth=2;ctx.stroke();ctx.fillStyle='#ff6c7d';ctx.fillRect(20,-5,13,10);ctx.fillStyle='#f6d5bd';ctx.fillRect(23,-2,7,4);ctx.fillStyle='#596c78';ctx.fillRect(-12,-37,17,10);ctx.fillRect(-12,27,17,10);ctx.restore();
    const bw=80;ctx.fillStyle='#211c24';ctx.fillRect(b.x-bw/2,b.y-48,bw,5);ctx.fillStyle='#ff6876';ctx.fillRect(b.x-bw/2,b.y-48,bw*Math.max(0,b.hp/b.maxHp),5);
  }
  function drawRadar(){
    const rw=radar.width,rh=radar.height,cx=rw/2,cy=rh/2,scale=.055;
    rctx.clearRect(0,0,rw,rh);rctx.fillStyle='#071923';rctx.fillRect(0,0,rw,rh);
    rctx.strokeStyle='rgba(91,230,255,.14)';for(let r=20;r<70;r+=20){rctx.beginPath();rctx.arc(cx,cy,r,0,Math.PI*2);rctx.stroke()}
    rctx.strokeStyle='rgba(91,230,255,.12)';rctx.beginPath();rctx.moveTo(cx,0);rctx.lineTo(cx,rh);rctx.moveTo(0,cy);rctx.lineTo(rw,cy);rctx.stroke();
    for(const e of enemies){const x=cx+(e.x-player.x)*scale,y=cy+(e.y-player.y)*scale;if(x>4&&x<rw-4&&y>4&&y<rh-4){rctx.fillStyle=e.type==='heavy'?'#ffbc70':'#ff7777';rctx.fillRect(x-2,y-2,4,4)}}
    if(boss){const x=cx+(boss.x-player.x)*scale,y=cy+(boss.y-player.y)*scale;rctx.fillStyle='#ff335a';rctx.beginPath();rctx.arc(x,y,5,0,Math.PI*2);rctx.fill()}
    rctx.fillStyle='#6ceaff';rctx.beginPath();rctx.moveTo(cx+Math.cos(player.angle)*6,cy+Math.sin(player.angle)*6);rctx.lineTo(cx+Math.cos(player.angle+2.5)*5,cy+Math.sin(player.angle+2.5)*5);rctx.lineTo(cx+Math.cos(player.angle-2.5)*5,cy+Math.sin(player.angle-2.5)*5);rctx.closePath();rctx.fill();
  }
  function frame(t){
    const dt=Math.min(.04,(t-last)/1000||0);last=t;
    if(running&&!paused)update(dt);
    draw();requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  function start(){running=true;paused=false;ui.overlay.classList.add('hidden');ui.pause.classList.remove('visible');last=performance.now();showToast('GREYHARBOR — YOU ARE CLEARED FOR FLIGHT')}
  ui.start.addEventListener('click',start);
  document.getElementById('help-button').addEventListener('click',()=>ui.help.classList.toggle('open'));
  document.getElementById('close-help').addEventListener('click',()=>ui.help.classList.remove('open'));
  document.getElementById('resume-button').addEventListener('click',()=>{paused=false;ui.pause.classList.remove('visible');last=performance.now()});
  function togglePause(){
    if(!running)return;
    paused=!paused;ui.pause.classList.toggle('visible',paused);last=performance.now();
  }
  const stickPointer=(e)=>{
    const rect=moveStick.getBoundingClientRect(),radius=rect.width*.36;
    const x=e.clientX-(rect.left+rect.width/2),y=e.clientY-(rect.top+rect.height/2);
    const length=Math.hypot(x,y),scale=length>radius?radius/length:1;
    virtualMove.x=x*scale/radius;virtualMove.y=y*scale/radius;
    stickKnob.style.transform=`translate(${x*scale}px, ${y*scale}px)`;
  };
  moveStick.addEventListener('pointerdown',e=>{e.preventDefault();moveStick.setPointerCapture(e.pointerId);stickPointer(e)});
  moveStick.addEventListener('pointermove',e=>{if(moveStick.hasPointerCapture(e.pointerId))stickPointer(e)});
  const releaseStick=()=>{virtualMove.x=0;virtualMove.y=0;stickKnob.style.transform='translate(0, 0)'};
  moveStick.addEventListener('pointerup',releaseStick);moveStick.addEventListener('pointercancel',releaseStick);
  function activateTouchAction(action){
    if(action==='flight'){player.flying=!player.flying;showToast(player.flying?'FLIGHT SYSTEMS ENGAGED':'FLIGHT SYSTEMS OFFLINE')}
    if(action==='pulse')pulse();
    if(action==='suit')setSuit(player.suit+1);
    if(action==='pause')togglePause();
  }
  document.querySelectorAll('.touch-button').forEach(button=>{
    const action=button.dataset.action;
    button.addEventListener('pointerdown',e=>{
      e.preventDefault();button.setPointerCapture(e.pointerId);
      if(action==='fire'){pointer.down=true;pointer.autoAim=true}
      if(action==='boost')keys.add('shift');
      activateTouchAction(action);
    });
    const release=()=>{if(action==='fire'){pointer.down=false;pointer.autoAim=false}if(action==='boost')keys.delete('shift')};
    button.addEventListener('pointerup',release);button.addEventListener('pointercancel',release);
    button.addEventListener('click',e=>{if(e.detail===0)activateTouchAction(action)});
  });
  addEventListener('keydown',e=>{
    const key=e.key.toLowerCase();if([' ','arrowup','arrowdown','arrowleft','arrowright'].includes(key))e.preventDefault();
    if(key==='escape'&&running){paused=!paused;ui.pause.classList.toggle('visible',paused);last=performance.now();return}
    if(key===' '&&running){player.flying=!player.flying;showToast(player.flying?'FLIGHT SYSTEMS ENGAGED':'FLIGHT SYSTEMS OFFLINE')}
    if(key>='1'&&key<='4')setSuit(Number(key)-1);
    keys.add(key);
  });
  addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
  addEventListener('blur',()=>{keys.clear();pointer.down=false;pointer.autoAim=false;releaseStick()});
  canvas.addEventListener('pointermove',e=>{pointer.x=e.clientX;pointer.y=e.clientY});
  canvas.addEventListener('pointerdown',e=>{if(e.button===0){pointer.down=true;pointer.autoAim=e.pointerType==='touch';canvas.setPointerCapture(e.pointerId)}});
  canvas.addEventListener('pointerup',()=>{pointer.down=false;pointer.autoAim=false});
  canvas.addEventListener('pointercancel',()=>{pointer.down=false;pointer.autoAim=false});
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
})();
