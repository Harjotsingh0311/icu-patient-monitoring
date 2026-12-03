import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import subprocess

import start_preserved_pipeline as launcher
from start_preserved_pipeline import preserve_logs


class PreservationTests(unittest.TestCase):
    def test_two_runs_create_unique_verified_backups_without_changing_sources(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            output = root / "outputs"
            output.mkdir()
            contents = {"distress_log.csv": b"header\nold,row\n", "distress_log.jsonl": b'{"old":true}\n'}
            for name, data in contents.items():
                (output / name).write_bytes(data)
            first = preserve_logs(output, root / "backups")
            second = preserve_logs(output, root / "backups")
            self.assertEqual(len(set(first + second)), 4)
            for backup in first + second:
                self.assertEqual(backup.read_bytes(), contents[backup.name.split(".")[0] + backup.suffix])
            for name, data in contents.items():
                self.assertEqual((output / name).read_bytes(), data)

    def test_missing_peer_log_aborts_without_backup(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            output = root / "outputs"
            output.mkdir()
            (output / "distress_log.csv").write_bytes(b"history")
            with self.assertRaises(RuntimeError):
                preserve_logs(output, root / "backups")
            self.assertFalse((root / "backups").exists())

    def test_launcher_uses_a_new_output_directory_and_never_touches_originals(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            output = root / "outputs"
            output.mkdir()
            csv = output / "distress_log.csv"
            jsonl = output / "distress_log.jsonl"
            csv.write_bytes(b"historical csv")
            jsonl.write_bytes(b"historical jsonl")
            with patch.object(launcher, "ROOT", root), patch.object(launcher.subprocess, "Popen") as popen:
                process = popen.return_value
                process.poll.return_value = 0
                process.returncode = 0
                self.assertEqual(launcher.main([]), 0)
            run_dir = popen.call_args.kwargs["cwd"]
            self.assertNotEqual(run_dir, root)
            self.assertTrue((run_dir / "outputs").is_dir())
            self.assertFalse((run_dir / "outputs" / csv.name).exists())
            self.assertEqual(csv.read_bytes(), b"historical csv")
            self.assertEqual(jsonl.read_bytes(), b"historical jsonl")

    def test_launcher_emits_exact_lease_path_to_requested_machine_file(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            output = root / "outputs"
            output.mkdir()
            (output / "distress_log.csv").write_bytes(b"csv")
            (output / "distress_log.jsonl").write_bytes(b"jsonl")
            lease_file = root / "state with spaces" / "lease path.txt"
            lease_file.parent.mkdir()
            with patch.object(launcher, "ROOT", root), patch.object(launcher.subprocess, "Popen") as popen:
                process = popen.return_value
                process.poll.return_value = 0
                process.returncode = 0
                self.assertEqual(launcher.main(["--lease-path-file", str(lease_file)]), 0)
            lease_path = Path(lease_file.read_text(encoding="utf-8"))
            self.assertEqual(lease_path.name, "active_patient.json")
            self.assertTrue(lease_path.is_relative_to(root / "research_runs"))


if __name__ == "__main__":
    unittest.main()
