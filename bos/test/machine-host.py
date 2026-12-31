"""Only disposable folders and the pinned receiver's test signer. Never contact systemd."""
import importlib.util
import json
import os
from pathlib import Path
import shutil
import socket
import sqlite3
import subprocess
import sys
import time
from datetime import datetime, timezone
import unittest
from unittest.mock import patch

KIT = Path(__file__).resolve().parents[2]
REPO = Path(os.environ['MACHINE_REPO'])
PIN = json.loads((KIT / 'platform.json').read_bytes())['pins']['bedrock-machine']
sys.path.insert(0, str(KIT / 'bos/workspace/ops/machine'))
import install


def load(file):
    spec = importlib.util.spec_from_file_location(file.stem, file)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class Host(unittest.TestCase):
    def setUp(self):
        # Use the signed release fixtures from the very same revision as the shipped code.
        import tempfile
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        base = Path(temp.name)
        self.home = base / 'workspace'
        data = base / 'data'
        data.mkdir()
        self.data = data
        with sqlite3.connect(data / 'business.db') as db:
            db.executescript("""CREATE TABLE items(kind TEXT, id TEXT, value TEXT);
            INSERT INTO items VALUES ('house','house','{}'); PRAGMA user_version=1;""")
        (data / 'library').mkdir()
        (data / 'library/note').write_text('kept')
        self.seal = base / 'key'
        self.seal.write_text('x' * 64)
        self.seal.chmod(0o600)
        shutil.copyfile(self.seal, data / 'seal.key')
        fixture = base / 'test_release_receiver.py'
        fixture.write_bytes(subprocess.check_output(['git', '-C', REPO, 'show', PIN['commit'] + ':tests/test_release_receiver.py']))
        install.unpack(REPO, PIN, base / 'kernel')
        sys.path.insert(0, str(base / 'kernel/core'))
        self.box = load(fixture).Box()
        self.box.setUp()
        self.addCleanup(self.box.doCleanups)
        self.options = dict(data=str(data), root=str(self.home), backupStatus=str(base / 'copy.json'), socket=str(base / 'relay'),
                            machine=str(REPO), keys=str(self.box.root / 'keys.json'), profile='demo-client',
                            sources=['https://updates.example.org/releases'], floorMiB=1)
        install.stage(self.options, PIN)
        self.host = load(self.home / 'host.py')
        self.config = self.host.read(self.home / 'host.json')
        # Only swap the service manager and its HTTP responses. Run the real stop/start hooks.
        fake = base / 'service.py'
        fake.write_text("""import sys
sys.path.insert(0, sys.argv.pop(1))
import host
host.service = lambda action: not (host.HOME / ('refuse-' + action)).exists()
host.healthy = lambda config, attempts=30: not (host.HOME / 'unhealthy').exists()
sys.exit(host.main())
""")
        config = self.host.read(self.host.ROOT / 'config.json')
        for key in ('service_stop', 'service_start', 'health_check'):
            self.assertEqual(config[key][2], str(self.home / 'host.py'))
            config[key][2:3] = [str(fake), str(self.home)]
        self.host.save(self.host.ROOT / 'config.json', config)
        self.host.service = lambda action: not (self.home / ('refuse-' + action)).exists()
        self.host.healthy = lambda config, attempts=30: True

    def put(self, number, **kwargs):
        return self.host.change(self.config, 'apply', self.box.release(number, files={
            'dist-server/start.js': b"""if (process.argv[2] !== 'check' || process.env.PROBE_ONLY !== '1' ||
!require('node:fs').existsSync(process.argv[3])) process.exit(1)"""}, **kwargs))

    def test_shop_check_follows_the_running_release_across_a_stop(self):
        self.put(1)
        host = load(self.home / 'host.py')
        answers = {'/health': b'ok', '/health?version=1': b'{"version":"1.0.0","shop":false}'}
        host.get = lambda config, path: answers[path]
        host.service = lambda action: True
        self.assertTrue(host.healthy(self.config, 1))
        self.assertFalse(host.healthy(dict(self.config, shop=True), 1))
        answers['/health?version=1'] = b'{"version":"1.0.0","shop":true}'
        answers.update({'/s/': b'Prints', '/s/checkout': b''})
        self.assertFalse(host.healthy(self.config, 1))
        answers['/s/checkout'] = b'Cart'
        self.assertTrue(host.healthy(self.config, 1))
        self.assertTrue(host.control('stop', self.config))
        answers['/health?version=1'] = b'{"version":"1.0.0","shop":false}'
        self.assertTrue(host.control('stop', self.config))
        self.assertFalse(host.healthy(self.config, 1))
        answers['/health?version=1'] = b'{"version":"1.0.0"}'
        self.assertTrue(host.healthy(self.config, 1))
        answers['/s/checkout'] = b''
        self.assertFalse(host.healthy(self.config, 1))

    def test_pinned_units_and_admission(self):
        with self.assertRaisesRegex(ValueError, 'differs'):
            install.unpack(REPO, dict(PIN, sha256='0' * 64), self.home / 'bad')
        with self.assertRaisesRegex(ValueError, 'separate'):
            install.stage(dict(self.options, root=str(self.data / 'app')), PIN)
        units = list((self.home / 'units').iterdir())
        self.assertEqual(len(units), 6)
        if shutil.which('systemd-analyze'):
            subprocess.run(['systemd-analyze', 'verify', *units], check=True, timeout=20)
        h = self.host
        h.change(self.config, 'recover')
        self.put(1)
        with patch.object(os, 'execve') as launch, patch.object(os, 'chdir'):
            h.application(self.config)
            env = launch.call_args.args[2]
            self.assertEqual(env['MANAGED'], '1')
            self.assertEqual(env['WRITERS_PAUSED_FILE'], str(h.BARRIER))
            self.assertEqual(env['HOLD_FILE'], str(h.HOLD))
            self.assertEqual(env['FOLLOW_VERSION'], '1.0.0')
            self.assertEqual(env['DATA'], str(self.data))
        self.assertFalse(h.BARRIER.exists())

    def test_bad_signature_then_failed_signed_release_and_reboot(self):
        self.put(1)
        with self.assertRaises(RuntimeError):
            self.put(2, unsigned={'version': '99.0.0'})
        self.assertEqual(self.host.active()['version'], '1.0.0')
        self.put(3, health='sys.exit(1)')
        h = self.host
        self.assertTrue(h.read(self.home / 'update.json')['rollback'])
        self.assertEqual(h.active()['version'], '1.0.0')
        self.assertFalse(h.BARRIER.exists())
        h.save(h.HOLD, {'pause': True})
        h.change(self.config, 'recover')
        self.assertTrue(h.HOLD.exists())
        self.assertFalse(h.BARRIER.exists())
        h.save(h.HALT, {'reason': 'needs operator'})
        with self.assertRaises(RuntimeError):
            h.change(self.config, 'recover')
        self.assertTrue(h.BARRIER.exists())
        self.assertFalse((h.ROOT / 'PENDING').exists())
        with self.assertRaises(RuntimeError):
            h.application(self.config)

    def test_failed_stop_prevents_reopening(self):
        self.put(1)
        (self.home / 'refuse-stop').touch()
        with self.assertRaises(RuntimeError):
            self.put(2)
        self.assertTrue(self.host.BARRIER.exists())
        self.assertEqual(self.host.active()['sequence'], 1)
        (self.home / 'refuse-stop').unlink()
        self.host.change(self.config, 'recover')
        self.assertFalse(self.host.BARRIER.exists())

    def test_alarm_reaches_socket_even_when_service_is_down(self):
        h = self.host
        now = int(time.time())
        def proof(at):
            h.save(Path(self.config['backupStatus'] + '.restore'), {'ok': True, 'code': 'OK',
                   'checkedAt': datetime.fromtimestamp(at, timezone.utc).isoformat()})
        proof(now)
        h.save(self.home / 'update.json', {'rollback': False})
        marker = self.home / 'workspace.service.status'
        marker.write_text('ok')
        with socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM) as relay:
            relay.bind(self.config['socket'])
            relay.settimeout(2)
            self.assertTrue(h.monitor(self.config, self.home))
            self.assertEqual(json.loads(relay.recv(4096))['event'], 'workspace.heartbeat')
            with patch.object(subprocess, 'check_output', return_value=b'{"services_healthy":0,"services_failed":0,"disk_free_mib":1000}'):
                self.assertFalse(h.monitor(self.config, self.home))
                self.assertEqual(json.loads(relay.recv(4096))['details']['issues'], ['unknown'])
            marker.unlink()
            proof(now - 100000)
            self.assertFalse(h.monitor(dict(self.config, floorMiB=10**10), self.home))
            self.assertEqual(json.loads(relay.recv(4096))['details']['issues'], ['service', 'disk', 'backup'])
        self.assertFalse(h.monitor(self.config, self.home))
        self.assertIn('relay', h.read(self.home / 'status.json')['issues'])


if __name__ == '__main__':
    unittest.main()
