export function editDistance(a:string,b:string){
 const prev=Array.from({length:b.length+1},(_,i)=>i);let cur=[0];
 for(let i=1;i<=a.length;i++){
  cur=[i];
  for(let j=1;j<=b.length;j++)cur[j]=Math.min(cur[j-1]+1,prev[j]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));
  for(let j=0;j<cur.length;j++)prev[j]=cur[j];
 }
 return prev[b.length];
}
export function resolveImpactRecord(idx:Record<string,any>,key:string,abbr:string){
 let rec=idx[key];
 if(!rec){const near=Object.entries(idx).filter(([k,v]:any)=>String(v?.team??"").toUpperCase()===abbr&&editDistance(k,key)<=2);if(near.length===1)rec=near[0][1];}
 return rec??null;
}
