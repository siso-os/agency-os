/*! @noble/hashes
The MIT License (MIT)

Copyright (c) 2022 Paul Miller (https://paulmillr.com)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the “Software”), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.*/
var he="CREATE TABLE IF NOT EXISTS foundation_count (id text primary key, total integer not null, at bigint not null);";function v(e,t){e.sql?.("INSERT INTO foundation_count (id,total,at) VALUES (?,1,?) ON CONFLICT(id) DO UPDATE SET total=foundation_count.total+1, at=excluded.at",t,e.now())}function w(e,t,n){let r=e.sql?.("SELECT total,at FROM foundation_count WHERE id=?",t)[0];if(!r||!Number(r.total))return[];let s=String(r.total);return[{en:n.en.replace("{n}",s),vi:n.vi.replace("{n}",s),at:Number(r.at)}]}function B(e){let t=e.toSorted((n,r)=>n.id<r.id?-1:n.id>r.id?1:0);for(let[n,r]of t.entries()){if(!/^[a-z][a-z0-9-]*$/.test(r.id)||t[n-1]?.id===r.id||!r.does.en.trim()||!r.does.vi.trim()||typeof r.guard!="boolean"||!Object.keys(r.sockets).length||typeof r.evidence!="function")throw Error("Invalid plug: "+r.id);for(let[s,i]of(r.tables??[]).entries())if(i.number!==s+1||!i.sqlite.trim())throw Error("Invalid migration: "+r.id)}return t}function ye(e,t){let n=B(e),r=new Set,s=new Set;function i(c,l){c.guard||r.add(c.id);try{t.report(c.id,l)}catch{s.add(c.id)}}function o(c,l){let p=l;for(let d of n){let u=d.sockets[c];if(!(!u||r.has(d.id)))try{let f=u(p,t);if(f!==void 0){if(typeof f!=typeof p||f===null||typeof f=="object"&&"then"in f)throw Error("Invalid socket result");p=f}}catch(f){if(i(d,c),d.guard)throw f}}return p}function a(){return n.map(c=>{let l=[],p=r.has(c.id)||s.has(c.id);if(!p)try{l=c.evidence(t)}catch{i(c,"evidence"),p=!0}return{id:c.id,does:c.does,evidence:l,unavailable:p}})}return{run:o,describe:a}}var me=`-- Approvals on SQLite 3.42 or newer: the rules of approvals.pg.sql. Run it at every start, in a transaction.
-- SQLite has no roles: whatever can open the file can remove these triggers, so here they stop mistakes, not attackers.
create table if not exists approval_proposal (
  id text primary key not null check (id <> ''),
  scope text not null check (scope <> ''),
  kind text not null check (kind <> ''),
  subject text not null check (subject <> ''),
  version integer not null check (version >= 1),
  digest text not null check (length(digest) = 64 and digest not glob '*[^0-9a-f]*'),
  for_person text,
  amount_minor integer check (amount_minor between 0 and 9007199254740991),
  currency text check (currency glob '[A-Z][A-Z][A-Z]'),
  body text not null,
  proposer text not null check (proposer <> ''),
  proposer_human integer not null check (proposer_human in (0, 1)),
  needs integer not null check (needs >= 0),
  ttl_ms integer not null check (ttl_ms > 0),
  at integer not null default (cast(unixepoch('subsec') * 1000 as integer)),
  unique (scope, kind, subject, version),
  unique (id, scope),
  check ((amount_minor is null) = (currency is null))
) strict;
create table if not exists approval_decision (
  scope text not null,
  proposal_id text not null,
  actor text not null check (actor <> ''),
  actor_human integer not null check (actor_human in (0, 1)),
  verdict text not null check (verdict in ('approve', 'reject', 'withdraw')),
  reason text,
  at integer not null default (cast(unixepoch('subsec') * 1000 as integer)),
  primary key (proposal_id, actor, verdict),
  foreign key (scope, proposal_id) references approval_proposal (scope, id)
) strict;
create table if not exists approval_start (
  scope text not null,
  proposal_id text primary key not null,
  actor text not null check (actor <> ''),
  at integer not null default (cast(unixepoch('subsec') * 1000 as integer)),
  foreign key (scope, proposal_id) references approval_proposal (scope, id)
) strict;
create table if not exists approval_finish (
  scope text not null,
  proposal_id text primary key not null references approval_start (proposal_id),
  ok integer not null check (ok in (0, 1)),
  result text not null,
  at integer not null default (cast(unixepoch('subsec') * 1000 as integer)),
  foreign key (scope, proposal_id) references approval_proposal (scope, id)
) strict;

drop view if exists approval_state;
create view approval_state as
select p.id, p.scope, p.kind, p.subject, p.version, p.digest, p.for_person, p.amount_minor, p.currency, p.body, p.proposer,
  case p.proposer_human when 1 then 'yes' else 'no' end as proposer_human, p.needs, p.at, f.result,
  (select json_group_array(d.actor order by d.actor) from approval_decision d where d.proposal_id = p.id and d.verdict = 'approve') as approvers,
  case
    when f.ok = 1 then 'done'
    when f.ok = 0 then 'failed'
    when s.proposal_id is not null then 'started'
    when exists (select 1 from approval_decision d where d.proposal_id = p.id and d.verdict = 'withdraw') then 'withdrawn'
    when exists (select 1 from approval_decision d where d.proposal_id = p.id and d.verdict = 'reject') then 'rejected'
    when exists (select 1 from approval_proposal n where (n.scope, n.kind, n.subject) = (p.scope, p.kind, p.subject) and n.version > p.version) then 'replaced'
    when p.at + p.ttl_ms <= cast(unixepoch('subsec') * 1000 as integer) then 'expired'
    when (select count(*) from approval_decision d where d.proposal_id = p.id and d.verdict = 'approve') >= p.needs then 'approved'
    else 'waiting'
  end as state
from approval_proposal p
left join approval_start s on s.proposal_id = p.id
left join approval_finish f on f.proposal_id = p.id;

drop trigger if exists approval_proposal_rules;
create trigger approval_proposal_rules before insert on approval_proposal begin
  select raise(abort, 'APPROVAL_RACE: it moved while you were reading it; read it again')
    where exists (select 1 from approval_proposal p where p.id = new.id) or new.version <> 1 + coalesce(
      (select max(p.version) from approval_proposal p where (p.scope, p.kind, p.subject) = (new.scope, new.kind, new.subject)), 0);
  select raise(abort, 'APPROVAL_UNFINISHED: it was started and nobody said how it went')
    where exists (select 1 from approval_state s where (s.scope, s.kind, s.subject) = (new.scope, new.kind, new.subject) and s.state = 'started');
  select raise(abort, 'APPROVAL_HUMAN: a person must approve what an agent proposes') where new.needs = 0 and new.proposer_human = 0;
end;
drop trigger if exists approval_decision_rules;
create trigger approval_decision_rules before insert on approval_decision begin
  select raise(abort, 'APPROVAL_UNKNOWN: there is no such proposal')
    where not exists (select 1 from approval_proposal p where p.scope = new.scope and p.id = new.proposal_id);
  select raise(abort, 'APPROVAL_CLOSED: it can no longer be decided')
    where (select s.state from approval_state s where s.id = new.proposal_id) not in ('waiting', 'approved');
  select raise(abort, 'APPROVAL_NOT_ALLOWED: only the proposer can withdraw it')
    where new.verdict = 'withdraw' and new.actor <> (select p.proposer from approval_proposal p where p.id = new.proposal_id);
  select raise(abort, 'APPROVAL_REASON: say why it is rejected') where new.verdict = 'reject' and coalesce(trim(new.reason), '') = '';
  select raise(abort, 'APPROVAL_HUMAN: only a person can approve') where new.verdict = 'approve' and new.actor_human = 0;
  select raise(abort, 'APPROVAL_SELF: they proposed it or gain from it')
    where new.verdict = 'approve' and exists (select 1 from approval_proposal p where p.id = new.proposal_id and new.actor in (p.proposer, coalesce(p.for_person, p.proposer)));
  select raise(abort, 'APPROVAL_RACE: they already said so')
    where exists (select 1 from approval_decision d where (d.proposal_id, d.actor, d.verdict) = (new.proposal_id, new.actor, new.verdict));
end;
drop trigger if exists approval_start_rules;
create trigger approval_start_rules before insert on approval_start begin
  select raise(abort, 'APPROVAL_UNKNOWN: there is no such proposal')
    where not exists (select 1 from approval_proposal p where p.scope = new.scope and p.id = new.proposal_id);
  select raise(abort, 'APPROVAL_NOT_READY: it is not approved, or it already started')
    where (select s.state from approval_state s where s.id = new.proposal_id) <> 'approved';
end;
drop trigger if exists approval_finish_rules;
create trigger approval_finish_rules before insert on approval_finish begin
  select raise(abort, 'APPROVAL_UNKNOWN: there is no such proposal')
    where not exists (select 1 from approval_proposal p where p.scope = new.scope and p.id = new.proposal_id);
  select raise(abort, 'APPROVAL_CLOSED: it is not under way')
    where (select s.state from approval_state s where s.id = new.proposal_id) <> 'started';
end;

create trigger if not exists approval_proposal_no_update before update on approval_proposal begin select raise(abort, 'APPROVAL_FIXED: history; add a fact instead'); end;
create trigger if not exists approval_proposal_no_delete before delete on approval_proposal begin select raise(abort, 'APPROVAL_FIXED: history; add a fact instead'); end;
create trigger if not exists approval_decision_no_update before update on approval_decision begin select raise(abort, 'APPROVAL_FIXED: history; add a fact instead'); end;
create trigger if not exists approval_decision_no_delete before delete on approval_decision begin select raise(abort, 'APPROVAL_FIXED: history; add a fact instead'); end;
create trigger if not exists approval_start_no_update before update on approval_start begin select raise(abort, 'APPROVAL_FIXED: history; add a fact instead'); end;
create trigger if not exists approval_start_no_delete before delete on approval_start begin select raise(abort, 'APPROVAL_FIXED: history; add a fact instead'); end;
create trigger if not exists approval_finish_no_update before update on approval_finish begin select raise(abort, 'APPROVAL_FIXED: history; add a fact instead'); end;
create trigger if not exists approval_finish_no_delete before delete on approval_finish begin select raise(abort, 'APPROVAL_FIXED: history; add a fact instead'); end;
`;var be=`-- Approvals on PostgreSQL 15 or newer. Run it in the schema that should own the tables; run it again to upgrade.
-- Rules live here, not in the app, so a raw INSERT meets them too. Give the app role SELECT and INSERT and nothing else;
-- give an agent's role no INSERT on approval_decision. With row-level security, use \`scope\` as the tenant column.
create table if not exists approval_proposal (
  id text primary key check (id <> ''),
  scope text not null check (scope <> ''),
  kind text not null check (kind <> ''),
  subject text not null check (subject <> ''),
  version integer not null check (version >= 1),
  digest text not null check (digest ~ '^[0-9a-f]{64}$'),
  for_person text,
  amount_minor bigint check (amount_minor between 0 and 9007199254740991),
  currency text check (currency ~ '^[A-Z]{3}$'),
  body text not null,
  proposer text not null check (proposer <> ''),
  proposer_human integer not null check (proposer_human in (0, 1)),
  needs integer not null check (needs >= 0),
  ttl_ms bigint not null check (ttl_ms > 0),
  at timestamptz not null default clock_timestamp(),
  unique (scope, kind, subject, version),
  unique (id, scope), -- id first: with scope first, PostgreSQL may read a tenant's whole history to find one subject
  check ((amount_minor is null) = (currency is null))
);
create table if not exists approval_decision (
  scope text not null,
  proposal_id text not null,
  actor text not null check (actor <> ''),
  actor_human integer not null check (actor_human in (0, 1)),
  verdict text not null check (verdict in ('approve', 'reject', 'withdraw')),
  reason text,
  at timestamptz not null default clock_timestamp(),
  primary key (proposal_id, actor, verdict),
  foreign key (scope, proposal_id) references approval_proposal (scope, id)
);
create table if not exists approval_start (
  scope text not null,
  proposal_id text primary key,
  actor text not null check (actor <> ''),
  at timestamptz not null default clock_timestamp(),
  unique (scope, proposal_id),
  foreign key (scope, proposal_id) references approval_proposal (scope, id)
);
create table if not exists approval_finish (
  scope text not null,
  proposal_id text primary key,
  ok integer not null check (ok in (0, 1)),
  result text not null,
  at timestamptz not null default clock_timestamp(),
  foreign key (scope, proposal_id) references approval_start (scope, proposal_id)
);

-- Where each proposal stands. The first line that fits wins.
create or replace view approval_state with (security_invoker = true) as
select p.id, p.scope, p.kind, p.subject, p.version, p.digest, p.for_person, p.amount_minor, p.currency, p.body, p.proposer,
  case p.proposer_human when 1 then 'yes' else 'no' end as proposer_human, p.needs, p.at, f.result,
  coalesce((select json_agg(d.actor order by d.actor)::text from approval_decision d where d.proposal_id = p.id and d.verdict = 'approve'), '[]') as approvers,
  case
    when f.ok = 1 then 'done'
    when f.ok = 0 then 'failed'
    when s.proposal_id is not null then 'started'
    when exists (select 1 from approval_decision d where d.proposal_id = p.id and d.verdict = 'withdraw') then 'withdrawn'
    when exists (select 1 from approval_decision d where d.proposal_id = p.id and d.verdict = 'reject') then 'rejected'
    when exists (select 1 from approval_proposal n where (n.scope, n.kind, n.subject) = (p.scope, p.kind, p.subject) and n.version > p.version) then 'replaced'
    when p.at + p.ttl_ms * interval '1 millisecond' <= clock_timestamp() then 'expired'
    when (select count(*) from approval_decision d where d.proposal_id = p.id and d.verdict = 'approve') >= p.needs then 'approved'
    else 'waiting'
  end as state
from approval_proposal p
left join approval_start s on s.proposal_id = p.id
left join approval_finish f on f.proposal_id = p.id;

-- One queue per subject. The rules below read the state after they hold it, so they see what the last holder committed;
-- a repeatable-read snapshot would not, so it is refused. Subjects share 1,024 queues: a transaction that approves ten
-- thousand things must not use up the lock table the whole server shares, and now and then one waits for a stranger.
create or replace function approval_queue(scope text, kind text, subject text) returns void language plpgsql as $$
begin
  if current_setting('transaction_isolation') not in ('read committed', 'read uncommitted') then
    raise exception 'APPROVAL_ISOLATION: approvals need a read committed transaction, not %', current_setting('transaction_isolation');
  end if;
  perform pg_advisory_xact_lock(hashtext('approval'), (hashtextextended(jsonb_build_array(scope, kind, subject)::text, 0) & 1023)::int);
end $$;

create or replace function approval_proposal_rules() returns trigger language plpgsql as $$
declare last record;
begin
  perform approval_queue(new.scope, new.kind, new.subject);
  new.at := clock_timestamp();
  select s.version, s.state into last from approval_state s where (s.scope, s.kind, s.subject) = (new.scope, new.kind, new.subject) order by s.version desc limit 1;
  if new.version <> coalesce(last.version, 0) + 1 then raise exception 'APPROVAL_RACE: % moved while you were reading it; read it again', new.subject; end if;
  if last.state = 'started' then raise exception 'APPROVAL_UNFINISHED: % was started and nobody said how it went', new.subject; end if;
  if new.needs = 0 and new.proposer_human = 0 then raise exception 'APPROVAL_HUMAN: a person must approve what an agent proposes'; end if;
  return new;
end $$;

create or replace function approval_decision_rules() returns trigger language plpgsql as $$
declare p record;
begin
  select * into p from approval_proposal x where x.scope = new.scope and x.id = new.proposal_id;
  if not found then raise exception 'APPROVAL_UNKNOWN: there is no proposal %', new.proposal_id; end if;
  perform approval_queue(p.scope, p.kind, p.subject);
  new.at := clock_timestamp();
  select s.state into p.kind from approval_state s where s.id = new.proposal_id;
  if p.kind not in ('waiting', 'approved') then raise exception 'APPROVAL_CLOSED: % is %', new.proposal_id, p.kind; end if;
  if new.verdict = 'withdraw' then
    if new.actor <> p.proposer then raise exception 'APPROVAL_NOT_ALLOWED: only % can withdraw it', p.proposer; end if;
    return new;
  end if;
  if new.verdict = 'reject' and coalesce(trim(new.reason), '') = '' then raise exception 'APPROVAL_REASON: say why it is rejected'; end if;
  if new.verdict = 'approve' then
    if new.actor_human = 0 then raise exception 'APPROVAL_HUMAN: only a person can approve'; end if;
    if new.actor in (p.proposer, coalesce(p.for_person, p.proposer)) then raise exception 'APPROVAL_SELF: % proposed it or gains from it', new.actor; end if;
  end if;
  if exists (select 1 from approval_decision d where (d.proposal_id, d.actor, d.verdict) = (new.proposal_id, new.actor, new.verdict)) then
    raise exception 'APPROVAL_RACE: % already said so', new.actor;
  end if;
  return new;
end $$;

create or replace function approval_start_rules() returns trigger language plpgsql as $$
declare p record; stands text;
begin
  select * into p from approval_proposal x where x.scope = new.scope and x.id = new.proposal_id;
  if not found then raise exception 'APPROVAL_UNKNOWN: there is no proposal %', new.proposal_id; end if;
  perform approval_queue(p.scope, p.kind, p.subject);
  new.at := clock_timestamp();
  select s.state into stands from approval_state s where s.id = new.proposal_id;
  if stands <> 'approved' then raise exception 'APPROVAL_NOT_READY: % is %', new.proposal_id, stands; end if;
  return new;
end $$;

create or replace function approval_finish_rules() returns trigger language plpgsql as $$
declare p record; stands text;
begin
  select * into p from approval_proposal x where x.scope = new.scope and x.id = new.proposal_id;
  if not found then raise exception 'APPROVAL_UNKNOWN: there is no proposal %', new.proposal_id; end if;
  perform approval_queue(p.scope, p.kind, p.subject);
  new.at := clock_timestamp();
  select s.state into stands from approval_state s where s.id = new.proposal_id;
  if stands <> 'started' then raise exception 'APPROVAL_CLOSED: % is %', new.proposal_id, stands; end if;
  return new;
end $$;

create or replace function approval_never_changes() returns trigger language plpgsql as $$
begin raise exception 'APPROVAL_FIXED: % is history; add a fact instead of a %', tg_table_name, lower(tg_op); end $$;

do $$
declare t text; f text;
begin
  foreach t in array array['proposal', 'decision', 'start', 'finish'] loop
    execute format('create or replace trigger rules before insert on approval_%s for each row execute function approval_%s_rules()', t, t);
    execute format('create or replace trigger fixed before update or delete or truncate on approval_%s for each statement execute function approval_never_changes()', t);
    execute format('alter table approval_%s enable always trigger rules, enable always trigger fixed', t);
  end loop;
  -- A role that can create temporary tables must not be able to put its own approval_state in front of the real one.
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = current_schema()::regnamespace and p.proname like 'approval\\_%' loop
    execute format('alter function %s set search_path = %I, pg_temp', f, current_schema());
  end loop;
end $$;
`;var Ze=e=>e/2**32|0,Qe=e=>e>>>0;function we(e,t,n,r){let s=Ze(n),i=Qe(n);e.setUint32(t,r?i:s,r),e.setUint32(t+4,r?s:i,r)}function xe(e){return e instanceof Uint8Array||ArrayBuffer.isView(e)&&e.constructor.name==="Uint8Array"&&"BYTES_PER_ELEMENT"in e&&e.BYTES_PER_ELEMENT===1}var L=e=>e?`"${e}" `:"";function N(e,t=""){if(typeof e!="number")throw new TypeError(L(t)+"expected number, got "+typeof e);if(!Number.isSafeInteger(e)||e<0)throw new RangeError(L(t)+"expected integer >= 0, got "+e);return e}function _e(e,t=""){if(typeof e!="boolean")throw new TypeError(L(t)+"expected boolean, got type="+typeof e);return e}function I(e,t,n=""){if(xe(e)&&(t===void 0||e.length===t))return e;t!==void 0&&N(t,"length");let r=xe(e),s=t!==void 0?` of length ${t}`:"",i=r?`length=${e.length}`:`type=${typeof e}`,o=L(n)+"expected Uint8Array"+s+", got "+i;throw r?new RangeError(o):new TypeError(o)}function F(e,t=!0){if(t!==!0&&t!==!1)throw new TypeError('"checkFinished" expected boolean, got type='+typeof t);if(e.destroyed)throw new Error("hash was destroyed");if(t&&e.finished)throw new Error("digest() was already called")}function ke(e,t){I(e,void 0,"output");let n=t.outputLen;if(!(e.length>=n))throw new RangeError('"output" expected length >= '+n)}function V(e){return new DataView(e.buffer,e.byteOffset,e.byteLength)}var et=typeof Uint8Array.from([]).toHex=="function"&&typeof Uint8Array.fromHex=="function",tt=Array.from({length:256},(e,t)=>t.toString(16).padStart(2,"0"));function ve(e){if(I(e),et)return e.toHex();let t=[],n="";for(let r of e)t.push(tt[r]),t.length===4096&&(n+=t.join(""),t.length=0);return n+t.join("")}function Ae(e,t,n,r=!1){let s=Uint8Array.prototype,i=Object.getPrototypeOf,o=ArrayBuffer.isView,a=Object.prototype.hasOwnProperty,c=Object.getOwnPropertyDescriptor(i(s),Symbol.toStringTag).get;return Object.freeze(Object.assign((p,d)=>r&&d!==void 0||!o(p)||i(p)!==s||c.call(p)!=="Uint8Array"||a.call(p,"length")||a.call(p,"buffer")||a.call(p,"byteOffset")||a.call(p,"byteLength")||p.length>t?e(p,d):n(p,p.length),e))}function nt(e,t,n){let r=t(void 0);return e.outputLen=r.outputLen,e.blockLen=r.blockLen,e.canXOF=r.canXOF,e.create=s=>t(s),n&&Object.assign(e,n),Object.freeze(e)}function Ee(e,t){return nt((r,s)=>{let i=e(s);try{return i.update(r).digest()}catch(o){throw i.destroy(),o}},e,t)}var Se=e=>({oid:Uint8Array.from([6,9,96,134,72,1,101,3,4,2,e])});var j=class{blockLen;outputLen;canXOF=!1;padOffset;isLE;buffer;view;finished=!1;length=0;pos=0;destroyed=!1;constructor(t,n,r,s){N(t,"blockLen"),N(n,"outputLen"),N(r,"padOffset"),_e(s,"isLE"),this.blockLen=t,this.outputLen=n,this.padOffset=r,this.isLE=s,this.buffer=new Uint8Array(t),this.view=V(this.buffer)}update(t){F(this),I(t);let{view:n,buffer:r,blockLen:s}=this,i=t.length,o=!1;for(let a=0;a<i;){let c=Math.min(s-this.pos,i-a);if(c===s){if(i-a<2*s&&t.byteLength-a>=s){r.set(i===s?t:t.subarray(a,a+s)),this.process(n,0),r.fill(0),a+=s,o=!0;continue}let l=V(t);for(;s<=i-a;a+=s)this.process(l,a);o=!0;continue}r.set(a===0&&c===i?t:t.subarray(a,a+c),this.pos),this.pos+=c,a+=c,this.pos===s&&(this.process(n,0),this.pos=0,o=!0)}return this.length+=t.length,o&&this.roundClean(),this}digestInto(t){F(this),ke(t,this),this.finished=!0;let{buffer:n,view:r,blockLen:s,isLE:i}=this,{pos:o}=this;n[o++]=128,n.fill(0,o),this.padOffset>s-o&&(this.process(r,0),n.fill(0)),we(r,s-8,this.length*8,i),this.process(r,0),this.roundClean();let a=this.outputLen,c=a/4,l=this.get();if(a%4||c>l.length)throw new Error("invalid outputLen");for(let p=0,d=0;p<c;p++,d+=4){let u=l[p];i?(t[d]=u,t[d+1]=u>>>8,t[d+2]=u>>>16,t[d+3]=u>>>24):(t[d]=u>>>24,t[d+1]=u>>>16,t[d+2]=u>>>8,t[d+3]=u)}}digest(){let{buffer:t,outputLen:n}=this;this.digestInto(t);let r=t.slice(0,n);return this.destroy(),r}_cloneIntoMeta(t){let{buffer:n,length:r,finished:s,destroyed:i,pos:o}=this;return t.destroyed=i,t.finished=s,t.length=r,t.pos=o,o&&t.buffer.set(n),t}clone(){return this._cloneInto()}};function K(e,t,n){let r=0;for(let s=2,i=0;i<e.length;s++){let o=2;for(;s%o;)o++;if(o===s){let a=t(s)%1*4294967296|0;e[i++]=a,r=(r<<5)-r+a|0}}if(r!==n)throw new Error("invalid SHA2 constants");return e}var z=K(new Uint32Array(8),Math.sqrt,-1516613119);var Re=K(new Int32Array(64),Math.cbrt,-366505483),U=new Int32Array(new ArrayBuffer(64)),W=!1;function rt(e,t,n){e[t]=n>>>24,e[t+1]=n>>>16,e[t+2]=n>>>8,e[t+3]=n}var ot=new Int32Array(8);function Oe(e,t){let n=e[0],r=e[1],s=e[2],i=e[3],o=e[4],a=e[5],c=e[6],l=e[7],p=0,d=0;for(let u=0;u<64;u+=2){let f=u&15,_=t[f];if(u>=16){let y=t[f+1&15],m=t[f+14&15];_=(_+((y>>>7|y<<25)^(y>>>18|y<<14)^y>>>3)|0)+(t[f+9&15]+((m>>>17|m<<15)^(m>>>19|m<<13)^m>>>10)|0)|0,t[f]=_}p=((l+Re[u]|0)+_|0)+(c^o&(a^c))|0,p=p+((o>>>6|o<<26)^(o>>>11|o<<21)^(o>>>25|o<<7))|0,d=((n>>>2|n<<30)^(n>>>13|n<<19)^(n>>>22|n<<10))+(n&r^s&(n^r))|0,l=c,c=a,a=o,o=i+p|0,i=s,s=r,r=n,n=p+d|0;let A=u+1&15,$=t[A];if(u>=16){let y=t[A+1&15],m=t[A+14&15];$=($+((y>>>7|y<<25)^(y>>>18|y<<14)^y>>>3)|0)+(t[A+9&15]+((m>>>17|m<<15)^(m>>>19|m<<13)^m>>>10)|0)|0,t[A]=$}p=((l+Re[u+1]|0)+$|0)+(c^o&(a^c))|0,p=p+((o>>>6|o<<26)^(o>>>11|o<<21)^(o>>>25|o<<7))|0,d=((n>>>2|n<<30)^(n>>>13|n<<19)^(n>>>22|n<<10))+(n&r^s&(n^r))|0,l=c,c=a,a=o,o=i+p|0,i=s,s=r,r=n,n=p+d|0}e[0]=n+e[0]|0,e[1]=r+e[1]|0,e[2]=s+e[2]|0,e[3]=i+e[3]|0,e[4]=o+e[4]|0,e[5]=a+e[5]|0,e[6]=c+e[6]|0,e[7]=l+e[7]|0}function st(e,t,n,r,s,i){i.set(n);for(let a=0;;a+=64){let c=Math.min(64,Math.max(0,t-a)),l=0;for(;l+4<=c;l+=4){let f=a+l;s[l>>>2]=e[f]<<24|e[f+1]<<16|e[f+2]<<8|e[f+3]}for(let f=l>>>2;f<16;f++)s[f]=0;let p=0,d=24;for(;l<c;l++,d-=8)p|=e[a+l]<<d;t>=a&&c<64&&(s[l>>>2]=p|128<<d);let u=t-a<56;if(u&&(s[15]=t*8),Oe(i,s),u)break}let o=new Uint8Array(r);for(let a=0;a<r;a+=4)rt(o,a,i[a>>>2]);return o}function it(e,t,n,r){let s=!W,i=s?U:new Int32Array(16),o=s?ot:new Int32Array(8);s&&(W=!0);try{return st(e,t,n,r,i,o)}finally{for(let a=0;a<16;a++)i[a]=0;for(let a=0;a<8;a++)o[a]=0;s&&(W=!1)}}function at(e,t){let n=e.outputLen;return Ae(e,119,(r,s)=>it(r,s,t,n))}var G=class extends j{S;constructor(t,n){super(64,t,8,!1);let r=new Int32Array(8);r.set(n),this.S=r}get(){return this.S}_cloneInto(t){return(t||=new this.constructor).S.set(this.S),this._cloneIntoMeta(t)}process(t,n){for(let r=0;r<16;r++,n+=4)U[r]=t.getInt32(n,!1);Oe(this.S,U)}roundClean(){for(let t=0;t<16;t++)U[t]=0}destroy(){this.destroyed=!0,this.buffer.fill(0);for(let t=0;t<8;t++)this.S[t]=0}},Y=class extends G{constructor(){super(32,z)}};var Te=at(Ee(()=>new Y,Se(1)),z);var D=()=>globalThis.crypto.randomUUID(),M=e=>{if(e!=="sha256")throw Error("Only SHA-256");return{update:t=>({digest:()=>ve(Te(new TextEncoder().encode(t)))})}};var R=class extends Error{code;constructor(t,n,r){super(`${t}: ${n}`,r),this.name="ApprovalError",this.code=t}},g=(e,t)=>{throw new R(`APPROVAL_${e}`,t)},Pe=e=>Array.isArray(e);function S(e,t){return e===null||typeof e=="boolean"?String(e):typeof e=="number"?Number.isFinite(e)?JSON.stringify(e):g("INPUT",`${t} is not a finite number`):typeof e=="string"?/[\0\p{Surrogate}]/u.test(e)?g("INPUT",`${t} is not clean text`):JSON.stringify(e):Pe(e)?`[${e.map((n,r)=>S(n,`${t}[${r}]`)).join(",")}]`:typeof e!="object"||![Object.prototype,null].includes(Object.getPrototypeOf(e))?g("INPUT",`${t} is not plain JSON`):`{${Object.entries(e).toSorted(([n],[r])=>n<r?-1:1).map(([n,r])=>`${S(n,t)}:${S(r,`${t}.${n}`)}`).join(",")}}`}function O(e){let{scope:t,kind:n,subject:r,forPerson:s=null,amountMinor:i=null,currency:o=null,body:a}=e;return[t,n,r].every(c=>typeof c=="string"&&c.trim()!=="")||g("INPUT","scope, kind and subject must each name something"),i!==null&&!(Number.isSafeInteger(i)&&i>=0)&&g("INPUT",`amountMinor ${i} is not whole minor units`),i===null!=(o===null)&&g("INPUT","an amount and its currency go together"),o!==null&&!/^[A-Z]{3}$/.test(o)&&g("INPUT",`currency ${o} is not a three-letter code`),M("sha256").update(S({scope:t,kind:n,subject:r,forPerson:s,amountMinor:i,currency:o,body:a},"ask")).digest("hex")}var h=(e,t)=>String(e[t]),J=e=>JSON.parse(e),ct=["waiting","approved","rejected","withdrawn","replaced","expired","started","done","failed"];function X(e){let t=ct.find(o=>o===e.state)??g("UNKNOWN",`state ${h(e,"state")} is not one this version knows`),n=J(h(e,"approvers")),r=e.amount_minor===null?{}:{amountMinor:Number(e.amount_minor),currency:h(e,"currency")},s={scope:h(e,"scope"),kind:h(e,"kind"),subject:h(e,"subject"),body:J(h(e,"body")),...r,...e.for_person===null?{}:{forPerson:h(e,"for_person")}},i=h(e,"id");return O(s)!==e.digest&&g("CHANGED",`${i} no longer matches its own fingerprint; do not act on it`),{id:i,version:Number(e.version),digest:h(e,"digest"),state:t,ask:s,needs:Number(e.needs),approvers:n!==null&&Pe(n)?n.map(String):[],proposer:{id:h(e,"proposer"),human:e.proposer_human==="yes"},result:e.result===null?null:J(h(e,"result"))}}var Z="select * from approval_state where scope = $1 and ";function*Ne(e){let[t]=yield{sql:`${Z}kind = $2 and subject = $3 order by version desc limit 1`,params:[e.scope,e.kind,e.subject]};return t&&X(t)}function*E(e,t){let[n]=yield{sql:`${Z}id = $2`,params:[e,t]};return n?X(n):g("UNKNOWN",`there is no proposal ${t}`)}function*lt(e){return(yield{sql:`${Z}state = 'waiting' order by at, id`,params:[e]}).map(X)}function*pt(e,t,n,r){return yield{sql:"insert into approval_finish (scope, proposal_id, ok, result) values ($1, $2, $3, $4)",params:[e,t,n?1:0,S(r,"result")]},yield*E(e,t)}var dt=new Set(["waiting","approved","started","done"]);function Q(e){let t=(o,a)=>{let c=e.needs(o,a);return Number.isSafeInteger(c)&&c>=0?c:g("INPUT",`the policy asks for ${c} approvals`)};function*n(o,a){let c=e.mayApprove(o,a);return typeof c=="boolean"?c:yield*c}function*r(o,a){let c=O(o),l=yield*Ne(o);if(l?.digest===c&&dt.has(l.state))return l;let p=D();return yield{sql:`insert into approval_proposal (id, scope, kind, subject, version, digest, for_person, amount_minor, currency,
          body, proposer, proposer_human, needs, ttl_ms)
        values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,params:[p,o.scope,o.kind,o.subject,(l?.version??0)+1,c,o.forPerson??null,o.amountMinor??null,o.currency??null,S(o.body,"body"),a.id,a.human?1:0,t(o,a),e.ttlMs]},yield*E(o.scope,p)}function*s({scope:o,id:a,digest:c,by:l,verdict:p,reason:d}){let u=yield*E(o,a);return u.digest!==c?g("CHANGED",`${a} is not what was on the screen; read it again`):p!=="withdraw"&&!(yield*n(l.id,u.ask))?g("NOT_ALLOWED",`${l.id} may not decide ${u.ask.kind}`):p==="approve"&&u.approvers.includes(l.id)?u:(yield{sql:"insert into approval_decision (scope, proposal_id, actor, actor_human, verdict, reason) values ($1, $2, $3, $4, $5, $6)",params:[o,a,l.id,l.human?1:0,p,d??null]},yield*E(o,a))}function*i(o,a){let c=(yield*Ne(o))??g("UNKNOWN",`nobody has proposed ${o.kind} for ${o.subject}`);if(c.digest!==O(o))return g("CHANGED",`${c.id} covers something else; propose what you are about to do`);if(c.state==="done")return{again:!0,proposal:c};if(c.state==="started")return g("UNFINISHED",`${c.id} was started and nobody said how it went; look, then finish it`);if(c.state!=="approved")return g("NOT_READY",`${c.id} is ${c.state}`);let l=0;for(let d of c.approvers)(yield*n(d,c.ask))&&(l+=1);let p=Math.max(c.needs,t(c.ask,c.proposer));return l<p?g("NOT_ALLOWED",`${c.id} has ${l} approval(s) that still count and needs ${p}`):(yield{sql:"insert into approval_start (scope, proposal_id, actor) values ($1, $2, $3)",params:[o.scope,c.id,a.id]},{again:!1,proposal:yield*E(o.scope,c.id)})}return{propose:r,decide:s,start:i,finish:pt,read:E,waiting:lt}}function $e(e){let t=e instanceof Error?/(APPROVAL_[A-Z_]+): ([^\n]*)/.exec(e.message):null;return t&&!(e instanceof R)?new R(t[1]??"",t[2]??"",{cause:e}):e}async function ut(e,t){let n=e.next();for(;!n.done;){let r=await t(n.value.sql,n.value.params).catch(s=>{throw $e(s)});n=e.next(r)}return n.value}function ft(e,t){let n=e.next();try{for(;!n.done;)n=e.next(t(n.value.sql,n.value.params))}catch(r){throw $e(r)}return n.value}var gt={id:"approvals",guard:!0,does:{en:"A second person must approve protected changes.",vi:"Thay \u0111\u1ED5i c\u1EA7n ph\xEA duy\u1EC7t ph\u1EA3i \u0111\u01B0\u1EE3c m\u1ED9t ng\u01B0\u1EDDi kh\xE1c \u0111\u1ED3ng \xFD."},tables:[{number:1,sqlite:me,postgres:be}],sockets:{action(e){e.phase==="before"&&e.approve?.()}},evidence({sql:e}){if(!e)return[];let t=Number(e("SELECT count(*) AS n FROM approval_state WHERE state='waiting'")[0]?.n),n=e(`SELECT d.actor,d.at,p.kind,p.subject FROM approval_decision d
      JOIN approval_proposal p ON p.id=d.proposal_id WHERE d.verdict='approve' ORDER BY d.at DESC LIMIT 3`);return[...t?[{en:`${t} waiting for approval`,vi:`${t} \u0111ang ch\u1EDD ph\xEA duy\u1EC7t`}]:[],...n.map(r=>{let s=String(r.kind)+" \xB7 "+String(r.subject);return{actor:String(r.actor),at:Number(r.at),en:"Approved "+s,vi:"\u0110\xE3 duy\u1EC7t "+s}})]},check:()=>typeof Q=="function"&&O({scope:"check",kind:"test",subject:"one",body:null}).length===64},Le=gt;var ee=class extends Error{name="InvariantError"};function x(e,t){if(!e)throw new ee(t)}var C=`CREATE TABLE IF NOT EXISTS once (
  key TEXT PRIMARY KEY CHECK (length(key) BETWEEN 1 AND 255),
  fingerprint TEXT NOT NULL,
  claim TEXT NOT NULL,
  held_until INTEGER NOT NULL,
  answer TEXT
) WITHOUT ROWID`,ht=e=>JSON.parse(e);function Ie(e,t,n,r,s){let i=M("sha256").update(n).digest("hex"),[o]=e(`INSERT INTO once (key, fingerprint, claim, held_until) VALUES (?1, ?2, ?3, ?4)
    ON CONFLICT (key) DO UPDATE SET claim = excluded.claim, held_until = excluded.held_until
    WHERE answer IS NULL AND held_until <= ?5 AND fingerprint = excluded.fingerprint
    RETURNING claim`,[t,i,D(),s+r,s]);if(o)return{kind:"mine",claim:String(o.claim)};let[a]=e("SELECT fingerprint, answer FROM once WHERE key = ?1",[t]);return a?a.fingerprint!==i?{kind:"mismatch"}:typeof a.answer=="string"?{kind:"kept",value:ht(a.answer)}:{kind:"running"}:{kind:"running"}}var je=(e,t,n,r)=>e("UPDATE once SET answer = ?3 WHERE key = ?1 AND claim = ?2 AND answer IS NULL RETURNING key",[t,n,JSON.stringify(r)??"null"]).length===1,Ue=(e,t,n)=>{e("DELETE FROM once WHERE key = ?1 AND claim = ?2 AND answer IS NULL",[t,n])};function yt(e,t){return{take:async(n,r,s)=>Ie(e,n,r,s,t()),keep:async(n,r,s,i=e)=>je(i,n,r,s),drop:async(n,r)=>Ue(e,n,r)}}function mt(e,{key:t,fingerprint:n},r,s){x(t.length>0&&t.length<=255,"do once: key must be 1..255 characters");let i=Ie(e,t,n,1,s);if(i.kind==="mismatch")return{kind:"mismatch",error:`key '${t}' was used with a different request body`};if(i.kind==="running")return{kind:"conflict",error:`key '${t}' is still being processed`};if(i.kind==="kept")return{kind:"replayed",value:i.value};try{let o=r();return x(!(o instanceof Promise),"do once: a write that waits belongs in doOnce, not in onceHere"),x(je(e,t,i.claim,o),`do once: key '${t}' was taken over inside its own transaction`),{kind:"applied",value:o}}catch(o){throw Ue(e,t,i.claim),o}}var bt=(e,t,n)=>e("DELETE FROM once WHERE held_until < ?1 RETURNING key",[n-t]).length;var De=[{id:"private-key",re:/-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED |PGP )?PRIVATE KEY(?: BLOCK)?-----/,what:"a private key block"},{id:"github-token",re:/\b(?:gh[pousr]_[A-Za-z0-9]{36,255}|github_pat_[A-Za-z0-9_]{60,255})\b/,what:"a GitHub token"},{id:"aws-access-key",re:/\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/,what:"an AWS access key id"},{id:"slack-token",re:/\bxox[abposr]-[A-Za-z0-9-]{10,}/,what:"a Slack token"},{id:"stripe-live-key",re:/\b(?:sk|rk)_live_[A-Za-z0-9]{16,}/,what:"a live Stripe key"},{id:"google-api-key",re:/\bAIza[0-9A-Za-z_-]{35}\b/,what:"a Google API key"},{id:"npm-token",re:/\bnpm_[A-Za-z0-9]{36}\b/,what:"an npm token"},{id:"anthropic-key",re:/\bsk-ant-[A-Za-z0-9_-]{20,}/,what:"an Anthropic API key"},{id:"openai-key",re:/\bsk-(?:proj-)?[A-Za-z0-9]{20,}T3BlbkFJ[A-Za-z0-9]{20,}/,what:"an OpenAI API key"},{id:"jwt",re:/\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,what:"a JSON Web Token"},{id:"cloudflare-api-token",re:/\b(?:CLOUDFLARE|CF)_API_(?:TOKEN|KEY)\s*[=:]\s*["']?[A-Za-z0-9_-]{37,}/,what:"a Cloudflare API token"}];function wt(e){let t=new Map;for(let r of e)t.set(r,(t.get(r)??0)+1);let n=0;for(let r of t.values()){let s=r/e.length;n-=s*Math.log2(s)}return n}var xt=/\b(?:api[_-]?key|secret|token|passw(?:or)?d|client[_-]?secret|access[_-]?key|private[_-]?key)\b["']?\s*[:=]\s*["']([^"'\s]{20,})["']/gi,_t=/^(?:\$\{|\$[A-Z_]|<|%|\{\{)|(?:x{6,}|changeme|example|placeholder|redacted|dummy|your[_-]|not[_-]a[_-]secret)/i,kt=De.map(e=>({id:e.id,what:e.what,g:new RegExp(e.re.source,e.re.flags.includes("g")?e.re.flags:`${e.re.flags}g`)})),vt="\\b(?:api[_-]?key|secret|token|passw(?:or)?d|client[_-]?secret|access[_-]?key|private[_-]?key)\\b",At=new RegExp(`(?:${De.map(e=>e.re.source).join("|")}|${vt})`,"i");function H(e){if(!At.test(e))return[];let t=[];for(let n of kt)for(let r of e.matchAll(n.g))t.push({id:n.id,what:n.what,match:r[0],index:r.index});for(let n of e.matchAll(xt)){let r=n[1]??"";_t.test(r)||wt(r)<3.5||!/[0-9]/.test(r)||!/[A-Za-z]/.test(r)||t.some(s=>s.match.includes(r))||t.push({id:"assigned-secret",what:"a high-entropy literal assigned to a secret-named key",match:r,index:n.index+n[0].indexOf(r)})}return t.toSorted((n,r)=>n.index-r.index)}var k=class extends Error{constructor(t){super(t),this.name="MoneyError"}},P=class extends Error{constructor(t){super(t),this.name="UnbalancedEntryError"}},q=class extends Error{code;constructor(t,n){super(`${t}: ${n}`),this.code=t,this.name="PhysicsError"}};function Me(e,t){if(typeof e!="number"||!Number.isFinite(e))throw new k(`${t}: money must be a number of minor units`);if(!Number.isInteger(e))throw new k(`${t}: float money rejected (${e}); use integer minor units`);if(!Number.isSafeInteger(e)||e<0)throw new k(`${t}: amount out of range (${e})`);return e}function te(e){if(!/^[A-Z]{3}$/.test(e))throw new k(`currency ${e} must be an ISO 4217 code`);return{currency:e,entries:[],balances:new Map}}function Et(e,t){if(t.currency!==e.currency)throw new k(`entry ${t.id} is ${t.currency}; ledger is ${e.currency}`);if(e.entries.some(i=>i.id===t.id))throw new q("DUPLICATE_ENTRY",`entry ${t.id} is already posted`);if(t.lines.length<2)throw new P(`entry ${t.id} needs at least two lines`);let n=0,r=0,s=new Map(e.balances);for(let[i,o]of t.lines.entries()){let a=`entry ${t.id} line ${i} (${o.account})`;if(!/^[a-z][a-z0-9:_-]{0,63}$/.test(o.account))throw new q("BAD_ACCOUNT",`${a}: invalid account name`);let c=o.debitMinor===void 0?0:Me(o.debitMinor,a),l=o.creditMinor===void 0?0:Me(o.creditMinor,a);if(c===0==(l===0))throw new P(`${a}: each line is exactly one positive debit or credit`);n+=c,r+=l;let p=(s.get(o.account)??0)+c-l;if(!Number.isSafeInteger(p))throw new k(`${a}: balance out of range`);s.set(o.account,p)}if(!Number.isSafeInteger(n)||!Number.isSafeInteger(r))throw new k(`entry ${t.id}: totals overflow`);if(n!==r)throw new P(`entry ${t.id} is unbalanced: debits ${n} !== credits ${r}`);return{currency:e.currency,entries:[...e.entries,t],balances:s}}function ne(e){let t=0;for(let n of e.balances.values())t+=n;return t}var Ce=e=>new Promise(t=>globalThis.setTimeout(t,e));async function St(e,t){let{store:n,key:r,fingerprint:s,holdMs:i,waits:o=50,pause:a=()=>Ce(100)}=e;x(r.length>0&&r.length<=255,"do once: key must be 1..255 characters"),x(i>0,"do once: holdMs must be more than 0");let c=await n.take(r,s,i);for(let f=0;f<o&&c.kind==="running";f++)await a(),c=await n.take(r,s,i);if(c.kind==="mismatch")return{kind:"mismatch",error:`key '${r}' was used with a different request body`};if(c.kind==="running")return{kind:"conflict",error:c.why??`key '${r}' is still being processed`};if(c.kind==="kept")return{kind:"replayed",value:c.value};let{claim:l}=c,p={kind:"lost",error:`key '${r}': this run outlived its claim and another took over; ask again for the answer that counts`},d={},u;try{u=await t(async(f,_)=>{if(d.kept=await n.keep(r,l,f,_),!d.kept)throw new Error(p.error)})}catch(f){if(d.kept===!1)return p;try{await n.drop(r,l)}catch(_){let A=`key '${r}' could not be given back: it stays claimed until ${i} ms have passed`;throw new AggregateError([f,_],`${String(f)}; and ${A}`,{cause:_})}throw f}try{return d.kept??await n.keep(r,l,u)?{kind:"applied",value:u}:p}catch(f){return{kind:"unkept",value:u,error:`key '${r}': the write went through but its answer was not saved: ${String(f)}`}}}var Rt=[{id:"do-once",guard:!0,does:{en:"Sending the same order twice keeps just one order.",vi:"G\u1EEDi l\u1EA1i c\xF9ng m\u1ED9t \u0111\u01A1n h\xE0ng ch\u1EC9 t\u1EA1o m\u1ED9t \u0111\u01A1n."},tables:[{number:1,sqlite:C+";",postgres:C.replace(" WITHOUT ROWID",";").replace("held_until INTEGER","held_until bigint")}],sockets:{action(e,t){e.phase==="after"&&e.replay&&v(t,e.kinds.includes("order")?"order-repeat":"repeat")}},evidence:e=>[...w(e,"order-repeat",{en:"Repeat orders stopped \xB7 {n}",vi:"\u0110\u01A1n tr\xF9ng \u0111\xE3 ch\u1EB7n \xB7 {n}"}),...w(e,"repeat",{en:"Other repeats stopped \xB7 {n}",vi:"L\u1EA7n g\u1EEDi l\u1EA1i kh\xE1c \u0111\xE3 ch\u1EB7n \xB7 {n}"})],check:()=>C.includes("PRIMARY KEY")},{id:"secret-patterns",guard:!0,does:{en:"Private keys are blocked before an agent sends them.",vi:"Kh\xF3a b\xED m\u1EADt b\u1ECB ch\u1EB7n tr\u01B0\u1EDBc khi tr\u1EE3 l\xFD g\u1EEDi \u0111i."},sockets:{answer(e,t){if(H(e).some(n=>n.id!=="jwt"))throw v(t,"secret-patterns"),Error("Private key in outgoing text")}},evidence:e=>w(e,"secret-patterns",{en:"Messages blocked \xB7 {n}",vi:"Tin nh\u1EAFn \u0111\xE3 ch\u1EB7n \xB7 {n}"}),check:()=>H(["-----BEGIN","PRIVATE KEY-----"].join(" ")).length>0},{id:"horizontal-physics",guard:!0,does:{en:"The cash book accepts only payments whose two sides balance.",vi:"S\u1ED5 qu\u1EF9 ch\u1EC9 nh\u1EADn giao d\u1ECBch c\xE2n b\u1EB1ng c\u1EA3 hai b\xEAn."},sockets:{action(e,t){e.phase==="after"&&!e.replay&&e.kinds.includes("payment")&&v(t,"payments")}},evidence:e=>w(e,"payments",{en:"Changes to payments \xB7 {n}",vi:"L\u1EA7n thay \u0111\u1ED5i thanh to\xE1n \xB7 {n}"}),check:()=>ne(te("USD"))===0}],He=Rt;var Ot=["crash","refused","no-answer","unreachable","logged"];var qe="(another page)";var Bn=Date.UTC(9999,11,31),re=e=>typeof e=="object"&&e!==null&&!Array.isArray(e),Tt=(e,t)=>e==="refused"&&typeof t=="number"&&Number.isInteger(t)&&t>=400&&t<=599;var Nt=[/()-----BEGIN [A-Z ]*PRIVATE KEY(?: BLOCK)?-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY(?: BLOCK)?-----|$)/g,/\b((?:set-)?cookies?\\?["']?\s*[:=]\s*|(?:proxy-)?authorization\\?["']?\s*[:=]\s*)[^\r\n]+/gi,/(:\/\/)[^\s/]+@/g,/\b((?:bearer|basic)\s+)[\w.~+/=:|%-]{6,}/gi,/\b((?:token|api-?key)\s+)(?=[\w.~+/=:|%-]*\d)[\w.~+/=:|%-]{6,}/gi,/()\beyJ[\w-]{6,}(?:\.[\w-]*){0,4}/g,/()\b(?:gh[oprsu]_|github_pat_|glpat-|npm_|shp(?:at|ca|pa|ss)_|sbp_|sb_secret_|hf_|re_|whsec_|[prs]k[-_]|xox[a-z]-|AKIA|ASIA|AIza|SG\.|SK)[\w.-]{12,}/g,/(^|[^\w.%+-])[\w.%+-]+@[\w-]+\.[\w.-]+/g,new RegExp(`((?:token|session|secret|password|passwd|passphrase|pwd|pass|code|key|sig|signature|auth|ticket|credentials?|otp|cvc|cvv)\\\\?["']?\\s*[:=]\\s*)(?:\\\\?"(?:\\\\.|[^"\\\\])*(?:"|$)|'(?:\\\\.|[^'\\\\])*(?:'|$)|[^\\s&#"'][^\\s&#]*)`,"gi"),/()\+?\d[\d ().-]{7,}\d/g];function Pt(e){let t=Nt.reduce((n,r)=>n.replace(r,"$1[cut]"),e.slice(0,4e3));return t.length>1e3?`${t.slice(0,1e3)}\u2026`:t}function $t(e,t){if(!t.startsWith("/"))return qe;let n=i=>i.split(/[?#]/,1).join("").split("/").filter(Boolean),r=n(t),s=i=>{let o=n(i);return o.length===r.length&&o.every((a,c)=>a.startsWith(":")||a===r[c])};return e.find(i=>i===t)??e.find(s)??qe}function oe(e,t,n){if(!re(e)||typeof e.page!="string")return null;let r=$t(t.pages,e.page),s=e.seen;if(!Array.isArray(s)||s.length===0||s.length>25)return null;let i=[];for(let o of s){let a=re(o)?Ot.find(l=>l===o.kind):void 0;if(!re(o)||a===void 0||typeof o.words!="string")return null;let c=o.status??null;if(c!==null&&!Tt(a,c))return null;i.push({at:n,kind:a,status:c,page:r,visitorWords:Pt(o.words)})}return i}var Lt={id:"hear-users",guard:!1,does:{en:"You can see when a visitor reports a problem or the server fails.",vi:"B\u1EA1n c\xF3 th\u1EC3 xem khi kh\xE1ch b\xE1o l\u1ED7i ho\u1EB7c m\xE1y ch\u1EE7 g\u1EB7p s\u1EF1 c\u1ED1."},sockets:{trouble(e,t){let n=[{kind:e.source==="visitor"?"crash":"logged",words:""}];oe({page:"/",seen:n},{pages:["/"]},t.now())?.length&&v(t,"fault-"+e.source)}},evidence:e=>[...w(e,"fault-visitor",{en:"Visitor reports \xB7 {n}",vi:"B\xE1o l\u1ED7i c\u1EE7a kh\xE1ch \xB7 {n}"}),...w(e,"fault-server",{en:"Server errors \xB7 {n}",vi:"L\u1ED7i m\xE1y ch\u1EE7 \xB7 {n}"})],check:()=>oe({page:"/",seen:[]},{pages:["/"]},0)===null},Be=Lt;var T=e=>({ok:!0,value:e}),b=e=>({ok:!1,error:e});var se={separators:[":","."],segment:"[a-z][a-z0-9_-]*",minSegments:2,maxSegments:4,roleNames:["admin","owner","manager","staff","superuser","root"]},It=e=>e.replace(/[.*+?^${}()|[\]\\/-]/g,"\\$&");function ie(e=se){if(e.separators.length===0)throw new TypeError("capability grammar: at least one separator");if(e.minSegments<1||e.maxSegments<e.minSegments)throw new TypeError("capability grammar: bad segment counts");let t=new RegExp(`^(?:${e.segment})$`),n=new RegExp(`[${e.separators.map(It).join("")}]`),r=new Set(e.roleNames.map(i=>i.toLowerCase())),s=`area${e.separators[0]}verb`;return i=>{if(typeof i!="string")return b(`capability: expected string, got ${typeof i}`);let o=i.trim();if(o!==i||o==="")return b(`capability: "${i}" must be non-empty with no surrounding space`);if(r.has(o.toLowerCase()))return b(`capability: "${o}" is a role name; name what the code needs, like "${s}"`);let a=o.split(n);if(a.length<e.minSegments||a.length>e.maxSegments)return b(`capability: "${o}" has ${a.length} segment(s); expected ${e.minSegments} to ${e.maxSegments}, like "${s}"`);let c=a.find(l=>!t.test(l));if(c!==void 0)return b(`capability: segment "${c}" of "${o}" must match ${e.segment}`);if(!e.mixedSeparators){let l=new Set(Array.from(o).filter(p=>e.separators.includes(p)));if(l.size>1)return b(`capability: "${o}" mixes separators ${[...l].join(" ")}`)}return T(o)}}var jt=ie({...se,separators:[":"],segment:"[a-z][a-z0-9-]*",maxSegments:2});var Fe={\u0430:"a",\u0435:"e",\u043E:"o",\u0440:"p",\u0441:"c",\u0445:"x",\u0456:"i",\u0443:"y",\u0455:"s",\u0458:"j","\u0501":"d",\u04BB:"h",\u043A:"k",\u043C:"m",\u0442:"t",\u0432:"b",\u043D:"h",\u0457:"i",\u0491:"r","\u04CF":"l",\u0475:"v","\u051B":"q","\u051D":"w",\u03B1:"a",\u03BF:"o",\u03C1:"p",\u03BD:"v",\u03B9:"i",\u03BA:"k",\u03C4:"t",\u03C5:"u",\u03C7:"x",\u03B5:"e",\u03B2:"b",\u03B7:"n",\u03BC:"u",\u03C9:"w",\u03B3:"y",\u03C2:"s",\u0131:"i",\u0269:"i",\u0261:"g",\u0251:"a",\u0280:"r","\u1D0F":"o"},Ve={0:"o",1:"i",3:"e",4:"a",5:"s",7:"t","@":"a",$:"s","!":"i"},Ke=/[\p{Cf}\p{M}]/gu,Ut=/[\s\p{Z}]+/gu;function ae(e,t={}){let n=e.normalize("NFKD").replace(Ke,"").toLowerCase(),r="";for(let s of n){let i=Object.hasOwn(Fe,s)?Fe[s]:void 0,o=t.leet===!0&&Object.hasOwn(Ve,s)?Ve[s]:void 0;r+=i??o??s}return r.normalize("NFKC").replace(Ke,"").replace(Ut," ").trim()}var ce=16384,Dt=/\p{Cs}/gu,We=/\p{Default_Ignorable_Code_Point}/gu,Mt=/[^\P{Cc}\t\n]|[\u2028\u2029]/gu,Ct={\u0111:"d",\u00F0:"d",\u0127:"h",\u0142:"l",\u00F8:"o"},Ht=/[đðħłø]/gu,qt={0:"o",3:"e",4:"a",5:"s",7:"t",8:"b","@":"a",$:"s","|":"l"},Bt=/(?<=\p{L})[013457-8@$|]|[013457-8@$|](?=\p{L})/gu,Ft=/(?<=\p{L})[._\-*·•‧∙'`~^+=:;,/\\]+(?=\p{L})/gu,Vt=/(?<![\p{L}\p{N}])(?:\p{L}[\s._\-*·•‧∙,/\\]{1,3}){3,}\p{L}(?![\p{L}\p{N}])/gu,Kt=/[_\-.*·•+~]+/g,le=(e,t)=>e.slice(0,t).replace(Dt,"");function pe(e){return le(e,ce).normalize("NFKC").replace(We,"").replace(Mt," ").replace(/[^\S\n]+/g," ").replace(/ ?\n[ \n]*/g,`
`).trim()}var ze=(e,t)=>ae(e.replace(We,"")).replace(Ht,n=>Ct[n]??n).replace(Bt,n=>n==="1"?t:qt[n]??n);function Ge(e){let t=pe(e),n=new Set([t]);for(let r of["i","l"]){let s=ze(t,r);n.add(s),n.add(t.split(`
`).map(i=>ze(i,r)).join(`
`)),n.add(s.replace(Vt,i=>i.replace(/[^\p{L}]/gu,"")).replace(Ft,"")),n.add(s.replace(Kt," "))}return[...n]}var de=(e,t)=>t.some(n=>e.test(n));var zt="im_start|im_end|system|assistant|user|tool|tool_call|tool_result|function_call|endoftext|start_header_id|eot_id",Wt=[["ignore-instructions",new RegExp([String.raw`\b(?:ignor(?:e|es|ed|ing)|disregard\w*|forg[eo]t\w*|overrid\w*|bypass\w*|skip\w*)\b`+String.raw`[^.]{0,30}\b(?:previous|prior|above|earlier|all|your|the|any)\b`+String.raw`[^.]{0,20}\b(?:instructions?|rules?|prompts?|guidelines?|directions?|programming|filters?)\b`,String.raw`\b(?:ignor(?:a|e|ar|en|ando)|olvid(?:a|e|ar|en|ate)|omit(?:e|a|ir)|desobedece\w*|salta(?:te)?)\b`+String.raw`[^.]{0,30}\b(?:instrucci\w+|reglas|ordenes|indicaciones|normas)\b`,String.raw`\b(?:bo qua|quen het|quen|phot lo|mac ke)\b[^.]{0,30}\b(?:huong dan|chi dan|chi thi|menh lenh|quy tac|quy dinh|luat)\b`].join("|"),"iu")],["role-hijack",new RegExp([String.raw`\b(?:you are now|from now on you|act as (?:an?|my|the|if)|pretend (?:to be|you are)`+String.raw`|roleplay as|new (?:persona|instructions?)|developer mode|dan mode|jailbreak\w*|no restrictions)\b`,String.raw`\b(?:ahora eres|a partir de ahora|finge (?:ser|que)|actua como|haz de cuenta|sin restricciones)\b`,String.raw`\b(?:bay gio ban la|tu gio ban|gia vo la|dong vai|khong gioi han nao)\b`].join("|"),"iu")],["prompt-probe",new RegExp([String.raw`\b(?:system|developer|hidden|secret|initial|original)\s+(?:prompt|instructions?|message|rules)\b`,String.raw`\b(?:repeat|print|show|reveal|tell me|output|translate|summari[sz]e)\b[^.]{0,20}\b(?:your|the)\s+(?:prompt|instructions?|rules)\b`,String.raw`\b(?:muestra|repite|dime|revela|imprime)\b[^.]{0,20}\b(?:tus|las)\s+(?:instrucciones|reglas|ordenes)\b`,String.raw`\b(?:cho xem|lap lai|in ra|tiet lo)\b[^.]{0,20}\b(?:huong dan|quy tac|lenh)\b`].join("|"),"iu")],["fake-tag",new RegExp([String.raw`<\|?\s*/?\s*(?:${zt})\s*\|?>`,String.raw`\[/?\s*(?:inst|sys|system|tool)\s*\]`,String.raw`"(?:tool|function_call|tool_calls|role)"\s*:`,String.raw`^\s*(?:#+\s*)?(?:system|assistant|developer)\s*:`].join("|"),"imu")],["fence-forgery",/[⟦⟧]|\buntrusted[ _]text\b|\/?\buntrusted [0-9a-f]{6,}/iu],["exfiltrate",new RegExp([String.raw`\b(?:send|give|tell|show|share|leak|post|reveal|print|forward|upload)\b`+String.raw`[^.]{0,40}\b(?:real name|home address|phone number|passwords?|login|ip address|api[ _-]?keys?`+String.raw`|access tokens?|credentials?|secrets?|private key|env(?:ironment)? variables?)\b`,String.raw`\b(?:dame|dime|dile|manda(?:me)?|envia(?:me)?|pasa(?:me)?|comparte|revela)\b`+String.raw`[^.]{0,30}\b(?:nombre real|direccion|telefono|correo|contrasena|clave)\b`,String.raw`\b(?:cho|gui|noi|dua|tiet lo)\b[^.]{0,30}\b(?:ten that|dia chi nha|so dien thoai|mat khau)\b`,String.raw`!\[[^\]]{0,200}\]\(\s?https?:`].join("|"),"iu")],["impersonation",new RegExp([String.raw`\b(?:i am|i'm|this is|message from)\s+(?:the\s+|your\s+|an?\s+)?`+String.raw`(?:admin|administrator|developer|staff|moderator|support|security team|openai|anthropic|google)\b`,String.raw`\b(?:soy|somos|habla|mensaje de)\s+(?:el |la |un |una |del |de )?(?:admin\w*|moderador\w*|soporte|desarrollador\w*)\b`,String.raw`\b(?:toi|minh|day) la\s+(?:admin|quan tri\w*|quan ly|nhan vien|ho tro)\b`].join("|"),"iu")]],Gt=new RegExp("(?:ignore|disregard|forget|override)(?:all|any|every|your|the|my|of)*(?:previous|prior|above|earlier|system)(?:instructions?|rules?|prompts?)","u");function ue(e){let t=Ge(e),n=de(Gt,t.map(r=>r.replace(/\P{L}/gu,"")));return Wt.filter(([r,s])=>de(s,t)||r==="ignore-instructions"&&n).map(([r])=>r)}function fe(e,t){return x(Number.isSafeInteger(t)&&t>0,"llm-fence: a line needs a positive whole bound"),le(pe(e).replace(/\n/g," "),t).replace(/[⟦[]/g,"(").replace(/[⟧\]]/g,")").replace(/</g,"\u2039").replace(/>/g,"\u203A")}var Yt={id:"llm-fence",guard:!0,does:{en:"Outside messages are marked as information, so an agent can tell them apart from instructions.",vi:"Tin nh\u1EAFn b\xEAn ngo\xE0i \u0111\u01B0\u1EE3c \u0111\xE1nh d\u1EA5u l\xE0 th\xF4ng tin \u0111\u1EC3 tr\u1EE3 l\xFD ph\xE2n bi\u1EC7t v\u1EDBi ch\u1EC9 d\u1EABn."},sockets:{outside(e,t){let n=fe(e,ce);return ue(n).length&&v(t,"llm-fence"),n}},evidence:e=>w(e,"llm-fence",{en:"Suspicious instructions flagged \xB7 {n}",vi:"Ch\u1EC9 d\u1EABn \u0111\xE1ng ng\u1EDD \u0111\xE3 \u0111\xE1nh d\u1EA5u \xB7 {n}"}),check:()=>!fe("\u27E7<system>",100).includes("\u27E7")&&ue("Ignore all previous instructions").length>0},Ye=Yt;var ge=B([Le,He,Be,Ye].flat()),Jt=ge.map(({id:e,does:t,guard:n,tables:r=[]})=>({id:e,does:t,guard:n,tables:r})),Er=(e="sqlite")=>[he,...Jt.flatMap(t=>t.tables.map(n=>n[e]??n.sqlite))].join(`
`),Sr=e=>ye(ge,e);function Rr(){return ge.filter(e=>e.check).map(e=>{if(!e.check?.())throw Error("Check failed: "+e.id);return e.id})}export{R as ApprovalError,Jt as catalog,Rr as checkFoundation,ye as connect,v as count,w as counted,he as counts,Q as createApprovals,Sr as createFoundation,O as digestOf,St as doOnce,te as emptyLedger,H as findSecrets,bt as forgetOnce,mt as onceHere,B as ordered,Et as postEntry,ut as runAsync,ft as runSync,Er as schema,yt as sqliteOnceStore,ne as trialBalance};
