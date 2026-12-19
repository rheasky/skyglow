import test from 'node:test';
import assert from 'node:assert/strict';
import { adminSessionStorage, REMEMBER_KEY } from '../lib/admin-session.ts';
function memory() { const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}; }
test('default login survives page navigation but is absent in a new browser session',()=>{
 const disk=memory(),tab=memory(),storage=adminSessionStorage(disk,tab);
 storage.setItem('session','private');assert.equal(adminSessionStorage(disk,tab).getItem('session'),'private');
 assert.equal(adminSessionStorage(disk,memory()).getItem('session'),null);assert.equal(disk.getItem('session'),null);
});
test('keep signed in survives a new browser session; opting out removes persistent credentials',()=>{
 const disk=memory(),tab=memory(),storage=adminSessionStorage(disk,tab);disk.setItem(REMEMBER_KEY,'yes');
 storage.setItem('session','private');assert.equal(adminSessionStorage(disk,memory()).getItem('session'),'private');
 disk.setItem(REMEMBER_KEY,'no');storage.setItem('session','replacement');assert.equal(disk.getItem('session'),null);assert.equal(storage.getItem('session'),'replacement');
});
test('sign out removes credentials from both storage locations',()=>{
 const disk=memory(),tab=memory();disk.setItem('session','a');tab.setItem('session','b');adminSessionStorage(disk,tab).removeItem('session');assert.equal(disk.getItem('session'),null);assert.equal(tab.getItem('session'),null);
});
