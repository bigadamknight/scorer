const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const mobileRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(mobileRoot, '..', '..');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

const declared = Object.keys(readJson(path.join(mobileRoot, 'package.json')).dependencies).filter((name) =>
  name.startsWith('@scorer/')
);

// Print only the two fields under test, never the full config or environment.
const printMetroPaths = `
  const { watchFolders, resolver } = require('./metro.config.js');
  console.log(JSON.stringify({ watchFolders, nodeModulesPaths: resolver.nodeModulesPaths }));
`;

let home;
let metro;

beforeAll(() => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'scorer-metro-'));
  const stdout = execFileSync(process.execPath, ['-e', printMetroPaths], {
    cwd: mobileRoot,
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH,
      HOME: home,
      TMPDIR: home,
      NODE_ENV: 'test',
      CI: '1',
      EXPO_OFFLINE: '1',
      EXPO_NO_DOTENV: '1',
      EXPO_NO_TELEMETRY: '1'
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 55000
  });
  metro = JSON.parse(stdout.trim().split('\n').pop());
}, 60000);

afterAll(() => {
  if (home) fs.rmdirSync(home);
});

test('Metro watches the monorepo and searches app modules before root modules', () => {
  expect(metro).toEqual({
    watchFolders: [repoRoot],
    nodeModulesPaths: [path.join(mobileRoot, 'node_modules'), path.join(repoRoot, 'node_modules')]
  });
});

test('the root manifest includes app and package workspaces', () => {
  expect(readJson(path.join(repoRoot, 'package.json')).workspaces).toEqual(
    expect.arrayContaining(['apps/*', 'packages/*'])
  );
});

test('App.tsx imports only declared workspace packages', () => {
  const source = fs.readFileSync(path.join(mobileRoot, 'App.tsx'), 'utf8');
  const imported = [...source.matchAll(/from\s+['"](@scorer\/[^'"]+)['"]/g)].map((match) => match[1]);

  expect(imported).not.toEqual([]);
  expect(declared).toEqual(expect.arrayContaining(imported));
});

test.each(declared)('%s resolves to one workspace package in Metro and TypeScript', (name) => {
  const installed = metro.nodeModulesPaths.map((dir) => path.join(dir, name)).find((dir) => fs.existsSync(dir));
  expect(installed).toBeDefined();

  const packageRoot = fs.realpathSync(installed);
  expect(path.dirname(packageRoot)).toBe(path.join(repoRoot, 'packages'));
  expect(metro.watchFolders.filter((dir) => packageRoot.startsWith(dir + path.sep))).not.toEqual([]);
  expect(readJson(path.join(packageRoot, 'package.json')).name).toBe(name);

  const baseConfig = path.resolve(mobileRoot, readJson(path.join(mobileRoot, 'tsconfig.json')).extends);
  const { baseUrl, paths } = readJson(baseConfig).compilerOptions;
  expect(paths).toHaveProperty([name]);

  const sourceRoot = path.resolve(path.dirname(baseConfig), baseUrl, paths[name][0]);
  expect(sourceRoot).toBe(path.join(packageRoot, 'src'));
  expect(fs.readdirSync(sourceRoot)).toContainEqual(expect.stringMatching(/^index\.tsx?$/));
});
