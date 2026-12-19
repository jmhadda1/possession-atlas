export type EspnInjury={team?:string;team_abbrev?:string;player_name?:string;name?:string;status?:string;injury?:string;expected_return?:string;source?:string};
const URL="https://site.api.espn.com/apis/site/v2/sports/basketball/nba/injuries";
export async function getEspnInjuries(options:{fresh?:boolean}={}):Promise<{status:"AVAILABLE"|"AVAILABLE_EMPTY"|"UNAVAILABLE";rows:EspnInjury[];fetched_at:string;error?:string}>{
 const fetched_at=new Date().toISOString();
 try{
  const r=await fetch(URL,options.fresh?{headers:{Accept:"application/json"},cache:"no-store"}:{headers:{Accept:"application/json"},next:{revalidate:300}});
  if(!r.ok)return {status:"UNAVAILABLE",rows:[],fetched_at,error:`ESPN_INJURIES_${r.status}`};
  const data:any=await r.json(); const recognized=Array.isArray(data)||Array.isArray(data?.injuries)||Array.isArray(data?.teams);if(!recognized)return {status:"UNAVAILABLE",rows:[],fetched_at,error:"ESPN_INJURIES_UNRECOGNIZED_SHAPE"};const entries=Array.isArray(data)?data:Array.isArray(data?.injuries)?data.injuries:data.teams; const rows:EspnInjury[]=[];
  for(const e of entries){const team=e.team??e;const teamName=team?.displayName??team?.name??e.displayName??e.name;const abbr=team?.abbreviation??e.abbreviation;for(const i of e.injuries??[]){const a=i.athlete??{};rows.push({team:teamName,team_abbrev:abbr,player_name:a.displayName??a.fullName??i.player_name??i.name,name:a.displayName??i.name,status:i.status??i.type?.description??i.type?.name,injury:i.details?.type??i.type?.description??i.shortComment??i.longComment,expected_return:i.details?.returnDate??i.returnDate,source:"ESPN"});}}
  return {status:rows.length?"AVAILABLE":"AVAILABLE_EMPTY",rows,fetched_at};
 }catch(e){return {status:"UNAVAILABLE",rows:[],fetched_at,error:e instanceof Error?e.message:"ESPN_INJURIES_ERROR"};}
}
