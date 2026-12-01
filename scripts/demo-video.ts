// Records the Devpost demo video (2 to 3 min) in the story-cards look, narrated by Chris's American voice clone over an
// original music bed. Every product shot is the live site (or OSSUARY_URL), driven by Playwright inside a browser
// window on the demo-styles stage (1080p, moving cursor, zoom onto what the voice is about), in a fresh profile so each
// app opens with its first-visit samples:
// the launcher, Pantry Reaper's chicken dying today and its "why this date" trace moving with the freezer, then
// "Raise a new app": a typed name, Raise it, the ritual and its three checks, and the raised app taking a real item.
// The Kiro scene is a terminal slide built from what is in the repo: .kiro/, a docs/kiro-runs transcript and the
// bone-builder agent's allowlists, read from the files at render time.
// Needs bun, the voice-clone venv, ffmpeg/ffprobe and Playwright's chromium. Run from the repo root:
// bun run demo:video -> out/ossuary-demo.mp4 (plus out/demo-narration.txt with the timings; docs/demo-narration.txt
// keeps the words)
// --voice-only: speak and level the lines, nothing else
// --remix: new music and a new edit from what is already in out/stems, no filming
// The edit is made in Concat (the user's editor) when it is installed: picture, voice and music on their own lanes.
import { chromium, type Browser, type Locator, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
const SPEAK_SCRIPT = [process.env.SPEAK_SCRIPT, '/home/chris/projects/AI Influencer/voice-clone/scripts/speak.py', '/home/chris/projects/cjintheloop/material/data/voice-clone/scripts/speak.py']
  .find((p) => p && existsSync(p)) ?? '/home/chris/projects/AI Influencer/voice-clone/scripts/speak.py';
const BASE = (process.env.OSSUARY_URL || 'https://chrisbuildsonline.github.io/ossuary/').replace(/\/?$/, '/');
const SHOWN = BASE.replace(/^https?:\/\//, '');
const WAIT = { timeout: 30_000 };
const MIN_SECS = 120;
const MAX_SECS = 178;
const VOICE_LUFS = -16; // every line is levelled to this before the mix
const BED_UNDER = Number(process.env.DEMO_MUSIC_UNDER_DB || 14); // the music sits this many dB (LUFS) under the voice, steady
const ZOOM_MS = 1150; // the stage's zoom transition, plus a frame
const REMIX = process.argv.includes('--remix');
const STEMS = join(OUT, 'stems');
const out = join(OUT, 'ossuary-demo.mp4');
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
        name: `Ossuary demo ${stamp}`, capture, cuts: edit.cuts, music, output: cut,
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
      '-map', '[v]', '-map', '[a]', '-t', edit.seconds.toFixed(3), '-c:v', 'libx264', '-crf', '17', '-preset', 'slow', '-c:a', 'pcm_f32le', '-f', 'mov', cut], { stderr: 'inherit' });
    if (ff.exitCode) throw new Error('ffmpeg could not cut the video');
  }
  // the finished file: the edit's sound to -15 LUFS (YouTube plays it at about that), peaks under -1 dBFS, picture untouched
  const ff = Bun.spawnSync(['ffmpeg', '-y', '-v', 'error', '-i', cut, '-map', '0:v', '-map', '0:a',
    '-af', `volume=${(-15 - lufs(cut)).toFixed(2)}dB,alimiter=limit=0.89:attack=5:release=60:level=false`,
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out], { stderr: 'inherit' });
  if (ff.exitCode) throw new Error('ffmpeg could not write the video');

  const probe = JSON.parse(Bun.spawnSync(['ffprobe', '-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', out]).stdout.toString());
  const v = probe.streams.find((s: { codec_type: string }) => s.codec_type === 'video');
  const a = probe.streams.find((s: { codec_type: string }) => s.codec_type === 'audio');
  const dur = Number(probe.format.duration);
  const failures = [
    v?.width !== 1920 && `width ${v?.width}`,
    v?.height !== 1080 && `height ${v?.height}`,
    v?.codec_name !== 'h264' && `video codec ${v?.codec_name}`,
    !a && 'no audio stream',
    a?.channels !== 2 && `audio channels ${a?.channels}`,
    Math.abs(dur - edit.seconds) > 0.5 && `duration ${dur.toFixed(2)} s, the edit is ${edit.seconds.toFixed(2)} s`,
    !(dur >= MIN_SECS && dur <= MAX_SECS) && `duration ${dur.toFixed(1)} s, wanted ${MIN_SECS} to ${MAX_SECS}`,
  ].filter(Boolean);
  if (failures.length) { console.error(`demo video failed: ${failures.join('; ')}`); process.exit(1); }
  console.log(`demo video: ${out} (${v.width}x${v.height} ${v.codec_name}, ${a.codec_name} audio, ${dur.toFixed(1)} s, ${lufs(out).toFixed(1)} LUFS)`);
  console.log(project ? `edited in Concat: ${project} (music on its own lane, ${BED_UNDER} dB under the voice)` : `cut with ffmpeg; tracks in ${STEMS}`);
}
if (REMIX) {
  await finish();
  process.exit(0);
}

