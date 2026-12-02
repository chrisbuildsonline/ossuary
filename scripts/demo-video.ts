// Records the Devpost demo video (2:00 to 2:55) in the story-cards look, narrated by Chris's American voice clone over an
// original music bed. Every product shot is the live site (or OSSUARY_URL), driven by Playwright inside a browser
// window on the demo-styles stage (1080p, moving cursor, zoom onto what the voice is about), in a fresh profile so each
// app opens with its first-visit samples:
// the launcher with its live decay and recall teaser; Warranty Wraith's recalled Harkla swing, its claim sheet asking for
// the recall remedy (Copy, Email, Add to calendar) and "Return it" on headphones still inside their return window;
// "Warn me" sending its first notification at once (the permission is granted in the browser context; headless Chrome
// draws no OS toast, so the app's on-state shows and the caption quotes the notification the app really sent); then a
// name typed in the launcher hero, "Raise it", the full-screen finale growing the real app, the three checks, "Copy
// share link" and "Open full screen".
// The Kiro scene is a terminal slide built from what is in the repo at render time: .kiro/, the bone-builder runs in
// docs/kiro-runs, the logged bone-forge scaffold run, the hook counts in hook-log.txt, the agent's walls and the
// refusals in the logs, and Kiro's share of the lines from `bun run kiro:share`. Every number the voice says is checked
// against those files first.
// Needs bun, the voice-clone venv, ffmpeg/ffprobe and Playwright's chromium (the full build, for notifications). Run
// from the repo root:
// bun run demo:video -> out/ossuary-demo.mp4 (plus out/demo-narration.txt with the timings; docs/demo-narration.txt
// keeps the words)
// --slides: stills of every slide in out/slides; --voice-only: speak and level the lines, nothing else
// --remix: new music and a new edit from what is already in out/stems, no filming
// The edit is made in Concat (the user's editor) when it is installed: picture, voice and music on their own lanes.
import { chromium, type Browser, type Locator, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { concatEdit } from '../../../demo-styles/concat.mjs';
import { writeBed } from '../../../demo-styles/music.mjs';
import { loadPack, resolveStyles, slideHtml } from '../../../demo-styles/render.mjs';
import { stageHtml, startScreencast, writeConcat, type Frame } from '../../../demo-styles/stage.mjs';

const ROOT = join(import.meta.dir, '..');
const TMP = mkdtempSync(join(tmpdir(), 'ossuary-demo-'));
const OUT = join(ROOT, 'out');
const VOICE_DIR = join(OUT, 'voice'); // cache: the same line is not cloned twice
const SPEAK = join(homedir(), '.venvs/voice-clone/bin/python');
// the voice-clone kit moved out of "AI Influencer"; the first speak.py that exists is used (or SPEAK_SCRIPT)
const SPEAK_SCRIPT = [process.env.SPEAK_SCRIPT, '/home/chris/projects/cjintheloop/material/data/voice-clone/scripts/speak.py', '/home/chris/projects/AI Influencer/voice-clone/scripts/speak.py']
  .find((p) => p && existsSync(p)) ?? '/home/chris/projects/cjintheloop/material/data/voice-clone/scripts/speak.py';
const BASE = (process.env.OSSUARY_URL || 'https://chrisbuildsonline.github.io/ossuary/').replace(/\/?$/, '/');
const ORIGIN = new URL(BASE).origin;
const SHOWN = BASE.replace(/^https?:\/\//, '');
const WAIT = { timeout: 30_000 };
const MIN_SECS = 120;
const MAX_SECS = 175; // 2:55
const MAX_BYTES = 48 * 1024 * 1024; // the upload tool takes 50 MB
const CRF = Number(process.env.DEMO_CRF || 18);
const VOICE_LUFS = -16; // every line is levelled to this before the mix
const BED_UNDER = Number(process.env.DEMO_MUSIC_UNDER_DB || 14); // the music sits this many dB (LUFS) under the voice, steady
const ZOOM_MS = 1150; // the stage's zoom transition, plus a frame
const REMIX = process.argv.includes('--remix');
const STEMS = join(OUT, 'stems');
const out = join(OUT, 'ossuary-demo.mp4');
const RAISED = 'Smoke alarm';
type Clip = { file: string; ms: number };

const durationMs = (file: string) =>
  Math.round(Number(Bun.spawnSync(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).stdout.toString()) * 1000);
/** Integrated loudness (LUFS) of a file after an optional filter chain. */
function lufs(file: string, pre = '') {
  const err = Bun.spawnSync(['ffmpeg', '-hide_banner', '-nostats', '-i', file, '-af', `${pre}${pre ? ',' : ''}loudnorm=print_format=json`, '-f', 'null', '-']).stderr.toString();
  const i = Number(err.match(/"input_i"\s*:\s*"(-?[\d.]+)"/)?.[1]);
  if (!Number.isFinite(i)) throw new Error(`could not measure the loudness of ${file}`);
  return i;
}

// ---- the end of every run: music, the edit and the file, from what filming left in out/stems ----
// out/stems: capture.mp4 (the whole take, no sound), voice/NN-<line>.wav (each line, levelled), voice.wav (the lines laid
// out), edit.json (the cut spans and where each line starts) and music.wav (made here, a steady BED_UNDER dB under the
// voice). Without Concat, ffmpeg makes the same cut. `--remix` runs only this.
type Edit = { seconds: number; cuts: { from: number; to: number }[]; lines: { line: string; file: string; at: number }[] };
async function finish() {
  const capture = join(STEMS, 'capture.mp4');
  const voice = join(STEMS, 'voice.wav');
  const music = join(STEMS, 'music.wav');
  if (!existsSync(capture) || !existsSync(join(STEMS, 'edit.json'))) throw new Error('nothing filmed in out/stems yet: run bun run demo:video first');
  const edit = JSON.parse(readFileSync(join(STEMS, 'edit.json'), 'utf8')) as Edit;
  // the edit ends 1.5 s after the last word: whatever the take ran on past that is cut off the end
  const lastWord = Math.max(...edit.lines.map((l) => l.at + durationMs(join(STEMS, l.file)) / 1000));
  const end = Math.round((lastWord + 1.5) * 30) / 30;
  if (end < edit.seconds) {
    const cutTotal = edit.cuts.reduce((s, c) => s + (c.to - c.from), 0);
    edit.cuts = [...edit.cuts, { from: end + cutTotal, to: durationMs(capture) / 1000 }];
    edit.seconds = end;
  }
  const bed = writeBed(join(TMP, 'bed.wav'), edit.seconds);
  const gain = lufs(voice) - BED_UNDER - lufs(bed);
  const mu = Bun.spawnSync(['ffmpeg', '-y', '-v', 'error', '-i', bed, '-af', `volume=${gain.toFixed(2)}dB`, '-c:a', 'pcm_f32le', music], { stderr: 'inherit' });
  if (mu.exitCode) throw new Error('ffmpeg could not level the music');

  const cut = join(TMP, 'edit.mp4');
  const d = new Date();
  const stamp = `${d.toLocaleDateString('sv-SE')} ${d.toTimeString().slice(0, 5).replace(':', '')}`; // local time, as the user reads it
  let project = '';
  if (!process.env.DEMO_NO_CONCAT) {
    try {
      const r = await concatEdit({
        name: `Ossuary demo ${stamp}`, capture, cuts: edit.cuts, music, output: cut, crf: CRF,
        lines: edit.lines.map((l) => ({ file: join(STEMS, l.file), at: l.at })),
        onProgress: (st) => console.log(`Concat export: ${st.state} ${Math.round((st.fraction ?? 0) * 100)}%`),
      });
      project = r?.project ?? '';
    } catch (e) {
      console.log(`Concat edit failed, cutting with ffmpeg instead: ${(e as Error).message}`);
    }
  }
  if (!project) {
    const keep = edit.cuts.length ? `select='not(${edit.cuts.map((c) => `between(t,${c.from},${c.to})`).join('+')})',setpts=N/30/TB,` : '';
    const ff = Bun.spawnSync(['ffmpeg', '-y', '-v', 'error', '-i', capture, '-i', voice, '-i', music, '-filter_complex', `[0:v]${keep}format=yuv420p[v];[1:a][2:a]amix=inputs=2:normalize=0[a]`,
      '-map', '[v]', '-map', '[a]', '-t', edit.seconds.toFixed(3), '-c:v', 'libx264', '-crf', String(CRF), '-preset', 'slow', '-c:a', 'pcm_f32le', '-f', 'mov', cut], { stderr: 'inherit' });
    if (ff.exitCode) throw new Error('ffmpeg could not cut the video');
  }
  // the finished file: the edit's sound to -15 LUFS (YouTube plays it at about that), peaks under -1 dBFS, picture untouched
  const ff = Bun.spawnSync(['ffmpeg', '-y', '-v', 'error', '-i', cut, '-map', '0:v', '-map', '0:a',
    '-af', `volume=${(-15 - lufs(cut)).toFixed(2)}dB,alimiter=limit=0.84:attack=5:release=60:level=false`,
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out], { stderr: 'inherit' });
  if (ff.exitCode) throw new Error('ffmpeg could not write the video');

  const probe = JSON.parse(Bun.spawnSync(['ffprobe', '-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', out]).stdout.toString());
  const v = probe.streams.find((s: { codec_type: string }) => s.codec_type === 'video');
  const a = probe.streams.find((s: { codec_type: string }) => s.codec_type === 'audio');
  const dur = Number(probe.format.duration);
  const bytes = statSync(out).size;
  const failures = [
    v?.width !== 1920 && `width ${v?.width}`,
    v?.height !== 1080 && `height ${v?.height}`,
    v?.codec_name !== 'h264' && `video codec ${v?.codec_name}`,
    !a && 'no audio stream',
    a?.channels !== 2 && `audio channels ${a?.channels}`,
    Math.abs(dur - edit.seconds) > 0.5 && `duration ${dur.toFixed(2)} s, the edit is ${edit.seconds.toFixed(2)} s`,
    !(dur >= MIN_SECS && dur <= MAX_SECS) && `duration ${dur.toFixed(1)} s, wanted ${MIN_SECS} to ${MAX_SECS}`,
    bytes > MAX_BYTES && `${(bytes / 1048576).toFixed(1)} MB, over ${MAX_BYTES / 1048576} MB: render again with DEMO_CRF=22 bun run demo:video --remix`,
  ].filter(Boolean);
  if (failures.length) { console.error(`demo video failed: ${failures.join('; ')}`); process.exit(1); }
  console.log(`demo video: ${out} (${v.width}x${v.height} ${v.codec_name}, ${a.codec_name} audio, ${dur.toFixed(1)} s, ${(bytes / 1048576).toFixed(1)} MB, ${lufs(out).toFixed(1)} LUFS)`);
  console.log(project ? `edited in Concat: ${project} (music on its own lane, ${BED_UNDER} dB under the voice)` : `cut with ffmpeg; tracks in ${STEMS}`);
}
if (REMIX) {
  await finish();
  process.exit(0);
}

// ---- 1. what the repo says: every Kiro number the voice and the slide use, read now ----
const kiroDir = join(ROOT, '.kiro');
const runsDir = join(ROOT, 'docs/kiro-runs');
const runText = (f: string) => readFileSync(join(runsDir, f), 'utf8');
const header = (text: string, key: string) => text.split('\n').find((l) => l.startsWith(`# ${key}:`))?.slice(key.length + 3).trim() ?? '';
const runs = readdirSync(runsDir).filter((f) => f.endsWith('.txt') && f !== 'hook-log.txt').sort();
const builderRuns = runs.filter((f) => header(runText(f), 'command').includes('--agent bone-builder'));
for (const named of ['summon-build-1.txt', 'warn-now.txt', 'claim-sheet.txt', 'finale-real.txt', 'share-link.txt']) {
  if (!builderRuns.includes(named)) throw new Error(`the narration says bone-builder built this, but ${named} is not a bone-builder run`);
}
const hookLog = readFileSync(join(runsDir, 'hook-log.txt'), 'utf8').split('\n').filter(Boolean);
const hookCount = (name: string) => hookLog.filter((l) => l.split(' ')[1] === name).length;
const HOOKS = { userPromptSubmit: hookCount('userPromptSubmit'), postToolUse: hookCount('postToolUse'), stop: hookCount('stop') };
if (HOOKS.userPromptSubmit !== 14 || HOOKS.postToolUse !== 1567 || HOOKS.stop !== 14) throw new Error(`the narration says the hooks fired 14, 1,567 and 14 times; hook-log.txt says ${JSON.stringify(HOOKS)}`);
const scaffold = runText('scaffold-passport-keeper.txt');
for (const tool of ['validate_spec', 'scaffold_app', 'preview_countdown']) {
  if (!scaffold.includes(`[tool] Running: @bone-forge/${tool}`)) throw new Error(`the scaffold run shows no ${tool} call`);
}
const agent = JSON.parse(readFileSync(join(kiroDir, 'agents/bone-builder.json'), 'utf8')) as {
  name: string; hooks: Record<string, unknown>; toolsSettings: { shell: { allowedCommands: string[] }; write: { deniedPaths: string[] } };
};
const allowed = agent.toolsSettings.shell.allowedCommands;
if (allowed.length !== 5) throw new Error('the narration says the agent may run five commands');
// every refused command in a bone-builder run: "[denied] ..." followed by "status: Failed: Running: <command>"
const refused = builderRuns.flatMap((f) => runText(f).split('\n').filter((l) => l.includes('status: Failed: Running:')).map((l) => l.replace(/^.*Failed: Running:\s*/, '')));
if (!refused.length) throw new Error('the narration says the agent was refused; no bone-builder run shows a refusal');
const specs = readdirSync(join(kiroDir, 'specs')).sort();
const steering = readdirSync(join(kiroDir, 'steering')).sort();
if (specs.length !== 13) throw new Error(`the slide counts 13 specs; .kiro/specs has ${specs.length}`);
const shareRun = Bun.spawnSync(['bun', 'scripts/kiro-share.ts'], { cwd: ROOT });
const shareOut = shareRun.stdout.toString();
const shareMatch = shareOut.match(/Kiro: (\d+) of (\d+) lines \(([\d.]+)%\)/);
if (shareRun.exitCode || !shareMatch) throw new Error(`bun run kiro:share did not report a share:\n${shareOut}${shareRun.stderr.toString()}`);
const SHARE = Math.round(Number(shareMatch[3]));
if (SHARE !== 43) throw new Error(`the narration says Kiro wrote 43% of the lines; kiro:share says ${shareMatch[3]}%`);
const SHARE_LINE = `${Number(shareMatch[1]).toLocaleString('en-US')} of ${Number(shareMatch[2]).toLocaleString('en-US')} lines`;
const recalls = JSON.parse(readFileSync(join(ROOT, 'apps/warranty-wraith/src/data/recalls.json'), 'utf8')) as { id: string }[];
if (recalls.length !== 264) throw new Error(`the narration says 264 recalls; recalls.json has ${recalls.length}`);
console.log(`repo checks: ${builderRuns.length} bone-builder runs, hooks ${HOOKS.userPromptSubmit}/${HOOKS.postToolUse}/${HOOKS.stop}, ${refused.length} refusals, ${specs.length} specs, Kiro ${shareMatch[3]}% of lines`);

// ---- 2. the words. `say` is what the voice reads (spelled for the ear); `cap` is the short lower-third line ----
const LINES = {
  title: {
    say: 'The swing you bought your kid was recalled, and nothing told you. The return window on your new headphones closes tomorrow. Ossuary is one skeleton for everything that expires, and you can raise your own app in seconds.',
  },
  launcher: {
    say: 'This is the live site. The candle, the ghost and the hourglass decay as you watch. Warranty Wraith checks two hundred sixty-four recalls, and writes your claim.',
    cap: 'Three apps, each one bone.json',
    step: '01 Launcher',
  },
  wraith: {
    say: 'Here is the swing, with its recall chip. It matches C P S C recall two seven zero six zero: the ceiling hook can separate, and the swing can fall.',
    cap: 'The Harkla swing matches CPSC recall 27060',
    step: '02 Warranty Wraith',
  },
  claim: {
    say: 'Claim reminder writes the message for me. It cites the recall, links the notice, and asks for the remedy it states: a repair. I can copy it, email it, or put it in my calendar.',
    cap: 'The claim asks for the recall remedy: a repair',
    step: '02 Warranty Wraith',
  },
  returnit: {
    say: 'The headphones are still inside their return window, so the same button says Return it, and asks the shop how to send them back.',
    cap: 'Inside the return window: Return it',
    step: '02 Warranty Wraith',
  },
  warn: {
    say: 'Warn me asks for permission once, then sends the most urgent warning straight away: the headphones, in their last days. Then it warns at each stage change while the app is open.',
    cap: 'Warn me: one notification at once',
    step: '03 Warn me',
  },
  spec: {
    say: 'Every app here is one file, a bone spec. The core never says food or warranty, and a test fails if it does. So anything that expires can be an app.',
  },
  hero: {
    say: 'On the launcher, I type smoke alarm, and press Raise it.',
    cap: 'Type a name in the launcher, press Raise it',
    step: '04 Raise an app',
  },
  finale: {
    say: 'The spec builds itself, its keys fly into the app, and the real app grows to fill the screen, samples and all. Three checks run. The spec is valid. No core file mentions smoke. And the engine counted a first item.',
    cap: 'The real app grows, then three checks',
    step: '04 Raise an app',
  },
  share: {
    say: 'Copy share link puts the whole spec in the address, so a friend can raise it too. Open full screen, and it runs on its own page, offline after the first visit.',
    cap: 'The spec travels in the link',
    step: '04 Raise an app',
  },
  kiro: {
    say: 'Kiro built most of this. Its agent, bone builder, built the raise feature from a spec, then seven rounds of juror fixes, like Warn me, the claim sheet, the finale and the share link, test first, every run logged. In one run, Kiro called its own MCP server to validate, scaffold and preview an app. The agent\'s hooks logged every prompt, tool call and stop. It may run five commands; everything else was refused. By git blame, Kiro wrote forty-three percent of the repo.',
  },
  outro: {
    say: 'Ossuary is one skeleton for everything that expires: open source, no account, and your own app in seconds.',
  },
} satisfies Record<string, { say: string; cap?: string; step?: string }>;
type Key = keyof typeof LINES;
/** Where a phrase starts in a line, as a share of the line (for steps timed to the words). */
const shareOf = (key: Key, phrase: string) => {
  const say = LINES[key].say;
  const at = say.indexOf(phrase);
  if (at < 0) throw new Error(`"${phrase}" is not in the ${key} line`);
  return at / say.length;
};
writeFileSync(join(ROOT, 'docs/demo-narration.txt'), `# Ossuary demo video: the narration, in order (spoken by scripts/demo-video.ts)\n\n${(Object.keys(LINES) as Key[]).map((k) => `[${k}]\n${LINES[k].say}`).join('\n\n')}\n`);

// ---- 3. the slides ----
const pack = loadPack(resolveStyles()[0]!);
const slide = (s: Parameters<typeof slideHtml>[1]) => slideHtml(pack, s);
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
// the opening names the product next to the real launcher: a screenshot of the live site, taken now (16:9)
const hero = join(TMP, 'hero.png');
{
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 810 }, colorScheme: 'dark' });
  await p.goto(BASE);
  await p.locator('a.card oss-decay').nth(2).waitFor(WAIT);
  await p.waitForTimeout(3000);
  await p.screenshot({ path: hero });
  await b.close();
}
const TITLE = slide({
  kind: 'title',
  eyebrow: 'Kiroween 2026 · Skeleton Crew',
  title: 'Ossuary',
  lead: 'One skeleton for everything that expires. Each app is one JSON file; raise your own in seconds.',
  chips: ['Checks 264 US recalls, writes your claim', 'One bone.json raises any app', 'Built by a Kiro agent, spec first'],
  image: `data:image/png;base64,${readFileSync(hero).toString('base64')}`,
});
const SPEC = slide({
  kind: 'statement',
  eyebrow: 'The skeleton',
  title: 'Every app is one bone.json.',
  accent: 'one bone.json.',
  lead: 'Fields, lifespans, warning stages and a theme. The core holds no domain words: a boundary test fails if it ever says "food".',
});
const OUTRO = slide({
  eyebrow: 'Fork it',
  title: 'Ossuary',
  lead: 'One skeleton for everything that expires. Open source, MIT.',
  cards: [
    { kicker: 'Live demo', title: 'Three apps', body: 'Warranty Wraith, Pantry Reaper and Library Lich. No account, offline after the first visit.' },
    { kicker: 'Raise your own', title: 'One bone.json', body: 'Type a thing that expires on the launcher and press Raise it.' },
    { kicker: 'Built with Kiro', title: `${SHARE}% by Kiro`, body: `${specs.length} specs, a custom agent with hooks and walls, ${builderRuns.length} logged builds.` },
  ],
  links: [`Live: ${SHOWN.replace(/\/$/, '')}`, 'Code: github.com/chrisbuildsonline/ossuary'],
});

