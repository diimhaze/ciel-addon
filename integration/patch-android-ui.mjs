import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const root=process.argv[2];
if (!root) throw Error('Pass the checkout after patch-android.mjs');
async function edit(path,fn) {
  const file=join(root,path), raw=await readFile(file,'utf8'), nl=raw.includes('\r\n')?'\r\n':'\n';
  await writeFile(file,fn(raw.replace(/\r\n/g,'\n')).replace(/\n/g,nl));
}
function replace(s,a,b) {
  if(!s.includes(a)) throw Error('Missing expected text: '+a.slice(0,80));
  return s.replace(a,b);
}
const base='apps/android/src/main/java/app/ciel/haze/';
await edit('apps/android/src/test/java/app/ciel/haze/SourcesTest.kt',s=>replace(s,
  '        assertEquals(1, next.count { it.kind == SourceKind.ADDON })',
  '        assertEquals(SourceRegistry.DEFAULT_ADDONS.size - 1, next.count { it.kind == SourceKind.ADDON })\n        assertFalse(next.any { it.baseUrl == SourceRegistry.DEFAULT_ADDONS[1] })'));
await edit(base+'data/sources/SourceRegistry.kt',s=>replace(s,
  '    internal val DEFAULT_ADDONS = listOf("https://flachires.ciel.party", "https://archive.ciel.party")',
  '    internal val DEFAULT_ADDONS = listOf("https://flachires.ciel.party", "https://archive.ciel.party",\n'+
  '        "https://monochrome.ciel.party", "https://hires.ciel.party", "https://flaclo.ciel.party",\n'+
  '        "https://trueloss.ciel.party", "https://selfflac.ciel.party", "https://loless.ciel.party")'
));
await edit(base+'data/sources/SourceRegistry.kt',s=>replace(s,
  '.map { SourceConfig(kind = SourceKind.ADDON, baseUrl = it, enabled = it != DEFAULT_ADDONS[1]) }',
  '.map { SourceConfig(kind = SourceKind.ADDON, baseUrl = it, enabled = it == DEFAULT_ADDONS[0]) }'));
await edit(base+'ui/screens/SourcesScreen.kt',s=>{
  s=replace(s,'    val configs by SourceRegistry.configs.collectAsStateWithLifecycle()',
    '    var showPairing by remember { mutableStateOf(false) }\n    val pairScope = rememberCoroutineScope()\n    var pairCode by remember { mutableStateOf("") }\n    var pairing by remember { mutableStateOf(false) }\n'+
    '    if (showPairing) {\n'+
    '        androidx.compose.material3.AlertDialog(onDismissRequest = { if (!pairing) showPairing = false },\n'+
    '            title = { Text("Ciel device pairing") },\n'+
    '            text = { androidx.compose.material3.OutlinedTextField(value = pairCode, onValueChange = { pairCode = it },\n'+
    '                label = { Text("One-time pairing code") }, singleLine = true,\n'+
    '                visualTransformation = androidx.compose.ui.text.input.PasswordVisualTransformation()) },\n'+
    '            confirmButton = { androidx.compose.material3.TextButton(enabled = !pairing && app.ciel.haze.data.sources.addon.AddonAuth.normalizeTesterCode(pairCode).length == 25,\n'+
    '                onClick = {\n'+
    '                    pairing = true\n'+
    '                    pairScope.launch {\n'+
    '                        val result = withContext(Dispatchers.IO) { runCatching {\n'+
    '                            app.ciel.haze.data.sources.addon.AddonAuth.setTesterCode(pairCode)\n'+
    '                            app.ciel.haze.data.sources.addon.AddonAuth.headersFor("flachires.ciel.party")\n'+
    '                        } }\n'+
    '                        pairing = false\n'+
    '                        result.onSuccess { pairCode = ""; showPairing = false\n'+
    '                            android.widget.Toast.makeText(context, "Device paired", android.widget.Toast.LENGTH_SHORT).show() }\n'+
    '                            .onFailure { android.widget.Toast.makeText(context, it.message ?: "Pairing failed", android.widget.Toast.LENGTH_LONG).show() }\n'+
    '                    }\n'+
    '                }) { Text("Pair") } },\n'+
    '            dismissButton = { androidx.compose.material3.TextButton(onClick = { showPairing = false; pairCode = "" }) { Text("Cancel") } })\n'+
    '    }\n'+
    '    val configs by SourceRegistry.configs.collectAsStateWithLifecycle()');
  s=replace(s,'            AddSourceRow(\n                onClick = { onEditSource(SourceConfig(kind = SourceKind.ADDON)) },\n            )',
    '            AddSourceRow(\n                onClick = { onEditSource(SourceConfig(kind = SourceKind.ADDON)) },\n            )\n            RowDivider()\n            androidx.compose.material3.TextButton(onClick = { showPairing = true }, modifier = Modifier.padding(12.dp)) { Text("Pair Ciel device") }');
  return s;
});
