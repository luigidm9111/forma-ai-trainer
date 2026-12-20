// Geolocalizzazione IP locale opzionale (nessun IP lascia il server).
import net from 'node:net';import {DatabaseSync} from 'node:sqlite';
export const ip16=ip=>{ip=String(ip||'').replace(/^::ffff:/i,'');if(net.isIPv4(ip))return Buffer.from([0,0,0,0,0,0,0,0,0,0,255,255,...ip.split('.').map(Number)]);
 if(!net.isIPv6(ip))return null;const[h,t]=ip.split('::'),a=h?h.split(':'):[],b=t?t.split(':'):[],w=[...a,...Array(ip.includes('::')?8-a.length-b.length:0).fill('0'),...b].map(x=>parseInt(x||'0',16));return Buffer.from(w.flatMap(x=>[x>>8,x&255]))};
// → ip => {cc, asn} oppure null se il database locale non è presente (l'app funziona regolarmente senza).
export const geoOpen=file=>{try{const d=new DatabaseSync(file,{readOnly:true}),c=d.prepare('SELECT e,cc FROM ipc WHERE s<=? ORDER BY s DESC LIMIT 1'),a=d.prepare('SELECT e,asn FROM ipa WHERE s<=? ORDER BY s DESC LIMIT 1'),hit=(r,k)=>r&&Buffer.compare(r.e,k)>=0;
 return ip=>{const k=ip16(ip);if(!k)return null;const x=c.get(k),y=a.get(k);return{cc:hit(x,k)?x.cc:'',asn:hit(y,k)?y.asn:0}}}catch{return null}};
