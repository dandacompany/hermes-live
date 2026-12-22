import React, {useState} from 'react'
import {Button} from '@hermes/plugin-sdk'
import {useLiveI18n} from './i18n-react.ts'

export function SwitchboardPairing({local,prepare,pair}:{local:boolean;prepare:()=>Promise<{file:string}>;pair:(file:File)=>Promise<void>}) {
  const {t} = useLiveI18n()
  const [filePath,setPath] = useState('')
  const [note,setNote] = useState('')  // stores a message KEY, rendered via t() so locale switches apply
  const failed = () => setNote('sbFailed')
  return <section>
    <h3>{t('sbTitle')}</h3>
    <p>{t('sbIntro')}</p>
    <Button disabled={!local} onClick={async()=>{try{setPath((await prepare()).file);setNote('')}catch{failed()}}}>{t('sbPrepare')}</Button>
    {!local && <p>{t('sbPrepareHint')}</p>}
    {filePath && <p><code>{filePath}</code></p>}
    <label>{t('sbSelectFile')} <input type="file" accept=".key" onChange={async event=>{
      const file=event.currentTarget.files?.[0]
      event.currentTarget.value=''
      if(!file) return
      try{await pair(file);setNote('sbPaired')}catch{failed()}
    }}/></label>
    {note && <p role="status">{t(note as 'sbFailed'|'sbPaired')}</p>}
  </section>
}
