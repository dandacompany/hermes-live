import type {Connection,LiveEvent,Transport} from './types.ts';
import {instructions} from './providers.ts';
import {historyNote} from './context.ts';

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
        ws.onopen=()=>{this.send({type:'start',instructions:instructions+historyNote(this.config.history)});};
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

  audio(data:string){if(!this.ready)return;this.send({type:'audio',data});}
  toolResult(id:string,result:string){this.send({type:'commentary',delegation_id:id,content:result,status:'completed'});}
  close(){
    if(this.closed)return;
    this.closed=true;
    if(this.timer){clearTimeout(this.timer);this.timer=undefined;}
    const reject=this.rejectOpen;this.rejectOpen=null;reject?.(new Error('HL_ERROR:errCancelled'));
    if(this.socket){
      try{this.socket.send(JSON.stringify({type:'close'}));}catch{}
      this.socket.onclose=null;this.socket.onerror=null;this.socket.onmessage=null;this.socket.onopen=null;
      try{this.socket.close();}catch{}
      this.socket=null;
    }
  }
}