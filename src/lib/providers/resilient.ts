export type KeyedFetchResult<T> = { data:T; keyIndex:number; remaining:string|null; used:string|null; lastCost:string|null };

const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));

export function envKeys(prefix:string):string[]{
  const direct=process.env[prefix];
  const numbered=Object.keys(process.env)
    .filter(k=>k.startsWith(`${prefix}_`))
    .sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))
    .map(k=>process.env[k])
    .filter((v):v is string=>Boolean(v?.trim()));
  return [...(direct?.trim()?[direct.trim()]:[]),...numbered].filter((v,i,a)=>a.indexOf(v)===i);
}

export async function keyedJsonFetch<T>(opts:{
  keys:string[];
  makeRequest:(key:string)=>{url:string; init?:RequestInit};
  quotaStatuses?:number[];
  retries?:number;
  remainingHeader?:string;
}):Promise<KeyedFetchResult<T>>{
  const {keys,makeRequest,quotaStatuses=[401,402,403,429],retries=2,remainingHeader="x-requests-remaining"}=opts;
  if(!keys.length) throw new Error("NO_API_KEY_CONFIGURED");
  let lastError:unknown;
  for(let i=0;i<keys.length;i++){
    for(let attempt=0;attempt<=retries;attempt++){
      try{
        const req=makeRequest(keys[i]);
        const res=await fetch(req.url,{...req.init,cache:"no-store"});
        if(res.ok){
          return {data:await res.json() as T,keyIndex:i,remaining:res.headers.get(remainingHeader),used:res.headers.get("x-requests-used"),lastCost:res.headers.get("x-requests-last")};
        }
        const body=await res.text().catch(()=>"");
        const error=new Error(`HTTP_${res.status}${body?`:${body.slice(0,240)}`:""}`);
        lastError=error;
        // Authentication/quota failures should immediately try the next configured key.
        if(quotaStatuses.includes(res.status)) break;
        if(res.status>=500&&attempt<retries){await sleep(350*Math.pow(2,attempt));continue;}
        throw error;
      }catch(err){
        lastError=err;
        if(attempt<retries){await sleep(350*Math.pow(2,attempt));continue;}
      }
    }
  }
  throw lastError instanceof Error?lastError:new Error("ALL_API_KEYS_FAILED");
}
