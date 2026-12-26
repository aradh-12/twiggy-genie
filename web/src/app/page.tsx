"use client";
import {useEffect,useState,useRef} from 'react';
type Dish={id:string;name:string;price:number;veg_type:string;allergens:string[];prep_minutes:number};
type Restaurant={id:string;name:string;is_open:boolean;rating:number;cuisine:string};
type Menu={restaurants:Restaurant[];restaurant:Restaurant;dishes:Dish[]};
type Profile={name:string;city:string;diet:string;allergens:string[];budget:number|null};
type Cart={items:{dish_id:string;name:string;price:number;quantity:number}[];total:number};
type Address={id:string;label:string;address:string};
type Preview={preview_id:string;total:number;estimated_delivery_minutes:number;requires_extra_approval:boolean;items:{dish_id:string;name:string;quantity:number;price:number}[]};
type Order={order_id:string;status:string;total:number;remaining_delivery_minutes?:number|null;estimated_delivery_minutes?:number;can_cancel?:boolean;cancel_until?:string};
type Message={role:string;content:string};
const stages=['PLACED','ACCEPTED','PREPARING','OUT_FOR_DELIVERY','DELIVERED'];
function ChatText({content}:{content:string}){return <div className="chat-text">{content.split('\n').map((line,i)=><div key={i}>{line.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((part,j)=>part.startsWith('**')&&part.endsWith('**')?<strong key={j}>{part.slice(2,-2)}</strong>:part.startsWith('*')&&part.endsWith('*')?<em key={j}>{part.slice(1,-1)}</em>:part)}{!line&&<span>&nbsp;</span>}</div>)}</div>}
const cities=['Bengaluru','Mumbai','Delhi','Hyderabad','Chennai','Pune'];
async function api(path:string,token:string,method='GET',body?:object){const r=await fetch(path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},...(body?{body:JSON.stringify(body)}:{})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Request failed');return d;}
export default function Home(){
 const [token,setToken]=useState(''),[profile,setProfile]=useState<Profile|null>(null),[signup,setSignup]=useState(false),[city,setCity]=useState('Bengaluru'),[restaurant,setRestaurant]=useState(''),[search,setSearch]=useState(''),[menu,setMenu]=useState<Menu|null>(null),[cart,setCart]=useState<Cart>({items:[],total:0}),[messages,setMessages]=useState<Message[]>([]),[trace,setTrace]=useState<string[]>([]),[prompt,setPrompt]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[tab,setTab]=useState('chat');
 const [addresses,setAddresses]=useState<Address[]>([]),[addressId,setAddressId]=useState(''),[preview,setPreview]=useState<Preview|null>(null),[order,setOrder]=useState<Order|null>(null),[orderId,setOrderId]=useState(''),[menuError,setMenuError]=useState(''),[menuRetry,setMenuRetry]=useState(0);
 const [voice,setVoice]=useState(false);
 const [voiceLang,setVoiceLang]=useState('en-IN');
 const [listening,setListening]=useState(false);
 function dictate(){
   type Recognition = {lang:string;onresult:((e:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void)|null;onerror:(()=>void)|null;onend:(()=>void)|null;start:()=>void};
   const w=window as unknown as {SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition};
   const R=w.SpeechRecognition||w.webkitSpeechRecognition;
   if(!R){setError('Voice input is unavailable in this browser. Try Chrome or type your message.');return;}
   const r=new R();r.lang=voiceLang;r.onresult=e=>setPrompt(e.results[0][0].transcript);r.onerror=()=>{setListening(false);setError('Voice input failed. Check microphone permission.');};r.onend=()=>setListening(false);try{r.start();setListening(true)}catch{setListening(false);setError('Could not start microphone.');}
 }
 const running=useRef(false);
 const [notice,setNotice]=useState(''),[now,setNow]=useState(0);
 useEffect(()=>{const tick=()=>setNow(Date.now());tick();const timer=setInterval(tick,1000);return()=>clearInterval(timer)},[]);
 const canCancel=!!order&&['PLACED','ACCEPTED'].includes(order.status)&&order.can_cancel!==false&&(!order.cancel_until||now<Date.parse(order.cancel_until));
 const [chatPending,setChatPending]=useState(false);
 const [draft,setDraft]=useState('');
 const messageEnd=useRef<HTMLDivElement>(null);
 useEffect(()=>{messageEnd.current?.scrollIntoView({block:"nearest"});},[messages,chatPending,draft]);
 const refresh=async(t:string)=>{setPreview(null);setCart(await api('/api/cart',t));};
 async function loadAddresses(t:string){const d=await api('/api/addresses',t);setAddresses(d.addresses);setAddressId(d.addresses[0]?.id||'');}

 async function run(fn:()=>Promise<void>){if(running.current)return;running.current=true;setBusy(true);setError('');setNotice('');try{await fn()}catch(e){setError(e instanceof Error?e.message:'Request failed')}finally{running.current=false;setBusy(false)}}
 useEffect(()=>{if(!token||tab!=='menu')return;const c=new AbortController();setMenuError('');const p=new URLSearchParams({city,q:search});if(restaurant)p.set('restaurant',restaurant);fetch('/api/menu?'+p,{signal:c.signal}).then(r=>{if(!r.ok)throw Error('Menu unavailable');return r.json()}).then(setMenu).catch(e=>{if(e.name!=='AbortError')setMenuError('Menu unavailable. Please retry.')});return()=>c.abort()},[city,restaurant,search,token,tab,menuRetry]);
 async function chat(){let pendingCheckout:(Preview & {address_id:string})|null=null;const text=prompt.trim();if(!text)return;setChatPending(true);setDraft('');setPrompt('');setMessages(m=>[...m,{role:'user',content:text}]);setTrace([]);try{const r=await fetch('/api/chat/stream',{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({message:text})});if(!r.ok||!r.body)throw Error('Chat unavailable');const reader=r.body.getReader(),decoder=new TextDecoder();let buffer='',finished=false;while(true){const {done,value}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});const parts=buffer.split('\n\n');buffer=parts.pop()||'';for(const part of parts){if(!part.startsWith('data: '))continue;const event=JSON.parse(part.slice(6));if(event.type==='draft'&&typeof event.text==='string')setDraft(event.text);if(event.type==='tool_start')setTrace(t=>[...t,`Running ${event.tool}`]);if(event.type==='tool_end'){
          setTrace(t=>[...t,`${event.tool}: ${event.success?'success':'failed'}`]);
          if(event.success && event.tool==='add_to_cart'){
            try {
              await refresh(token);
            } catch {
              setError('Live cart refresh failed. Please refresh your cart.');
            }
          }
        }if(event.type==='result'){setDraft('');if(event.checkoutPreview)pendingCheckout=event.checkoutPreview;setMessages(m=>[...m,{role:'assistant',content:event.reply}]);if(voice&&'speechSynthesis' in window){const u=new SpeechSynthesisUtterance(event.reply);u.lang=voiceLang;window.speechSynthesis.cancel();window.speechSynthesis.speak(u);}}if(event.type==='done')finished=true;if(event.type==='error')throw Error(event.message)}}if(!finished)throw Error('Chat interrupted; check cart before retrying.')}finally{setDraft('');setChatPending(false);try{await refresh(token);if(pendingCheckout){setAddressId(pendingCheckout.address_id);setPreview(pendingCheckout)}}catch{setError('Could not refresh your cart. Use Refresh cart before retrying.')}}}

 useEffect(() => {
   if (!token || tab !== 'orders' || !order?.order_id ||
       ['DELIVERED','CANCELLED'].includes(order.status)) return;

   const controller = new AbortController();
   const trackedId = order.order_id;

   async function connect() {
     while (!controller.signal.aborted) {
       try {
         const response = await fetch(
           '/api/orders/track/stream?order_id=' +
           encodeURIComponent(trackedId),
           {
             headers: {
               Authorization: 'Bearer ' + token,
               Accept: 'text/event-stream'
             },
             signal: controller.signal
           }
         );

         if ([401,403,404].includes(response.status)) return;
         if (!response.ok || !response.body)
           throw new Error('Tracking unavailable');

         const reader = response.body.getReader();
         const decoder = new TextDecoder();
         let buffer = '';

         try {
           while (!controller.signal.aborted) {
             const {done,value} = await reader.read();
             if (done) break;

             buffer += decoder.decode(value,{stream:true});
             const events = buffer.split('\n\n');
             buffer = events.pop() || '';

             for (const event of events) {
               if (!event.startsWith('data: ')) continue;
               const data = JSON.parse(event.slice(6));

               if (data.type === 'order_update' &&
                   !controller.signal.aborted) {
                 setOrder(data.order);
                 if (['DELIVERED','CANCELLED'].includes(data.order.status))
                   return;
               }
             }
           }
         } finally {
           await reader.cancel().catch(() => {});
         }
       } catch {
         if (controller.signal.aborted) return;
       }

       await new Promise(resolve => setTimeout(resolve,3000));
     }
   }

   void connect();
   return () => controller.abort();
 }, [token,tab,order?.order_id,order?.status]);

 return <main className="tg"><header><strong>twiggy<span>genie.</span></strong><small>Food, on your terms.</small>{profile&&<button disabled={busy} onClick={()=>{setToken('');setProfile(null);setMessages([]);setTrace([]);setCart({items:[],total:0});setError('');setNotice('');setPreview(null);setOrder(null);setOrderId('');setAddresses([]);setAddressId('');setMenu(null);setTab('chat')}}>Sign out</button>}</header>
 <section className="hero"><div className="eyebrow">YOUR AI FOOD COMPANION</div><h1>Craving something?<br/>Ask Genie.</h1><p>Discover dishes that fit your taste, budget and dietary preferences.</p></section>
 {notice&&<div role="status" className="tg-notice">{notice}</div>}{busy&&!chatPending&&<div role="status" className="tg-loading"><span/>Working on your request…</div>}{error&&<div role="alert" className="error tg-error">{error}<button type="button" onClick={()=>setError('')}>Dismiss</button></div>}
 {!profile?<section className="panel auth"><h2>{signup?'Create account':'Welcome back'}</h2><form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void run(async()=>{const d=await api('/api/auth/'+(signup?'signup':'login'),'','POST',Object.fromEntries(f));const p=await api('/api/profile',d.token);await refresh(d.token);setToken(d.token);setProfile(p.user);setCity(p.user.city);setRestaurant('');const h=await api('/api/chat/history',d.token);setMessages(h.messages);await loadAddresses(d.token)})}}>{signup&&<><label>Name<input name="name" required/></label><label>City<select name="city">{cities.map(c=><option key={c}>{c}</option>)}</select></label></>}<label>Email<input name="email" type="email" required/></label><label>Password<input name="password" type="password" required minLength={signup?8:1}/></label><button className="primary" disabled={busy}>{signup?'Sign up':'Sign in'}</button></form><button disabled={busy} onClick={()=>setSignup(!signup)}>{signup?'Already registered? Sign in':'New here? Create account'}</button></section>:<><nav>{['chat','menu','profile','orders'].map(t=><button key={t} className={tab===t?'active':''} onClick={()=>setTab(t)}>{t==='chat'?'Genie chat':t==='menu'?'Explore menu':t==='profile'?'My profile':'Orders'}</button>)}</nav><div className="dashboard"><section className="panel">{tab==='chat'?<><h2>Genie chat</h2><div className="messages" aria-live="polite">{!messages.length&&<p>Try “Find me a spicy vegetarian meal under ₹300.”</p>}{messages.map((m,i)=><div key={i} className={'bubble '+m.role}><small>{m.role==='user'?'You':'Genie'}</small>{m.role==='assistant'?<ChatText content={m.content}/>:<p>{m.content}</p>}</div>)}{chatPending&&draft&&<div className="bubble assistant"><small>Genie · Draft response</small><ChatText content={draft}/></div>}{chatPending&&<p className="tg-loading" role="status"><span/>Finding the best options for you…</p>}<div ref={messageEnd}/></div>{trace.length>0&&<details open={chatPending} className="tg-debug"><summary>View AI activity</summary>{trace.map((t,i)=><p key={i}>{t}</p>)}</details>}<form onSubmit={e=>{e.preventDefault();void run(chat)}}><label>Message<input value={prompt} onChange={e=>setPrompt(e.target.value)} maxLength={2000} placeholder="What would you like to eat?"/></label><div><button type="button" disabled={busy||listening} onClick={dictate}>{listening?'Listening…':'Speak message'}</button><select aria-label="Voice language" value={voiceLang} onChange={e=>setVoiceLang(e.target.value)}><option value="en-IN">English (India)</option><option value="hi-IN">Hindi</option></select><label><input type="checkbox" checked={voice} onChange={e=>{setVoice(e.target.checked);if(!e.target.checked&&'speechSynthesis' in window)window.speechSynthesis.cancel()}}/> Read replies aloud</label></div><button className="primary" disabled={busy||!prompt.trim()}>{busy?'Working…':'Send message'}</button></form></>:tab==='menu'?<><h2>Explore {city}</h2>{menuError&&<p role="alert">{menuError} <button onClick={()=>setMenuRetry(n=>n+1)}>Retry</button></p>}<label>Restaurant<select value={menu?.restaurant.id||''} onChange={e=>setRestaurant(e.target.value)}>{menu?.restaurants.map(r=><option key={r.id} value={r.id}>{r.name} · {r.is_open?'Open':'Closed'}</option>)}</select></label><label>Search dishes<input value={search} onChange={e=>setSearch(e.target.value)}/></label><div className="dishes">{menu?.dishes.map(d=><article key={d.id}><strong>{d.name}</strong><p>₹{d.price} · {d.veg_type} · {d.prep_minutes} min prep</p><small>Listed allergens: {d.allergens.join(', ')||'None listed'}</small><button disabled={busy||!menu.restaurant.is_open} onClick={()=>void run(async()=>{await api('/api/cart',token,'POST',{dish_id:d.id,quantity:1});await refresh(token)})}>Add +</button></article>)}</div></>:tab==='orders'?<><h2>Track your order</h2><form onSubmit={e=>{e.preventDefault();void run(async()=>setOrder(await api('/api/orders/track?order_id='+encodeURIComponent(orderId),token)))}}><label>Order ID<input required value={orderId} onChange={e=>setOrderId(e.target.value)}/></label><button disabled={busy}>Track order</button></form>{order&&<article><strong>{order.status}</strong>{order.status!=='CANCELLED'&&<ol className="tg-stages">{stages.map((stage,i)=><li key={stage} className={i<=stages.indexOf(order.status)?'reached':''}>{stage.replaceAll('_',' ')}</li>)}</ol>}<p>Order {order.order_id}</p><p>Total ₹{order.total}</p>{(order.remaining_delivery_minutes??order.estimated_delivery_minutes)!=null&&<p>Estimated remaining: {order.remaining_delivery_minutes??order.estimated_delivery_minutes} min</p>}<button disabled={busy||!canCancel} onClick={()=>{if(window.confirm('Cancel this order?'))void run(async()=>{await api('/api/orders/cancel',token,'POST',{order_id:order.order_id,confirmed:true});setOrder(await api('/api/orders/track?order_id='+encodeURIComponent(order.order_id),token))})}}>Cancel order</button>{!canCancel&&<small>Cancellation window closed or order no longer eligible.</small>}</article>}</>:<><h2>Hi, {profile.name}</h2><p>{profile.city}</p><form key={profile.name} onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void run(async()=>{const d=await api('/api/profile',token,'PATCH',{diet:f.get('diet'),allergens:String(f.get('allergens')).split(',').map(s=>s.trim()).filter(Boolean),budget:f.get('budget')===''?null:Number(f.get('budget'))});setProfile(d.user);await refresh(token)})}}><label>Diet<select name="diet" defaultValue={profile.diet}>{['any','veg','nonveg','jain','eggetarian',...(profile.diet==='vegan'?['vegan']:[]),...(profile.diet==='non-veg'?['non-veg']:[])].map(d=><option key={d} value={d} disabled={d==='vegan'}>{d==='vegan'?'Vegan (not verifiable)':d==='veg'?'Vegetarian':d==='nonveg'?'Non-vegetarian':d==='eggetarian'?'Eggetarian':d==='jain'?'Jain':d==='any'?'Any':d}</option>)}</select></label><label>Allergens (comma separated)<input name="allergens" defaultValue={profile.allergens.join(', ')}/></label><label>Budget (₹)<input name="budget" type="number" min="0" defaultValue={profile.budget??''}/></label><button className="primary" disabled={busy}>Save preferences</button></form><h3>Delivery addresses</h3>{addresses.map(a=><p key={a.id}>{a.label}: {a.address}</p>)}<form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void run(async()=>{await api('/api/addresses',token,'POST',{label:f.get('label'),address:f.get('address'),city:profile.city,latitude:Number(f.get('latitude')),longitude:Number(f.get('longitude'))});await loadAddresses(token)})}}><label>Label<input name="label" required placeholder="Home"/></label><label>Address<input name="address" required/></label><label>Latitude<input name="latitude" type="number" step="any" min="-90" max="90" required/></label><label>Longitude<input name="longitude" type="number" step="any" min="-180" max="180" required/></label><button disabled={busy}>Save address</button></form></>}</section><aside className="panel cart"><h2>Your cart</h2>{!cart.items.length&&<p>Your cart is empty.</p>}{cart.items.map(d=><article key={d.dish_id}><strong>{d.name}</strong><p>₹{d.price} × {d.quantity}</p><div className="quantity">{[-1,1].map(n=><button key={n} disabled={busy||d.quantity+n>20} aria-label={n<0?'Decrease quantity':'Increase quantity'} onClick={()=>void run(async()=>{await api('/api/cart',token,'PATCH',{dish_id:d.dish_id,quantity:d.quantity+n});await refresh(token)})}>{n<0?'−':'+'}</button>)}</div></article>)}<h3>Total ₹{cart.total}</h3><button disabled={busy} onClick={()=>void run(()=>refresh(token))}>Refresh cart</button><label>Delivery address<select value={addressId} onChange={e=>{setAddressId(e.target.value);setPreview(null)}}><option value="">Select address</option>{addresses.map(a=><option key={a.id} value={a.id}>{a.label}: {a.address}</option>)}</select></label>{!addresses.length&&<button onClick={()=>setTab('profile')}>Add delivery address</button>}<button className="primary" disabled={busy||!cart.items.length||!addressId} onClick={()=>void run(async()=>setPreview(await api('/api/orders/preview',token,'POST',{address_id:addressId})))}>Preview order</button>{preview&&<form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void run(async()=>{const extra=f.get('extra')==='on';const a=await api('/api/orders/approve',token,'POST',{preview_id:preview.preview_id,password:f.get('password'),confirmed:true,extra_approval:extra});const o=await api('/api/orders/place',token,'POST',{preview_id:preview.preview_id,confirmed:true,extra_approval:extra,approval_token:a.approval_token});setOrder(o);setOrderId(o.order_id);setTab('orders');setPreview(null);setCart({items:[],total:0});setNotice('Order placed successfully! Order ID: '+o.order_id);try{await refresh(token)}catch{setError('Order placed, but cart refresh failed. Do not place it again.')} })}}><h3>Review order</h3>{preview.items.map(i=><p key={i.dish_id}>{i.name} × {i.quantity} · ₹{i.price*i.quantity}</p>)}<p>Total ₹{preview.total} · ETA {preview.estimated_delivery_minutes} min</p><label className="check"><input type="checkbox" required/> I confirm this exact order</label>{preview.requires_extra_approval&&<label className="check"><input name="extra" type="checkbox" required/> I additionally approve the high-value order</label>}<label>Confirm account password<input name="password" type="password" required autoComplete="current-password"/></label><button className="primary" disabled={busy}>Confirm and place order</button><button type="button" onClick={()=>setPreview(null)}>Discard preview</button></form>}<small>Diet, allergens and budget are checked by the server. Listed allergens do not rule out cross-contact.</small></aside></div></>}
 <footer>Twiggy Genie · AI-assisted food ordering · Demo environment</footer></main>
}
