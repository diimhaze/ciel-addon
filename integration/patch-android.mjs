import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const root=process.argv[2];
if (!root) throw Error('Pass a clean Ciel checkout');
async function edit(path, fn) {
  const file=join(root,path), raw=await readFile(file,'utf8'), nl=raw.includes('\r\n')?'\r\n':'\n';
  await writeFile(file,fn(raw.replace(/\r\n/g,'\n')).replace(/\n/g,nl));
}
function replace(s,a,b) {
  if (!s.includes(a)) throw Error('Missing expected text: '+a.slice(0,80));
  return s.replace(a,b);
}
const base='apps/android/src/main/';
await edit(base+'java/app/ciel/haze/data/sources/addon/AddonAuth.kt',s=>{
  s=replace(s,'    private const val TESTER_KEY = "code"','    private const val TESTER_KEY = "code"\n    private const val PAIRED_ALIAS = "ciel_addon_paired_v1"');
  s=replace(s,'        refusal = null\n        session?.let(::drop)','        refusal = null\n        if (code.isNotEmpty()) {\n            testerPrefs?.edit()?.remove("paired")?.apply()\n            deleteKey(PAIRED_ALIAS)\n        }\n        session?.let(::drop)');
  s=replace(s,'        deleteKey(s.alias)\n    }','        if (s.alias != PAIRED_ALIAS) deleteKey(s.alias)\n    }');
  const start=s.indexOf('    private suspend fun attest(): Session');
  const end=s.indexOf('    private fun call(request:',start);
  if(start<0||end<0) throw Error('attest section missing');
  const body=`    private suspend fun attest(): Session = withContext(Dispatchers.IO) {
        val base = BuildConfig.ADDON_AUTH_URL
        if (base.isBlank()) throw AttestRefused("Ciel addon verification is not configured")
        val paired = testerPrefs?.getBoolean("paired", false) == true &&
            runCatching { keyStore().containsAlias(PAIRED_ALIAS) }.getOrDefault(false)
        val code = testerPrefs?.getString(TESTER_KEY, null).orEmpty()
        if (!paired && code.length != 25) throw AttestRefused("Enter your Ciel device pairing code in Settings")
        val started = System.currentTimeMillis()
        val challenge = json.decodeFromString<ChallengeResponse>(call(Request.Builder().url("$base/v1/challenge").build()))
        clockOffsetMs = challenge.serverTime - (started + System.currentTimeMillis()) / 2
        if (!paired) {
            deleteKey(PAIRED_ALIAS)
            val spec = KeyGenParameterSpec.Builder(PAIRED_ALIAS, KeyProperties.PURPOSE_SIGN)
                .setAlgorithmParameterSpec(ECGenParameterSpec("secp256r1"))
                .setDigests(KeyProperties.DIGEST_SHA256).build()
            KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, KEYSTORE).apply { initialize(spec) }.generateKeyPair()
        }
        try {
            val pub = keyStore().getCertificate(PAIRED_ALIAS).publicKey as java.security.interfaces.ECPublicKey
            fun coordinate(n: java.math.BigInteger): String {
                val raw = n.toByteArray().takeLast(32).toByteArray()
                return b64url(ByteArray(32 - raw.size) + raw)
            }
            val jwk = org.json.JSONObject().put("kty", "EC").put("crv", "P-256")
                .put("x", coordinate(pub.w.affineX)).put("y", coordinate(pub.w.affineY))
            val key = keyStore().getKey(PAIRED_ALIAS, null) as PrivateKey
            val signature = Signature.getInstance("SHA256withECDSA").run {
                initSign(key)
                update(("ciel-pair-session/v1\\n" + challenge.challenge).toByteArray())
                b64url(derToRaw(sign()))
            }
            val payload = org.json.JSONObject().put("challenge", challenge.challenge)
                .put("publicKey", jwk).put("signature", signature)
            if (!paired) payload.put("code", code)
            val endpoint = if (paired) "/v1/session" else "/v1/pair"
            val request = Request.Builder().url(base + endpoint)
                .post(payload.toString().toRequestBody("application/json".toMediaType())).build()
            val answer = json.decodeFromString<AttestResponse>(call(request))
            testerPrefs?.edit()?.putBoolean("paired", true)?.remove(TESTER_KEY)?.apply()
            Session(answer.token, answer.expiresAt, PAIRED_ALIAS)
        } catch (e: Exception) {
            if (!paired) deleteKey(PAIRED_ALIAS)
            throw e
        }
    }

`;
  return s.slice(0,start)+body+s.slice(end);
});
await edit('apps/android/build.gradle.kts',s=>{
  s=replace(s,'getProperty("ADDON_AUTH_SERVER")','getProperty("CIEL_PAIR_AUTH_SERVER")');
  s=replace(s,'getenv("ADDON_AUTH_SERVER")','getenv("CIEL_PAIR_AUTH_SERVER")');
  return replace(s,
    `    ).trim().trimEnd('/')\nif (addonAuthServer.isEmpty())`,
    `    ).trim().trimEnd('/').ifBlank { "https://addon-auth.ciel.party" }\nif (addonAuthServer.isEmpty())`);
});
await edit(base+'res/values/strings.xml',s=>{
  s=replace(s,'>Tester code</string>','>Ciel device pairing</string>');
  s=replace(s,'For Ciel testers. Lets addon verification work on this phone with an unlocked bootloader.','Enter the one-time pairing code issued by your Ciel administrator.');
  s=replace(s,'A tester code is saved on this phone. Enter a new one to replace it, or remove it.','Enter a new pairing code to pair this device again.');
  return s;
});
await edit(base+'java/app/ciel/haze/data/canvas/ArtistSignatures.kt',s=>{
  s=replace(s,'import app.ciel.haze.data.Http','import app.ciel.haze.data.Http\nimport app.ciel.haze.data.sources.addon.AddonAuth');
  s=replace(s,'    private fun lookup(artistName: String, baseUrl: String): Entry? {','    private suspend fun lookup(artistName: String, baseUrl: String): Entry? {');
  s=replace(s,'    private fun get(url: String): String? {\n        val request = Request.Builder().url(url).get().build()\n        Http.client.newCall(request).execute().use { response ->',
    '    private suspend fun get(url: String): String? {\n        val builder = Request.Builder().url(url).get()\n        val target = java.net.URI(url)\n        val official = target.scheme == "https" && target.host == "signature.ciel.party" && (target.port == -1 || target.port == 443)\n        if (official) AddonAuth.headersFor("signature.ciel.party").forEach { (name, value) -> builder.header(name, value) }\n        val client = if (official) Http.transportClient.newBuilder().followRedirects(false).followSslRedirects(false).build() else Http.client\n        client.newCall(builder.build()).execute().use { response ->');
  s=replace(s,'Http.client.newCall(request).execute().use { it.isSuccessful }','get("$base/v1/health") != null');
  s=replace(s,'            val request = Request.Builder().url("$base/v1/health").get().build()\n','');
  return s;
});
