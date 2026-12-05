import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAuth, setPersistence, browserSessionPersistence, onAuthStateChanged, signInWithEmailAndPassword, signOut, updatePassword, EmailAuthProvider, reauthenticateWithCredential } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { getFirestore, collection, doc, getDocs, setDoc, deleteDoc } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
// Public Firebase client identifiers. No password, credential, or private key.
const config = {
  apiKey: 'AIzaSyBO4KApX-47ysODe8bwj9-SGHJQAQRtGYo',
  authDomain: 'radim-learning-log.firebaseapp.com',
  projectId: 'radim-learning-log',
  storageBucket: 'radim-learning-log.firebasestorage.app',
  messagingSenderId: '90956432888',
  appId: '1:90956432888:web:fafe2de555802f1227c20d'
};
const firebase = initializeApp(config);
const auth = getAuth(firebase);
const db = getFirestore(firebase);
export const ready = setPersistence(auth,browserSessionPersistence);
export const watchAuth = cb => onAuthStateChanged(auth,cb);
export const login = (email,password) => signInWithEmailAndPassword(auth,email,password);
export const logout = () => signOut(auth);
const kinds = ['entries','notes','reviews','milestones','expenses'];
const base = kind => {
  if(!auth.currentUser) throw Error('Please sign in.');
  return collection(db,'learningLogs',auth.currentUser.uid,kind);
};
const clean = (v,n) => String(v??'').trim().slice(0,n);
export async function readState(){
  const snapshots=await Promise.all(kinds.map(k=>getDocs(base(k))));
  const data={entries:{},notes:{},reviews:{},milestones:{},expenses:[]};
  snapshots.forEach((snap,i)=>snap.forEach(d=>{
    const val=d.data(), kind=kinds[i];
    if(kind==='entries')data.entries[d.id]=val;
    else if(kind==='expenses')data.expenses.push({id:d.id,...val});
    else if(kind==='milestones') (data.milestones[val.skill]??={})[val.id]=val.done;
    else data[kind][d.id]=val.text;
  }));
  return data;
}
export async function change(action,p){
  if(action==='logout'){await logout();return {ok:true};}
  if(action==='password'){
    const user=auth.currentUser;
    if(!user||!user.email)throw Error('Please sign in again.');
    if(p.new.length<12)throw Error('Use at least 12 characters.');
    await reauthenticateWithCredential(user,EmailAuthProvider.credential(user.email,p.old));
    await updatePassword(user,p.new);return {ok:true};
  }
  let kind,key,val;
  switch(action){
    case 'entry':
      kind='entries';key=p.date+'|'+p.skill;
      val={date:p.date,skill:p.skill,minutes:Math.max(0,Math.min(1440,Math.round(p.minutes))),metric:clean(p.metric,150),note:clean(p.note,5000),complete:!!p.complete};break;
    case 'delete-entry':kind='entries';key=p.date+'|'+p.skill;break;
    case 'note':case 'review':
      kind=action==='note'?'notes':'reviews';key=p.skill;val={text:clean(p.text,30000)};break;
    case 'milestone':
      kind='milestones';key=p.skill+'|'+p.id;val={skill:p.skill,id:p.id,done:!!p.done};break;
    case 'expense':
      kind='expenses';key=crypto.randomUUID();val={skill:p.skill,label:clean(p.label,200),amount:Math.round(Number(p.amount)*100)/100};break;
    case 'delete-expense':kind='expenses';key=p.id;break;
    default:throw Error('Unknown action.');
  }
  const ref=doc(base(kind),key);
  if(val)await setDoc(ref,val);else await deleteDoc(ref);
  return {data:await readState()};
}
