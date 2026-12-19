import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
export function check(root) {
  const required = {
    'AGENTS.md': ['docs/RAKAN-NATIVE-CHARTER.md', 'docs/AGENT-WORKFLOW.md', 'docs/worklog/'],
    'docs/RAKAN-NATIVE-CHARTER.md': ['rakan.motion', 'JNI', 'Retargeting'],
    'docs/AGENT-WORKFLOW.md': ['docs/ERRORS.md', 'Linear', 'الاستلام'],
    'docs/ERRORS.md': ['سياسة التسجيل'],
    'docs/templates/WORKLOG.md': ['الاختبارات', 'ما لم يُختبر'],
  };
  const errors = [];
  for (const [file, needles] of Object.entries(required)) {
    let content;
    try { content = readFileSync(resolve(root, file), 'utf8'); }
    catch { errors.push(`Missing: ${file}`); continue; }
    for (const needle of needles) if (!content.includes(needle)) errors.push(`${file}: missing ${needle}`);
  }
  return errors;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const errors = check(resolve(dirname(fileURLToPath(import.meta.url)), '..'));
  if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
  else console.log('Governance references: OK (content and compliance require review)');
}
