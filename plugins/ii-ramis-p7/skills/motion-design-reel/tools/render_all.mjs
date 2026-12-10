// Шаг 7. Рисует ВСЕ кадры ролика в out/frames/ несколькими процессами сразу.
//   node render_all.mjs --project <папка проекта> [--workers 2]
// Уже готовые кадры пропускаются, поэтому после обрыва можно просто запустить заново.
// Слабый компьютер или мало памяти (код выхода 137 / «убито»): --workers 1.
import { spawn } from 'node:child_process';
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2); let project = process.cwd(), workers = 2;
for (let i = 0; i < args.length; i++) { if (args[i] === '--project') project = args[++i]; else if (args[i] === '--workers') workers = Math.max(1, +args[++i] || 1); }
project = resolve(project);
const { frames } = JSON.parse(readFileSync(join(project, 'project.json'), 'utf8'));
const outDir = join(project, 'out', 'frames'); mkdirSync(outDir, { recursive: true });
const script = join(dirname(fileURLToPath(import.meta.url)), 'render.mjs');
const per = Math.ceil(frames / workers);
const jobs = [];
for (let w = 0; w < workers; w++) {
  const from = w * per, to = Math.min(frames, from + per); if (from >= to) continue;
  jobs.push(new Promise(ok => {
    const p = spawn(process.execPath, [script, 'frames', outDir, String(from), String(to), '--project', project], { stdio: ['ignore', 'inherit', 'inherit'] });
    p.on('exit', code => ok(code ?? 1));
  }));
}
const codes = await Promise.all(jobs);
if (codes.some(c => c !== 0)) { console.error('Рендер завершился с ошибкой, коды:', codes.join(','), '— запустите ещё раз с --workers 1'); process.exit(1); }
console.log(`готово: ${frames} кадров в ${outDir}`);
