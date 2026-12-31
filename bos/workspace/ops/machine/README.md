# A dedicated Linux server

This is an opt-in path for one SQLite workspace per unprivileged Linux account. Leave the existing start command unchanged on other systems. A host needs Python 3.12+, Node as listed in the workspace, git, a persistent systemd user manager with user namespaces, an HTTPS reverse proxy, and an independent alarm receiver. The server listens on loopback. Configure the public ADDRESS and other application settings in the user manager. Keep DATA, SEAL, COPIES and release controls out of that environment.

1. Build the workspace. Initialize it once with `DATA=/srv/team/data npm start`, claim the owner account and stop it. Disable any other start or follow service first. A managed release must contain no `own/follow.json`.
2. Copy `data/seal.key` into a separate, private recovery location, mode 0600. Keep an independent copy off the host. Set up encrypted offsite backups and the separate Library backup in [the restore guide](../restore/README.md). The backup timer runs an independent restore of the latest encrypted snapshot after five minutes and every night. Keep the built workspace available to the backup service for its read-only check.
3. Have the release owner publish a known-good code-only baseline for this profile at the configured HTTPS source. Follow the pinned Machine repository's release receiver guide (RELEASE-RECEIVER.md in its docs folder) for signed v2 manifests, increasing sequences, platform, architecture, key rotation and rollback compatibility. Package the built `dist`, `dist-server/start.js`, chunks, package metadata and required run-time files at archive root. Keep data and signing keys off the release channel. Use regular files and directories only. Give this host only the public keys file. Keep the signed baseline available until enrollment succeeds.
4. Arrange a Unix stream or datagram listener outside the workspace on a separate monitoring service. Forward critical events and alert if no sample arrives within three minutes, including during host or disk failure. Healthy samples have event `workspace.heartbeat`. Test that the operator receives both fault and silence alarms. The service uses the same account's systemd unit and an HTTP version check. The service checks the storefront and checkout when the main shop is on. Set `shop` to true to require both pages even on older versions.
5. Use a new, empty path for the supervisor root. The Machine checkout must contain the revision named in the generated pin file (`pin.json`, placed alongside this guide by `new-os`). The installer verifies its Git tree before copying the receiver, probe and alarm code. Use plain absolute paths.

```json
{
  "root": "/srv/team/supervisor",
  "data": "/srv/team/data",
  "machine": "/srv/build/machine",
  "keys": "/srv/team/keys.json",
  "backupStatus": "/var/lib/bos-backup/status.json",
  "socket": "/run/monitor/team.sock",
  "profile": "team",
  "sources": ["https://updates.example.org/team"],
  "floorMiB": 2048,
  "port": 4600,
  "shop": false
}
```

`npm run machine -- /path/to/settings.json` stages files only. Inspect the units under the chosen root. For enrollment use a fresh root and `npm run machine -- /path/to/settings.json --enable`. This installs user units, runs recovery, accepts the baseline and enables update and alarm timers. Check that the first restore and heartbeat arrive. A failure stops enrollment. Inspect the installed units and journal before continuing. Never enable the workspace service directly. The recovery service starts it on boot.

Updates run hourly. The receiver stops the process before swapping code. A separate write barrier stays closed until the installed version answers health checks. A failed candidate must return to the previous healthy release or wait for a person. Use `python3 -B /srv/team/supervisor/host.py recover` after interruption, or `rollback` to request a compatible reversal. On a halt inspect the receiver status and follow its documented resolution procedure. Never remove a hold by hand. Reconcile the actual sends before using the receiver's `clear-outbound-pause` command with a named operator.

The daily backup job restores the latest encrypted SQLite snapshot into a private folder, compares the restored key and checks a known workspace record. The Library uses its own backup procedure. Monitor free space and archive protected copies according to the owner's retention policy. The installer never deletes these files. The owner sees the latest proof and service problems in Settings under **What this runs on**.

## Máy chủ Linux riêng

Đây là tùy chọn cho một không gian làm việc SQLite trên mỗi tài khoản Linux. Chỉ dùng một dịch vụ cập nhật. Khởi tạo dữ liệu và tài khoản chủ sở hữu, dừng dịch vụ cũ, giữ khóa khôi phục riêng và thiết lập sao lưu ngoài máy chủ. Dùng bản phát hành đã ký, khóa công khai và dịch vụ giám sát độc lập. Dịch vụ giám sát cần báo động khi không có tín hiệu trong ba phút.

Lệnh không có `--enable` chỉ chuẩn bị tệp. Dùng thư mục mới khi kích hoạt. Hệ thống kiểm tra bản cập nhật mỗi giờ, tự quay về bản trước khi có thể, thử khôi phục bản sao lưu đã mã hóa ngoài máy chủ mỗi ngày và kiểm tra dung lượng đĩa cùng dịch vụ mỗi phút. Xem kết quả trong Cài đặt. Cần sao lưu Thư viện riêng. Khi hệ thống tạm dừng, hãy kiểm tra trạng thái và đối soát tin đã gửi trước khi cho gửi lại.
