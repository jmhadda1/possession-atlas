const url=()=>process.env.SUPABASE_URL?.replace(/\/$/,"")??"";
const key=()=>process.env.SUPABASE_SERVICE_ROLE_KEY??"";
export function dbConfigured(){return Boolean(url()&&key());}
async function request(path:string,init:RequestInit={}){
  if(!dbConfigured()) throw new Error("DATABASE_NOT_CONFIGURED");
  const r=await fetch(`${url()}/rest/v1/${path}`,{...init,headers:{apikey:key(),Authorization:`Bearer ${key()}`,"Content-Type":"application/json",Prefer:"return=representation",...(init.headers??{})},cache:"no-store"});
  if(!r.ok) throw new Error(`SUPABASE_${r.status}:${(await r.text()).slice(0,240)}`);
  const text=await r.text(); return text?JSON.parse(text):null;
}
export async function dbSelect<T>(table:string,query:string):Promise<T[]>{return request(`${table}?${query}`);}
export async function dbUpsert<T>(table:string,rows:T|T[],onConflict:string){return request(`${table}?on_conflict=${encodeURIComponent(onConflict)}`,{method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=representation"},body:JSON.stringify(Array.isArray(rows)?rows:[rows])});}

export async function dbInsertIgnore<T>(table:string,rows:T|T[],onConflict:string){return request(`${table}?on_conflict=${encodeURIComponent(onConflict)}`,{method:"POST",headers:{Prefer:"resolution=ignore-duplicates,return=representation"},body:JSON.stringify(Array.isArray(rows)?rows:[rows])});}