// ---- 1. the words. `say` is what the voice reads (spelled for the ear); `cap` is the short lower-third line ----
const LINES = {
  title: {
    say: 'Your passport expired last spring, and nothing warned you. The milk went off on Tuesday. Everything you own has a clock on it. Ossuary is one skeleton for all of it. Describe a lifespan in one JSON file, and it raises a working countdown app.',
  },
  launcher: {
    say: 'This is the live site. Three apps on one skeleton: food, warranties and library loans. Each one is built from its own bone spec.',
    cap: 'Three apps, one skeleton, one bone spec each',
    step: '01 Launcher',
  },
  pantry: {
    say: 'Pantry Reaper counts down food, with shelf lives from U S D A FoodKeeper. The chicken dies today. Its candle has burned down to a stub, and the card glows.',
    cap: 'The chicken dies today: its candle is a stub',
    step: '02 Pantry Reaper',
  },
  trace: {
    say: 'I open it. Why this date? The fridge rule from FoodKeeper: one day. I move it to the freezer, and the date jumps. The trace names the rule that did it. No model guesses the number.',
    cap: 'Fridge to freezer: the date moves, the trace says why',
    step: '02 Pantry Reaper',
  },
  spec: {
    say: 'Under every app is one file, a bone spec: fields, lifespans, warning stages and colors. The core never learns what food is. A test fails if it ever does.',
  },
  open: {
    say: 'So any lifespan can be an app. Back on the launcher, I click Raise a new app.',
    cap: 'Raise a new app, right in the browser',
    step: '03 Raise an app',
  },
  type: {
    say: 'I name the thing that expires: passport. The bone spec builds itself on the right, and it is valid.',
    cap: 'Type a name: the bone spec builds itself',
    step: '03 Raise an app',
  },
  raise: {
    say: 'I press Raise it. The bones fly into a frame, and three real checks run in the browser. The spec is valid. The core boundary holds: not one core file mentions passport. And the engine counted a first item.',
    cap: 'Three real checks: the spec, the core boundary, the engine',
    step: '03 Raise an app',
  },
  app: {
    say: 'Now it is a real app, saved on this device. I add my passport, issued in March twenty seventeen. Three months left, and it is already in its last days.',
    cap: 'The raised app runs: my passport has 3 months left',
    step: '03 Raise an app',
  },
  how: {
    say: 'A zod schema checks the spec. A pure engine turns it into dates, and every date has a trace. Shared web components draw the app, and your items stay on your device, offline, with no account.',
  },
  kiro: {
    say: 'Kiro wrote everything in the dot kiro folder: twelve specs, three steering files, three hooks, and a custom agent called bone builder. Bone builder built the raise feature from its spec, task by task, failing test first. Every run is saved in the repo, unedited. The agent may run five commands and nothing else. When it tried echo, Kiro refused. The hooks run the boundary and spec checks on save, and the agent ran the same checks as gates before it ticked a task.',
  },
  outro: {
    say: 'Ossuary. One skeleton for everything that expires. Three apps on the live site, and your own in a few seconds. It is open source, and it needs no account.',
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

// ---- 2. the slides ----
const pack = loadPack(resolveStyles()[0]!);
const slide = (s: Parameters<typeof slideHtml>[1]) => slideHtml(pack, s);
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
// the opening names the product next to the real launcher (the README hero shot, cut to 16:9)
const hero = join(TMP, 'hero.png');
if (Bun.spawnSync(['ffmpeg', '-y', '-v', 'error', '-i', join(ROOT, 'docs/screenshots/launcher-hero-1440.png'), '-vf', 'crop=1440:810:0:45', hero]).exitCode) throw new Error('could not crop the launcher screenshot');
const TITLE = slide({
  kind: 'title',
  eyebrow: 'Kiroween 2026 · Skeleton Crew',
  title: 'Ossuary',
  lead: 'One skeleton for everything that expires. Describe a lifespan in one JSON file and it raises a countdown app.',
  chips: ['Your passport, the milk, the warranty', 'One bone spec raises any app', 'Specs, hooks and an agent in Kiro'],
  image: `data:image/png;base64,${readFileSync(hero).toString('base64')}`,
});
const SPEC = slide({
  kind: 'statement',
  eyebrow: 'The skeleton',
  title: 'Every app is one bone.json.',
  accent: 'one bone.json.',
  lead: 'Fields, lifespans, warning stages and a theme. The core holds no domain words: a boundary test fails if it ever says "food".',
});
const HOW = slide({
  kind: 'flow',
  eyebrow: 'How it works',
  title: 'One spec in, a working app out.',
  lead: 'packages/ossuary-core is the skeleton. Each app is its bone.json plus its data.',
  steps: [
    { title: 'bone.json', body: 'Fields, lifespans and warning stages, checked by a zod schema.' },
    { title: 'Lifespan engine', body: 'Pure and deterministic. Time is passed in; every date has a trace.' },
    { title: 'Web components', body: 'List, sheets, decay art, calendar export, CSV import.' },
    { title: 'On your device', body: 'IndexedDB and an offline worker. No account, no network calls.' },
  ],
});
const OUTRO = slide({
  eyebrow: 'Fork it',
  title: 'Ossuary',
  lead: 'One skeleton for everything that expires. Open source, MIT.',
  cards: [
    { kicker: 'Live demo', title: 'Three apps', body: 'Pantry Reaper, Warranty Wraith and Library Lich. No account, works offline.' },
    { kicker: 'Raise your own', title: 'One bone.json', body: 'Name a thing that expires and it runs as an app in a few seconds.' },
    { kicker: 'Built with Kiro', title: 'Specs to code', body: '12 specs, 3 steering files, 3 hooks and the bone-builder agent.' },
  ],
  links: [`Live: ${SHOWN.replace(/\/$/, '')}`, 'Code: github.com/chrisbuildsonline/ossuary'],
});

// the Kiro scene: what is in the repo, read now. Left: the .kiro tree; right: a terminal that shows a kiro-cli run's header,
// scrolls through its tool calls (unedited lines), then the bone-builder agent's allowlists. window.step(n, secs) drives it.
function kiroSlide(): string {
  const kiro = join(ROOT, '.kiro');
  const ls = (d: string) => readdirSync(join(kiro, d)).sort();
  const specs = ls('specs');
  const runs = readdirSync(join(ROOT, 'docs/kiro-runs')).filter((f) => f.endsWith('.txt'));
  if (specs.length !== 12 || ls('steering').length !== 3 || ls('hooks').length !== 3) throw new Error('the narration counts 12 specs, 3 steering files and 3 hooks: the repo disagrees');
  const tree = [
    ['d', '.kiro/', ''],
    ['d', '  specs/', 'g1'], ...specs.map((s) => ['f', `    ${s}/`, 'g1']),
    ['d', '  steering/', 'g1'], ...ls('steering').map((s) => ['f', `    ${s}`, 'g1']),
    ['d', '  hooks/', 'g3'], ...ls('hooks').map((s) => ['f', `    ${s}`, 'g3']),
    ['d', '  agents/', 'g3'], ...ls('agents').map((s) => ['f', `    ${s}`, 'g3']),
    ['d', '  settings/', ''], ...ls('settings').map((s) => ['f', `    ${s}`, '']),
    ['d', 'docs/kiro-runs/', 'g2'], ['f', `    ${runs.length} runs, unedited`, 'g2'],
  ].map(([kind, name, group]) => `<div class="t ${kind} ${group}">${esc(name!)}</div>`).join('');
  const runFile = 'summon-build-4.txt';
  const run = readFileSync(join(ROOT, 'docs/kiro-runs', runFile), 'utf8').split('\n');
  const header = run.slice(0, run.indexOf('## prompt')).filter((l) => l.startsWith('# ') && !l.startsWith('# repo'));
  const prompt = run[run.indexOf('## prompt') + 1] ?? '';
  const tools = run.slice(run.indexOf('## stderr') + 1).filter((l) => l.trim() && !l.includes('status: Completed'));
  if (!tools.some((l) => l.startsWith('[denied]')) || !tools.some((l) => l.includes('Running: bun run hook:spec'))) throw new Error(`${runFile} no longer shows the refusal and the gates the narration names`);
  const cls = (l: string) => (l.startsWith('[denied]') || l.includes('Failed: Running') ? 'bad' : l.includes('Running: bun run') ? 'ok' : l.includes('tasks.md') ? 'tick' : '');
  const agent = JSON.parse(readFileSync(join(kiro, 'agents/bone-builder.json'), 'utf8')) as {
    name: string; tools: string[]; toolsSettings: { shell: { allowedCommands: string[] }; write: { deniedPaths: string[] } };
  };
  const allowed = agent.toolsSettings.shell.allowedCommands;
  if (allowed.length !== 5) throw new Error('the narration says the agent may run five commands');
  const json = [
    `{`,
    `  "name": "${agent.name}",`,
    `  "tools": [${agent.tools.map((t) => `"${t}"`).join(', ')}],`,
    `  "shell": {`,
    `    "allowedCommands": [`,
    ...allowed.map((c, i) => `<b class="ok">      "${c}"${i < allowed.length - 1 ? ',' : ''}</b>`),
    `    ]`,
    `  },`,
    `  "write": {`,
    `    "deniedPaths": [`,
    ...agent.toolsSettings.write.deniedPaths.slice(0, 5).map((p) => `      "${esc(p)}",`),
    `      ...`,
    `    ]`,
    `  }`,
    `}`,
  ].join('\n');
  const denied = tools.filter((l) => l.includes('echo') || l.startsWith('[denied]')).slice(0, 2);
  const t = pack.theme;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box}
html,body{margin:0;width:1280px;height:720px;overflow:hidden;background:radial-gradient(800px 560px at 88% 8%,${t.accent}44,transparent 62%),#181512;color:#F6F2EB;font:16px/1.4 ${t.sansFont}}
@keyframes pop{from{opacity:0;transform:translateY(10px) scale(.96)}to{opacity:1;transform:none}}
.ribbon{position:absolute;top:28px;left:36px;background:#F6F2EB;color:#181512;font:700 12px/1 ${t.sansFont};letter-spacing:.16em;text-transform:uppercase;padding:8px 12px;border-radius:999px;animation:pop .4s cubic-bezier(.16,1,.3,1) both}
h1{position:absolute;left:36px;top:62px;margin:0;font:400 48px/1 ${t.displayFont};animation:pop .6s cubic-bezier(.16,1,.3,1) .1s both}
h1 em{color:#E8875F}
.tree{position:absolute;left:36px;top:136px;width:330px;height:556px;padding:16px 18px;border-radius:16px;background:#221E1A;box-shadow:0 0 0 1px rgba(255,255,255,.06);font:500 13.5px/19px ${t.monoFont};animation:pop .5s cubic-bezier(.16,1,.3,1) .2s both}
.tree .t{white-space:pre;color:#8F867B;transition:color .4s,background .4s;border-radius:4px}
.tree .d{color:#C9BFB3;font-weight:700}
body[data-step="1"] .tree .g1,body[data-step="2"] .tree .g2,body[data-step="3"] .tree .g3{color:#F6F2EB;background:rgba(232,135,95,.16)}
.term{position:absolute;left:386px;top:136px;right:36px;height:556px;border-radius:16px;overflow:hidden;background:#0F0D0B;box-shadow:0 0 0 1px rgba(255,255,255,.08),0 30px 60px rgba(0,0,0,.45);animation:pop .5s cubic-bezier(.16,1,.3,1) .3s both}
.bar{height:38px;display:flex;align-items:center;gap:8px;padding:0 14px;background:#1C1916;border-bottom:1px solid #2A2520;font:600 13px/1 ${t.monoFont};color:#A89F94}
.bar i{width:11px;height:11px;border-radius:50%}
.bar span{margin-left:10px;transition:opacity .3s}
.pane{position:absolute;left:0;right:0;top:38px;bottom:0;padding:16px 20px;font:500 14.5px/21px ${t.monoFont};white-space:pre-wrap;word-break:break-word;opacity:0;transition:opacity .45s}
body[data-step="1"] .p1,body[data-step="2"] .p2,body[data-step="3"] .p3{opacity:1}
.p1 .h{color:#E8C48F}.p1 .q{color:#C9BFB3;margin-top:14px}.p1 .q b{color:#F6F2EB}
.p2{overflow:hidden}.p2 .scroll{will-change:transform}
.p2 div,.p3 div{white-space:pre;overflow:hidden;text-overflow:ellipsis;color:#9C9388}
.ok{color:#7FD1A8!important;font-weight:700}.bad{color:#FF8A6B!important;font-weight:700}.tick{color:#E8C48F!important}
.p3 pre{margin:0;font:inherit;color:#C9BFB3}
.p3 .deny{position:absolute;right:22px;bottom:22px;width:360px;padding:14px 16px;border-radius:12px;background:rgba(255,138,107,.08);box-shadow:0 0 0 1px rgba(255,138,107,.3)}
.p3 .deny p{margin:0 0 8px;color:#C9BFB3;font:700 11px/1 ${t.sansFont};letter-spacing:.12em;text-transform:uppercase}
.p3 .deny div{white-space:pre-wrap;margin-bottom:6px}
.lab{position:absolute;right:20px;top:52px;background:rgba(232,135,95,.16);color:#F3B89F;font:700 11px/1 ${t.sansFont};letter-spacing:.12em;text-transform:uppercase;padding:7px 10px;border-radius:999px}
</style></head><body data-step="1">
<div class="ribbon">Built with Kiro</div>
<h1>Specs, steering, hooks and <em>an agent</em>.</h1>
<div class="tree">${tree}</div>
<div class="term"><div class="bar"><i style="background:#FF5F57"></i><i style="background:#FEBC2E"></i><i style="background:#28C840"></i><span id="file">docs/kiro-runs/${runFile}</span></div>
<div class="pane p1">${header.map((l) => `<div class="h">${esc(l)}</div>`).join('')}<div class="q"><b>## prompt</b>\n${esc(prompt.slice(0, 420))}…</div></div>
<div class="pane p2"><div class="lab">stderr: every tool call</div><div class="scroll">${tools.map((l) => `<div class="${cls(l)}">${esc(l)}</div>`).join('')}</div></div>
<div class="pane p3"><div class="lab">the custom agent</div><pre>${json.replace(/<(?!\/?b[ >])/g, '&lt;')}</pre><div class="deny"><p>Refused, in ${runFile}</p>${denied.map((l) => `<div class="bad">${esc(l)}</div>`).join('')}</div></div>
</div>
<script>
window.step = (n, secs) => {
  document.body.dataset.step = String(n);
  document.getElementById('file').textContent = n === 3 ? '.kiro/agents/bone-builder.json + the refusal in ${runFile}' : 'docs/kiro-runs/${runFile}';
  if (n === 2) {
    const s = document.querySelector('.p2 .scroll'), box = document.querySelector('.p2');
    const far = s.scrollHeight - box.clientHeight + 32;
    s.style.transition = 'transform ' + secs + 's cubic-bezier(.45,0,.55,1)';
    requestAnimationFrame(() => { s.style.transform = 'translateY(' + (-far) + 'px)'; });
  }
};
</script></body></html>`;
}
const KIRO = kiroSlide();

// --slides: a still of each slide (the Kiro one at each step) in out/slides, to check the layout without filming
if (process.argv.includes('--slides')) {
  const dir = join(OUT, 'slides');
  mkdirSync(dir, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  for (const [n, html] of Object.entries({ TITLE, SPEC, HOW, OUTRO, KIRO })) {
    await p.setContent(html, { waitUntil: 'load' });
    await p.waitForTimeout(3500);
    await p.screenshot({ path: join(dir, `${n}.png`) });
    if (n === 'KIRO') {
      for (const step of [2, 3]) {
        await p.evaluate(([n]) => (window as unknown as { step: (n: number, s: number) => void }).step(n!, 1), [step]);
        await p.waitForTimeout(step === 2 ? 600 : 1500);
        await p.screenshot({ path: join(dir, `KIRO-${step}${step === 2 ? 'a' : ''}.png`) });
        if (step === 2) { await p.waitForTimeout(1500); await p.screenshot({ path: join(dir, 'KIRO-2b.png') }); }
      }
    }
  }
  await b.close();
  console.log(`slides: ${dir}`);
  process.exit(0);
}

// ---- 3. the voice: Chris's American clone (speak.py), one model load for every missing line, cached by text ----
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


// ---- 4. filming, on the 1920x1080 stage: the live site runs in the browser window's iframe ----
const clips: { file: string; at: number }[] = [];
const cuts: { from: number; to: number }[] = [];
const REC = join(TMP, 'rec');
mkdirSync(REC, { recursive: true });
let endMs = 0;
let t0 = 0;
let frames: Frame[] = [];
let browser: Browser | undefined;
try {
  browser = await chromium.launch();
  const page: Page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, colorScheme: 'dark' });
  // the stage is served at a made-up path of the site itself: an app framed by an opaque about:blank page gets no
  // storage, so the first-visit samples would never be added. Same origin, the apps run as they do for a visitor.
  const stageUrl = `${BASE}__demo-stage.html`;
  await page.route(stageUrl, (r) => r.fulfill({ contentType: 'text/html', body: stageHtml(pack, { url: SHOWN.replace(/\/$/, '') }) }));
  await page.goto(stageUrl, { waitUntil: 'load' });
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
  async function narrate(key: Key, steps: [number, () => Promise<unknown>][] = [], tail = 300) {
    const c = N[key];
    const line = LINES[key] as { cap?: string; step?: string };
    const at = now();
    clips.push({ file: c.file, at });
    if (!onSlide && line.cap) await stage('caption', line.cap, line.step ?? '');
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
    await Bun.sleep(700);
  };
  const scrollTo = async (loc: Locator, block: ScrollLogicalPosition = 'start') => {
    await loc.evaluate((el, block) => el.scrollIntoView({ behavior: 'smooth', block }), block);
    await Bun.sleep(700);
  };

  // -- title card; the launcher loads behind it --
  await show(TITLE);
  await Bun.sleep(600);
  await openApp('');
  await narrate('title');
  await app.locator('a.card oss-decay').nth(2).waitFor(WAIT);

  // -- the launcher --
  await enterApp();
  const cards = app.locator('a.card');
  await narrate('launcher', [
    [0.3, () => focus(cards.first().locator('..'), 1.7)],
    [0.55, () => pointAt(cards.nth(0))],
    [0.7, () => pointAt(cards.nth(1))],
    [0.85, () => pointAt(cards.nth(2))],
  ]);

  // -- Pantry Reaper: the chicken dies today --
  await stage('focus', null);
  await Bun.sleep(ZOOM_MS);
  await clickOn(cards.filter({ hasText: 'Pantry Reaper' }));
  await stage('url', `${SHOWN}pantry-reaper`);
  const chicken = app.locator('oss-item', { hasText: 'Chicken thighs' });
  await waitCut(() => chicken.waitFor(WAIT));
  await Bun.sleep(600);
  await page.mouse.move(4, 4);
  await narrate('pantry', [
    [shareOf('pantry', 'The chicken'), () => focus(chicken, 2)],
    [shareOf('pantry', 'Its candle'), () => pointAt(chicken)],
  ]);

  // -- why this date, then the freezer --
  const trace = app.locator('oss-trace');
  const freezer = app.locator('pr-storage-switch').getByRole('radio', { name: 'Freezer' });
  await narrate('trace', [
    [0.0, async () => {
      await focus(null);
      await clickOn(chicken);
      await trace.waitFor(WAIT);
      // the narration names the fridge rule and FoodKeeper: the trace (in its shadow root) must say both
      await trace.getByText(/Fridge/).first().waitFor(WAIT);
      await trace.getByText(/USDA FoodKeeper/).first().waitFor(WAIT);
      await Bun.sleep(400);
      await focus(trace, 1.7);
    }],
    [shareOf('trace', 'I move it'), async () => {
      await focus(app.locator('.pr-detail'), 1.5);
      await clickOn(freezer);
      await app.locator('oss-toast .toast').filter({ hasText: 'Moved to freezer' }).waitFor(WAIT);
    }],
    [shareOf('trace', 'The trace names'), async () => {
      await trace.getByText(/Freezer/).first().waitFor(WAIT);
      await focus(trace, 1.9);
    }],
  ], 600);

  // -- the bone spec, while the launcher loads behind --
  await show(SPEC);
  // the window changes page only once the slide has faded in over it (0.6 s), so the old page never flashes the next one
  const behind = Bun.sleep(800).then(() => openApp(''));
  await narrate('spec');
  await behind;
  await app.locator('a.card oss-decay').nth(2).waitFor(WAIT);

  // -- raise a new app --
  await enterApp();
  const raiseLink = app.getByRole('link', { name: 'Raise a new app' });
  await narrate('open', [
    [0.15, () => scrollPage(160)],
    [0.35, () => focus(raiseLink.locator('..'), 1.8)],
    [shareOf('open', 'I click'), async () => {
      await clickOn(raiseLink);
      await stage('focus', null);
    }],
  ]);
  await waitCut(() => app.getByRole('heading', { level: 1, name: 'Raise a new app' }).waitFor(WAIT));
  await stage('url', `${SHOWN}summon.html`);
  await Bun.sleep(ZOOM_MS);
  const name = app.getByLabel('What expires?');
  const json = app.getByRole('region', { name: 'Bone spec JSON' });
  await narrate('type', [
    [0.02, () => focus(app.locator('#panel-form'), 1.6)],
    [0.08, async () => {
      await clickOn(name);
      await name.press('ControlOrMeta+a');
      await name.press('Backspace');
      await Bun.sleep(300);
      await name.pressSequentially('Passport', { delay: 140 });
    }],
    [shareOf('type', 'The bone spec'), async () => {
      await page.mouse.move(4, 4);
      await stage('hideCursor');
      await focus(app.locator('#panel-json'), 1.6);
      await json.getByText('"id": "passport"').waitFor(WAIT);
      await app.locator('#spec-status').filter({ hasText: 'Valid bone spec' }).waitFor(WAIT);
    }],
  ]);

  const checks = app.locator('.check');
  await narrate('raise', [
    [0.0, async () => {
      await focus(null);
      await clickOn(app.getByRole('button', { name: 'Raise it' }));
    }],
    [0.16, () => scrollTo(app.locator('#panel-ritual'))],
    [shareOf('raise', 'The spec is valid'), async () => {
      for (const key of ['valid', 'boundary', 'engine']) await app.locator(`.check[data-check="${key}"][data-state="ok"]`).waitFor(WAIT);
      await app.locator('.frame[data-state="running"]').waitFor(WAIT);
      await scrollTo(app.locator('#panel-ritual'));
      await focus(checks.first().locator('..'), 1.9);
    }],
    [shareOf('raise', 'not one core file'), async () => {
      await app.locator('.check[data-check="boundary"]').getByText(/\b0 core files mention passport/).waitFor(WAIT);
    }],
  ]);

  // -- the raised app takes a real item --
  const raised = app.frameLocator('iframe[title="Passport, running on this device"]');
  const sheet = raised.locator('oss-sheet dialog');
  await narrate('app', [
    [0.0, () => focus(app.locator('.frame'), 2.1)],
    [shareOf('app', 'I add'), async () => {
      await clickOn(raised.getByRole('button', { name: 'Add Passport' }).filter({ visible: true }).first());
      await sheet.waitFor(WAIT);
      await Bun.sleep(500);
      const label = sheet.getByLabel('Passport', { exact: true });
      await clickOn(label);
      await label.pressSequentially('My passport', { delay: 90 });
      await sheet.getByLabel('Started on').fill('2017-03-14');
      await sheet.getByText(/Expires in 3 months/).waitFor(WAIT);
    }],
    [shareOf('app', 'Three months'), async () => {
      await clickOn(sheet.getByRole('button', { name: 'Save item' }));
      await sheet.waitFor({ state: 'hidden', ...WAIT });
      await raised.locator('oss-item', { hasText: 'My passport' }).waitFor(WAIT);
      await raised.getByText('Last days').first().waitFor(WAIT);
    }],
  ], 1200);

  // -- how it works, Kiro, outro --
  await show(HOW);
  const blank = Bun.sleep(800).then(() => page.locator('#app').evaluate((f: HTMLIFrameElement) => { f.src = 'about:blank'; }));
  await narrate('how');
  await blank;
  await show(KIRO);
  const kiroStep = (n: number, secs = 0) => page.frameLocator('#slide').locator('body').evaluate((_, [n, secs]) => (window as unknown as { step: (n: number, s: number) => void }).step(n, secs), [n, secs]);
  const runAt = shareOf('kiro', 'Bone builder built');
  const agentAt = shareOf('kiro', 'The agent may run');
  await narrate('kiro', [
    [runAt, () => kiroStep(2, (N.kiro.ms * (agentAt - runAt)) / 1000 - 0.6)],
    [agentAt, () => kiroStep(3)],
  ], 500);
  await show(OUTRO);
  await narrate('outro');
  await Bun.sleep(1000);

  if (errors.length) console.log(`the page logged errors while filming (check the shot):\n${errors.join('\n')}`);
  endMs = now();
  frames = await stopRec();
  console.log(`${frames.length} frames`);
} finally {
  await browser?.close().catch(() => undefined);
}

// ---- 5. what filming leaves for the edit (out/stems): the whole take, the cut spans, every line and where it starts ----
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
