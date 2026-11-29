const keys=['morning','afternoon','evening','overnight'];
const valid=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0.5&&n<=12;
function period(d){if(!Number.isFinite(+d))throw Error('Invalid date');const h=d.getHours();return h>=5&&h<12?'morning':h>=12&&h<17?'afternoon':h>=17&&h<21?'evening':'overnight';}
function normalize(c={}){const hours=valid(c.hours)?c.hours:3,initialized=c.timeOfDayInitialized===true;return {...c,hours,smart:initialized&&c.smart===true,timeOfDayInitialized:initialized,blocks:Object.fromEntries(keys.map(k=>[k,initialized&&valid(c.blocks?.[k])?c.blocks[k]:hours]))};}
function enable(c){return {...normalize(c),smart:true,timeOfDayInitialized:true};}
function hoursFor(c,d){const n=normalize(c);return n.smart?n.blocks[period(d)]:n.hours;}
function apply(c,proposals,selected){if(!selected.length)throw Error('Choose a period');const n=enable(c),blocks={...n.blocks};for(const k of selected){const p=proposals[k];if(!keys.includes(k)||!p||!Number.isInteger(p.samples)||p.samples<5||!valid(p.hours))throw Error('Insufficient or invalid pattern');blocks[k]=Math.round(p.hours*4)/4;}return {...n,blocks};}
module.exports={keys,valid,period,normalize,enable,hoursFor,apply};
