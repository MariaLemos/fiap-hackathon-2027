export function formatPoints(value:string):string{return value.replace(/\B(?=(\d{3})+(?!\d))/g,'.');}
export function historyTimestamp(value:string,timezone?:string):string{
 const date=new Date(value);
 if(timezone)try{return new Intl.DateTimeFormat('pt-BR',{timeZone:timezone,day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(date);}catch{/* Device ICU may not support the family zone. */}
 return date.toISOString().slice(0,16).replace('T',' ')+' UTC';
}
