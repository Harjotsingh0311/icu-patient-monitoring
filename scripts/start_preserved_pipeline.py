"""Back up research logs and verify them before starting the existing pipeline."""

from __future__ import annotations

import hashlib
import argparse
import os
import shutil
import signal
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4


ROOT = Path(__file__).resolve().parent.parent
LOG_NAMES = ("distress_log.csv", "distress_log.jsonl")


def digest(path: Path) -> str:
    result = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            result.update(chunk)
    return result.hexdigest()


def preserve_logs(output_dir: Path, backup_dir: Path) -> list[Path]:
    """Never replace an existing backup or start if source verification fails."""
    output_dir = output_dir.resolve()
    backup_dir = backup_dir.resolve()
    sources = [output_dir / name for name in LOG_NAMES]
    existing = [source for source in sources if source.exists()]
    if not existing:
        return []
    if len(existing) != len(sources) or any(not source.is_file() for source in sources):
        raise RuntimeError("Expected both regular research log files; startup was aborted.")
    if backup_dir == output_dir:
        raise RuntimeError("Backup directory must differ from the output directory.")

    backup_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    run_id = uuid4().hex
    backups = []
    for source in sources:
        before = digest(source)
        target = backup_dir / f"{source.stem}.{stamp}.{run_id}{source.suffix}"
        with source.open("rb") as reader, target.open("xb") as writer:
            shutil.copyfileobj(reader, writer, length=1024 * 1024)
            writer.flush()
            os.fsync(writer.fileno())
        if source.stat().st_size != target.stat().st_size or before != digest(source) or before != digest(target):
            raise RuntimeError(f"Backup verification failed for {source.name}; startup was aborted.")
        backups.append(target)
    return backups


def main(argv=None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--lease-path-file", type=Path)
    parser.add_argument("--control-file", type=Path)
    args = parser.parse_args(argv)
    output_dir = ROOT / "outputs"
    backup_dir = ROOT / "research_log_backups"
    run_dir = ROOT / "research_runs" / (datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ") + "-" + uuid4().hex)
    try:
        backups = preserve_logs(output_dir, backup_dir)
        (run_dir / "outputs").mkdir(parents=True, exist_ok=False)
    except (OSError, RuntimeError) as error:
        print(f"Pipeline not started: {error}", file=sys.stderr)
        return 1
    for backup in backups:
        print(f"Verified backup: {backup}")
    print(f"New run output directory: {run_dir / 'outputs'}")
    lease_path = run_dir / "outputs" / "active_patient.json"
    print(f"Set the local bridge FACE_EYE_SESSION_CONFIG_FILE to: {lease_path}")
    if args.lease_path_file:
        temporary = args.lease_path_file.with_name(args.lease_path_file.name + ".tmp")
        temporary.write_text(str(lease_path.resolve()), encoding="utf-8")
        os.replace(temporary, args.lease_path_file)
    process = subprocess.Popen(
        [sys.executable, str(ROOT / "main.py")], cwd=run_dir,
        creationflags=getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0),
    )
    try:
        while process.poll() is None:
            if args.control_file and args.control_file.exists():
                if os.name == "nt":
                    process.send_signal(getattr(signal, "CTRL_BREAK_EVENT", signal.SIGTERM))
                else:
                    process.send_signal(signal.SIGINT)
                try:
                    return process.wait(timeout=20)
                except subprocess.TimeoutExpired:
                    process.terminate()
                    return process.wait(timeout=5)
            time.sleep(0.2)
        return process.returncode
    finally:
        if process.poll() is None:
            process.terminate()


if __name__ == "__main__":
    raise SystemExit(main())
