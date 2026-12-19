export function nbaSeasonEndYear(value:string|Date){const d=value instanceof Date?value:new Date(value);const y=d.getUTCFullYear(),m=d.getUTCMonth()+1;return m>=7?y+1:y;}
