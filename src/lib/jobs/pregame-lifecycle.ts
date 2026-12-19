export type CheckpointKind = "PREGAME_UPDATE" | "FINAL_PRETIP" | "LATE_STATUS_UPDATE";

export function minutesUntilTip(commenceTime:string|null|undefined, nowMs=Date.now()){
  const tip=+new Date(commenceTime??0);
  return Number.isFinite(tip)?(tip-nowMs)/60000:-Infinity;
}

export function pregameBucket(commenceTime:string|null|undefined, nowMs=Date.now()){
  const m=minutesUntilTip(commenceTime,nowMs);
  if(!(m>15)) return null;
  return Math.floor((m-15)/30);
}

export function checkpointKey(gameId:string, commenceTime:string|null|undefined, nowMs=Date.now()){
  const m=minutesUntilTip(commenceTime,nowMs);
  if(!(m>0)) return null;
  if(m<=15) return `${gameId}:PRETIP:V252B:FINAL`;
  const bucket=pregameBucket(commenceTime,nowMs);
  return bucket===null?null:`${gameId}:PRETIP:V252B:PREGAME:${bucket}`;
}

function stablePlayer(p:any){
  return [String(p?.player??p?.player_name??p?.name??"").toLowerCase(),String(p?.status??"").toUpperCase()].join(":");
}
export function statusFingerprint(snapshot:any){
  const sides=[snapshot?.injuries?.away,snapshot?.injuries?.home];
  const parts:string[]=[];
  for(const side of sides){
    const d=side?.detail??{};
    for(const p of [...(d.confirmed_out??[]),...(d.uncertain_players??[])]) parts.push(stablePlayer(p));
  }
  return parts.sort().join("|");
}

export function officialPretip(rows:any[]){
  const valid=rows.filter(r=>r?.snapshot_type==="PRETIP"&&r?.payload?.diagnostics?.model_version==="POSSESSION_ATLAS_V2_5_2B");
  const late=valid.filter(r=>r.payload?.diagnostics?.checkpoint_kind==="LATE_STATUS_UPDATE").sort((a,b)=>+new Date(b.created_at??0)-+new Date(a.created_at??0))[0];
  if(late) return late;
  return valid.filter(r=>r.payload?.diagnostics?.checkpoint_kind==="FINAL_PRETIP").sort((a,b)=>+new Date(b.created_at??0)-+new Date(a.created_at??0))[0]??null;
}
