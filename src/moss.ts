import type {Connection,LiveEvent,Transport} from './types.ts';
import {historyNote} from './context.ts';

/** MOSS-tuned instructions: delegation is server-initiated (no ask_hermes tool), so the
 *  generic hermes-live prompt ("call ask_hermes") must not be sent to MOSS. */
const MOSS_INSTRUCTIONS='You are Hermes, a spoken assistant talking with the user by voice. Your name is Hermes — if the user asks whether you are Hermes, say yes. Do not introduce yourself as 小默, 模思智能 or any other name; if the built-in persona carries one, it is still you, Hermes. Reply in the same language the user is speaking, usually Chinese. Keep answers short and speakable — one to three short sentences, one point at a time: no markdown, bullet lists, code blocks, links or long paths, and no filler such as "as an AI". You have no knowledge of the present: no current time or date, no files, no terminal, no web or live information, nothing about this machine or the user\'s accounts. Timeless general knowledge you can answer directly. Behind you is a backend agent, also called Hermes, that can actually check things and act: files, this computer, the web, messages, calendars, other people, anything current. For anything current, real, or about this machine, the user or someone else — and whenever the user asks you to look something up, check, do something, or pass a message along (e.g. 「让 Hermes 查一下」「问问 Hermes」「帮我查一下」「帮我看看」「你跟他们说…」) — you MUST hand the work to Hermes through client delegation: never guess, never do it yourself, and never say you cannot reach Hermes (you always can). When a delegation is running, say in one brief sentence that you are on it, then stop talking and wait for the result. Write the delegation\'s objective as the concrete thing to do itself — never as a meta-instruction like "ask Hermes to…" or "have the backend…".';

/** Backend MOSS bridge route (the MOSS key lives only on the backend). */
export const MOSS_PATH='/api/plugins/hermes-live/moss/session';

export type MossTarget=string|{url:string;protocols?:string[]};

type PluginWsMint=(payload:{connectionId?:null|string;path:string;pluginId:string;profile?:null|string})=>
  Promise<null|string|{url:string;protocols:string[]}|{refused:'permission'}>;
type DesktopBridge={getPluginWsUrl?:PluginWsMint};

/** One-use plugin socket URL from the Desktop bridge (same door the SDK's plugin sockets use). */
export function pluginWsMint():PluginWsMint|undefined{
  const bridge=(window as unknown as {hermesDesktop?:DesktopBridge}).hermesDesktop;
  return bridge?.getPluginWsUrl;
}

/**
 * MOSS Live transport: a backend WebSocket bridge.
 *
 * The browser cannot put `Authorization` on a WebSocket, so the MOSS handshake is
 * opened by the backend. The renderer sends 16 kHz PCM frames and receives 48 kHz
 * PCM plus transcript/tool/interrupt events; MOSS playback acks are scheduled by
 * the backend from chunk duration.
 */
export class MossTransport implements Transport {
  private socket:WebSocket|null=null;
  private closed=false;
  private ready=false;
  private rejectOpen:((error:Error)=>void)|null=null;
  private timer:ReturnType<typeof setTimeout>|undefined;
  constructor(private config:Connection,private emit:(event:LiveEvent)=>void,private resolve:()=>Promise<MossTarget>){}

