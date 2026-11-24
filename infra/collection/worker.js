// Internal ciphertext store. Browsers never receive the service credential.
export default {
  async fetch(request, env) {
    if (!env.STORAGE_TOKEN || request.headers.get('Authorization') !== `Bearer ${env.STORAGE_TOKEN}`)
      return new Response('Unauthorized', {status:401});
    const key=new URL(request.url).pathname.slice(1);
    if (!/^[a-f0-9]{64}\/[a-f0-9-]{36}$/.test(key)) return new Response('Invalid key',{status:400});
    const headers={'Cache-Control':'private, no-store','Content-Type':'application/octet-stream'};
    if(request.method==='PUT') {
      const bytes=await request.arrayBuffer();
      if(bytes.byteLength>20*1024*1024)return new Response('Too large',{status:413});
      await env.COLLECTION.put(key,bytes);
      return new Response(null,{status:204,headers});
    }
    if(request.method==='GET') {
      const object=await env.COLLECTION.get(key);
      return object?new Response(object.body,{headers}):new Response('Not found',{status:404,headers});
    }
    if(request.method==='DELETE') {await env.COLLECTION.delete(key);return new Response(null,{status:204,headers});}
    return new Response('Method not allowed',{status:405});
  }
};