// the Kiro scene: what is in the repo, read now. Left: the .kiro tree; right: a terminal with four panes that window.step(n)
// switches: 1 the bone-builder runs, 2 the bone-forge scaffold run, 3 the hook counts, 4 the walls, the refusals and the share.
function kiroSlide(): string {
  const ls = (d: string) => readdirSync(join(kiroDir, d)).sort();
  const tree = [
    ['d', '.kiro/', ''],
    ['d', `  specs/  (${specs.length})`, 's1'], ...specs.map((s) => ['f', `    ${s}/`, 's1']),
    ['d', '  steering/', 's1'], ['f', `    ${steering.join('  ')}`, 's1'],
    ['d', '  agents/', 's3 s4'], ...ls('agents').map((s) => ['f', `    ${s}`, 's3 s4']),
    ['d', '  settings/', 's2'], ...ls('settings').map((s) => ['f', `    ${s}  (bone-forge MCP)`, 's2']),
    ['d', '  hooks/  (IDE, on save)', ''], ['f', `    ${ls('hooks').length} hooks`, ''],
    ['d', 'docs/kiro-runs/', 's1 s2 s3'], ['f', `    ${runs.length} runs, unedited`, 's1 s2'], ['f', '    hook-log.txt', 's3'],
  ].map(([kind, name, group]) => `<div class="t ${kind} ${group}">${esc(name!)}</div>`).join('');

  const hours = builderRuns.reduce((s, f) => s + Number(header(runText(f), 'exit code').match(/duration: ([\d.]+) s/)?.[1] ?? 0), 0) / 3600;
  const runRows = builderRuns.map((f) => {
    const t = runText(f);
    const secs = Number(header(t, 'exit code').match(/duration: ([\d.]+) s/)?.[1] ?? 0);
    const code = header(t, 'exit code').match(/^(\d+)/)?.[1] ?? '?';
    return `<div class="row"><span class="nm">${esc(f.replace(/\.txt$/, ''))}</span><span class="dim">--agent bone-builder</span><span class="${code === '0' ? 'ok' : 'bad'}">exit ${code}</span><span class="dim">${Math.round(secs / 60)} min</span></div>`;
  }).join('');

  const sc = scaffold.split('\n');
  const cmd = header(scaffold, 'command');
  const calls = sc.filter((l) => l.startsWith('[tool] Running: @bone-forge/'));
  // what each tool returned, as the run reports it: the tool's name and the first quoted value on its line
  const results = sc.filter((l) => /^\*\*(validate_spec|scaffold_app|preview_countdown)\*\*/.test(l)).map((l) => `→ ${l.match(/^\*\*(\w+)\*\*/)![1]}: ${l.match(/`([^`]+)`/)?.[1] ?? ''}`);
  if (results.length !== 3 || results.some((r) => r.endsWith(': '))) throw new Error('scaffold-passport-keeper.txt no longer reports the three tool results');

  const tail = hookLog.slice(-7);
  const hooksJson = Object.keys(agent.hooks).map((k) => `  "${k}": [{ "command": "printf '%s ${k} ...' >> docs/kiro-runs/hook-log.txt" }]`).join(',\n');
  const examples = [...new Set(refused.map((r) => (r.length > 44 ? `${r.slice(0, 43)}…` : r)))].sort((a, b) => a.length - b.length).slice(0, 5);
  const t = pack.theme;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box}
html,body{margin:0;width:1280px;height:720px;overflow:hidden;background:radial-gradient(800px 560px at 88% 8%,${t.accent}44,transparent 62%),#181512;color:#F6F2EB;font:16px/1.4 ${t.sansFont}}
@keyframes pop{from{opacity:0;transform:translateY(10px) scale(.96)}to{opacity:1;transform:none}}
.ribbon{position:absolute;top:28px;left:36px;background:#F6F2EB;color:#181512;font:700 12px/1 ${t.sansFont};letter-spacing:.16em;text-transform:uppercase;padding:8px 12px;border-radius:999px;animation:pop .4s cubic-bezier(.16,1,.3,1) both}
h1{position:absolute;left:36px;top:62px;margin:0;font:400 46px/1 ${t.displayFont};animation:pop .6s cubic-bezier(.16,1,.3,1) .1s both}
h1 em{color:#E8875F}
.tree{position:absolute;left:36px;top:132px;width:330px;height:560px;padding:14px 16px;border-radius:16px;background:#221E1A;box-shadow:0 0 0 1px rgba(255,255,255,.06);font:500 12.5px/17px ${t.monoFont};animation:pop .5s cubic-bezier(.16,1,.3,1) .2s both;overflow:hidden}
.tree .t{white-space:pre;color:#8F867B;transition:color .4s,background .4s;border-radius:4px;overflow:hidden;text-overflow:ellipsis}
.tree .d{color:#C9BFB3;font-weight:700}
body[data-step="1"] .tree .s1,body[data-step="2"] .tree .s2,body[data-step="3"] .tree .s3,body[data-step="4"] .tree .s4{color:#F6F2EB;background:rgba(232,135,95,.16)}
.term{position:absolute;left:386px;top:132px;right:36px;height:560px;border-radius:16px;overflow:hidden;background:#0F0D0B;box-shadow:0 0 0 1px rgba(255,255,255,.08),0 30px 60px rgba(0,0,0,.45);animation:pop .5s cubic-bezier(.16,1,.3,1) .3s both}
.bar{height:38px;display:flex;align-items:center;gap:8px;padding:0 14px;background:#1C1916;border-bottom:1px solid #2A2520;font:600 13px/1 ${t.monoFont};color:#A89F94}
.bar i{width:11px;height:11px;border-radius:50%}
.bar span{margin-left:10px}
.pane{position:absolute;left:0;right:0;top:38px;bottom:0;padding:16px 20px;font:500 14px/20px ${t.monoFont};opacity:0;transition:opacity .45s}
body[data-step="1"] .p1,body[data-step="2"] .p2,body[data-step="3"] .p3,body[data-step="4"] .p4{opacity:1}
.ok{color:#7FD1A8!important;font-weight:700}.bad{color:#FF8A6B!important;font-weight:700}.dim{color:#8F867B}.hl{color:#E8C48F}
.lab{display:inline-block;margin-bottom:12px;background:rgba(232,135,95,.16);color:#F3B89F;font:700 11px/1 ${t.sansFont};letter-spacing:.12em;text-transform:uppercase;padding:7px 10px;border-radius:999px}
.p1 .row{display:grid;grid-template-columns:200px 1fr 70px 70px;gap:10px;font-size:13.5px;line-height:21.5px;white-space:nowrap}
.p1 .nm{color:#F6F2EB}
.p2 div,.p3 div,.p4 div{white-space:pre-wrap}
.p2 .cmd{color:#C9BFB3;margin-bottom:14px}.p2 .call{color:#7FD1A8;font-weight:700;font-size:16px;line-height:26px}.p2 .res{margin-top:14px;color:#E8C48F;line-height:24px}
.tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin:4px 0 18px}
.tile{background:#1C1916;border-radius:14px;padding:16px 18px;box-shadow:0 0 0 1px rgba(255,255,255,.06)}
.tile b{display:block;font:400 56px/1 ${t.displayFont};color:#F6F2EB}.tile span{display:block;margin-top:8px;font:700 12px/1 ${t.monoFont};color:#E8C48F}
.p3 pre,.p4 pre{margin:0;font:inherit;color:#C9BFB3;font-size:13px;line-height:19px;white-space:pre}
.p4 .cols{display:grid;grid-template-columns:1fr 1fr;gap:18px}
.box{padding:14px 16px;border-radius:12px;background:rgba(255,138,107,.08);box-shadow:0 0 0 1px rgba(255,138,107,.3)}
.box p{margin:0 0 8px;color:#C9BFB3;font:700 11px/1 ${t.sansFont};letter-spacing:.12em;text-transform:uppercase}
.box div{font-size:12.5px;line-height:18px;margin-bottom:4px}
.share{margin-top:18px;display:flex;align-items:baseline;gap:16px;padding:14px 18px;border-radius:14px;background:#1C1916;box-shadow:0 0 0 1px rgba(255,255,255,.06)}
.share b{font:400 64px/1 ${t.displayFont};color:#E8875F}.share span{color:#C9BFB3;font-size:14px;line-height:20px}
</style></head><body data-step="1">
<div class="ribbon">Built with Kiro</div>
<h1>A Kiro agent built it, <em>spec first</em>.</h1>
<div class="tree">${tree}</div>
<div class="term"><div class="bar"><i style="background:#FF5F57"></i><i style="background:#FEBC2E"></i><i style="background:#28C840"></i><span id="file">docs/kiro-runs/</span></div>
<div class="pane p1"><div class="lab">${builderRuns.length} runs by bone-builder · ${hours.toFixed(1)} hours of building</div>${runRows}</div>
<div class="pane p2"><div class="lab">Kiro calls its own MCP server</div><div class="cmd"><span class="dim"># command:</span> ${esc(cmd)}</div>${calls.map((c) => `<div class="call">${esc(c)}</div>`).join('')}<div class="res">${results.map((r) => esc(r)).join('\n')}</div></div>
<div class="pane p3"><div class="lab">Agent hooks that fire, counted in hook-log.txt</div>
<div class="tiles"><div class="tile"><b>${HOOKS.userPromptSubmit}</b><span>userPromptSubmit</span></div><div class="tile"><b>${HOOKS.postToolUse.toLocaleString('en-US')}</b><span>postToolUse</span></div><div class="tile"><b>${HOOKS.stop}</b><span>stop</span></div></div>
<pre><span class="dim">// .kiro/agents/bone-builder.json</span>\n"hooks": {\n${esc(hooksJson)}\n}\n\n<span class="dim">// docs/kiro-runs/hook-log.txt (last lines)</span>\n${tail.map((l) => esc(l)).join('\n')}</pre></div>
<div class="pane p4"><div class="lab">The walls</div><div class="cols"><pre><span class="dim">// bone-builder.json</span>\n"allowedCommands": [\n${allowed.map((c) => `  <b class="ok">"${esc(c)}"</b>`).join(',\n')}\n],\n"deniedPaths": [\n${agent.toolsSettings.write.deniedPaths.slice(0, 5).map((p) => `  "${esc(p)}"`).join(',\n')},\n  ...\n]</pre>
<div class="box"><p>${refused.length} commands refused, in the logs</p>${examples.map((e) => `<div class="bad">✕ ${esc(e)}</div>`).join('')}</div></div>
<div class="share"><b>${SHARE}%</b><span>of the repo's lines are Kiro's by git blame: ${esc(SHARE_LINE)}<br><span class="dim">bun run kiro:share, run before this recording</span></span></div></div>
</div>
<script>
const files = { 1: 'docs/kiro-runs/', 2: 'docs/kiro-runs/scaffold-passport-keeper.txt', 3: 'docs/kiro-runs/hook-log.txt', 4: '.kiro/agents/bone-builder.json' };
window.step = (n) => { document.body.dataset.step = String(n); document.getElementById('file').textContent = files[n]; };
</script></body></html>`;
}
const KIRO = kiroSlide();

// --slides: a still of each slide (the Kiro one at each step) in out/slides, to check the layout without filming
if (process.argv.includes('--slides')) {
  const dir = join(OUT, 'slides');
  mkdirSync(dir, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  for (const [n, html] of Object.entries({ TITLE, SPEC, OUTRO, KIRO })) {
    await p.setContent(html, { waitUntil: 'load' });
    await p.waitForTimeout(3500);
    await p.screenshot({ path: join(dir, `${n}.png`) });
    if (n === 'KIRO') {
      for (const step of [2, 3, 4]) {
        await p.evaluate((n) => (window as unknown as { step: (n: number) => void }).step(n), step);
        await p.waitForTimeout(700);
        await p.screenshot({ path: join(dir, `KIRO-${step}.png`) });
      }
    }
  }
  await b.close();
  console.log(`slides: ${dir}`);
  process.exit(0);
}

// ---- 4. the voice: Chris's American clone (speak.py), one model load for every missing line, cached by text ----
async function speakAll(): Promise<Record<Key, Clip>> {
  mkdirSync(VOICE_DIR, { recursive: true });
  const jobs = (Object.keys(LINES) as Key[]).map((key) => {
    const text = LINES[key].say;
    const hash = createHash('sha1').update(`american|sentence|seam2|${text}`).digest('hex').slice(0, 16);
    return { key, text, out: join(VOICE_DIR, `${key}-${hash}.wav`) };
  });
  const missing = jobs.filter((j) => !existsSync(j.out));
  if (missing.length) {
    console.log(`voice clone: ${missing.length} line(s) to speak`);
    const list = join(TMP, 'lines.json');
    writeFileSync(list, JSON.stringify(missing.map(({ text, out }) => ({ text, out }))));
    const p = Bun.spawn([SPEAK, SPEAK_SCRIPT, '--profile', 'american', '--chunk', 'sentence', '--batch', list], { stdout: 'inherit', stderr: 'inherit' });
    if (await p.exited) throw new Error('the American voice clone (speak.py) failed');
  }
  const clips = {} as Record<Key, Clip>;
  const log: string[] = [];
  for (const job of jobs) {
    if (!existsSync(job.out)) throw new Error(`speak.py wrote no ${job.out}`);
    // paced a little brisker, rumble cut, and levelled so no line jumps out or sinks under the music
    const ready = join(TMP, `${job.key}-voice.wav`);
    const pace = 'highpass=f=70,atempo=1.1';
    const gain = (VOICE_LUFS - lufs(job.out, pace)).toFixed(2);
    const done = Bun.spawnSync(['ffmpeg', '-y', '-v', 'error', '-i', job.out, '-af', `${pace},volume=${gain}dB,aresample=48000`, '-c:a', 'pcm_f32le', ready]);
    if (done.exitCode) throw new Error(`could not level ${job.key}: ${done.stderr.toString()}`);
    clips[job.key] = { file: ready, ms: durationMs(ready) };
    log.push(`[${job.key}] ${(clips[job.key].ms / 1000).toFixed(1)} s  ${gain} dB  speak.py --profile american -> ${job.out}\n  "${job.text}"`);
  }
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'demo-narration.txt'), `${log.join('\n\n')}\n`);
  return clips;
}
const N = await speakAll();
console.log(`narration: ${(Object.values(N).reduce((s, c) => s + c.ms, 0) / 1000).toFixed(1)} s of voice (see out/demo-narration.txt)`);
if (process.argv.includes('--voice-only')) process.exit(0);

