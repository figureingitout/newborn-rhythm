import React,{useEffect,useState} from 'react';
import {Alert,Switch,Text,View} from 'react-native';
import {Btn,Card,Input,F} from '../lib/ui';
import {normalize,enable,valid} from '../lib/feedingIntervals';
const rows=[['morning','Morning: 5 AM–noon'],['afternoon','Afternoon: noon–5 PM'],['evening','Evening: 5–9 PM'],['overnight','Overnight: 9 PM–5 AM']];
export default function ReminderControls({t,feed,setFeed}:any){
 const c=normalize(feed),[draft,setDraft]=useState<Record<string,string>>({});
 useEffect(()=>setDraft(Object.fromEntries(rows.map(([k])=>[k,String(c.blocks[k])]))),[JSON.stringify(c.blocks)]);
 const save=()=>{const blocks=Object.fromEntries(rows.map(([k])=>[k,Number((draft[k]||'').replace(',','.'))]));if(Object.values(blocks).some(x=>!valid(x)))return Alert.alert('Check hours','Enter 0.5 to 12 hours for each period.');setFeed({...c,smart:true,timeOfDayInitialized:true,blocks});};
 return <Card t={t}><Text style={{color:t.text,fontFamily:F.bold,fontSize:18}}>Reminders by time of day</Text><Switch value={c.smart} onValueChange={v=>setFeed(v?enable(c):{...c,smart:false})}/><Text style={{color:t.sub,lineHeight:20}}>Optional. First enable copies your current interval into every period. Uses when the last feed started. These are reminders, not feeding targets or instructions to wait.</Text>{c.smart&&<View>{rows.map(([k,l])=><View key={k}><Text style={{color:t.text,marginTop:12}}>{l}</Text><Input t={t} accessibilityLabel={l+' hours'} keyboardType="decimal-pad" value={draft[k]??''} onChangeText={(v:string)=>setDraft({...draft,[k]:v})}/></View>)}<Btn t={t} label="Save intervals" onPress={save}/></View>}</Card>;
}
