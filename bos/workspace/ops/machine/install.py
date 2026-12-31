"""Stage a dedicated, opt-in workspace host. Only --enable contacts the user manager."""
import hashlib
import io
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tarfile

HERE = Path(__file__).resolve().parent
PAYLOAD = ['bin/siso-release-receive', 'bin/siso-client-health', 'ops/client_health.py',
           'core/disk_os/__init__.py', 'core/disk_os/release.py', 'core/disk_os/release_receiver',
           'core/disk_os/pg_plan', 'core/disk_os/pg_recovery']


def unpack(repo, pin, target):
    commit = pin['commit']
    if not re.fullmatch('[0-9a-f]{40}', commit):
        raise ValueError('Missing machine revision')

    def git(*args):
        return subprocess.check_output(['git', '--no-replace-objects', '-C', repo, *args])

    blobs = {}
    for line in git('ls-tree', '-rz', commit).split(b'\0'):
        if line:
            meta, path = line.split(b'\t', 1)
            mode, kind, oid = meta.split()
            if kind == b'blob':
                blobs[path] = mode + b' ' + oid + b' ' + path + b'\n'
    if hashlib.sha256(b''.join(blobs[key] for key in sorted(blobs))).hexdigest() != pin['sha256']:
        raise ValueError('Machine tree differs from the workspace pin')
    with tarfile.open(fileobj=io.BytesIO(git('archive', commit, *PAYLOAD))) as archive:
        archive.extractall(target, filter='data')
    (target / 'revision').write_text(commit + '\n')


def render(home, config):
    runner = f'{sys.executable} -B {home}/host.py'
    common = '[Service]\nUMask=0077\nNoNewPrivileges=yes\n'
    units = {'workspace.service': common + f'ExecStart={runner} serve\nRestart=on-failure\nRestartSec=5s\n'
             f'ProtectSystem=strict\nReadWritePaths={config["data"]}\nPrivateTmp=yes\n'}
    for job in ['recover', 'apply', 'monitor']:
        unit = 'workspace-' + job
        units[unit + '.service'] = common + f'Type=oneshot\nExecStart={runner} {job}\nTimeoutStartSec=30min\n'
        if job == 'recover':
            units[unit + '.service'] += '[Install]\nWantedBy=default.target\n'
            continue
        clock = {'apply': 'OnCalendar=hourly\nRandomizedDelaySec=10min\nPersistent=true',
                 'monitor': 'OnBootSec=30s\nOnUnitActiveSec=60s\nAccuracySec=5s'}[job]
        units[unit + '.timer'] = f'[Timer]\n{clock}\n[Install]\nWantedBy=timers.target\n'
        if job != 'monitor':
            units[unit + '.service'] = '[Unit]\nAfter=workspace-recover.service\n' + units[unit + '.service']
    return units


def stage(settings, pin):
    def location(key):
        path = Path(settings[key])
        if not path.is_absolute() or not re.fullmatch(r'/[\w./-]+', str(path)) or path.resolve() != path:
            raise ValueError('Use a plain absolute path for ' + key)
        return path

    home, data = map(location, ['root', 'data'])
    if home.is_relative_to(data) or data.is_relative_to(home):
        raise ValueError('Keep the supervisor and data separate')
    if (HERE.parents[1] / 'own/follow.json').exists() or (data.parent / 'own/follow.json').exists():
        raise ValueError('Retire the existing update service first')
    if not (data / 'business.db').is_file() or not (data / 'seal.key').is_file():
        raise ValueError('Initialize the business first')
    if (data / 'machine.owner').exists():
        raise ValueError('Another release service already owns this workspace')
    sources = settings['sources']
    if not isinstance(sources, list) or not sources or not all(s.startswith('https://') for s in sources):
        raise ValueError('Supply signed update sources over HTTPS')
    config = dict(data=str(data), backupStatus=str(location('backupStatus')), socket=str(location('socket')),
                  node=shutil.which('node'), port=settings.get('port', 4600),
                  floorMiB=settings.get('floorMiB', 2048), shop=settings.get('shop', False))
    if not config['node'] or not 0 < config['port'] < 65536 or config['floorMiB'] < 1 or type(config['shop']) is not bool:
        raise ValueError('Check node, port, shop and disk floor')
    home.mkdir(mode=0o700)
    unpack(settings['machine'], pin, home / 'machine')
    shutil.copyfile(HERE / 'host.py', home / 'host.py')
    (home / 'host.json').write_text(json.dumps(config))
    receiver = home / 'receiver'
    receiver.mkdir()
    keys = json.loads(Path(settings['keys']).read_bytes())
    if not keys['keys'] or any(set(key) != {'status', 'public_key'} for key in keys['keys'].values()):
        raise ValueError('Supply only the receiver public keys')
    (receiver / 'keys.json').write_text(json.dumps(keys))
    hook = [sys.executable, '-B', str(home / 'host.py')]
    (receiver / 'config.json').write_text(json.dumps(dict(
        profile=settings['profile'], db_path=str(data / 'business.db'), library_dir=str(data / 'library'),
        sources=sources, service_start=hook + ['start'], service_stop=hook + ['stop'], health_check=hook + ['health'])))
    units = home / 'units'
    units.mkdir()
    for name, text in render(home, config).items():
        (units / name).write_text(text)
    return home


def enable(home):
    units = Path.home() / '.config/systemd/user'
    units.mkdir(parents=True, exist_ok=True)
    files = list((home / 'units').iterdir())
    if any(os.path.lexists(units / file.name) for file in files):
        raise FileExistsError('Use a dedicated account with no previous workspace service')
    config = json.loads((home / 'host.json').read_bytes())
    with (Path(config['data']) / 'machine.owner').open('x') as marker:
        marker.write(str(home))
    for file in files:
        with (units / file.name).open('x') as unit:
            unit.write(file.read_text())

    def manager(*args):
        subprocess.run(['systemctl', '--user', *args], check=True)

    manager('daemon-reload')
    manager('enable', '--now', 'workspace-recover.service')
    manager('start', 'workspace-apply.service')
    manager('enable', '--now', *(file.name for file in files if file.suffix == '.timer'))


if __name__ == '__main__':
    os.umask(0o077)
    if len(sys.argv) not in (2, 3) or len(sys.argv) == 3 and sys.argv[2] != '--enable':
        sys.exit('Usage: install.py settings.json [--enable]')
    root = stage(json.loads(Path(sys.argv[1]).read_bytes()), json.loads((HERE / 'pin.json').read_bytes()))
    if len(sys.argv) == 3:
        enable(root)
    print(root)