// ---- 5. filming, on the 1920x1080 stage: the live site runs in the browser window's iframe ----
const clips: { file: string; at: number }[] = [];
const cuts: { from: number; to: number }[] = [];
const REC = join(TMP, 'rec');
mkdirSync(REC, { recursive: true });
let endMs = 0;
let t0 = 0;
let frames: Frame[] = [];
let browser: Browser | undefined;
try {
  // the full Chromium build in its new headless mode: the headless shell refuses notifications even when granted
  browser = await chromium.launch({ channel: 'chromium' });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, colorScheme: 'dark', acceptDownloads: true });
  await context.grantPermissions(['notifications', 'clipboard-read', 'clipboard-write'], { origin: ORIGIN });
  // every notification the apps send is reported here, so the caption can quote the one that really fired
  const notes: { title: string; body: string }[] = [];
  await context.exposeBinding('__demoNote', (_source, title: string, body: string) => { notes.push({ title, body }); });
  await context.addInitScript(() => {
    const w = window as unknown as { __demoNote: (t: string, b: string) => void; Notification?: typeof Notification; ServiceWorkerRegistration?: typeof ServiceWorkerRegistration };
    if (w.ServiceWorkerRegistration) {
      const show = w.ServiceWorkerRegistration.prototype.showNotification;
      w.ServiceWorkerRegistration.prototype.showNotification = function (title: string, options?: NotificationOptions) {
        w.__demoNote(title, options?.body ?? '');
        return show.call(this, title, options);
      };
    }
    if (w.Notification) {
      w.Notification = new Proxy(w.Notification, { construct(target, args: [string, NotificationOptions?]) { w.__demoNote(args[0], args[1]?.body ?? ''); return new target(...args); } });
    }
  });
  const page: Page = await context.newPage();
  // the stage is served at a made-up path of the site itself: an app framed by an opaque about:blank page gets no
  // storage, so the first-visit samples would never be added. Same origin, the apps run as they do for a visitor.
  const stageUrl = `${BASE}__demo-stage.html`;
  await page.route(stageUrl, (r) => r.fulfill({ contentType: 'text/html', body: stageHtml(pack, { url: SHOWN.replace(/\/$/, '') }) }));
  await page.goto(stageUrl, { waitUntil: 'load' });
  // between two pages the window shows its own background: the crypt's near-black, not a white flash
  // and a long address stays on one line in the URL bar
  await page.addStyleTag({ content: '#app{background:#0d0f14}.url{width:560px}#url{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' });
  const app = page.frameLocator('#app');
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  const stopRec = await startScreencast(page, REC);
  t0 = Date.now();
  const now = () => Date.now() - t0;
  let onSlide = true;

  const stage = (fn: string, ...args: unknown[]) =>
    page.evaluate(({ fn, args }) => (window as unknown as { stage: Record<string, (...a: unknown[]) => unknown> }).stage[fn](...args), { fn, args });
  /** Plays a line. Each step runs at its share of the line (0..1); the line always plays out in full. */
  async function narrate(key: Key, steps: [number, () => Promise<unknown>][] = [], tail = 300, cap?: string) {
    const c = N[key];
    const line = LINES[key] as { cap?: string; step?: string };
    const at = now();
    clips.push({ file: c.file, at });
    if (!onSlide && line.cap) await stage('caption', cap ?? line.cap, line.step ?? '');
    for (const [share, fn] of steps) {
      await Bun.sleep(Math.max(0, at + c.ms * share - now()));
      await fn();
    }
    await Bun.sleep(Math.max(0, c.ms - (now() - at)) + tail);
  }
  /** A wait on the network with no voice playing: everything but `keep` ms of it is cut from the video. */
  async function waitCut<T>(fn: () => Promise<T>, keep = 1000): Promise<T> {
    const a = now();
    const r = await fn();
    const b = now();
    if (b - a > keep + 600) cuts.push({ from: a + keep / 2, to: b - keep / 2 });
    return r;
  }
  async function show(html: string) {
    onSlide = true;
    await stage('slide', html);
  }
  /** Points the browser window at a page of the site (behind a slide or in view). */
  async function openApp(path: string) {
    await page.locator('#app').evaluate((f: HTMLIFrameElement, u) => { f.src = u; }, BASE + path);
    await stage('url', (SHOWN + path).replace(/\/$/, ''));
  }
  async function enterApp() { // the window rises in while the next line starts
    onSlide = false;
    await stage('unslide');
  }
  /** Zooms the window onto an element (its on-screen part); null goes back to the whole window. */
  async function focus(loc: Locator | null, max = 2) {
    const r = loc
      ? await loc.evaluate((el) => {
        const b = el.getBoundingClientRect();
        const x = Math.max(0, b.left), y = Math.max(0, b.top);
        return { x, y, w: Math.min(innerWidth, b.right) - x, h: Math.min(innerHeight, b.bottom) - y };
      })
      : null;
    await stage('focus', r, max);
    await Bun.sleep(ZOOM_MS);
  }
  async function pointAt(loc: Locator) {
    const b = await loc.boundingBox();
    if (!b) throw new Error('the cursor cannot point at an element that is not on screen');
    await stage('cursor', b.x + b.width / 2, b.y + b.height / 2);
    await Bun.sleep(850);
  }
  async function clickOn(loc: Locator) {
    await pointAt(loc);
    await stage('click');
    await loc.click();
  }
  const scrollPage = async (top: number) => {
    await app.locator('html').evaluate((_, top) => window.scrollTo({ top, behavior: 'smooth' }), top);
    await Bun.sleep(800);
  };
  const scrollTo = async (loc: Locator, block: ScrollLogicalPosition = 'start') => {
    await loc.evaluate((el, block) => el.scrollIntoView({ behavior: 'smooth', block }), block);
    await Bun.sleep(800);
  };
  const launcherReady = () => app.locator('a.card oss-decay').nth(2).waitFor(WAIT);

  // -- title card; the launcher loads behind it --
  await show(TITLE);
  await Bun.sleep(600);
  await openApp('');
  await narrate('title');
  await launcherReady();

  // -- the launcher: live decay, the recall teaser --
  await enterApp();
  const cards = app.locator('a.card');
  const wraithCard = app.getByRole('link', { name: 'Warranty Wraith', exact: true });
  await wraithCard.locator('.teaser').filter({ hasText: 'Checks 264 recalls · writes your claim' }).waitFor(WAIT);
  await narrate('launcher', [
    [0.0, () => scrollPage(110)],
    [0.12, () => focus(cards.first().locator('..'), 1.6)],
    [shareOf('launcher', 'Warranty Wraith'), async () => {
      await focus(wraithCard, 2);
      await pointAt(wraithCard.locator('.teaser'));
    }],
  ]);

  // -- Warranty Wraith: the recalled swing --
  await focus(null);
  await clickOn(wraithCard);
  await stage('url', `${SHOWN}warranty-wraith`);
  const swing = app.locator('oss-item', { hasText: 'Harkla sensory swing' }).first();
  await waitCut(() => swing.waitFor(WAIT));
  await app.getByText('Noise-cancelling headphones return window ends tomorrow').first().waitFor(WAIT);
  const detail = app.locator('.ww-detail');
  const banner = detail.locator('oss-banner').getByRole('status');
  await narrate('wraith', [
    [0.0, async () => {
      await scrollTo(swing, 'center');
      await focus(swing, 2.2);
      await pointAt(swing.getByText('Recall', { exact: true }).first());
    }],
    [shareOf('wraith', 'It matches'), async () => {
      await focus(null);
      await clickOn(swing);
      await banner.filter({ hasText: 'CPSC 27060' }).filter({ hasText: 'ceiling hook can separate' }).waitFor(WAIT);
      await Bun.sleep(300);
      await focus(detail.locator('oss-banner'), 1.9);
    }],
  ]);

  // -- the claim sheet: the recall remedy, Copy, Email, Add to calendar --
  const claimSheet = app.getByRole('dialog', { name: 'Recall remedy request' });
  await narrate('claim', [
    [0.0, async () => {
      await focus(null);
      await clickOn(detail.getByRole('button', { name: 'Claim reminder' }));
      await claimSheet.getByText(/may be covered by CPSC recall 27060/).waitFor(WAIT);
      await claimSheet.getByText(/Please provide the remedy the notice states: a repair\./).waitFor(WAIT);
      await focus(claimSheet, 1.7);
    }],
    [shareOf('claim', 'I can copy'), async () => {
      await clickOn(claimSheet.getByRole('button', { name: 'Copy' }));
      await claimSheet.getByRole('status').filter({ hasText: 'Copied' }).waitFor(WAIT);
    }],
    [shareOf('claim', 'email it'), () => pointAt(claimSheet.getByRole('link', { name: 'Email' }))],
    [shareOf('claim', 'put it in'), async () => {
      const saved = page.waitForEvent('download', WAIT);
      await clickOn(claimSheet.getByRole('button', { name: 'Add to calendar' }));
      if ((await saved).suggestedFilename() !== 'warranty-wraith-claim.ics') throw new Error('Add to calendar saved no claim file');
    }],
  ]);

  // -- Return it, on the headphones still inside their return window --
  const returnSheet = app.getByRole('dialog', { name: 'Return it' });
  await narrate('returnit', [
    [0.0, async () => {
      await focus(null);
      await page.keyboard.press('Escape');
      await claimSheet.waitFor({ state: 'hidden', ...WAIT });
      await clickOn(app.getByText('All purchases').first());
      const phones = app.locator('oss-item', { hasText: 'Noise-cancelling headphones' }).first();
      await phones.waitFor(WAIT);
      await app.locator('html').evaluate(() => window.scrollTo({ top: 0 }));
      await clickOn(phones);
      await detail.getByRole('heading', { level: 1, name: 'Noise-cancelling headphones' }).waitFor(WAIT);
      await clickOn(detail.getByRole('button', { name: 'Claim reminder' }));
      await returnSheet.getByText(/I would like to return my Noise-cancelling headphones/).waitFor(WAIT);
      await returnSheet.getByText(/Please let me know how to send it back/).waitFor(WAIT);
      await focus(returnSheet, 1.7);
    }],
  ]);

  // -- Warn me: the permission is granted in the context, and the first warning goes at once --
  const bell = app.locator('oss-alerts');
  await focus(null);
  await page.keyboard.press('Escape');
  await returnSheet.waitFor({ state: 'hidden', ...WAIT });
  await bell.getByText('Warn me').waitFor(WAIT);
  const sent = notes.length;
  let quoted = '';
  await narrate('warn', [
    [0.02, () => focus(bell, 1.6)],
    [0.12, async () => {
      await clickOn(bell.getByRole('button'));
      await bell.getByText('Warnings on').first().waitFor(WAIT);
      for (let i = 0; notes.length === sent; i++) {
        if (i > 50) throw new Error('Warn me turned on, but no notification was sent');
        await Bun.sleep(100);
      }
      const note = notes[sent]!;
      if (!/Noise-cancelling headphones/.test(note.title) || !/Last days/.test(note.body)) throw new Error(`the narration says the headphones' last days; the notification was ${JSON.stringify(note)}`);
      quoted = `Sent at once: “${note.title}. ${note.body}”`;
      await stage('caption', quoted, LINES.warn.step);
      await bell.hover(); // the hint under the bell shows the on-state and its limits
    }],
  ], 600);
  if (!quoted) throw new Error('no notification was quoted');

  // -- the bone spec, while the launcher loads behind --
  await show(SPEC);
  const behind = Bun.sleep(800).then(() => openApp(''));
  await narrate('spec');
  await behind;
  await launcherReady();

  // -- raise from the launcher hero --
  await enterApp();
  const nameBox = app.getByLabel('Name a thing that expires');
  await narrate('hero', [
    [0.0, async () => {
      await scrollPage(200);
      await focus(nameBox.locator('..').locator('..'), 1.8);
      await clickOn(nameBox);
      await nameBox.pressSequentially(RAISED, { delay: 110 });
    }],
    [0.82, async () => {
      await clickOn(app.getByRole('button', { name: 'Raise it' }));
      await stage('focus', null);
    }],
  ], 0);
  const frame = app.locator('.frame');
  const check = (key: string) => app.locator(`.check[data-check="${key}"][data-state="ok"]`);
  await narrate('finale', [
    [0.0, async () => {
      await stage('url', `${SHOWN}summon.html`);
      await stage('hideCursor');
    }],
    [shareOf('finale', 'Three checks'), async () => {
      await frame.and(app.locator('[data-state="running"]')).waitFor(WAIT);
      for (const key of ['valid', 'boundary', 'engine']) await check(key).waitFor(WAIT);
      await check('boundary').getByText(/\b0 core files mention smoke/).waitFor(WAIT);
      await scrollTo(app.locator('.check').first(), 'center');
      await focus(app.locator('.check').first().locator('..'), 1.9);
    }],
  ]);

  // -- the share link and the app on its own page --
  const shareButton = app.getByRole('button', { name: 'Copy share link' });
  await narrate('share', [
    [0.0, async () => {
      await focus(null);
      await scrollTo(shareButton, 'center');
      await clickOn(shareButton);
      await app.getByText('Link copied').first().waitFor(WAIT);
      const link = await page.evaluate(() => navigator.clipboard.readText()).catch((e: Error) => `(clipboard not readable: ${e.message})`);
      if (!/\/summon\.html#spec=z\.[\w-]+$/.test(link)) console.log(`check by hand: Copy share link copied ${link}`);
      await focus(shareButton.locator('..').locator('..'), 1.8);
    }],
    [shareOf('share', 'Open full screen'), async () => {
      await focus(null);
      const full = app.getByRole('link', { name: 'Open full screen' });
      await scrollTo(full, 'center');
      await clickOn(full);
      await stage('url', `${SHOWN}summoned.html?app=smoke-alarm`);
      await app.locator('oss-item').first().waitFor(WAIT);
    }],
  ], 900);

  // -- Kiro, outro --
  await show(KIRO);
  const blank = Bun.sleep(800).then(() => page.locator('#app').evaluate((f: HTMLIFrameElement) => { f.src = 'about:blank'; }));
  const kiroStep = (n: number) => page.frameLocator('#slide').locator('body').evaluate((_, n) => (window as unknown as { step: (n: number) => void }).step(n), n);
  await narrate('kiro', [
    [shareOf('kiro', 'In one run'), () => kiroStep(2)],
    [shareOf('kiro', "The agent's hooks"), () => kiroStep(3)],
    [shareOf('kiro', 'It may run five'), () => kiroStep(4)],
  ], 500);
  await blank;
  await show(OUTRO);
  await narrate('outro');
  await Bun.sleep(1000);

  if (errors.length) console.log(`the page logged errors while filming (check the shot):\n${errors.join('\n')}`);
  endMs = now();
  frames = await stopRec();
  console.log(`${frames.length} frames; notification quoted: ${quoted}`);
} finally {
  await browser?.close().catch(() => undefined);
}