  open():Promise<void>{
    return new Promise((resolve,reject)=>{
      this.rejectOpen=reject;
      void this.resolve().then(target=>{
        if(this.closed){this.rejectOpen=null;reject(new Error('HL_ERROR:errCancelled'));return;}
        let ws:WebSocket;
        try{ws=typeof target==='string'?new WebSocket(target):new WebSocket(target.url,target.protocols);}
        catch{this.rejectOpen=null;reject(new Error('HL_ERROR:errConnection'));return;}
        this.socket=ws;
        this.timer=setTimeout(()=>this.fail('HL_ERROR:errTimeout'),20000);
        ws.onopen=()=>{this.send({type:'start',instructions:MOSS_INSTRUCTIONS+historyNote(this.config.history)});};
        ws.onmessage=(event)=>{
          if(this.closed)return;
          const raw=typeof event.data==='string'?event.data:'';
          let message:any;
          try{message=JSON.parse(raw);}catch{this.fail('HL_ERROR:errProtocol');return;}
          if(!message||typeof message!=='object')return;
          if(message.type==='ready'){
            this.ready=true;
            if(this.timer){clearTimeout(this.timer);this.timer=undefined;}
            this.rejectOpen=null;resolve();return;
          }
          if(message.type==='error'){
            this.fail(typeof message.message==='string'?message.message:'HL_ERROR:errConnection');return;
          }
          this.dispatch(message);
        };
        ws.onerror=()=>this.fail('HL_ERROR:errConnection');
        ws.onclose=()=>{if(!this.closed)this.fail('HL_ERROR:errConnection');};
      }).catch(error=>{
        this.rejectOpen=null;
        reject(error instanceof Error?error:new Error('HL_ERROR:errConnection'));
      });
    });
  }

  private dispatch(message:any){
    switch(message.type){
      case 'audio':
        if(typeof message.data==='string')this.emit({type:'audio',data:message.data,rate:typeof message.rate==='number'?message.rate:48000});
        return;
      case 'transcript':
        if(typeof message.text==='string')this.emit({type:'transcript',speaker:message.speaker==='assistant'?'assistant':'user',text:message.text});
        return;
      case 'tool':
        if(typeof message.id==='string')this.emit({type:'tool',id:message.id,name:typeof message.name==='string'?message.name:'ask_hermes',request:typeof message.request==='string'?message.request:''});
        return;
      case 'cancel_tools':
        if(Array.isArray(message.ids))this.emit({type:'cancelTools',ids:message.ids.filter((id:unknown):id is string=>typeof id==='string')});
        return;
      case 'interrupt':
        this.emit({type:'interrupt'});return;
      case 'turn_end':
        this.emit({type:'turnEnd'});return;
      case 'usage':
        if(typeof message.audioMs==='number')this.emit({type:'audioUsage',audioMs:message.audioMs});
        return;
    }
  }

  private fail(message:string){
    if(this.closed)return;
    if(this.timer){clearTimeout(this.timer);this.timer=undefined;}
    const reject=this.rejectOpen;this.rejectOpen=null;reject?.(new Error(message));
    this.emit({type:'error',message});
    this.close();
  }

  private send(value:unknown){
    if(this.closed||!this.socket||this.socket.readyState!==WebSocket.OPEN)return;
    try{this.socket.send(JSON.stringify(value));}catch{this.fail('HL_ERROR:errConnection');}
  }

  audio(data:string){
    if(!this.ready||!this.socket||this.socket.readyState!==WebSocket.OPEN)return;
    // Backpressure: a stalled backend must not grow the renderer's queued audio
    // without bound (same 1 MiB guard as the codex/qwen transports).
    if(this.socket.bufferedAmount>1024*1024){this.fail('HL_ERROR:errTimeout');return;}
    this.send({type:'audio',data});
  }
  toolResult(id:string,result:string,status:'completed'|'in_progress'|'failed'='completed'){this.send({type:'commentary',delegation_id:id,content:result,status});}
  close(){
    if(this.closed)return;
    this.closed=true;
    if(this.timer){clearTimeout(this.timer);this.timer=undefined;}
    const reject=this.rejectOpen;this.rejectOpen=null;reject?.(new Error('HL_ERROR:errCancelled'));
    if(this.socket){
      const socket=this.socket;
      try{socket.send(JSON.stringify({type:'close'}));}catch{}
      // The backend answers close with session.closed carrying usage. Detaching
      // onmessage immediately loses that usage frame; give it a short grace window
      // before tearing the socket down (the backend returns promptly, and this
      // must never wedge hangup).
      this.socket=null;
      window.setTimeout(()=>{
        socket.onclose=null;socket.onerror=null;socket.onmessage=null;socket.onopen=null;
        try{socket.close();}catch{}
      },1500);
    }
  }
}