export const account=process.env.CLOUDFLARE_ACCOUNT_ID;
export const zone=process.env.CLOUDFLARE_ZONE_ID;
export const database=process.env.CLOUDFLARE_D1_ID;
const token=process.env.CLOUDFLARE_API_TOKEN;
export async function api(method,path,body) {
  if (!account || !token) throw Error('Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN');
  const form=body instanceof FormData;
  const r=await fetch('https://api.cloudflare.com/client/v4'+path,{
    method,headers:{Authorization:'Bearer '+token,...(!form && body?{'content-type':'application/json'}:{})},
    body:body?(form?body:JSON.stringify(body)):undefined
  });
  const data=await r.json();
  if (!r.ok || !data.success) throw Error('Cloudflare request failed: '+JSON.stringify(data.errors));
  return data.result;
}
export const accountPath=()=>'/accounts/'+account;