// ---- 6. what filming leaves for the edit (out/stems): the whole take, the cut spans, every line and where it starts ----
// the cut spans on whole frames, so the picture Concat cuts and the voice laid here agree to the frame
const cutSecs = cuts.map((c) => ({ from: Math.round((c.from / 1000) * 30) / 30, to: Math.round((c.to / 1000) * 30) / 30 }));
const cutBefore = (sec: number) => cutSecs.filter((c) => c.to <= sec).reduce((s, c) => s + (c.to - c.from), 0);
for (const c of clips) if (cutSecs.some((k) => c.at / 1000 > k.from && c.at / 1000 < k.to)) throw new Error('a voice line starts inside a cut');
rmSync(STEMS, { recursive: true, force: true });
mkdirSync(join(STEMS, 'voice'), { recursive: true });
const list = join(TMP, 'frames.txt');
const taken = writeConcat(frames, { t0, endMs, fps: 30, file: list });
const pic = Bun.spawnSync(['ffmpeg', '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-vf', 'fps=30,scale=1920:1080:out_range=tv,format=yuv420p',
  '-t', taken.toFixed(3), '-an', '-c:v', 'libx264', '-crf', '16', '-preset', 'medium', '-g', '30', join(STEMS, 'capture.mp4')], { stderr: 'inherit' });
