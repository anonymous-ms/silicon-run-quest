'use strict';
const photoresistIndex=stations.findIndex(station=>station.type==='spinner');
let photoresistReadout=null,photoresistChamber=null,chamberModuleUsed=false;
// Keep chamber UI units ergonomic while translating its 0-100% and 0-1800 rpm sliders into the existing recipe ranges.
function installPhotoresistStation(){
  if(photoresistIndex<0||!globalThis.PhotoresistChamber)return;
  const launcher=$('openPhotoresist'),overlay=document.createElement('div'),frame=document.createElement('section'),root=document.createElement('div'),close=document.createElement('button');
  overlay.className='pr-runtime-overlay';overlay.hidden=true;
  frame.className='pr-runtime-frame';frame.setAttribute('role','dialog');frame.setAttribute('aria-modal','true');frame.setAttribute('aria-label','Photoresist deposition station');
  root.className='pr-runtime-root';close.className='pr-runtime-close';close.type='button';close.textContent='EXIT STATION';
  frame.append(close,root);overlay.appendChild(frame);document.body.appendChild(overlay);
  launcher.style.cssText='width:100%;margin-top:9px;padding:8px;border:1px solid #31d7f3;border-radius:4px;color:#03151b;background:linear-gradient(90deg,#4de0ff,#78ffbd);font-weight:900;font-size:9px;pointer-events:auto';
  function runtimeState(){
    const st=status[photoresistIndex],machine=machines[photoresistIndex+1];
    return{canStart:!!machine?.body&&st.state==='loaded'&&st.doorAmount<=5/90,running:st.state==='running',doorOpen:st.doorAmount>.08,flowPercent:Math.round(10+(st.values.flow-.8)/2.2*90),rpmDisplay:Math.round((st.values.rpm-1800)*.75)}
  }
  function closeStation(){
    if(overlay.hidden)return;
    overlay.hidden=true;
    if(photoresistChamber)photoresistChamber.setRuntimeState(runtimeState());
  }
  function openStation(){
    overlay.hidden=false;
    Object.keys(keys).forEach(key=>keys[key]=false);
    try{document.exitPointerLock?.()}catch{}
    photoresistChamber?.resize();
    requestAnimationFrame(()=>{photoresistChamber?.resize();photoresistChamber?.setRuntimeState(runtimeState())});
  }
  function resetChamberState(){
    chamberModuleUsed=false;
    photoresistReadout=null;
    if(photoresistChamber&&status[photoresistIndex]?.state!=='running')photoresistChamber.reset();
  }
  photoresistChamber=PhotoresistChamber.mount({root,bridge:{
    getState:runtimeState,
    setFlow(percent){status[photoresistIndex].values.flow=clamp(.8+(percent-10)/90*2.2,.8,3);updateControlMeshes(photoresistIndex)},
    setRpm(value){status[photoresistIndex].values.rpm=clamp(1800+value/ .75,1800,4200);updateControlMeshes(photoresistIndex)},
    setDoor(open){const st=status[photoresistIndex];if(open!==(st.doorTarget>.5))toggleDoor(photoresistIndex)},
    onStart(){const st=status[photoresistIndex],machine=machines[photoresistIndex+1];if(st.state==='loaded'&&machine?.body&&st.doorAmount<=5/90)startProcess(photoresistIndex);if(st.state==='running'){chamberModuleUsed=true;return true}return false},
    onStop(){if(status[photoresistIndex].state==='running'){if(chamberModuleUsed&&photoresistReadout)status[photoresistIndex].metric=photoresistReadout.thicknessNm/1000;stopProcess(photoresistIndex)}},
    onReset(){chamberModuleUsed=false;photoresistReadout=null;const st=status[photoresistIndex];if(st.state!=='running')return;st.cycle=null;st.metric=0;st.state='loaded';state.cycle=runningCycles()[0]?.cycle||null;setLamp(photoresistIndex);updateAll()},
    onReadout(value){if(!chamberModuleUsed&&overlay.hidden)return;photoresistReadout=value;if(chamberModuleUsed&&status[photoresistIndex].state==='running')status[photoresistIndex].metric=value.thicknessNm/1000}
  }});
  launcher.onclick=openStation;close.onclick=closeStation;
  overlay.addEventListener('click',event=>{if(event.target===overlay)closeStation()});
  addEventListener('keydown',event=>{
    if(!overlay.hidden){
      if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();closeStation();return}
      event.stopImmediatePropagation();
      return;
    }
    if(event.code==='KeyM'&&!event.repeat&&!launcher.hidden&&state.started&&!state.paused&&!designWorld.active&&designMode.phase==='idle'&&!renderer.xr.isPresenting){
      const editing=event.target instanceof Element&&!!event.target.closest('input,textarea,select,[contenteditable="true"]');
      if(!editing){event.preventDefault();openStation()}
    }
  },true);
  addEventListener('keyup',event=>{if(!overlay.hidden)event.stopImmediatePropagation()},true);
  const previousMetric=calculateMetric;
  calculateMetric=function(i,t){return i===photoresistIndex&&chamberModuleUsed&&photoresistReadout?photoresistReadout.thicknessNm/1000:previousMetric(i,t)};
  const previousCompleteStage=completeStage;
  completeStage=function(i){previousCompleteStage(i);if(i===photoresistIndex)resetChamberState()};
  const previousNewRunPhotoresist=newRun;
  newRun=function(){previousNewRunPhotoresist();resetChamberState()};
  const previousMachineGui=updateMachineGui;
  updateMachineGui=function(){
    previousMachineGui();
    const focused=state.focus?.userData?.machineIndex;
    const nearby=state.nearest?.index;
    const visible=state.started&&(focused===photoresistIndex||focused==null&&nearby===photoresistIndex);
    launcher.hidden=!visible;
    launcher.textContent=status[photoresistIndex].state==='running'?'OPEN LIVE 3D STATION [M]':'OPEN 3D PROCESS MODULE [M]';
    if(!overlay.hidden)photoresistChamber.setRuntimeState(runtimeState())
  };
  const previousLoop=loop;
  loop=function(now){previousLoop(now);if(!overlay.hidden)photoresistChamber.setRuntimeState(runtimeState())};
}

