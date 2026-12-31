// Count separate builders even if they share a git identity. Don't count inherited history as new work.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { shared } from '../bin/module.mjs'

it('counts distinct branches or authors, with one count per commit and only kit files since the date', () => {
  const root = mkdtempSync(join(tmpdir(), 'shared-')), kit = join(root, 'kit')
  const run = (...args: string[]) => execFileSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { stdio: 'pipe' })
  function save(text: string, files: string[], who = 'a', day = '2026-01-02') {
    for (const file of files) writeFileSync(join(kit, file), text)
    run('add', '-A')
    const date = day + 'T01:00:00Z'
    execFileSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-qm', text, '--author', who + ' <' + who + '@example.com>'],
      { env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } })
  }
  try {
    mkdirSync(kit)
    run('init', '-q', '-b', 'main')
    save('old', ['early'], 'x', '2025-12-31')
    save('base', ['early', 'common', '../outside'])
    save('another', ['common'])
    run('switch', '-qc', 'one')
    save('first', ['two branches', 'just one', 'two authors', '../outside'])
    save('second', ['two branches', 'just one'])
    save('third', ['two authors'], 'b')
    run('update-ref', 'refs/remotes/origin/one', 'HEAD')
    run('switch', '-qc', 'two', 'main')
    save('fourth', ['two branches', '../outside'])
    run('switch', '-q', 'main')
    run('merge', '--no-ff', '-qm', 'join one', 'one')
    expect(shared(kit, '2026-01-01')).toEqual([
      { file: 'two branches', branches: 2, people: 1, commits: 3 },
      { file: 'two authors', branches: 1, people: 2, commits: 2 },
    ])
    expect(shared(kit, '2026-01-03')).toEqual([])
  } finally { rmSync(root, { recursive: true, force: true }) }
})

it('rejects missing and impossible dates before walking git history', () => {
  for (const bad of [undefined, 'yesterday', '2026-02-30']) expect(() => shared('.', bad)).toThrow('--since YYYY-MM-DD')
})

it('does not count an artificial root in a shallow checkout as another edit', () => {
  const root = mkdtempSync(join(tmpdir(), 'shallow-')), repo = join(root, 'repo'), copy = join(root, 'copy')
  const git = (...args: string[]) => execFileSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { stdio: 'pipe' })
  try {
    mkdirSync(repo)
    git('init', '-q', '-b', 'main')
    for (const who of ['a', 'b', 'c']) {
      writeFileSync(join(repo, 'one'), who)
      git('add', 'one')
      git('commit', '-qm', who, '--author', who + ' <' + who + '@example.com>')
    }
    git('clone', '--quiet', '--depth=2', '--no-local', repo, copy)
    expect(shared(repo, '2000-01-01')).toEqual([{ file: 'one', branches: 1, people: 3, commits: 3 }])
    expect(shared(copy, '2000-01-01')).toEqual([])
  } finally { rmSync(root, { recursive: true, force: true }) }
})
