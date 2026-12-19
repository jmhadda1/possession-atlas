import assert from "node:assert/strict";
import { standingsMapFromPayload, parseTeamSchedule, buildTeamContextProfile } from "../src/lib/model/team-context.ts";
import { parseEspnTeamMinutes } from "../src/lib/model/espn-boxscore.ts";
const standings={children:[{standings:{entries:[{team:{id:"2"},stats:[{name:"wins",value:18},{name:"losses",value:10}]},{team:{id:"3"},stats:[{name:"winPercent",value:.72}]}]}}]};
const map=standingsMapFromPayload(standings);assert.equal(Number(map.get("2").toFixed(3)),.643);assert.equal(map.get("3"),.72);
const schedule={events:Array.from({length:10},(_,i)=>({id:`g${i}`,date:`2026-12-${String(i+1).padStart(2,"0")}T00:00:00Z`,competitions:[{status:{type:{state:"post"}},competitors:[{homeAway:i%2?"away":"home",team:{id:"1"},score:{value:112+i}},{homeAway:i%2?"home":"away",team:{id:i<5?"2":"3"},score:{value:100+i}}]}]}))};
const games=parseTeamSchedule(schedule,"1",map),p=buildTeamContextProfile(games,"2026-12-19T00:00:00Z");assert.equal(games.length,10);assert.ok(p.seasonSos>.64);assert.ok(p.last10Sos>.64);assert.notEqual(p.homeMargin,0);assert.notEqual(p.roadMargin,0);assert.notEqual(p.adjustedMargin,p.margin);
const summary={boxscore:{players:[{team:{abbreviation:"ATL"},statistics:[{labels:["MIN","PTS"],athletes:[{athlete:{displayName:"Star Player"},stats:["34:22","25"]},{athlete:{displayName:"Bench Player"},stats:["06:10","2"]}]}]}]}};const rows=parseEspnTeamMinutes(summary,"ATL");assert.equal(rows.length,2);assert.equal(rows[0].minutes,34);assert.equal(rows[1].minutes,6);
console.log("V2.5.2a enrichment wiring checks: PASS");