function installHandAlignLaunchHook(){
  const params=new URLSearchParams(location.search);
  const enabled=params.has('debug-hand-align')||params.get('debug')==='hand-align'||params.get('test')==='hand-align';
  if(!enabled)return;

  scene.children.slice().forEach(child=>scene.remove(child));
  scene.background=new THREE.Color(0x020406);
  scene.fog=null;
  state.started=false;
  state.paused=true;
  controlsTraining.active=false;

  const cameraGroup=new THREE.Group();
  camera.position.set(0,.12,.46);
  camera.rotation.set(0,0,0);
  scene.add(camera);

  scene.add(new THREE.HemisphereLight(0xffffff,0x18202a,2));
  const keyLight=new THREE.DirectionalLight(0xffffff,2);
  keyLight.position.set(.4,.6,.6);
  scene.add(keyLight);
  const rimLight=new THREE.DirectionalLight(0x53e7ff,1.4);
  rimLight.position.set(-.4,.2,-.5);
  scene.add(rimLight);

  const style=document.createElement('style');
  style.textContent='#intro,#hud,#machineGui,#mapWrap,#processStrip,#xrButton,#tutorialCoach,#report,#settingsPanel,#desktopPausePanel,#controlHelpPanel,#controlsTrainingPanel,#designTerminal,#developerDebugPane,#performancePane,.controls,.developer-stack,#log,#prompt,#crosshair,#focusTag{display:none!important}.hand-align-panel{position:fixed;z-index:10001;left:18px;top:18px;width:330px;color:#dcecf2;background:rgba(5,12,17,.96);border:1px solid #53e7ff;border-radius:8px;padding:14px;font-family:system-ui,sans-serif;font-size:12px}.hand-align-panel h2{margin:0 0 8px;font-size:16px;color:#53e7ff}.hand-align-panel label{display:grid;grid-template-columns:82px 1fr 58px;align-items:center;gap:7px;margin:6px 0}.hand-align-panel input[type=range]{width:100%}.hand-align-panel input[type=number]{width:58px;color:#eaf7fb;background:#0b1a22;border:1px solid #315163}.hand-align-panel select,.hand-align-panel button{color:#eaf7fb;background:#0b1a22;border:1px solid #315163;border-radius:4px;padding:5px}.hand-align-panel pre{max-height:110px;overflow:auto;margin:8px 0;color:#67f6a3;background:#02070a;padding:8px;font:11px monospace}.hand-align-help{color:#91a8b4;line-height:1.45}';
  document.head.appendChild(style);

  document.body.classList.add('hand-align-debug');
  const panel=document.createElement('aside');
  panel.className='hand-align-panel';
  panel.innerHTML='<h2>VR Hand Alignment</h2><label>Hand<select id="handAlignHand"><option value="right">Right</option><option value="left">Left</option></select><span></span></label><div id="handAlignPosition"></div><div id="handAlignRotation"></div><div class="hand-align-help">A/D X · W/S Y · Q/E Z<br>Arrow keys adjust Euler X/Y/Z<br>C cycle view · R reset · H handedness · V gizmos<br>GIZMOS: X red · Y green · Z blue</div><pre id="handAlignReadout"></pre><button id="handAlignCopy" type="button">COPY OFFSET JSON</button>';
  document.body.appendChild(panel);

  let handedness=params.get('hand')==='left'?'left':'right';
  let showGizmos=true;
  let viewIndex=0;
  const viewPresets=[
    {position:[0,.12,.46],target:[0,0,0]},
    {position:[.46,.12,0],target:[0,0,0]},
    {position:[0,.46,.12],target:[0,0,0]}
  ];
  const offsets={
    right:{position:[.031,-.083,.046],rotation:[.10471975511965978,-.24434609527920614,1.5533430342749532]},
    left:{position:[-.031,-.083,.046],rotation:[.10471975511965978,.24434609527920614,-1.5533430342749532]}
  };

  const root=new THREE.Group();
  root.name='hand-align-controller-root';
  root.position.set(0,0,0);
  root.rotation.set(0,0,0);
  scene.add(root);
  const ghostData=[];
  let activeHand=null;

  function axisGizmo(parent,length=.11){
    const group=new THREE.Group();
    group.name='hand-align-axis-gizmo';
    group.add(new THREE.ArrowHelper(new THREE.Vector3(1,0,0),new THREE.Vector3(),length,0xff2947,.018,.012));
    group.add(new THREE.ArrowHelper(new THREE.Vector3(0,1,0),new THREE.Vector3(),length,0x67f66a,.018,.012));
    group.add(new THREE.ArrowHelper(new THREE.Vector3(0,0,1),new THREE.Vector3(),length,0x2a88ff,.018,.012));
    parent.add(group);
    return group;
  }
  const controllerGizmo=axisGizmo(root,.13);

  let handGizmo=null;
  function rebuildHand(){
    if(activeHand){
      activeHand.parent?.remove(activeHand);
    }
    const grip=new THREE.Group();
    grip.name=`${handedness}-touch-plus-debug-grip`;
    root.add(grip);
    activeHand=grip;
    createGhostHand(grip,handedness,handedness==='left'?0:1);
    const data=phys.handData[handedness==='left'?0:1];
    const offset=offsets[handedness];
    data.root.position.set(offset.position[0],offset.position[1],offset.position[2]);
    data.root.rotation.order='XYZ';
    data.root.rotation.set(offset.rotation[0],offset.rotation[1],offset.rotation[2]);
    data.root.scale.set(handedness==='left'?-1:1,1,1);
    if(handGizmo?.parent)handGizmo.parent.remove(handGizmo);
    handGizmo=axisGizmo(data.root,.095);
    controllerGizmo.visible=showGizmos;
    handGizmo.visible=showGizmos;
    buildControls();
  }

  function readout(){
    const offset=offsets[handedness];
    const rot=offset.rotation.map(value=>Number(THREE.MathUtils.radToDeg(value).toFixed(2)));
    const pos=offset.position.map(value=>Number(value.toFixed(5)));
    const json={hand:handedness,position:{x:pos[0],y:pos[1],z:pos[2]},eulerDegrees:{x:rot[0],y:rot[1],z:rot[2]},eulerRadians:{x:offset.rotation[0],y:offset.rotation[1],z:offset.rotation[2]}};
    $('handAlignReadout').textContent=JSON.stringify(json,null,2);
    console.log('[HandAlign]',JSON.stringify(json));
  }

  function buildControls(){
    const positionHost=$('handAlignPosition');
    const rotationHost=$('handAlignRotation');
    positionHost.innerHTML='';
    rotationHost.innerHTML='';
    const positionNames=['X','Y','Z'],rotationNames=['X','Y','Z'];
    positionNames.forEach((name,index)=>{
      const label=document.createElement('label');
      label.innerHTML=`<span>Position ${name}</span><input type="range" min="-0.30" max="0.30" step="0.001" value="${offsets[handedness].position[index]}"><input type="number" step="0.001" value="${offsets[handedness].position[index]}">`;
      const range=label.querySelector('input[type=range]'),number=label.querySelector('input[type=number]');
      range.oninput=()=>{const v=Number(range.value);offsets[handedness].position[index]=v;number.value=v.toFixed(3);reapply()};
      number.oninput=()=>{const v=Number(number.value);if(!Number.isFinite(v))return;offsets[handedness].position[index]=v;range.value=String(v);reapply()};
      positionHost.appendChild(label);
    });
    rotationNames.forEach((name,index)=>{
      const label=document.createElement('label');
      const degrees=THREE.MathUtils.radToDeg(offsets[handedness].rotation[index]);
      label.innerHTML=`<span>Rotation ${name}</span><input type="range" min="-180" max="180" step="1" value="${degrees.toFixed(2)}"><input type="number" step="1" value="${degrees.toFixed(2)}">`;
      const range=label.querySelector('input[type=range]'),number=label.querySelector('input[type=number]');
      range.oninput=()=>{const v=THREE.MathUtils.degToRad(Number(range.value));offsets[handedness].rotation[index]=v;number.value=Number(range.value).toFixed(1);reapply()};
      number.oninput=()=>{const v=THREE.MathUtils.degToRad(Number(number.value));if(!Number.isFinite(v))return;offsets[handedness].rotation[index]=v;range.value=String(Number(number.value));reapply()};
      rotationHost.appendChild(label);
    });
  }

  function reapply(){
    if(!activeHand)return;
    const data=phys.handData[handedness==='left'?0:1];
    if(!data)return;
    const offset=offsets[handedness];
    data.root.position.set(offset.position[0],offset.position[1],offset.position[2]);
    data.root.rotation.order='XYZ';
    data.root.rotation.set(offset.rotation[0],offset.rotation[1],offset.rotation[2]);
    data.root.scale.set(handedness==='left'?-1:1,1,1);
    readout();
  }

  $('handAlignHand').value=handedness;
  $('handAlignHand').onchange=event=>{handedness=event.target.value;rebuildHand();readout()};
  $('handAlignCopy').onclick=async()=>{
    const text=$('handAlignReadout').textContent;
    try{await navigator.clipboard?.writeText(text)}catch{}
  };

  function applyCameraPreset(){
    const preset=viewPresets[viewIndex];
    camera.position.set(preset.position[0],preset.position[1],preset.position[2]);
    camera.lookAt(preset.target[0],preset.target[1],preset.target[2]);
  }
  addEventListener('keydown',event=>{
    if(event.repeat)return;
    const offset=offsets[handedness];
    const step=event.shiftKey?0.01:0.001;
    if(event.key==='a'||event.key==='A')offset.position[0]-=step;
    else if(event.key==='d'||event.key==='D')offset.position[0]+=step;
    else if(event.key==='w'||event.key==='W')offset.position[1]+=step;
    else if(event.key==='s'||event.key==='S')offset.position[1]-=step;
    else if(event.key==='q'||event.key==='Q')offset.position[2]-=step;
    else if(event.key==='e'||event.key==='E')offset.position[2]+=step;
    else if(event.key==='ArrowUp')offset.rotation[0]+=THREE.MathUtils.degToRad(event.shiftKey?10:1);
    else if(event.key==='ArrowDown')offset.rotation[0]-=THREE.MathUtils.degToRad(event.shiftKey?10:1);
    else if(event.key==='ArrowLeft')offset.rotation[1]-=THREE.MathUtils.degToRad(event.shiftKey?10:1);
    else if(event.key==='ArrowRight')offset.rotation[1]+=THREE.MathUtils.degToRad(event.shiftKey?10:1);
    else if(event.key==='h'||event.key==='H'){handedness=handedness==='left'?'right':'left';$('handAlignHand').value=handedness;rebuildHand()}
    else if(event.key==='c'||event.key==='C'){viewIndex=(viewIndex+1)%viewPresets.length;applyCameraPreset()}
    else if(event.key==='v'||event.key==='V'){showGizmos=!showGizmos;controllerGizmo.visible=showGizmos;if(handGizmo)handGizmo.visible=showGizmos}
    else if(event.key==='r'||event.key==='R'){offset.position.splice(0,3,...(handedness==='right'?[.031,-.083,.046]:[-.031,-.083,.046]));offset.rotation.splice(0,3,...(handedness==='right'?[.10471975511965978,-.24434609527920614,1.5533430342749532]:[.10471975511965978,.24434609527920614,-1.5533430342749532]))}
    else return;
    reapply();buildControls();
  });

  rebuildHand();
  readout();
  applyCameraPreset();

  globalThis.__handAlignDebug={
    getOffset:()=>({hand:handedness,position:[...offsets[handedness].position],rotation:[...offsets[handedness].rotation]}),
    setOffset:(position,rotation)=>{offsets[handedness].position=[...position];offsets[handedness].rotation=[...rotation];reapply();buildControls()},
    setHandedness:value=>{if(!['left','right'].includes(value))return;handedness=value;$('handAlignHand').value=value;rebuildHand();readout()},
    copyJson:()=>$('handAlignReadout').textContent
  };

  loop=function(now){
    const dt=.016;
    renderer.render(scene,camera);
  };
  renderer.setAnimationLoop(loop);
  toast('Hand alignment debug hook active.');
}

