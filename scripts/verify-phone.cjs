// Run after serving the repo on port 5173, connecting the phone with
// `adb reverse tcp:5173 tcp:5173` and `adb forward tcp:9222 localabstract:chrome_devtools_remote`,
// and opening http://127.0.0.1:5173/?test=touch-hit in the phone's Chrome browser.
// Pass a different full URL as the first argument when avoiding an old test tab/cache.
const assert = require('node:assert/strict');

async function main() {
  const pages = await (await fetch('http://127.0.0.1:9222/json')).json();
  const testUrl = process.argv[2] || 'http://127.0.0.1:5173/?test=touch-hit';
  const page = pages.find(p => p.type === 'page' && p.url === testUrl);
  assert(page, 'Game page is not open in phone Chrome');
  const activated = await fetch('http://127.0.0.1:9222/json/activate/' + page.id);
  assert(activated.ok, 'Could not activate the game tab');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = ({data}) => {
    const msg = JSON.parse(data);
    if (!pending.has(msg.id)) return;
    const {resolve, reject} = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  };
  function call(method, params = {}) {
    return new Promise((resolve, reject) => {
      const n = ++id;
      pending.set(n, {resolve, reject});
      ws.send(JSON.stringify({id:n, method, params}));
    });
  }
  async function value(expression) {
    const r = await call('Runtime.evaluate', {expression, returnByValue:true, awaitPromise:true});
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
    return r.result.value;
  }
  async function touch(type, x, y) {
    await call('Input.dispatchTouchEvent', {
      type,
      touchPoints:type === 'touchEnd' ? [] : [{x,y,id:1}],
    });
  }
  async function tap(x,y) {
    await touch('touchStart',x,y);
    await touch('touchEnd',x,y);
  }
  async function jitterTap(x,y) {
    await touch('touchStart',x,y);
    await touch('touchMove',x+10,y+8);
    await touch('touchEnd',x+10,y+8);
  }
  async function drag(x,y,dx,dy) {
    await touch('touchStart',x,y);
    await touch('touchMove',x+dx/2,y+dy/2);
    await touch('touchMove',x+dx,y+dy);
    await touch('touchEnd',x+dx,y+dy);
  }
  try {
    const viewport = await value("gate.hidden=true;setSky('number');layoutStars();soundLevel=0;rockets.length=0;window.__originalLaunchRocket ||= launchRocket;window.__launches=0;launchRocket=(...args)=>{window.__launches++;return window.__originalLaunchRocket(...args)};crocShown=false;crocOffsetX=0;crocOffsetY=0;animalsPlaced=false;placeAnimals();rabbitDir=0;turtleDir=0;({width:W,height:H})");
    assert.equal(await value('Math.abs(c.getBoundingClientRect().top-visualViewport.offsetTop)<2 && Math.abs(H-visualViewport.height)<2'),true,'Canvas misses the visible phone viewport');
    assert.equal(await value('getComputedStyle(c).userSelect'),'none','Canvas is selectable on touch');
    assert.equal(await value('getComputedStyle(c).webkitTapHighlightColor'),'rgba(0, 0, 0, 0)','Canvas touch highlight is visible');
    const moon = await value('({x:moon.x,y:moon.y})');
    await tap(moon.x,moon.y);
    assert.equal(await value("document.getElementById('stage')===null && document.getElementById('media')===null && window.__launches===0"),true,'Moon tap opened media or fired a rocket');
    const star = await value('({x:skyStars[0].x,y:skyStars[0].y,n:skyStars[0].n})');
    const beforeTap = await value('window.__launches');
    await tap(star.x,star.y);
    const starTap = await value('({rockets:window.__launches,target:rockets.at(-1)&&[rockets.at(-1).tx,rockets.at(-1).ty],x:skyStars[0].x,y:skyStars[0].y})');
    assert(starTap.rockets > beforeTap, 'Number tap did not fire a rocket');
    assert.deepEqual(starTap.target,[star.x,star.y]);
    assert.equal(starTap.x,star.x);

    const firstMove = await value('({x:skyStars[1].x,y:skyStars[1].y,rockets:window.__launches})');
    await touch('touchStart',firstMove.x,firstMove.y);
    await touch('touchMove',firstMove.x+4,firstMove.y+3);
    const instantStar = await value('({x:skyStars[1].x,y:skyStars[1].y})');
    assert(Math.abs(instantStar.x-firstMove.x-4)<2 && Math.abs(instantStar.y-firstMove.y-3)<2,'Number did not follow the first small move');
    await touch('touchEnd',firstMove.x+4,firstMove.y+3);
    const shortTap = await value('({x:skyStars[1].x,y:skyStars[1].y,rockets:window.__launches})');
    assert(Math.abs(shortTap.x-firstMove.x)<2 && Math.abs(shortTap.y-firstMove.y)<2,'Short number tap left it displaced');
    assert(shortTap.rockets>firstMove.rockets,'Short number tap did not launch');

    const dragStar = await value('({x:skyStars[1].x,y:skyStars[1].y})');
    const rocketCount = await value('window.__launches');
    await drag(dragStar.x,dragStar.y,35,25);
    const starMoved = await value('({x:skyStars[1].x,y:skyStars[1].y,pinned:skyStars[1].pinned,rockets:window.__launches})');
    assert(Math.abs(starMoved.x-dragStar.x-35)<3 && Math.abs(starMoved.y-dragStar.y-25)<3,'Number drag did not move it');
    assert.equal(starMoved.pinned,true);
    assert.equal(starMoved.rockets,rocketCount,'Number drag fired a rocket');

    await value("setSky('color')");
    const colorStar = await value('({x:skyStars[0].x,y:skyStars[0].y,rockets:window.__launches})');
    await tap(colorStar.x,colorStar.y);
    const colorTap = await value('({rockets:window.__launches,target:rockets.at(-1)&&[rockets.at(-1).tx,rockets.at(-1).ty]})');
    assert(colorTap.rockets>colorStar.rockets,'Star tap did not fire a rocket');
    assert.deepEqual(colorTap.target,[colorStar.x,colorStar.y]);
    const colorDrag = await value('({x:skyStars[1].x,y:skyStars[1].y,rockets:window.__launches})');
    await drag(colorDrag.x,colorDrag.y,30,24);
    const colorMoved = await value('({x:skyStars[1].x,y:skyStars[1].y,rockets:window.__launches})');
    assert(Math.abs(colorMoved.x-colorDrag.x-30)<3 && Math.abs(colorMoved.y-colorDrag.y-24)<3,'Star drag did not move it');
    assert.equal(colorMoved.rockets,colorDrag.rockets,'Star drag fired a rocket');

    for (const kind of ['rabbit','turtle']) {
      const v = kind === 'rabbit' ? 'rabbit' : 'turtle';
      const start = await value(`({x:${v}X,y:${v}Y,rockets:window.__launches})`);
      await tap(start.x,start.y);
      const tapped = await value(`({rockets:window.__launches,dir:${v}Dir})`);
      assert.equal(tapped.rockets,start.rockets,`${kind} tap fired a rocket`);
      const firstDx=start.x>viewport.width/2?-5:5;
      await touch('touchStart',start.x+15,start.y);
      await touch('touchMove',start.x+15+firstDx,start.y+4);
      const following = await value(`({x:${v}X,y:${v}Y})`);
      assert(Math.abs(following.x-start.x-firstDx)<2 && Math.abs(following.y-start.y-4)<2,`${kind} did not follow the first small move`);
      await touch('touchEnd',start.x+15+firstDx,start.y+4);
      const jittered = await value(`({dir:${v}Dir,rockets:window.__launches})`);
      assert.equal(jittered.dir,1,`${kind} small finger movement suppressed its tap`);
      assert.equal(jittered.rockets,start.rockets,`${kind} small finger movement fired a rocket`);
      await value(`${v}Dir=0`);
      const beforeDrag = await value(`({x:${v}X,y:${v}Y,rockets:window.__launches})`);
      const dx=beforeDrag.x>viewport.width/2?-32:32;
      await drag(beforeDrag.x,beforeDrag.y,dx,-28);
      const moved = await value(`({x:${v}X,y:${v}Y,rockets:window.__launches})`);
      assert(Math.abs(moved.x-beforeDrag.x-dx)<4 && Math.abs(moved.y-beforeDrag.y+28)<4,`${kind} drag did not move it`);
      assert.equal(moved.rockets,beforeDrag.rockets,`${kind} drag fired a rocket`);
    }

    const eyeDrag = await value('({x:crocEye.x,y:crocEye.y,shown:crocShown,offsetX:crocOffsetX,offsetY:crocOffsetY,rockets:window.__launches})');
    await drag(eyeDrag.x,eyeDrag.y,35,-25);
    const eyeMoved = await value('({shown:crocShown,offsetX:crocOffsetX,offsetY:crocOffsetY,rockets:window.__launches})');
    assert(Math.abs(eyeMoved.offsetX-eyeDrag.offsetX-35)<3 && Math.abs(eyeMoved.offsetY-eyeDrag.offsetY+25)<3,'Crocodile eye drag did not move it');
    assert.equal(eyeMoved.shown,eyeDrag.shown,'Crocodile eye drag toggled the body');
    assert.equal(eyeMoved.rockets,eyeDrag.rockets,'Crocodile eye drag fired a rocket');
    await new Promise(resolve=>setTimeout(resolve,100));
    const nearRabbit = await value('rabbitX=crocEye.x+30;rabbitY=crocEye.y+40;rabbitDir=0;({x:crocEye.x+28,y:crocEye.y,crocX:crocOffsetX,crocY:crocOffsetY,rabbitX,rabbitY,selected:animalSteer(crocEye.x+28,crocEye.y,rabbitX,rabbitY,rabbitFace,rabbitBox)!==null||crocEyeHit(crocEye.x+28,crocEye.y),rockets:window.__launches})');
    assert.equal(nearRabbit.selected,false,'Nearby empty space was classified as an object');
    await drag(nearRabbit.x,nearRabbit.y,20,-20);
    const nearMoved = await value('({crocX:crocOffsetX,crocY:crocOffsetY,rabbitX,rabbitY,rockets:window.__launches})');
    assert.equal(nearMoved.crocX,nearRabbit.crocX,'Dragging near rabbit moved crocodile');
    assert.equal(nearMoved.crocY,nearRabbit.crocY,'Dragging near rabbit moved crocodile');
    assert.equal(nearMoved.rabbitX,nearRabbit.rabbitX,'Dragging outside rabbit moved rabbit');
    assert.equal(nearMoved.rabbitY,nearRabbit.rabbitY,'Dragging outside rabbit moved rabbit');
    assert.equal(nearMoved.rockets,nearRabbit.rockets,'Dragging empty space launched a rocket');
    await value('rabbitX=W-70;rabbitY=H-145');
    await new Promise(resolve=>setTimeout(resolve,100));
    const eye = await value('({x:crocEye.x,y:crocEye.y,shown:crocShown,rockets:window.__launches})');
    await jitterTap(eye.x,eye.y);
    const eyeTap = await value('({shown:crocShown,rockets:window.__launches})');
    assert.equal(eyeTap.shown,true,'Crocodile eye tap did not reveal the body');
    assert.equal(eyeTap.rockets,eye.rockets,'Crocodile eye tap fired a rocket');
    await value('turtleX=crocEye.x;turtleY=crocEye.y;turtleDir=0');
    await tap(eye.x,eye.y);
    assert.equal(await value('crocShown'),false,'Eye tap did not hide crocodile when another animal overlapped');
    await value('turtleX=W-90;turtleY=H-28;turtleDir=0');
    await tap(eye.x,eye.y);
    assert.equal(await value('crocShown'),true,'Crocodile eye tap did not show the body again');
    await new Promise(resolve=>setTimeout(resolve,100));
    const overlap = await value('turtleDir=0;turtleX=Math.max(80,Math.min(W-90,crocGeom.x+20*crocGeom.s));turtleY=crocGeom.y+20*crocGeom.s;({x:turtleX,y:turtleY,underCroc:crocBodyHit(turtleX,turtleY),rockets:window.__launches})');
    assert(overlap.underCroc,'Turtle and crocodile overlap setup failed');
    await tap(overlap.x,overlap.y);
    assert.equal(await value('window.__launches'),overlap.rockets,'Overlapping turtle tap fired a rocket');
    await drag(overlap.x,overlap.y,30,-25);
    const overlapMoved = await value('({x:turtleX,y:turtleY,rockets:window.__launches})');
    assert(Math.abs(overlapMoved.x-overlap.x-30)<3 && Math.abs(overlapMoved.y-overlap.y+25)<3,'Overlapping turtle drag did not move it');
    assert.equal(overlapMoved.rockets,overlap.rockets,'Overlapping turtle drag fired a rocket');
    await value('turtleX=W-90;turtleY=H-28;turtleDir=0');
    await new Promise(resolve=>setTimeout(resolve,100));
    const body = await value('({x:crocGeom.x+20*crocGeom.s,y:crocGeom.y+20*crocGeom.s,offsetX:crocOffsetX,offsetY:crocOffsetY,rockets:window.__launches})');
    await tap(body.x,body.y);
    assert.equal(await value('window.__launches'),body.rockets,'Crocodile body tap fired a rocket');
    await touch('touchStart',body.x,body.y);
    await touch('touchMove',body.x+5,body.y-4);
    const instantCroc = await value('({x:crocOffsetX,y:crocOffsetY})');
    assert(Math.abs(instantCroc.x-body.offsetX-5)<2 && Math.abs(instantCroc.y-body.offsetY+4)<2,'Crocodile body did not follow the first small move');
    await touch('touchMove',body.x+36,body.y-30);
    await touch('touchEnd',body.x+36,body.y-30);
    const crocMoved = await value('({x:crocOffsetX,y:crocOffsetY,rockets:window.__launches})');
    assert(Math.abs(crocMoved.x-body.offsetX-36)<3 && Math.abs(crocMoved.y-body.offsetY+30)<3,'Crocodile drag did not move it');
    assert.equal(crocMoved.rockets,body.rockets,'Crocodile drag fired a rocket');

    await value('rabbitX=60;rabbitY=H-28;rabbitDir=0');
    await new Promise(resolve=>setTimeout(resolve,100));
    const snout = await value('({x:crocSnout.x,y:crocSnout.y,open:crocOpen,rockets:window.__launches})');
    await tap(snout.x,snout.y);
    const snoutTap = await value('({open:crocOpen,rockets:window.__launches})');
    assert.notEqual(snoutTap.open,snout.open,'Crocodile snout tap had no action');
    assert.equal(snoutTap.rockets,snout.rockets,'Crocodile snout tap fired a rocket');

    const background = await value('({x:W/2,y:H/2,rockets:window.__launches})');
    await drag(background.x,background.y,35,25);
    assert.equal(await value('window.__launches'),background.rockets,'Background drag fired a rocket');
    await tap(background.x,background.y);
    assert((await value('window.__launches'))>background.rockets,'Background tap did not fire a rocket');

    console.log('Phone Chrome: objects follow the first small touch move; short touch still clicks; eye tap hides and shows crocodile with priority; drag, rocket, and background behavior pass. PASS');
  } finally { ws.close(); }
}
main().catch(e => { console.error(e); process.exitCode=1; });
