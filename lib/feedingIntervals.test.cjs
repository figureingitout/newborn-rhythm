const a=require('node:assert/strict'),{test}=require('node:test'),r=require('./feedingIntervals');const d=h=>new Date(2026,10,29,h,30);
test('baseline preserved',()=>{for(const h of [1,6,13,18,22])a.equal(r.hoursFor({hours:2.75},d(h)),2.75);});
test('first enable copies baseline not old presets',()=>a.deepEqual(Object.values(r.enable({hours:2.5,blocks:{overnight:4}}).blocks),[2.5,2.5,2.5,2.5]));
test('boundaries',()=>a.deepEqual([4,5,11,12,16,17,20,21].map(h=>r.period(d(h))),['overnight','morning','morning','afternoon','afternoon','evening','evening','overnight']));
test('start period determines interval',()=>a.equal(r.hoursFor({hours:3,smart:true,timeOfDayInitialized:true,blocks:{evening:2.5,overnight:4}},d(20)),2.5));
test('off restores baseline',()=>a.equal(r.hoursFor({hours:2.5,smart:false,timeOfDayInitialized:true,blocks:{morning:4}},d(8)),2.5));
test('selected only and quarter rounding',()=>{const c=r.apply({hours:2.5},{morning:{hours:2.63,samples:5},overnight:{hours:4,samples:6}},['morning']);a.equal(c.blocks.morning,2.75);a.equal(c.blocks.overnight,2.5);});
test('too few gaps rejected',()=>a.throws(()=>r.apply({hours:3},{morning:{hours:2,samples:4}},['morning'])));
test('empty selection rejected',()=>a.throws(()=>r.apply({hours:3},{},[])));
test('re-enable retains reviewed values',()=>a.equal(r.enable({hours:3,timeOfDayInitialized:true,blocks:{overnight:2}}).blocks.overnight,2));
test('invalid values guarded',()=>{a.equal(r.normalize({hours:NaN}).hours,3);a.throws(()=>r.period(new Date('invalid')));});
const T=(day,h,m=0)=>+new Date(2026,10,day,h,m);
const U=(m,a,e,o)=>Object.fromEntries([['morning',m],['afternoon',a],['evening',e],['overnight',o]].map(([k,h])=>[k,h?{hours:h,samples:9}:null]));
test('learn groups side switches, skips missed logs and needs five gaps',()=>{
  const times=[];for(let day=1;day<=6;day++)for(const h of [6,9,12,15,18,21])times.push(T(day,h),T(day,h,20));
  const {starts,usual}=r.learn(times);
  a.equal(starts.length,36);a.equal(usual.morning.hours,3);a.equal(usual.morning.samples,12);
  a.equal(usual.overnight,null); // every night gap is 9 hours, so it counts as a missed log
});
test('learn accepts nothing and any order',()=>{a.deepEqual(r.learn([]).starts,[]);a.deepEqual(r.learn([T(1,9),T(1,6)]).starts,[T(1,6),T(1,9)]);});
test('hours in words',()=>a.deepEqual([0.5,3,4.25,2.7].map(r.fmtHours),['30m','3h','4h 15m','2h 42m']));
test('step lands on quarters and stays in range',()=>a.deepEqual([r.step(3,1),r.step(3,-1),r.step(2.7,1),r.step(2.7,-1),r.step(12,1),r.step(0.5,-1)],[3.25,2.75,2.75,2.5,12,0.5]));
test('summary',()=>{
  a.equal(r.summary(U(3.03,3,2.93,4.13),'Robin'),'Robin usually eats every 3h by day and 4h 15m overnight');
  a.equal(r.summary(U(3,3,3,3),'Robin'),'Robin usually eats every 3h, day and night');
  a.equal(r.summary(U(3,2.5,2,0),'Robin'),'Robin usually eats every 2h to 3h by day');
  a.equal(r.summary(U(0,0,0,4),'Robin'),'Robin usually eats every 4h overnight');
  a.equal(r.summary(U(0,0,0,0),'Robin'),null);
});
test('suggest only what is half an hour off, and respects Keep',()=>{
  const u=U(3.03,2.75,3,4.13),c={hours:3};
  a.deepEqual(r.suggest(u,c),[{key:'overnight',from:3,to:4.25}]);
  a.deepEqual(r.suggest(u,c,{overnight:{from:3,to:4}}),[]);
  a.equal(r.suggest(u,c,{overnight:{from:3,to:3.5}}).length,1);
  a.equal(r.suggest(u,{hours:3.5},{overnight:{from:3,to:4.25}}).some(s=>s.key==='overnight'),true);
  a.deepEqual(r.suggest(u,r.apply(c,u,['overnight'])),[]);
});
test('next feeds use the hours for when each feed starts',()=>{
  const c={hours:3,smart:true,timeOfDayInitialized:true,blocks:{morning:3,afternoon:3,evening:3,overnight:4.25}};
  a.deepEqual(r.nextFeeds(c,new Date(T(2,12,10)).toISOString(),5,T(2,13)).map(x=>x.at),[T(2,15,10),T(2,18,10),T(2,21,10),T(3,1,25),T(3,5,40)]);
});
test('a late feed is due and the rest count from now',()=>{
  const n=r.nextFeeds({hours:3},new Date(T(2,8)).toISOString(),2,T(2,12));
  a.deepEqual(n.map(x=>[x.at,x.due]),[[T(2,11),true],[T(2,15),false]]);
  a.deepEqual(r.nextFeeds({hours:3},new Date(T(1,8)).toISOString(),2,T(2,12)),[]);a.deepEqual(r.nextFeeds({hours:3},null),[]);
});
test('week rows run noon to noon, newest last',()=>{
  const w=r.week([T(2,18),T(3,6),T(3,13)],new Date(T(3,14)));
  a.equal(w.length,7);a.deepEqual(w[5].dots,[0.25,0.75]);a.equal(w[6].dots.length,1);
  a.equal(r.week([],new Date(T(3,9)))[6].from,T(2,12)); // before noon, the last row is the night just gone
});