function installMaskExposureTestHook(){
  const index=stations.findIndex(station=>station.type==='aligner');
  if(index<0)throw new Error('Mask exposure test hook could not find the aligner station.');
  const machine=machines[index+1],st=status[index],effect=effects.find(item=>item.kind==='aligner'&&item.index===index);
  if(!machine||!effect)throw new Error('Mask exposure test hook could not find the aligner geometry or animation.');
  state.username='Lithography Test';
  state.started=true;
  if($('username'))$('username').value=state.username;
  if($('operator'))$('operator').textContent=state.username;
  if($('intro'))$('intro').style.display='none';
  if($('xrButton'))$('xrButton').style.display='block';
  newRun();
  if(parallel.active){
    parallel.active.nextStage=index;
    parallel.active.view.visible=false;
    syncActiveWafer(parallel.active);
  }
  state.current=index;
  state.runStart=performance.now();
  status.forEach((stationState,stationIndex)=>{stationState.state=stationIndex<index?'complete':stationIndex===index?'running':'locked';setLamp(stationIndex)});
  st.doorAmount=0;st.doorTarget=0;st.values.line='365 nm I-line';
  const timeScale=clamp(stations[index].targetSeconds/8,3,25),startProgress=.18;
  st.cycle={i:index,start:performance.now()-(stations[index].targetSeconds*startProgress/timeScale*1000),processSeconds:0,timeScale};
  state.cycle=st.cycle;
  machine.wafer.position.copy(machine.waferHome);
  machine.wafer.visible=true;
  if(machine.door)machine.door.rotation.y=0;
  const positionCamera=(distance=4)=>{
    player.position.set(machine.world.x+distance,2.4,machine.world.z);
    yaw=Math.PI/2;
    pitch=-.1;
    player.rotation.y=yaw;
    camera.rotation.order='YXZ';
    camera.rotation.x=pitch;
  };
  positionCamera();
  refreshWaferVisual(machine.wafer,index,st.metric/stations[index].metric.target,st.values);
  const previousAnimateEffects=animateEffects;
  animateEffects=function(t,dt){
    previousAnimateEffects(t,dt);
    if(st.state==='running')refreshWaferVisual(machine.wafer,index,st.metric/stations[index].metric.target,st.values);
  };
  updateAll();
  $('hudStage').textContent=stations[index].name;
  $('objectiveMain').textContent='Align mask and expose wafer';
  $('objectiveSub').textContent='The reticle aligns over the CCD wafer as the I-line shutter opens and the UV dose accumulates.';
  if($('tutorialCoach'))$('tutorialCoach').hidden=true;
  toast('Test hook active: Mask Aligner is aligning and exposing the CCD reticle.');
  globalThis.__maskExposureTestHook={
    stationIndex:index,
    positionCamera,
    setProgress:ratio=>{
      const progress=clamp(Number(ratio)||0,0,1);
      st.cycle.start=performance.now()-(stations[index].targetSeconds*progress/timeScale*1000);
      st.metric=calculateMetric(index,stations[index].targetSeconds*progress);
      refreshWaferVisual(machine.wafer,index,st.metric/stations[index].metric.target,st.values);
    },
    getState:()=>({
      currentStationIndex:state.current,
      stationState:st.state,
      processSeconds:st.cycle?.processSeconds||0,
      dose:st.metric,
      reticleVisible:!!scene.getObjectByName('photomask-chrome-reticle'),
      waferVisible:machine.wafer.visible,
      exposureOpacity:machine.wafer.children.find(child=>child.userData.layer==='exposure')?.material.opacity||0,
      shutterTravel:effect.shutter.position.x-effect.shutterHome.x,
      beamOpacity:effect.beam.material.opacity,
      uvLightIntensity:effect.light?.intensity||0,
      stagePosition:effect.stage.position.toArray()
    })
  };
}
function installTestLaunchHook(){
  const hook=new URLSearchParams(location.search).get('test');
  if(hook==='mask-exposure'){installMaskExposureTestHook();return}
  if(hook!=='oxidation-snap')return;
  state.username='TestOperator';
  if($('username'))$('username').value='TestOperator';
  if($('operator'))$('operator').textContent='TestOperator';
  state.started=true;
  if($('intro'))$('intro').style.display='none';
  if($('xrButton'))$('xrButton').style.display='block';
  newRun();
  state.runStart=performance.now();
  const oxidationIndex=stations.findIndex(station=>station.type==='deposition');
  if(oxidationIndex<0)return;
  state.current=oxidationIndex;
  const machine=machines[oxidationIndex+1],st=status[oxidationIndex];
  status[0].state='complete';
  setLamp(0);
  st.state='ready';
  st.doorTarget=1;
  st.doorAmount=1.5;
  phys.doorVelocities[oxidationIndex]=0;
  if(machine?.door&&!machine.carriage)machine.door.rotation.y=-machine.doorMaxAngle;
  if(machine?.carriage)machine.carriage.position.z=machine.carriageOpenZ;
  setLamp(oxidationIndex);
  const body=spawnStockWafer(true);
  if(body){
    body.nextStage=oxidationIndex;
    body.startedAt=state.runStart;
    body.staged=false;
    body.view.position.copy(machine.wafer.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(.29,.12,0));
    body.view.rotation.set(0,0,0);
    syncActiveWafer(body);
  }
  player.position.set(4.2,2.58,3);
  yaw=-Math.PI/2;
  pitch=-.25;
  player.rotation.y=yaw;
  camera.rotation.order='YXZ';
  camera.rotation.x=pitch;
  if(machine?.wafer){
    const locator=machine.wafer.getWorldPosition(new THREE.Vector3());
    const sphere=new THREE.Mesh(
      new THREE.SphereGeometry(WAFER_SNAP_RADIUS,24,16),
      new THREE.MeshBasicMaterial({color:C.cyan,wireframe:true,transparent:true,opacity:.28,depthWrite:false})
    );
    sphere.position.copy(locator);
    sphere.visible=false;
    sphere.name='oxidation-snap-sphere-debug';
    scene.add(sphere);
  }
  updateAll();
  toast('Test hook active: Oxidation Furnace snap sphere ready. Click viewport and hold left mouse on wafer.');
  globalThis.__oxidationSnapTestHook={
    stationIndex:oxidationIndex,
    snapRadius:WAFER_SNAP_RADIUS,
    locatorWorld:()=>machine.wafer.getWorldPosition(new THREE.Vector3()),
    getWafer:()=>body,
    getState:()=>{
      const grab=getHandGrab(desktopGrip.controller)||[...parallel.grabs.values()][0]||null;
      const locator=machine.wafer.getWorldPosition(new THREE.Vector3());
      const waferPos=body?body.view.getWorldPosition(new THREE.Vector3()):null;
      return{
        snappedStation:grab?.snappedStation??null,
        waferPos:waferPos?waferPos.toArray():null,
        locatorPos:locator.toArray(),
        distanceToLocator:waferPos?waferPos.distanceTo(locator):null,
        stationState:st.state,
        metric:st.metric,
        seated:machine.body===body
      };
    },
    getMachineState:()=>({
      stationState:st.state,
      doorTarget:st.doorTarget,
      doorAmount:st.doorAmount,
      doorAngle:machine.door.rotation.y,
      doorMaxAngle:machine.doorMaxAngle,
      carriageZ:machine.carriage?.position.z,
      carriageOpenZ:machine.carriageOpenZ,
      waferVisible:machine.wafer.visible,
      waferPosition:machine.waferPivot?.position.toArray(),
      controls:Object.fromEntries(stations[oxidationIndex].controls.map(control=>[control.key,st.values[control.key]])),
      controlAngles:machine.controls.map(control=>control.rotor.rotation.z),
      lamps:Object.fromEntries(Object.entries(machine.statusLamps||{}).map(([name,lamp])=>[name,lamp.material.emissiveIntensity])),
      heaterIntensity:effects.find(effect=>effect.kind==='modelOxidation'&&effect.index===oxidationIndex)?.heaters.map(heater=>heater.material.emissiveIntensity),
      gasFlowVisible:effects.find(effect=>effect.kind==='modelOxidation'&&effect.index===oxidationIndex)?.particles.pts.visible
    }),
    carryWafer:()=>{
      if(!body)return false;
      body.heldBy='browser-test';
      body.dynamic=false;
      body.staged=false;
      syncActiveWafer(body);
      return true;
    },
    toggleDoor:()=>toggleDoor(oxidationIndex),
    adjustControl:(key,direction)=>adjustControl({machineIndex:oxidationIndex,controlKey:key},direction),
    pressButton:action=>{
      const button=interactives.find(object=>object.userData?.action===action&&object.userData.machineIndex===oxidationIndex&&object.userData.type==='button');
      if(!button)return false;
      state.focus=button;
      if(!buttonEnabled(button.userData))return false;
      activateFocused();
      return true;
    },
    loadWafer:()=>loadWafer(oxidationIndex),
    unloadWafer:()=>unloadWafer(oxidationIndex),
    startProcess:()=>startProcess(oxidationIndex),
    stopProcess:()=>stopProcess(oxidationIndex)
  };
}

