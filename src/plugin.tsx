declare const __HERMES_LIVE_DEV_DIAGNOSTICS__:boolean;
import {Diagnostics,type DiagnosticReport,type DiagnosticFields} from './diagnostics.ts';
import {DiagnosticsPanel} from './diagnostics-panel.tsx';
import {Setup} from './setup.tsx';
import {VoicePause} from './voice-pause.ts';
import {basicReady,type SetupState} from './setup-state.ts';
import {setupCopy,setupError} from './setup-copy.ts';
import {playWakeCue} from './wake-cue.ts';
import {WakeCoordinator,VoiceActivity,type WakeConfig,type WakeStatus,type WakeEvent} from './wake.ts';
import {bundles,localizeError,formatNumber,type Translate} from './i18n.ts';
import {useLiveI18n} from './i18n-react.ts';
import {FieldSelect,hint,divider} from './ui.tsx';
import {AuthSettings} from './auth-settings.tsx';
import {settingsHref} from './auth.ts';
import {DeviceSettings} from './device-settings.tsx';
import {matchWakeTarget} from '../dashboard/wake-phrase.mjs';
import {openWakeBot,wakeBotReady,ProfileTransition} from './wake-navigation.ts';
import {WakeSettings} from './wake-settings.tsx';
import {UsageSettings,type Quota} from './usage-settings.tsx';
import {defaultDevices,selectWakeMicrophone,canonicalMicrophoneLabel,type AudioDevices} from './devices.ts';
import {UsageLedger,emptyUsage,type UsageData} from './usage.ts';
import {seedHistory,draftVoicePrompt,voiceSubmission,submitVoiceTurn,historyParams} from './context.ts';
import React,{useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {Button,Popover,PopoverContent,PopoverTrigger,Tip,COMPOSER_AREAS,ROUTES_AREA,host,SegmentedControl} from '@hermes/plugin-sdk';
import {controlFiles,legacyMailbox,MAILBOX_PATH} from './compat-mailbox.ts';
import {SwitchboardPairing} from './switchboard-pairing.tsx';
import {resolveSiblingWsUrl} from '@hermes/plugin-sdk';
import {CONTROL_PATH,runRemoteControl} from './remote-control.ts';
import {remoteDesktop} from './remote-desktop.ts';
import {VoiceCommandGate,startForChat,runVoiceCommand,voiceReport,callPhase,withoutVoiceToken,voiceCommandKey,type FocusedChat,type LastCommand,type RunnerDeps} from './voice-command.ts';
import type {PluginContext,Route} from '@hermes/plugin-sdk';
import {CallController} from './controller.ts';
import {AudioEngine} from './audio.ts';
import {CodexMedia,CodexRTC} from './codex.ts';
import {QwenRTC} from './qwen.ts';
import {LiveSocket} from './providers.ts';
import {MossTransport,pluginWsMint,MOSS_PATH} from './moss.ts';
import {HermesBridge,sameScope,ownedScope} from './hermes-bridge.ts';
import type {Scope,Message} from './hermes-bridge.ts';
import type {CatalogItem,Connection,Selection} from './types.ts';
import type {CallState} from './controller.ts';

function Icon({name,size=16}:{name:'live'|'mic'|'muted'|'end'|'close'|'wake'|'settings';size?:number}){
 const paths={wake:<><path d="M6 9a6 6 0 0 1 12 0c0 4-4 4-4 7a4 4 0 0 1-8 0M10 9a2 2 0 0 1 4 0c0 2-3 2-3 5"/></>,settings:<><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="8" cy="18" r="2" fill="currentColor"/></>,live:<><path d="M3 10v4m4-7v10m5-14v18m5-14v10m4-7v4"/></>,mic:<><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/></>,muted:<><path d="m3 3 18 18M9 9v3a3 3 0 0 0 5 2M9 5a3 3 0 0 1 6 0v4M5 10v2a7 7 0 0 0 12 5M12 19v3m-4 0h8"/></>,end:<path d="M4 15c-1 0-2-1-2-2v-2c5-6 15-6 20 0v2c0 1-1 2-2 2l-4-2v-3a14 14 0 0 0-8 0v3z"/>,close:<path d="m6 6 12 12M6 18 18 6"/>};
 return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}
const mutedStyle=hint;
const primarySize='max(28px, var(--composer-control-primary-size, 28px))';
const defaults:Selection={provider:'gemini',model:'gemini-3.8-live',voice:'Kore'};
function preferredSelection(saved:Selection|null, providers:CatalogItem[]):Selection {
 if(saved){
  const provider=providers.find(p=>p.id===saved.provider);
  if(!provider?.models[0]||!provider.voices[0])return saved;
  return {...saved, model:provider.models.some(m=>m.id===saved.model)?saved.model:provider.models[0].id,
   voice:provider.voices.includes(saved.voice)?saved.voice:provider.voices[0]};
 }
 const codex=providers.find(p=>p.id==='codex'&&p.available);
 if(codex?.models[0]&&codex.voices[0])return {provider:'codex',model:codex.models[0].id,voice:codex.voices[0]};
 return defaults;
}
const providerNames={qwen:'Alibaba Qwen Realtime',gemini:'Google Gemini Live',grok:'xAI Grok Voice',codex:'Codex subscription · GPT Live',moss:'MOSS Live'};
function CallWave({state}:{state:CallState}){
 const speaking=state.status==='speaking';const level=state.muted?0:Math.max(0,Math.min(1,state.level));
 return <span aria-hidden="true" style={{display:'flex',height:12,alignItems:'center',gap:2}}>
  <style>{'@keyframes hermes-live-wave{0%,100%{transform:scaleY(.3)}50%{transform:scaleY(1)}}@media(prefers-reduced-motion:reduce){.hermes-live-wave{animation:none!important}}'}</style>
  {[.55,.85,1,.85,.55].map((weight,i)=><span key={i} className="hermes-live-wave" style={{width:2,borderRadius:2,background:'currentColor',height:speaking?12:(.3+Math.min(.7,level*weight))*12,transition:'height 100ms ease',animation:speaking?`hermes-live-wave ${.55+i*.07}s ease-in-out ${i*-.12}s infinite`:undefined}}/>)}
 </span>;
}
function currentScope():Scope{
 return ownedScope(host.state.focusedSessionOwner.get(),host.state.focusedSessionId.get());
}
function apiScopeMatches(scope:Scope){
 const socketMatches=!host.activeConnectionId||(host.activeConnectionId()??'local')===scope.connection;
 return socketMatches&&scope.connection===(host.state.connectionId.get()||'local')&&scope.profile===(host.state.profile.get()||'default');
}

export default {
 id:'hermes-live',name:'Hermes Live',version:'0.14.0',description:'Gemini · Grok · Qwen · MOSS · Codex subscription live calls',defaultEnabled:true,
 register(ctx:PluginContext){
  ctx.i18n.register(bundles);
  const t=ctx.i18n.t as Translate;
  const diagnostics=__HERMES_LIVE_DEV_DIAGNOSTICS__?new Diagnostics({scope:()=>`${host.state.connectionId.get()||'local'}:${host.state.profile.get()||'default'}`,send:events=>ctx.rest('/diagnostics/events',{method:'POST',body:{events},timeoutMs:5000})}):null;
  let lastInputAt=0;let lastTick=Date.now();
  if(__HERMES_LIVE_DEV_DIAGNOSTICS__&&diagnostics){
  diagnostics.event('runtime.start');
  ctx.setInterval(()=>void diagnostics.flush(),2000);
  ctx.setInterval(()=>{const now=Date.now();if(controller.snapshot.level>.02&&!controller.snapshot.muted)lastInputAt=now;diagnostics.event('runtime.health',{callState:controller.snapshot.status,wakeState:wake.state,enabled:wake.enabled,muted:controller.snapshot.muted,lastInputAt,gapMs:now-lastTick,dropped:diagnostics.dropped,visibility:document.visibilityState});lastTick=now;void ctx.rest<DiagnosticReport>('/diagnostics',{timeoutMs:5000}).then(r=>diagnostics.consent(r)).catch(()=>{});},10000);
  }
  let trialProfile:string|null=null;let trialConnected=false;
  let wake:WakeCoordinator;let wakeCall=false;let wakeNames:string[]=[];let wakeGreeting:Connection['wakeGreeting'];
  const activity=new VoiceActivity(active=>{if(active&&!['idle','error'].includes(controller.snapshot.status))stop();void wake?.tick()});
  const listeners=new Set<()=>void>();let callOwner:Scope|null=null;let allowSessionAdopt=false;let route:Route|null=null;
  let ledger:UsageLedger|null=null;let ledgerKey='';let storageErrorShown=false;
  const usageKey=(scope:Scope)=>`usage:v1:${scope.connection}:${scope.profile}`;
  const savedProvider=(scope:Scope)=>ctx.storage.get<Selection|null>(`selection:${scope.connection}:${scope.profile}`,null);
  const readCatalog=()=>ctx.rest<{providers:CatalogItem[];backend:string}>('/catalog',{timeoutMs:30000});
  const devices=()=>ctx.storage.get<AudioDevices>('audio-devices',defaultDevices);
  const bridge=new HermesBridge({
   current:currentScope,
   busy:id=>id?Boolean(host.state.busyBySession.get()[id]):host.state.busy.get(),
   history:async scope=>{
    if(!route||route.connectionId!==scope.connection||route.profile!==scope.profile)throw new Error("HL_ERROR:errScope");
    const result=await host.requestProfile<{messages:Message[]}>(route,'session.history',historyParams(scope.session!));return result.messages;
   },
   submit:async(session,text,voiceContext,signal)=>{
    const owner=currentScope();
    if(!route||route.connectionId!==owner.connection||route.profile!==owner.profile||session!==owner.session)throw new Error("HL_ERROR:errScope");
    if(!session){const prompt=draftVoicePrompt(text,voiceContext);return host.composer.submit(null,prompt)?prompt:false}
    const destination=route;
    await submitVoiceTurn(fields=>{
     if(signal.aborted||route!==destination||!sameScope(owner,currentScope())||!apiScopeMatches(owner))throw new Error('HL_ERROR:errScope');
     return host.requestProfile(destination,'prompt.submit',fields);
    },voiceSubmission(session,text,voiceContext,crypto.randomUUID()));
    return true;
   },
   adopt:scope=>{if(allowSessionAdopt)callOwner=scope},
  });
  const controller=new CallController({
   diagnostic:diagnostics?(event,fields,text)=>diagnostics.event(event,fields,text):undefined,
   goodbye:()=>wakeCall,goodbyeNames:()=>wakeNames,
   voiceControl:(text,context={})=>{
    const record=(reason:string,target='')=>diagnostics?.event('command.wake',{...context,reason,target,enabled:wake.enabled});
    if(!wake.enabled||callOwner?.connection!=='local'){record('disabled');return false;}
    const target=matchWakeTarget(text,wake.config?.targets??[]);
    if(!target){record(wake.config?.targets?.length?'no_match':'no_targets');return false}
    if(target===callOwner?.profile){record('same_bot',target);return true}
    record('matched',target);
    const previous=callOwner&&{...callOwner},previousRoute=route;
    void wake.handoff(target,async()=>{
     void diagnostics?.flush();stop();
     if(previous?.session&&previousRoute&&host.state.busyBySession.get()[previous.session]){
      await host.requestProfile(previousRoute,'session.interrupt',{session_id:previous.session});
      const deadline=Date.now()+3000;
      while(host.state.busyBySession.get()[previous.session]&&Date.now()<deadline)await new Promise(r=>setTimeout(r,50));
     }
    },context);return true;
   },
   fallbackWakeTarget:text=>{const target=wake.enabled&&matchWakeTarget(text,wake.config?.targets??[]);return target&&callOwner&&callOwner.connection==='local'&&target!==callOwner.profile&&apiScopeMatches(callOwner)&&sameScope(callOwner,currentScope())?target:null;},
   isVoiceControl:text=>Boolean(callOwner?.connection==='local'&&wake.enabled&&matchWakeTarget(text,wake.config?.targets??[])),
   prepare:async (signal,selection)=>{
    await wake?.suspend();if(signal.aborted)return;
    const owner=callOwner&&{...callOwner};
    if(!owner||!apiScopeMatches(owner)||!sameScope(owner,currentScope()))throw new Error("HL_ERROR:errScope");
    const routes=await host.profileRoutes();
    if(signal.aborted)return;
    if(!callOwner||!apiScopeMatches(owner)||!sameScope(owner,callOwner)||!sameScope(owner,currentScope()))throw new Error("HL_ERROR:errScope");
    route=routes.find(r=>r.connectionId===owner.connection&&r.profile===owner.profile)??null;
    if(!route)throw new Error("HL_ERROR:errScope");
    const result=await ctx.rest<{provider:CatalogItem}>('/readiness',{method:'POST',body:{provider:selection.provider},timeoutMs:30000});
    if(signal.aborted)return;
    if(!apiScopeMatches(owner)||!sameScope(owner,currentScope())||!callOwner||!sameScope(owner,callOwner))throw new Error("HL_ERROR:errScope");
    if(!result.provider.available)throw new Error(result.provider.reason||"HL_ERROR:errKey");
   },
   audio:(speaking,selection)=>['codex','qwen'].includes(selection.provider)?new CodexMedia(speaking,devices()):new AudioEngine(speaking,devices()),
   token:async selection=>{
    if(!callOwner||!apiScopeMatches(callOwner)||!sameScope(callOwner,currentScope()))throw new Error("HL_ERROR:errScope");
    const owner={...callOwner};
    if(!route)throw new Error("HL_ERROR:errScope");
    // Codex history remains in Hermes and is consulted through delegation on demand.
    // Sending old turns through its active append channel can cause unsolicited playback.
    if(selection.provider==='codex')return {...selection,token:'',sampleRate:48000,...(wakeGreeting?{wakeGreeting}:{})};
    const rows=owner.session?await host.requestProfile<{messages:Message[]}>(route,'session.history',historyParams(owner.session)):{messages:[]};
    if(!apiScopeMatches(owner)||!sameScope(owner,currentScope())||!callOwner||!sameScope(owner,callOwner))throw new Error("HL_ERROR:errScope");
    const history=seedHistory(rows.messages);
    if(['codex','qwen'].includes(selection.provider))return {...selection,token:'',sampleRate:48000,history,...(wakeGreeting?{wakeGreeting}:{})};
    const result=await ctx.rest<Connection>('/connect',{method:'POST',body:selection,timeoutMs:40000});
    if(!callOwner||!apiScopeMatches(callOwner)||!sameScope(callOwner,currentScope()))throw new Error("HL_ERROR:errScope");
    return {...result,history};
   },
   transport:(config,emit,audio)=>{
    if(config.provider==='moss'){
     const ownerRoute=route;
     return new MossTransport(config,emit,async()=>{
      const mint=pluginWsMint();
      if(typeof mint==='function'){
       let timer:ReturnType<typeof setTimeout>|undefined;
       try{
        const target=await Promise.race([
         mint({connectionId:ownerRoute?.connectionId??undefined,path:'/moss/session',pluginId:'hermes-live',profile:ownerRoute?.profile??undefined}),
         new Promise<null>((_,reject)=>{timer=setTimeout(()=>reject(new Error('HL_ERROR:errTimeout')),15000)}),
        ]);
        if(target&&typeof target==='object'&&'refused' in target)throw new Error('HL_ERROR:errScope');
        if(typeof target==='string'&&target)return target;
        if(target&&typeof target==='object'&&'url' in target&&typeof (target as {url?:unknown}).url==='string')return target as {url:string;protocols?:string[]};
        throw new Error('HL_ERROR:errConnection');
       }catch(err){
        // A refusal or a failed mint is an error, not a silent fallback: falling
        // back would open the MOSS socket despite the Desktop denying it.
        if(timer)clearTimeout(timer);
        throw err instanceof Error?err:new Error('HL_ERROR:errConnection');
       }finally{ if(timer)clearTimeout(timer); }
      }
      return resolveSiblingWsUrl(ownerRoute?{connectionId:ownerRoute.connectionId,profile:ownerRoute.profile}:{connectionId:'local',profile:'default'},MOSS_PATH);
     });
    }
    if(!['codex','qwen'].includes(config.provider))return new LiveSocket(config,emit);
    const owner={...callOwner!};
    const RTC=config.provider==='qwen'?QwenRTC:CodexRTC;
    return new RTC(config,audio as CodexMedia,async<T,>(path:string,body:unknown,timeoutMs=10000):Promise<T>=>{
     if(!apiScopeMatches(owner))throw new Error("HL_ERROR:errScope");
     return ctx.rest<T>(path,{method:'POST',body,timeoutMs});
    },emit);
   },
   delegate:async(text,signal,voiceContext)=>{allowSessionAdopt=true;try{return await bridge.run(text,signal,voiceContext)}finally{allowSessionAdopt=false}},
   connected:selection=>{
    if(trialProfile&&trialProfile===callOwner?.profile){trialConnected=true;ctx.storage.set(`setup-trial:${trialProfile}`,'connected')}
    ledgerKey=usageKey(callOwner!);const key=ledgerKey;
    ledger=new UsageLedger(ctx.storage.get<UsageData>(key,emptyUsage()),data=>{try{ctx.storage.set(key,data)}catch{if(!storageErrorShown){storageErrorShown=true;host.notify({kind:'error',message:t('storageError')})}}});ledger.begin(selection);
   },
   usage:event=>{if(event.type==='usage')ledger?.tokens(event.tokens);if(event.type==='audioUsage')ledger?.audio(event.audioMs)},
   ended:()=>{if(trialProfile&&trialConnected)ctx.storage.set(`setup-trial:${trialProfile}`,'ended');trialProfile=null;trialConnected=false;callOwner=null;route=null;allowSessionAdopt=false;ledger?.end();ledger=null;const wasWake=wakeCall;wakeCall=false;wakeNames=[];wakeGreeting=undefined;wake?.ended();if(wasWake)chime(440)},
   changed:state=>{if(state.level>.02&&!state.muted)lastInputAt=Date.now();listeners.forEach(fn=>fn())},
  });
  let stopGeneration=0;
  const stop=()=>{++stopGeneration;controller.stop();callOwner=null;allowSessionAdopt=false;route=null};
  function chime(hz:number){
   const ac=new AudioContext();const tone=ac.createOscillator();const gain=ac.createGain();tone.frequency.value=hz;gain.gain.value=.035;tone.connect(gain);gain.connect(ac.destination);tone.start();gain.gain.exponentialRampToValueAtTime(.001,ac.currentTime+.16);tone.stop(ac.currentTime+.18);tone.onended=()=>void ac.close();void ac.resume().catch(()=>void ac.close());
  }
  async function startWake(config:WakeConfig,current:()=>boolean){
   if(voiceMode.paused)throw new Error('HL_ERROR:errBusy');
   const initial=host.state.profile.get();const transition=new ProfileTransition(initial,config.target,host.state.connectionId.get()||'local');
   const unsubscribe=host.state.profile.subscribe(profile=>{transition.observe(profile,currentScope())});
   const valid=()=>current()&&!transition.cancelled;
   try{
    // Resolve the physical device before switching the active gateway.
    const selected=selectWakeMicrophone(await navigator.mediaDevices.enumerateDevices(),config.input_device);
    if(!valid()||host.state.busy.get()||Object.values(host.state.busyBySession.get()).some(Boolean))throw new Error('HL_ERROR:errBusy');
    void playWakeCue(devices().output,ctx.storage.get('wake-cue-volume',1));
    ctx.storage.set('audio-devices',{...devices(),input:selected.deviceId});
    const selectionKey=`selection:${host.state.connectionId.get()||'local'}:${config.target}`;
    const saved=ctx.storage.get<Selection|null>(selectionKey,null);
    const selection:Selection={provider:'codex',model:'gpt-live-1-codex',voice:saved?.provider==='codex'&&saved.voice?saved.voice:'cove'};
    // Name calls use Codex for this call only. The manual preference belongs to the user.
    if(activity.active)throw new Error('HL_ERROR:errBusy');
    if((host.state.profile.get()||'default')!==config.target)await wake.releaseForNavigation();
    // Settings hides the workspace; close it before the SDK takes a Bot Chat ownership token.
    host.navigate('/');await new Promise(r=>setTimeout(r,0));
    const targetConnection=host.state.connectionId.get()||'local';
    if(!host.state.focusedStoredSessionId)throw new Error('HL_ERROR:errBotsView');
    void diagnostics?.flush();const stored=await openWakeBot({routes:()=>host.profileRoutes(),retain:host.retainProfile,activate:route=>host.ensureAgent(null,route.profile),isSelected:(stored,route)=>{const scope=currentScope();return scope.profile===route.profile&&scope.connection===route.connectionId&&host.state.focusedStoredSessionId!.get()===stored},request:(route,method,params)=>host.requestProfile(route,method,params),revealPane:host.revealPane,
     paneVisible:host.paneVisibility?id=>host.paneVisibility!(id).get():undefined,
     label:host.setWorkspaceOwnerLabel,openSession:host.openSession},
     config.target,targetConnection,config.names?.[0]||config.target,valid);
    const deadline=Date.now()+10000;
    const ready=(scope:Scope)=>wakeBotReady(scope,config.target,targetConnection,stored,host.state.focusedStoredSessionId!.get());
    while(valid()&&Date.now()<deadline){if(ready(currentScope()))break;await new Promise(r=>setTimeout(r,50))}
    const scope=currentScope();if(!valid()||!ready(scope))throw new Error('HL_ERROR:errScope');
    await host.ensureAgent(null,config.target);
    transition.seal();
    if(!valid()||!sameScope(scope,currentScope())||!apiScopeMatches(scope))throw new Error('HL_ERROR:errScope');
    if(activity.active)throw new Error('HL_ERROR:errBusy');
    callOwner=scope;wakeNames=[...(config.names??[])];wakeCall=true;wakeGreeting={name:config.names?.[0]||config.target,phrase:config.phrase};await controller.start(selection);
    if(controller.snapshot.status==='error')throw new Error(controller.snapshot.error);
   }catch(error){stop();host.notify({kind:'error',message:localizeError(t,error instanceof Error?error.message:'HL_ERROR:errGeneric')});throw error}
   finally{unsubscribe()}
  }
  wake=new WakeCoordinator({
   diagnostic:diagnostics?(event,fields)=>diagnostics.event(event,fields):undefined,
   config:()=>ctx.rest<WakeConfig>('/wake/config'),
   control:(owner,action,eventId)=>ctx.rest<WakeStatus>('/wake/control',{method:'POST',body:{owner,action,...(eventId?{eventId}:{})},timeoutMs:20000}),
   local:()=>!host.state.connectionId.get()||host.state.connectionId.get()==='local',
   externalBusy:()=>activity.active,
   busy:()=>activity.active||!['idle','error'].includes(controller.snapshot.status)||host.state.busy.get()||Object.values(host.state.busyBySession.get()).some(Boolean),
   failed:error=>host.notify({kind:'error',message:localizeError(t,error instanceof Error?error.message:'HL_ERROR:errGeneric')}),
   start:startWake,changed:()=>listeners.forEach(fn=>fn()),
  });
  ctx.onEvent('plugin.hermes-live.wake',event=>{if(event.payload)void wake.detected(event.payload as WakeEvent)});
  ctx.onEvent('voice.status',event=>{const value=event.payload as {enabled?:boolean;state?:string};activity.set('recorder',Boolean(value?.enabled)||(Boolean(value?.state)&&!['idle','off','stopped'].includes(value.state!)))});
  // Plugin-host push delivery is best-effort; bound fallback detection delay to one second.
  ctx.setInterval(()=>void wake.tick(),1000);
  let warming=false;
  const prewarm=async()=>{
   if(warming||!wake.enabled||!isLocal())return;
   warming=true;
   try{
    const {desktop}=await ctx.rest<{desktop?:{installId:string;profiles:string[]}}>('/wake/prewarm',{method:'POST',timeoutMs:5000});
    if(desktop){
     // Older local dashboards multiplex plugin REST by the explicit profile query.
     // Reuse the active authenticated backend without dialing or activating a bot.
     for(let i=0;i<desktop.profiles.length;i+=4){
      if(!wake.enabled||!isLocal())break;
      await Promise.allSettled(desktop.profiles.slice(i,i+4).map(profile=>
       ctx.rest('/wake/prewarm-target?profile='+encodeURIComponent(profile),{
        method:'POST',body:{installId:desktop.installId,profile},timeoutMs:5000
       })));
     }
    }
   }catch{/* Cold startup remains available. */}
   finally{warming=false}
  };
  ctx.setInterval(()=>void prewarm(),10000);
  ctx.onDispose(()=>void wake.dispose());

  ctx.onDispose(stop);
  ctx.setInterval(()=>ledger?.flush(),5000);
  ctx.setInterval(()=>{
   if(!callOwner)return;const now=currentScope();
   if(allowSessionAdopt&&!callOwner.session&&now.session&&callOwner.connection===now.connection&&callOwner.profile===now.profile)callOwner=now;
   if(!sameScope(callOwner,now)||!apiScopeMatches(callOwner)){stop();host.notify({kind:'info',message:t('scopeEnded')})}
  },250);

  const setupHref='/settings?tab=plugins&plugin=hermes-live:setup';
  const openSetup=()=>host.navigate(setupHref);
  let openCallSettings:(()=>void)|null=null;
  let booted=false;
  let stopSetupTest:(()=>Promise<void>)|null=null;
  const voiceMode=new VoicePause(ctx.storage.get('live-voice-paused',false),{
   persist:paused=>ctx.storage.set('live-voice-paused',paused),stop,
   release:async()=>{await stopSetupTest?.();await wake.park()},
   resume:async()=>{
    const scope=currentScope();
    if(scope.connection && scope.connection!=='local')return true;
    if(!apiScopeMatches(scope))await host.ensureAgent(scope.connection==='local'?null:scope.connection,scope.profile);
    const ready=await ctx.rest<SetupState>('/setup',{timeoutMs:30000});
    if(!ready.assets.supported)return true;
    // Explicit resume also unlocks setup repairs; missing setup never arms the mic.
    if(!basicReady(ready)){openSetup();return true}
    await wake.enable(true);
    if(wake.state==='suspended')throw new Error(wake.error||'HL_SETUP:failed');
    return true;
   },changed:()=>listeners.forEach(fn=>fn()),
  });
  const changeVoiceMode=async()=>{try{if(voiceMode.failed?voiceMode.intent==='resume':voiceMode.paused)await voiceMode.resume();else await voiceMode.pause()}catch{listeners.forEach(fn=>fn())}};

  // External control: hermes://hermes-live/voice?action=start|stop|toggle&profile=<bot>&nonce=<id>&token=<voice-token>.
  // Wake detection is untouched; this only reads its state to refuse mid-navigation commands.
  const VOICE_ROUTE='/hermes-live/voice';
  const voiceGate=new VoiceCommandGate();const voiceInstance=crypto.randomUUID();let lastVoiceCommand:LastCommand|null=null;
  const isLocal=()=>{
   const socket=host.activeConnectionId?.();
   return (host.state.connectionId.get()??'local')==='local'&&(socket??'local')==='local';
  };
  const focusedChat=():FocusedChat|null=>{const owner=host.state.focusedSessionOwner.get();return owner?{connection:owner.connectionId,profile:owner.profile,storedId:host.state.focusedStoredSessionId?.get()??null}:null};
  // Remote backends would write the file on another machine; staying silent lets local readers see it as stale.
  const reportVoiceState=()=>{if(isLocal()&&(!callOwner||callOwner.connection==='local'))void ctx.rest('/voice/state',{method:'POST',body:voiceReport(controller.snapshot.status,callOwner?.profile??null,lastVoiceCommand,voiceInstance),timeoutMs:5000}).catch(()=>{})};
  let reportedVoice='';
  listeners.add(()=>{const key=`${callPhase(controller.snapshot.status)}:${callOwner?.profile??''}`;if(key!==reportedVoice){reportedVoice=key;reportVoiceState()}});
  ctx.setInterval(reportVoiceState,2000);
  async function startOwnedCall(scope:Scope){
   let selection=savedProvider(scope);
   if(!selection){
    if(!apiScopeMatches(scope)||!sameScope(scope,currentScope()))throw new Error('HL_ERROR:errScope');
    const generation=stopGeneration;
    const catalog=await readCatalog();
    if(generation!==stopGeneration||!apiScopeMatches(scope)||!sameScope(scope,currentScope()))throw new Error('HL_ERROR:errScope');
    if(voiceMode.paused||voiceMode.busy||activity.active||!['idle','error'].includes(controller.snapshot.status))throw new Error('HL_ERROR:errBusy');
    selection=preferredSelection(savedProvider(scope),catalog.providers);
   }
   callOwner=scope;
   await controller.start(selection);
   if(controller.snapshot.status==='error')throw new Error(controller.snapshot.error);
  }
  const voiceDeps:RunnerDeps={
   gate:voiceGate,now:()=>Date.now(),
   // Sent in the body (never the URL) to the local backend only; the runner refuses remote connections first.
   verify:async token=>(await ctx.rest<{ok?:boolean}>('/voice/verify',{method:'POST',body:{token},timeoutMs:5000})).ok===true,
   context:()=>({local:isLocal(),status:controller.snapshot.status,callProfile:callOwner?.connection==='local'?callOwner.profile:null,focused:focusedChat(),paused:voiceMode.paused,
    transitioning:voiceMode.busy||(wake.state==='calling'&&callPhase(controller.snapshot.status)==='off'),busy:activity.active}),
   stop,
   returnTo:storedId=>{if(storedId)host.navigate(`/${encodeURIComponent(storedId)}`);else if(window.history.length>1)window.history.back();else host.navigate('/')},
   waitFocused:async(focused,timeoutMs)=>{
    const deadline=Date.now()+timeoutMs;
    const back=()=>{const now=focusedChat();return !window.location.hash.startsWith(`#${VOICE_ROUTE}`)&&now?.connection===focused.connection&&now.profile===focused.profile&&now.storedId===focused.storedId&&Boolean(currentScope().session)};
    while(Date.now()<deadline){if(back())return true;await new Promise(r=>setTimeout(r,50))}
    return back();
   },
   start:async focused=>startForChat({
    snapshot:()=>({paused:voiceMode.paused,transitioning:voiceMode.busy,micBusy:activity.active,status:controller.snapshot.status}),
    needsSwitch:()=>!apiScopeMatches(currentScope()),
    switchTo:()=>host.ensureAgent(null,focused.profile),
    confirmScope:()=>{
     const scope=currentScope();const now=focusedChat();
     if(!now||now.connection!=='local'||now.profile!==focused.profile||now.storedId!==focused.storedId||!scope.session||!apiScopeMatches(scope))throw new Error('HL_ERROR:errScope');
    },
    begin:()=>startOwnedCall(currentScope()),
   }),
   record:last=>{lastVoiceCommand=last;reportVoiceState()},
  };
  const controlState=()=>({
   status:callPhase(controller.snapshot.status),
   owner:callOwner?{connectionId:callOwner.connection,profile:callOwner.profile}:null,
   paused:voiceMode.paused,busy:activity.active,
   transitioning:voiceMode.busy||(wake.state==='calling'&&callPhase(controller.snapshot.status)==='off')
  });
  const remote=remoteDesktop(host,{scope:currentScope,status:controlState,callIdentity:()=>callOwner,
   withLocalWakeReleased:activate=>wake.withLocalWakeReleased(activate),start:startOwnedCall,stop},()=>window.location.hash);
  ctx.onDispose(remote.dispose);
  const mailbox=legacyMailbox(()=>resolveSiblingWsUrl({connectionId:'local',profile:'default'},MAILBOX_PATH,{stripGatewayCredential:true}));
  let needsPairing=false;
  const files=controlFiles(ctx.files,()=>{
   needsPairing=true;listeners.forEach(fn=>fn());return mailbox.files;
  });
  let writingState=false;
  const publishControlState=async()=>{
   if(writingState||!remote.supported())return;
   writingState=true;
   try{
    const {status,owner}=controlState();
    const active=status==='in_call'||status==='connecting';
    await files.writeText('data',`state-${voiceInstance}.json`,JSON.stringify({
     v:2,instance:voiceInstance,updatedAt:Date.now(),status,
     connectionId:active?owner?.connectionId??null:null,profile:active?owner?.profile??null:null
    }));
   }catch{/* A missing heartbeat expires on the reader. */}
   finally{writingState=false}
  };
  void publishControlState();
  ctx.setInterval(()=>void publishControlState(),2000);
  // A rejection/stop should restore the page the deck interrupted. A stored id
  // alone cannot reconstruct a connection-qualified chat on another gateway.
  let previousPage='/';
  const rememberPage=(event:HashChangeEvent)=>{
   const before=new URL(event.oldURL).hash.slice(1);
   const after=new URL(event.newURL).hash.split('?')[0];
   if(after==='#'+CONTROL_PATH&&before.startsWith('/')&&!before.startsWith(CONTROL_PATH)&&!before.startsWith(VOICE_ROUTE))previousPage=before;
  };
  window.addEventListener('hashchange',rememberPage);
  ctx.onDispose(()=>window.removeEventListener('hashchange',rememberPage));
  function VoiceCommandPage({v2=false}:{v2?:boolean}){
   const handled=useRef(false);
   useEffect(()=>{
    if(handled.current)return;handled.current=true;
    const location=window.location.hash;
    // A bare restored route (Desktop remembers only the pathname) is not a command: just leave.
    if(!location.includes('?')){if(v2)host.navigate(previousPage);else voiceDeps.returnTo(focusedChat()?.storedId??null);return}
    // Keep the token out of the history entry; Back must not replay an authenticated link.
    window.history.replaceState(window.history.state,'',withoutVoiceToken(location));
    if(v2){
     const clean=window.location.hash;
     void runRemoteControl(location,voiceInstance,files,Date.now,remote.capture()).then(reason=>{
      if(reason)host.notify({kind:'error',message:`Hermes Live · ${reason}`});
      if(window.location.hash===clean)host.navigate(previousPage);
      void publishControlState();
     });
    }else void runVoiceCommand(voiceDeps,location);
   },[]);
   return null;
  }
  ctx.register({id:'voice-command',area:ROUTES_AREA,data:{path:VOICE_ROUTE},render:()=> <VoiceCommandPage key={voiceCommandKey(window.location.hash)}/>});
  ctx.register({id:'remote-control',area:ROUTES_AREA,data:{path:CONTROL_PATH},render:()=> <VoiceCommandPage v2 key={voiceCommandKey(window.location.hash)}/>});
  function VoiceModeControls(){
   const {locale}=useLiveI18n();const c=setupCopy(locale);
   useSyncExternalStore(fn=>{listeners.add(fn);return()=>listeners.delete(fn)},()=>`${voiceMode.paused}:${voiceMode.busy}:${voiceMode.failed}`);
   return <div style={{display:'grid',gap:8}}>
    <Button variant="secondary" disabled={voiceMode.busy} onClick={()=>void changeVoiceMode()}>{c(voiceMode.busy?(voiceMode.intent==='pause'?'pausingVoice':'resumingVoice'):voiceMode.failed?'refresh':voiceMode.paused?'resumeVoice':'pauseVoice')}</Button>
    <p role="status" style={{...hint,margin:0}}>{c(voiceMode.failed?(voiceMode.intent==='pause'?'pauseFailed':'resumeFailed'):voiceMode.paused&&!voiceMode.busy?'pausedHelp':'pauseHelp')}</p>
   </div>;
  }

  function SetupPage(){
   const {locale}=useLiveI18n();
   const showPairing=useSyncExternalStore(fn=>{listeners.add(fn);return()=>listeners.delete(fn)},()=>needsPairing);
   const profile=useSyncExternalStore(fn=>host.state.profile.subscribe(fn),()=>host.state.profile.get());
   const connection=useSyncExternalStore(fn=>host.state.connectionId.subscribe(fn),()=>host.state.connectionId.get());
   useSyncExternalStore(fn=>{listeners.add(fn);return()=>listeners.delete(fn)},()=>`${voiceMode.paused}:${voiceMode.busy}`);
   return <><div style={{maxWidth:760,margin:'0 auto',padding:'16px 16px 0'}}><VoiceModeControls/>{showPairing&&<SwitchboardPairing local={isLocal()&&profile==='default'} prepare={()=>ctx.rest('/control-mailbox/prepare',{method:'POST'})} pair={file=>mailbox.pair(file)}/>}</div>{__HERMES_LIVE_DEV_DIAGNOSTICS__&&diagnostics&&<DiagnosticsPanel key={`diag:${connection}:${profile}`} ctx={ctx} diagnostics={diagnostics} korean={locale.startsWith('ko')}/>}<Setup suspended={voiceMode.paused||voiceMode.busy} registerStopTest={fn=>{stopSetupTest=fn;return()=>{if(stopSetupTest===fn)stopSetupTest=null}}} key={`${connection}:${profile}`} ctx={ctx} scopeKey={`${connection||'local'}:${profile}`} local={!connection||connection==='local'}
    subscribe={fn=>{listeners.add(fn);return()=>{listeners.delete(fn)}}} callState={()=>controller.snapshot.status}
    active={()=>voiceMode.paused||voiceMode.busy||activity.active||!['idle','error'].includes(controller.snapshot.status)||host.state.busy.get()}
    hold={async()=>{const enabled=wake.enabled;await wake.enable(false);return()=>{if(enabled&&!voiceMode.paused&&!voiceMode.busy&&['idle','error'].includes(controller.snapshot.status))void wake.enable(true)}}}
    listening={()=>wake.enabled&&wake.state==='armed'} standby={async()=>{if(voiceMode.paused||voiceMode.busy)return false;await wake.enable(true);const deadline=Date.now()+90000;while(wake.enabled&&wake.state==='warming'&&Date.now()<deadline){await new Promise(r=>setTimeout(r,500));await wake.tick()}if(voiceMode.paused)return false;if(wake.state!=='armed')throw new Error(wake.error||'HL_SETUP:modelStartFailed');return true}}
    trial={async target=>{if(voiceMode.paused||voiceMode.busy)throw new Error('HL_ERROR:errBusy');trialProfile=target;trialConnected=false;try{await wake.testCall(target)}catch(e){trialProfile=null;throw e}}} stop={stop}
    callSettings={()=>{host.navigate('/');queueMicrotask(()=>openCallSettings?.())}}/></>;
  }
  ctx.registerSettingsPage?.({id:'setup',title:'Hermes Live',icon:'unmute',render:()=> <SetupPage/>});
  function LiveButton(){
   const {t,locale}=useLiveI18n();
   const c=setupCopy(locale);
   useSyncExternalStore(fn=>{listeners.add(fn);return()=>listeners.delete(fn)},()=>`${voiceMode.paused}:${voiceMode.busy}:${voiceMode.failed}`);
   useEffect(()=>{if(booted)return;booted=true;if(!voiceMode.paused&&ctx.storage.get('hands-free-enabled',false))void wake.enable(true).then(prewarm)},[]);
   const providerName=(id:Selection["provider"])=>id==="codex"?t("codexProvider"):providerNames[id];
   const wakeState=useSyncExternalStore(fn=>{listeners.add(fn);return()=>listeners.delete(fn)},()=>`${wake.enabled}:${wake.state}`);
   const state=useSyncExternalStore(fn=>{listeners.add(fn);return()=>listeners.delete(fn)},()=>controller.snapshot);
   const focusedOwner=useSyncExternalStore(fn=>host.state.focusedSessionOwner.subscribe(fn),()=>host.state.focusedSessionOwner.get());
   const scopeKey=`selection:${focusedOwner?.connectionId??''}:${focusedOwner?.profile??''}`;
   const savedSelection=()=>ctx.storage.get<Selection|null>(scopeKey,null);
   const [tab,setTab]=useState<'call'|'audio'|'wake'|'usage'>('call');const [deviceChoice,setDevices]=useState<AudioDevices>(devices);
   const [backend,setBackend]=useState('');
   const [open,setOpen]=useState(false);const [catalog,setCatalog]=useState<CatalogItem[]>([]);const [loadMode,setLoadMode]=useState<'settings'|'start'|null>(null);const [error,setError]=useState('');
   const loading=loadMode!==null, checkingStart=loadMode==='start';
   const [draftSelection,setSelection]=useState<Selection>(()=>savedSelection()??defaults);const selection=state.selection??draftSelection;const [now,setNow]=useState(Date.now());const scroll=useRef<HTMLDivElement>(null);const mounted=useRef(true);const loadId=useRef(0);
   useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
   const active=!['idle','error'].includes(state.status);
   useEffect(()=>{const show=()=>{setTab('call');setOpen(true);void load()};openCallSettings=show;return()=>{if(openCallSettings===show)openCallSettings=null}},[scopeKey]);
   useEffect(()=>{++loadId.current;setSelection(savedSelection()??defaults);setCatalog([]);setBackend('');setError('');setLoadMode(null);setOpen(false)},[scopeKey]);
   useEffect(()=>{if(state.status==='error'){setTab('call');setOpen(true);void load()}},[state.status]);
   useEffect(()=>{if(!active)return;const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer)},[active]);
   useEffect(()=>{if(scroll.current)scroll.current.scrollTop=scroll.current.scrollHeight},[state.transcript]);
   const load=async(forStart=false)=>{
    const id=++loadId.current;setLoadMode(forStart?'start':'settings');setError('');const scope=currentScope();
    try{
     if(!apiScopeMatches(scope)){
      if(forStart)throw new Error('HL_ERROR:errScope');
      if(!['idle','error'].includes(controller.snapshot.status)||activity.active||host.state.busy.get()||Object.values(host.state.busyBySession.get()).some(Boolean))throw new Error("HL_ERROR:errBusy");
      await host.ensureAgent(scope.connection==='local'?null:scope.connection,scope.profile);
     }
     if(!mounted.current||id!==loadId.current||!sameScope(scope,currentScope())||!apiScopeMatches(scope))return;
     const value=await readCatalog();
     if(!mounted.current||id!==loadId.current||!sameScope(scope,currentScope())||!apiScopeMatches(scope))return;
     setBackend(value.backend);setCatalog(value.providers);
     const selected=controller.snapshot.selection??preferredSelection(savedProvider(scope),value.providers);
     setSelection(selected);
     if(forStart){
      const provider=value.providers.find(p=>p.id===selected.provider);
      if(!provider?.available){
       setTab('call');setOpen(true);setError(provider?.reason||'HL_ERROR:errRequest');return;
      }
      return selected;
     }
    }catch(cause){
     if(mounted.current&&id===loadId.current&&sameScope(scope,currentScope())){
      setError(cause instanceof Error&&cause.message.startsWith('HL_ERROR:')?cause.message:'HL_ERROR:errBackend');
      if(forStart){setTab('call');setOpen(true)}
     }
    }
    finally{if(mounted.current&&id===loadId.current)setLoadMode(null)}
   };
   const updateDevices=async(value:AudioDevices)=>{
    const before=devices();setError('');
    try{
     if(value.input!==before.input&&(!host.state.connectionId.get()||host.state.connectionId.get()==='local')){
      const setup=await ctx.rest<SetupState>('/setup',{timeoutMs:30000});
      if(setup.enabled){
       const rows=await navigator.mediaDevices.enumerateDevices();
       const chosen=rows.find(d=>d.kind==='audioinput'&&d.deviceId===(value.input||'default'));
       const normalized=canonicalMicrophoneLabel;
       const matches=chosen?setup.audio.devices.filter(name=>normalized(name)===normalized(chosen.label)):[];
       if(matches.length!==1)throw new Error('HL_ERROR:errMicMissing');
       await ctx.rest('/setup',{method:'PUT',body:{device:matches[0]}});
      }
     }
     setDevices(value);ctx.storage.set('audio-devices',value);
    }catch(e){setError(e instanceof Error?e.message:'HL_ERROR:errAudio')}
   };
   const change=(next:Selection)=>{if(controller.snapshot.status==='error')controller.stop();setError('');setSelection(next);ctx.storage.set(scopeKey,next)};
   const configure=()=>{
    const scope=currentScope();
    if(!apiScopeMatches(scope)){setError('HL_ERROR:errScope');return}
    setOpen(false);host.navigate(settingsHref(scope.profile));
   };
   const start=async()=>{
    if(voiceMode.paused||voiceMode.busy||!['idle','error'].includes(controller.snapshot.status))return;
    const scope=currentScope(), generation=stopGeneration;
    const selected=await load(true);
    if(!selected||!mounted.current||generation!==stopGeneration||!sameScope(scope,currentScope())||!apiScopeMatches(scope))return;
    if(voiceMode.paused||voiceMode.busy||!['idle','error'].includes(controller.snapshot.status))return;
    setOpen(false);callOwner=scope;await controller.start(selected);
   };
   const provider=catalog.find(p=>p.id===selection.provider);const seconds=state.startedAt?Math.floor((now-state.startedAt)/1000):0;
   const key=usageKey(currentScope());const usage=ledger&&ledgerKey===key?ledger.data:ctx.storage.get<UsageData>(key,emptyUsage());
   const readQuota=async()=>{const scope=currentScope();if(!apiScopeMatches(scope))throw new Error("HL_ERROR:errScope");const value=await ctx.rest<Quota>('/codex/usage',{timeoutMs:40000});if(!sameScope(scope,currentScope()))throw new Error("HL_ERROR:errScope");return value};
   const label=state.muted&&state.status==='listening'?t('muted'):{idle:t('idle'),connecting:t('preparing'),listening:t('listening'),speaking:t('speaking'),thinking:t('thinking'),error:t('errorStatus')}[state.status];
   const wakeLabel=voiceMode.paused?c(voiceMode.failed?(voiceMode.intent==='pause'?'pauseFailed':'resumeFailed'):'pausedVoice'):!wake.enabled?t('wakeOff'):wake.state==='armed'?t('wakeArmed',wake.config?.phrase??'…'):t(wake.state==='empty'?'wakeEmpty':wake.state==='warming'?'wakeWarming':wake.state==='calling'?'wakeCalling':wake.state==='rearming'?'wakeRearming':'wakeSuspended');
   const toggleWake=async()=>{
    if(voiceMode.busy||active)return;
    if(voiceMode.paused){await changeVoiceMode();return}
    if(wake.enabled){ctx.storage.set('hands-free-enabled',false);await wake.enable(false);return}
    try{
     const scope=currentScope();
     if(!apiScopeMatches(scope))await host.ensureAgent(scope.connection==='local'?null:scope.connection,scope.profile);
     const ready=await ctx.rest<SetupState>('/setup',{timeoutMs:30000});
     if(!basicReady(ready)){openSetup();return}
     ctx.storage.set('hands-free-enabled',true);await wake.enable(true);
     if(wake.state==='suspended')openSetup();
    }catch{openSetup()}
   };
   const discStyle={height:primarySize,width:primarySize,padding:0,borderRadius:999};
   const toggleCall=()=>{
    if(checkingStart){++loadId.current;setLoadMode(null);return}
    if(active)stop();else void start();
   };
   const connecting=state.status==='connecting';
   const callLabel=connecting||checkingStart?t('cancelConnection'):active?t('endCall'):t('start');
   return <span role="group" aria-label={t('call')} style={{display:'inline-flex',alignItems:'center',flexWrap:'wrap',maxWidth:'100%',gap:4}}>
    <Tip label={checkingStart?t('cancelConnection'):active?t('actionTip',label,connecting?t('cancel'):t('end')):(savedSelection()||catalog.length?t('startTip',providerName(selection.provider),selection.voice):t('start'))} placement="control">
     <Button type="button" variant="default" size="sm" aria-label={callLabel} aria-busy={connecting||loading}
      disabled={voiceMode.busy||(!active&&(voiceMode.paused||loadMode==='settings'))} onClick={toggleCall}
      style={{minHeight:primarySize,borderRadius:999,padding:'3px 10px',maxWidth:'100%',whiteSpace:'normal',
       backgroundColor:'var(--dt-primary-solid, ButtonText)',color:'var(--dt-primary-solid-foreground, ButtonFace)'}}>
      {active?<CallWave state={state}/>:<Icon name="live"/>}
      <span>{active?(connecting?t('cancel'):t('end')):checkingStart?t('cancel'):t('start')}</span>
     </Button>
    </Tip>
    {active&&<Tip label={state.muted?t('unmute'):t('mute')} placement="control"><Button type="button" variant={state.muted?'default':'secondary'} size="icon" aria-label={state.muted?t('unmute'):t('mute')} aria-pressed={state.muted} onClick={()=>controller.mute()} style={discStyle}><Icon name={state.muted?'muted':'mic'}/></Button></Tip>}
    <Popover open={open} onOpenChange={(v:boolean)=>{setOpen(v);if(v)void load()}}>
    <Tip label={t('settingsHint')} placement="control"><PopoverTrigger asChild><Button type="button" variant="secondary" size="icon" aria-label={t('callSettings')} style={discStyle}><Icon name="settings"/></Button></PopoverTrigger></Tip>
    {/* Keep default autofocus: Hermes focus-follow preserves focus inside overlays. */}
    <PopoverContent lang={locale} align="end" side="top" sideOffset={8} style={{width:'24rem',maxWidth:'calc(100vw - 24px)',padding:0,maxHeight:'min(40rem, var(--radix-popover-content-available-height, calc(100vh - 32px)))',display:'flex',flexDirection:'column'}}>
     <header style={{padding:16,display:'grid',gap:12,flexShrink:0,borderBottom:divider}}>
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12}}><strong style={{fontSize:'.875rem'}}>{t('settings')}</strong><Button size="icon" variant="ghost" aria-label={t('close')} onClick={()=>setOpen(false)} style={{height:28,width:28}}><Icon name="close"/></Button></div>
      <VoiceModeControls/><div role="group" aria-label={t('callSettings')}><SegmentedControl className="w-full" value={tab} onChange={(value:'call'|'audio'|'wake'|'usage')=>setTab(value)} options={(['call','audio','wake','usage'] as const).map(id=>({id,label:t(id)}))}/></div>
     </header>
     <div style={{padding:16,minHeight:0,overflowY:'auto',display:'grid',gap:16}}>
     {tab==='audio'&&<>{error&&<p role="alert">{setupError(locale,error)||localizeError(t,error)}</p>}<DeviceSettings value={deviceChoice} active={active||voiceMode.paused||voiceMode.busy} onChange={value=>void updateDevices(value)}/></>}
     {tab==='wake'&&<><Button type="button" variant="secondary" aria-pressed={wake.enabled} disabled={active||voiceMode.busy} onClick={()=>void toggleWake()}><Icon name="wake"/>{t('wakeToggle')}</Button><Button onClick={()=>{setOpen(false);openSetup()}}>{setupCopy(locale)('title')}</Button>{wake.error&&<p role="alert">{setupError(locale,wake.error)||localizeError(t,wake.error)}</p>}<p role="status" style={{...hint,margin:0}}>{wakeLabel}</p><WakeSettings key={scopeKey} rest={ctx.rest} changed={()=>void wake.tick()} local={!host.state.connectionId.get()||host.state.connectionId.get()==='local'}/></>}
     {tab==='usage'&&<UsageSettings key={scopeKey} data={usage} selection={selection} readQuota={readQuota}/>}
     {tab==='call'&&<><Button variant="ghost" onClick={()=>{setOpen(false);openSetup()}}>{setupCopy(locale)('title')}</Button><div style={{display:'grid',gap:12}}>
      <FieldSelect label={t('provider')} value={selection.provider} disabled={active||loading} options={(catalog.length?catalog:[{id:selection.provider,available:true}]).map(p=>({value:p.id,label:providerName(p.id)+(p.available?'':` · ${t('setupNeeded')}`)}))} onChange={value=>{const p=catalog.find(p=>p.id===value);if(p)change({provider:p.id,model:p.models[0]!.id,voice:p.voices[0]!})}}/>
      <FieldSelect label={t('model')} value={selection.model} disabled={active||loading} options={provider?provider.models.map(m=>({value:m.id,label:selection.provider==='codex'?t('codexModel'):m.name})):[{value:selection.model,label:selection.model}]} onChange={model=>change({...selection,model})}/>
      <FieldSelect label={t('voice')} value={selection.voice} disabled={active||loading} options={(provider?.voices??[selection.voice]).map(value=>({value,label:value}))} onChange={voice=>change({...selection,voice})}/>
     </div>
     <div role="status" style={{...mutedStyle,display:'flex',alignItems:'center',gap:8}}>{loading?t('checking'):provider&&!provider.available&&!active?t('setupNeeded'):label}{state.startedAt>0&&<span style={{marginInlineStart:8,fontVariantNumeric:'tabular-nums'}}><bdi>{formatNumber(locale,Math.floor(seconds/60))}:{new Intl.NumberFormat(locale,{minimumIntegerDigits:2}).format(seconds%60)}</bdi></span>}</div>
     {active&&state.wakeCheck&&<div role="status" style={mutedStyle}>{t(state.wakeCheck==='checking'?'wakeConfirming':state.wakeCheck==='retry'?'wakeConfirmRetry':'wakeConfirmUnavailable')}</div>}
     {(error||state.error||provider?.reason)&&<div role="alert" style={{...mutedStyle,padding:'8px 10px',borderRadius:'var(--radius-sm)',background:'var(--ui-bg-tertiary)',border:divider}}>{localizeError(t,error||state.error||provider?.reason)}{error&&<Button variant="ghost" size="sm" onClick={()=>void load()}>{t('retry')}</Button>}</div>}
     <AuthSettings provider={provider} selected={selection.provider} backend={backend} connection={currentScope().connection} profile={currentScope().profile} active={active} loading={loading} configure={configure} recheck={()=>void load()}/>
     {state.transcript.length>0&&<div ref={scroll} style={{maxHeight:150,overflowY:'auto',fontSize:12,lineHeight:1.65,borderTop:divider,paddingTop:12}} aria-label={t('transcripts')}>{state.transcript.map((fragment,i)=><p key={i} style={{margin:'0 0 8px'}}><span style={{...mutedStyle,marginInlineEnd:6}}>{fragment.speaker==='user'?t('you'):'Live'}</span>{fragment.text}</p>)}</div>}
     </>}
     </div>
     {tab==='call'&&<footer style={{...mutedStyle,padding:'12px 16px',borderTop:divider,flexShrink:0}}>{selection.provider==='codex'?t('subscriptionNotice'):t('apiNotice')}<br/>{t('endExisting')}</footer>}
    </PopoverContent>
   </Popover><span role="status" className="sr-only">{active?label:state.error?localizeError(t,state.error):wakeLabel}</span></span>;
  }
  ctx.register({id:'call',area:COMPOSER_AREAS.underside,order:20,render:()=> <LiveButton/>});
 }
};
