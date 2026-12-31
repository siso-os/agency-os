"""One receiver per Linux account. The supervisor lives outside replaceable code."""
import fcntl
import http.client
import json
import os
from pathlib import Path
import subprocess
import sys
import time
from datetime import datetime

HOME = Path(__file__).resolve().parent
ROOT = HOME / 'receiver'
MACHINE = HOME / 'machine'
BARRIER = HOME / 'writers.closed'
STOPPING = HOME / 'stop.unconfirmed'
HALT = ROOT / 'HALTED_NEEDS_HUMAN.json'
HOLD = ROOT / 'OUTBOUND_PAUSED.json'
UNIT = 'workspace.service'
sys.path.insert(0, str(MACHINE / 'core'))


def read(file):
    return json.loads(file.read_bytes())


def save(file, value):
    from disk_os.release_receiver.disk import Disk
    Disk().write_json(file, value)


def service(action):
    # Receiver hooks run with a stripped environment.
    env = dict(os.environ, XDG_RUNTIME_DIR=f'/run/user/{os.getuid()}')
    return subprocess.run(['systemctl', '--user', action, UNIT], env=env, timeout=80).returncode == 0


def active():
    link = ROOT / 'current'
    release = read(link / '.bedrock-release.json')['release']
    if link.resolve() != ROOT / 'releases' / release['release_id']:
        raise RuntimeError('Unexpected release directory')
    return release


def application(config):
    if STOPPING.exists() or HALT.exists() or (ROOT / 'PENDING').exists() and not BARRIER.exists():
        raise RuntimeError('Recovery required')
    code = (ROOT / 'current').resolve()
    if (code / 'own/follow.json').exists():
        raise RuntimeError('Only one update service may own this installation')
    env = dict(os.environ, DATA=config['data'], HOST='127.0.0.1', PORT=str(config['port']),
               MANAGED='1', WRITERS_PAUSED_FILE=str(BARRIER), HOLD_FILE=str(HOLD),
               HOST_STATUS=str(HOME / 'status.json'), BACKUP_STATUS=config['backupStatus'], FOLLOW_VERSION=active()['version'])
    os.chdir(code)
    os.execve(config['node'], [config['node'], 'dist-server/start.js'], env)


def get(config, path):
    conn = http.client.HTTPConnection('127.0.0.1', config['port'], timeout=2)
    try:
        conn.request('GET', path, headers={'x-shop': '1'})
        reply = conn.getresponse()
        if path == '/s/checkout' and reply.status == 303 and reply.getheader('Location') == '/s/cart':
            return get(config, '/s/cart')
        if reply.status != 200 or (path.startswith('/s/') and 'html' not in reply.getheader('Content-Type', '')):
            raise ValueError('Unexpected health response')
        return reply.read(1024)
    finally:
        conn.close()


def shop_enabled(config, expected, required):
    info = json.loads(get(config, '/health?version=1'))
    shop = info.get('shop', required) if isinstance(info, dict) else None
    if type(shop) is not bool or info.get('version') != expected or (required and not shop):
        raise ValueError('Wrong version or missing shop')
    return shop


def healthy(config, attempts=30):
    expected = active()['version']
    required = config['shop'] or (BARRIER.exists() and read(BARRIER).get('shop', False))
    for _ in range(attempts):
        try:
            shop = shop_enabled(config, expected, required)
            if get(config, '/health') == b'ok' and (not shop or get(config, '/s/') and get(config, '/s/checkout')):
                return True
        except (OSError, ValueError, http.client.HTTPException):
            pass
        if attempts > 1:
            time.sleep(.5)
    return False


def control(action, config):
    if action == 'stop':
        # Keep the running shop requirement through the switch, including a recovery stop.
        if not BARRIER.exists():
            shop = config['shop']
            if not shop and (ROOT / 'current').exists():
                try:
                    shop = shop_enabled(config, active()['version'], False)
                except (OSError, ValueError, http.client.HTTPException):
                    pass  # Recovery must still be able to stop a dead service.
            save(BARRIER, {'closed': True, 'shop': shop})
        # The receiver can retry start even when stop failed. Require a positive stop.
        from disk_os.release_receiver.disk import Disk
        save(STOPPING, {'stopping': True})
        if not service('stop'):
            return False
        Disk().unlink(STOPPING)
        return True
    if action == 'start':
        return not STOPPING.exists() and not HALT.exists() and service('start') and healthy(config)
    return healthy(config)


def receiver(action, extra=()):
    result = subprocess.run([sys.executable, '-B', MACHINE / 'bin/siso-release-receive',
                             action, '--root', ROOT, '--json', *extra], capture_output=True, timeout=1500)
    return result.returncode, json.loads(result.stdout)