function installFeatureModules(){
  globalThis.CleanroomRealism?.init();
  globalThis.CleanroomLOD?.init();
  globalThis.CleanroomDebug?.init();
  globalThis.CleanroomPedagogy?.init();
  globalThis.CleanroomAudio?.init();
}

function warmUpMachineRendering(){
  if(typeof renderer==='undefined'||!renderer||typeof scene==='undefined'||!scene||typeof camera==='undefined'||!camera||
    typeof renderer.compile!=='function'||typeof renderer.render!=='function'||
    typeof renderer.setRenderTarget!=='function'||typeof renderer.clear!=='function'||typeof THREE==='undefined'||
    typeof scene.updateMatrixWorld!=='function'||typeof camera.clone!=='function'||
    renderer.xr?.isPresenting)return;
  const machineRoots=machines.filter(machine=>machine?.kind==='fabrication'&&machine.group);
  if(!machineRoots.length||machineRoots.some(machine=>typeof machine.group.traverse!=='function'||typeof machine.group.getWorldPosition!=='function'))return;
  const visibility=[];
  const geometryWarmups=globalThis.CleanroomLOD?.getGeometryWarmupRecords?.()||[];
  const originalGeometries=geometryWarmups.map(record=>[record.mesh,record.mesh.geometry]);
  let previousTarget=null,hasPreviousTarget=false,warmupStarted=false;
  try{
    machineRoots.forEach(machine=>machine.group.traverse(object=>{
      visibility.push([object,object.visible]);
      object.visible=true;
    }));
    scene.updateMatrixWorld(true);
    if(typeof renderer.getRenderTarget==='function'){
      previousTarget=renderer.getRenderTarget();
      hasPreviousTarget=true;
    }
    renderer.setRenderTarget(null);
    warmupStarted=true;
    const tiers=geometryWarmups.length?['near','mid','far']:[null];
    for(const tier of tiers){
      if(tier){
        geometryWarmups.forEach(({mesh,variants})=>{
          mesh.geometry=variants[tier]||variants.near;
        });
      }
      for(const machine of machineRoots){
        const frustumStates=[];
        machine.group.traverse(object=>{
          if(object.isMesh){
            frustumStates.push([object,object.frustumCulled]);
            object.frustumCulled=false;
          }
        });
        try{
          const aim=machine.group.getWorldPosition(new THREE.Vector3());
          aim.y+=1.25;
          const warmCamera=camera.clone();
          warmCamera.position.set(aim.x-Math.sign(aim.x||1)*5,aim.y+1,aim.z+.15);
          warmCamera.lookAt(aim);
          warmCamera.updateMatrixWorld(true);
          renderer.compile(scene,warmCamera);
          renderer.render(scene,warmCamera);
        }finally{
          for(let i=frustumStates.length-1;i>=0;i--){
            frustumStates[i][0].frustumCulled=frustumStates[i][1];
          }
        }
      }
    }
  }catch(error){
    console.warn('Machine rendering warm-up failed; continuing without pre-warming.',error);
  }finally{
    for(let i=originalGeometries.length-1;i>=0;i--){
      originalGeometries[i][0].geometry=originalGeometries[i][1];
    }
    for(let i=visibility.length-1;i>=0;i--){
      visibility[i][0].visible=visibility[i][1];
    }
    scene.updateMatrixWorld(true);
    if(warmupStarted){
      try{
        renderer.setRenderTarget(null);
        renderer.clear();
      }catch(error){
        console.warn('Could not clear the default framebuffer after warm-up.',error);
      }
    }
    if(hasPreviousTarget){
      try{
        renderer.setRenderTarget(previousTarget);
      }catch(error){
        console.warn('Could not restore the renderer target after warm-up.',error);
      }
    }
  }
}

try{buildEnvironment();bind();setupLaunchMenu();installFeatureModules();updateBenchmark();updateActivityLeaderboard();stations.forEach((_,i)=>updateControlMeshes(i));installPhotoresistStation();installTestLaunchHook();installHandAlignLaunchHook();warmUpMachineRendering();renderer.setAnimationLoop(loop)}catch(err){console.error(err);document.body.innerHTML=`<div style="padding:40px;color:white;font-family:system-ui"><h1>Simulator could not initialise</h1><p>${err.message}</p><p>WebGL is required.</p></div>`}
