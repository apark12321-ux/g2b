import {createHash} from 'node:crypto';
import {db} from '@/lib/supabase';

// Only the approved template resources can be registered.
const manifest={
  "front": "56ef0d0e297bbfc1bef4f5786549b62589c0d06415416674cf76cdf8cc53af21",
  "band": "850d6ff56aa29316d9a15eba2fe9095db46456bcb84b1fbd97aec33030ea6e3d",
  "divider": "49974e2816cc89d063ff8964536d4fc5b2f3bd84b4d63819a1b6aefb1c82e3b5",
  "room": "fd2ea25e2c91b835b621b0cf2ea8d83a74054425e7ac44132e7ba72778a0bd90",
  "intro": "58449b9836c6c7fb8a0dd66c61c64a46b9482c198c035f150f312cb2ad095438",
  "lesson": "525e600f081a244703e5be55cec9c174b1a86cea2f79ab957ac527bea31130fd",
  "introB": "b82e97d2562ea1dbf718eabf6dfa77b05e8f62b7fd9f414dcbb95b83112727e9",
  "lessonB": "c898aae22d113771dc1975b5dc80519952f7e0277ec9950f6074c7b5bec76a0e",
  "office": "86ee731ccf1c2d99f413d0a68671f80df3421b4084ac8655354dc5e0f13eb4b7"
};
export async function POST(req){
 const payload=await req.json().catch(()=>null);
 const hashes=Object.entries(manifest);
 if(!payload||Object.keys(payload).length!==hashes.length||hashes.some(([k,v])=>typeof payload[k]!=='string'||createHash('sha256').update(payload[k]).digest('hex')!==v))return Response.json({error:'템플릿 리소스 불일치'},{status:400});
 const {error}=await db().from('app_settings').upsert({key:'studio_art_v2',value:JSON.stringify(payload)});
 return Response.json({ok:!error},{status:error?503:200});
}