def change(config, action, manifest=None):
    from disk_os.release_receiver.disk import Disk
    if action == 'recover':
        if not control('stop', config):
            raise RuntimeError('Could not stop the existing writer')
    elif HALT.exists() or (ROOT / 'PENDING').exists() or BARRIER.exists():
        raise RuntimeError('Run recovery first')
    previous = (ROOT / 'current').resolve()
    extra = []
    if manifest:
        file = Path(manifest).resolve()
        name = read(file)['artifact_name']
        if Path(name).name != name or name in ('.', '..'):
            raise ValueError('Invalid package name')
        extra = ['--manifest', file, '--artifact', file.parent / name]
    rc, receipt = receiver(action, extra)
    if rc not in (0, 3) or HALT.exists() or (ROOT / 'PENDING').exists():
        if rc == 4 or HALT.exists():
            if not BARRIER.exists():
                save(BARRIER, {'closed': True})
            service('stop')
        raise RuntimeError('Receiver stopped: ' + receipt.get('error', 'recovery required'))
    if action == 'recover' and not (ROOT / 'current').exists():
        if rc or (ROOT / 'state.json').exists():
            raise RuntimeError('No verified baseline')
        Disk().unlink(BARRIER)
        return
    if rc == 3 and action == 'apply' and previous != (ROOT / 'current').resolve():
        raise RuntimeError('Previous release did not return')
    status, state = receiver('status')
    if status or not state.get('active') or state['active'] != active() or receipt.get('service_started') is False:
        raise RuntimeError('Check the installed release before reopening')
    if not control('start', config):
        raise RuntimeError('Service failed its final check')
    Disk().unlink(BARRIER)  # Never remove the receiver's independent outbound hold.
    if receipt.get('changed'):
        save(HOME / 'update.json', {'at': int(time.time()), 'rollback': rc == 3 or action == 'rollback'})
    print(json.dumps({'action': receipt['action'], 'version': active()['version'], 'outboundPaused': HOLD.exists()}))


def monitor(config, status_dir=None):
    from disk_os.pg_plan.out_of_band_alert import build_alert, emit_alert
    from disk_os.release_receiver.disk import Disk
    now = int(time.time())
    issues = []
    try:
        args = [sys.executable, '-B', MACHINE / 'bin/siso-client-health', '--collect',
                '--path', config['data'], '--service', UNIT]
        if status_dir:
            args.extend(['--status-dir', status_dir])
        values = json.loads(subprocess.check_output(args, timeout=15))
        if values['services_healthy'] + values['services_failed'] != 1:
            issues.append('unknown')
        elif values['services_failed'] or not healthy(config, 1):
            issues.append('service')
        if values['disk_free_mib'] < config['floorMiB']:
            issues.append('disk')
    except (OSError, ValueError, KeyError, subprocess.SubprocessError):
        issues.append('unknown')
    if HALT.exists() or HOLD.exists() or BARRIER.exists():
        issues.append('held')
    try:
        if read(HOME / 'update.json')['rollback']:
            issues.append('update')
    except (OSError, ValueError, KeyError, TypeError):
        issues.append('unknown')
    try:
        proof = read(Path(config['backupStatus'] + '.restore'))
        restored = int(datetime.fromisoformat(proof['checkedAt']).timestamp())
        if proof['ok'] is not True or proof['code'] != 'OK' or not 0 <= now - restored <= 93600:
            raise ValueError('Missing proof')
    except (OSError, ValueError, KeyError, TypeError):
        issues.append('backup')
        restored = 0
    # A separate relay watches the heartbeat even when this disk cannot be written.
    alarm = build_alert('workspace.' + (issues[0] if issues else 'heartbeat'),
                        'critical' if issues else 'warning', details={'at': now, 'issues': issues})
    sent = emit_alert(alarm, socket_path=Path(config['socket']), stderr=False)
    if not sent['all_ok']:
        issues.append('relay')
    Disk().write_json(HOME / 'status.json', {'at': now, 'issues': issues, 'restored': restored})
    return not issues


def main():
    os.umask(0o077)
    config = read(HOME / 'host.json')
    action = sys.argv[1]
    if action == 'serve':
        application(config)
    if action in ('stop', 'start', 'health'):
        return 0 if control(action, config) else 1
    if action == 'monitor':
        return 0 if monitor(config) else 1
    with (HOME / 'operation.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if action in ('apply', 'recover', 'rollback'):
            change(config, action, sys.argv[2] if len(sys.argv) == 3 and action == 'apply' else None)
        else:
            raise ValueError('Unknown operation')
    return 0


if __name__ == '__main__':
    sys.exit(main())
