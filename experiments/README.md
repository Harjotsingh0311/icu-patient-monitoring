# Standalone model utilities

These scripts are development utilities, not part of the camera runtime or automated regression suite. Run them from the repository root after installing the matching Python dependencies:

```powershell
python -m experiments.tools.test_l2cs
python -m experiments.tools.test_onnx
python -m experiments.tools.export_l2cs_onnx
python -m experiments.tools.compare_onnx_pytorch
```

The comparison utility expects a local `test.JPG`, which is intentionally excluded from Git. The conversion utility writes to `models/L2CSNet_gaze360_trt.onnx`; use it only when intentionally rebuilding that model artifact. These utilities do not start the camera or alter clinical calculations.