if (pic.exitCode) throw new Error('ffmpeg could not encode the capture');
const keys = Object.keys(LINES) as Key[];
const lines = clips.map((c, i) => {
  const line = keys.find((k) => N[k].file === c.file) ?? `line${i}`;
  const file = join('voice', `${String(i + 1).padStart(2, '0')}-${line}.wav`);
  copyFileSync(c.file, join(STEMS, file));
  return { line, file, at: Math.round((c.at / 1000 - cutBefore(c.at / 1000)) * 1000) / 1000 };
});
const seconds = taken - cutBefore(Infinity);
const lay = lines.map((l, i) => `[${i}:a]adelay=${Math.round(l.at * 1000)}|${Math.round(l.at * 1000)},aformat=channel_layouts=stereo[a${i}]`).join(';')
  + `;${lines.map((_, i) => `[a${i}]`).join('')}amix=inputs=${lines.length}:normalize=0[v]`;
const vo = Bun.spawnSync(['ffmpeg', '-y', '-v', 'error', ...lines.flatMap((l) => ['-i', join(STEMS, l.file)]), '-filter_complex', lay, '-map', '[v]',
  '-t', seconds.toFixed(3), '-ar', '48000', '-c:a', 'pcm_f32le', join(STEMS, 'voice.wav')], { stderr: 'inherit' });
if (vo.exitCode) throw new Error('ffmpeg could not lay the voice track');
writeFileSync(join(STEMS, 'edit.json'), `${JSON.stringify({ seconds, cuts: cutSecs, lines } satisfies Edit, null, 2)}\n`);
console.log(`take ${taken.toFixed(1)} s; ${cutSecs.length} network wait(s) to cut, ${cutBefore(Infinity).toFixed(1)} s; the edit is ${seconds.toFixed(1)} s`);
await finish();
