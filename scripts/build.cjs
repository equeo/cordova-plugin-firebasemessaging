const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const prettier = require('prettier');
async function build() {
  const root = path.resolve(__dirname, '..');
  const config = ts.readConfigFile(
    path.join(root, 'tsconfig.json'),
    ts.sys.readFile,
  );
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
  const output = new Map();
  const program = ts.createProgram(parsed.fileNames, parsed.options);
  const result = program.emit(undefined, (file, text) => {
    if (file.endsWith('.d.ts')) output.set('types/FCMPlugin.d.ts', text);
    else if (file.endsWith('.js'))
      output.set(
        'www/FCMPlugin.js',
        text +
          '\nmodule.exports = Object.assign(exports.FCM, { FCM: exports.FCM, FCMPlugin: exports.FCMPlugin, default: exports.FCM });\n',
      );
  });
  const diagnostics = ts
    .getPreEmitDiagnostics(program)
    .concat(result.diagnostics);
  if (diagnostics.length)
    throw new Error(
      ts.formatDiagnosticsWithColorAndContext(diagnostics, {
        getCanonicalFileName: (f) => f,
        getCurrentDirectory: () => root,
        getNewLine: () => '\n',
      }),
    );
  for (const [file, text] of output) {
    const formatted = await prettier.format(text, {
      ...(await prettier.resolveConfig(path.join(root, file))),
      filepath: file,
    });
    const destination = path.join(root, file);
    if (process.argv.includes('--check')) {
      if (
        !fs.existsSync(destination) ||
        fs.readFileSync(destination, 'utf8') !== formatted
      )
        throw new Error(`${file} is outdated. Run npm run build.`);
    } else {
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.writeFileSync(destination, formatted);
    }
  }
}
build().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
