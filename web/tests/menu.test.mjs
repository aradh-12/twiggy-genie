import test from 'node:test';
import assert from 'node:assert/strict';
import { menuResponse } from '../src/lib/menu.ts';
import { closeDatabase } from "../src/lib/db/index.ts";

test.after(async () => {
  await closeDatabase();
});
async function get(query='',status=200) {
  const req=new Request('http://localhost/api/menu?'+query);
  const response=await menuResponse(req);
  assert.equal(response.status,status);
  return response.json();
}
test('Bengaluru R001 has 25 dishes and the original first ID',async()=>{
  const m=await get();
  assert.deepEqual([m.cities.length,m.restaurantCount,m.restaurants.length,m.restaurant.id,m.dishes.length,m.dishes[0].id],[6,120,20,'R001',25,'D0001']);
});
test('duplicate names keep their IDs and prices',async()=>{
  const m=await get('restaurant=R001&q=+rAVa+upma+');
  assert.deepEqual(m.dishes.map(d=>[d.id,d.price]),[['D0003',343],['D0004',286],['D0009',228]]);
});
test('veg filter',async()=>{const m=await get('veg=true');assert.equal(m.dishes.length,22);assert.ok(m.dishes.every(d=>d.veg_type==='veg'));});
test('chicken and combined filters',async()=>{
  assert.equal((await get('q=Chicken')).dishes.length,3);
  assert.equal((await get('q=Chicken&veg=true')).dishes.length,0);
});
test('city switches to Mumbai',async()=>{const m=await get('city=Mumbai');assert.equal(m.restaurant.id,'R002');assert.ok(m.restaurants.every(r=>r.city==='Mumbai'));});
test('unknown or out-of-city IDs',async()=>{await get('restaurant=R999',404);await get('city=Mumbai&restaurant=R001',404);});
test('invalid filters',async()=>{await get('veg=abc',400);await get('q='+'x'.repeat(101),400);});
test('all menus keep original IDs and omit descriptions',async()=>{
  const ids=new Set();
  for(const city of (await get()).cities){
    for(const r of (await get('city='+city)).restaurants){
      const m=await get('city='+city+'&restaurant='+r.id);
      assert.equal('description' in m.restaurant,false);
      assert.equal(m.dishes.length,25);
      for(const d of m.dishes){assert.equal(d.restaurant_id,r.id);ids.add(d.id);}
    }
  }
  assert.equal(ids.size,3000);
});
