import { pathToFileURL } from 'node:url';
import { readFile, readdir, writeFile } from 'node:fs/promises';

const src = new URL('../src/', import.meta.url);
const assets = new URL('assets/', src);
const site = 'https://batchrouter.github.io/StartWiz/';
const read = file => readFile(new URL(file, src), 'utf8');
const inline = async (file, type) => 'data:' + type + ';base64,' +
  (await readFile(new URL(file, assets))).toString('base64');

// Public PR titles and branch names are untrusted in HTML, including in a JSON script block.
function payload(id, data) {
  return '<script id="' + id + '" type="application/json">' +
    JSON.stringify(data).replaceAll('<', '\\u003c') + '</script>';
}

async function reportMarks(embedded) {
  const marks = {};
  for (const name of await readdir(assets)) {
    if (name.endsWith('-mark.svg') || name === 'startwiz.svg') {
      marks[name] = embedded ? await inline(name, 'image/svg+xml') : '../assets/' + name;
    }
  }
  return marks;
}

export async function onlineReport() {
  const marks = await reportMarks(false);
  return (await read('report/index.html')).replace('</head>', () => '  ' + payload('marks', marks) + '\n</head>');
}

export async function standalone(snapshot) {
  const marks = await reportMarks(true);
  const styles = (await read('assets/wiz-shell.css')).replace('./wiz-inter.woff2',
    await inline('wiz-inter.woff2', 'font/woff2'));
  const fontLicense = await read('assets/Inter-LICENSE.txt');
  const css = await read('report/report.css');
  const js = await read('report/report.js');
  const scripts = payload('snapshot', snapshot) + payload('marks', marks) + '<script>' + js + '</script>';
  return (await read('report/index.html'))
    .replaceAll('../assets/startwiz.svg', marks['startwiz.svg'])
    .replace('href="../"', 'href="' + site + '"')
    .replaceAll('href="./data.json"', 'href="' + site + 'report/data.json"')
    .replace(/<a href="\.\/Wiz-report\.html"[^>]*>[^<]*<\/a>/,
      '<a href="' + site + 'report/">Online report</a>')
    .replace('<link rel="stylesheet" href="../assets/wiz-shell.css">', () =>
      '<style>/* ' + fontLicense + ' */\n' + styles + '</style>')
    .replace('<link rel="stylesheet" href="./report.css">', () => '<style>' + css + '</style>')
    .replace('<script defer src="./report.js"></script>', '')
    .replace('</body>', () => scripts + '</body>');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const snapshot = JSON.parse(await readFile('dist/report/data.json', 'utf8'));
  await writeFile('dist/report/Wiz-report.html', await standalone(snapshot));
}
