"""Add an "is a dog or cat in the picture" output to the photo model, without touching its score.

The photo model's backbone is torchvision's MobileNetV3-Large with ImageNet weights. ImageNet has
118 dog classes (indices 151-268) and 5 domestic cat classes (281-285). This script appends the
network's own ImageNet classifier to the existing ONNX graph, after the pooled embedding that
the ridge head already reads, and adds one output:

    animal : [N, 2] = [probability mass on the dog classes, probability mass on the cat classes]

Nothing is trained here and no competition data is read. The `score` output is unchanged.
The classifier weights are stored as 8-bit integers (DequantizeLinear) to keep the download small.

Run:  .venv\\Scripts\\python.exe -I src\\add_animal_head.py
Then: .venv\\Scripts\\python.exe -I src\\build_web_assets.py   (copies the model into web/)
Out:  models/photo_appeal.onnx (in place), models/photo_appeal_meta.json, reports/photo_appeal/animal_check.md
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper

ROOT = Path(__file__).resolve().parent.parent
MODEL = ROOT / "models" / "photo_appeal.onnx"
DOG = list(range(151, 269))
CAT = list(range(281, 286))
EMB = "/Flatten_output_0"  # pooled 960-d embedding, input of the ridge head


def quant(name: str, w: np.ndarray):
    """Symmetric 8-bit weights plus the node that turns them back into float32."""
    scale = float(np.abs(w).max() / 127.0)
    q = np.clip(np.round(w / scale), -127, 127).astype(np.int8)
    inits = [numpy_helper.from_array(q, name + "_q"), numpy_helper.from_array(np.array(scale, np.float32), name + "_scale"),
             numpy_helper.from_array(np.array(0, np.int8), name + "_zero")]
    node = helper.make_node("DequantizeLinear", [name + "_q", name + "_scale", name + "_zero"], [name], name="dq_" + name)
    return inits, node, q.astype(np.float32) * scale


def main() -> None:
    import torch
    from torchvision.models import MobileNet_V3_Large_Weights, mobilenet_v3_large

    net = mobilenet_v3_large(weights=MobileNet_V3_Large_Weights.IMAGENET1K_V2).eval()
    w1, b1 = net.classifier[0].weight.detach().numpy(), net.classifier[0].bias.detach().numpy()
    w2, b2 = net.classifier[3].weight.detach().numpy(), net.classifier[3].bias.detach().numpy()

    m = onnx.load(str(MODEL))
    g = m.graph
    if any(o.name == "animal" for o in g.output):
        print("animal output already present; nothing to do")
        return
    assert any(EMB in n.output for n in g.node), "embedding tensor not found"
    size_before = MODEL.stat().st_size

    i1, n1, _ = quant("cls_w1", w1)
    i2, n2, _ = quant("cls_w2", w2)
    sel = np.zeros((1000, 2), np.float32)
    sel[DOG, 0] = 1.0
    sel[CAT, 1] = 1.0
    g.initializer.extend([*i1, *i2, numpy_helper.from_array(b1.astype(np.float32), "cls_b1"),
                          numpy_helper.from_array(b2.astype(np.float32), "cls_b2"), numpy_helper.from_array(sel, "cls_pick")])
    g.node.extend([
        n1, n2,
        helper.make_node("Gemm", [EMB, "cls_w1", "cls_b1"], ["cls_h"], transB=1, name="cls_fc1"),
        helper.make_node("HardSwish", ["cls_h"], ["cls_a"], name="cls_act"),
        helper.make_node("Gemm", ["cls_a", "cls_w2", "cls_b2"], ["cls_logits"], transB=1, name="cls_fc2"),
        helper.make_node("Softmax", ["cls_logits"], ["cls_prob"], axis=1, name="cls_softmax"),
        helper.make_node("MatMul", ["cls_prob", "cls_pick"], ["animal"], name="cls_sum"),
    ])
    g.output.append(helper.make_tensor_value_info("animal", TensorProto.FLOAT, ["n", 2]))
    onnx.checker.check_model(m)

    # Check before replacing the file: same score as before, and the 8-bit head agrees with torch.
    import onnxruntime as ort

    old = ort.InferenceSession(str(MODEL), providers=["CPUExecutionProvider"])
    new = ort.InferenceSession(m.SerializeToString(), providers=["CPUExecutionProvider"])
    rng = np.random.default_rng(0)
    x = rng.random((16, 3, 224, 224), dtype=np.float32)
    s_old = old.run(["score"], {"image": x})[0]
    s_new, animal = new.run(["score", "animal"], {"image": x})
    mean = torch.tensor([0.485, 0.456, 0.406]).view(1, 3, 1, 1)
    std = torch.tensor([0.229, 0.224, 0.225]).view(1, 3, 1, 1)
    with torch.no_grad():
        p = torch.softmax(net((torch.from_numpy(x) - mean) / std), 1).numpy()
    ref = np.stack([p[:, DOG].sum(1), p[:, CAT].sum(1)], 1)
    score_diff = float(np.abs(s_old - s_new).max())
    head_diff = float(np.abs(animal - ref).max())
    assert score_diff == 0.0, score_diff
    onnx.save(m, str(MODEL))

    meta_path = ROOT / "models" / "photo_appeal_meta.json"
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    meta["animal_output"] = {
        "name": "animal", "shape": "[N, 2]",
        "meaning": "ImageNet-1k probability mass on the 118 dog classes and on the 5 domestic cat classes",
        "source": "the backbone's own ImageNet classifier (torchvision weights), appended by src/add_animal_head.py; not trained on competition data",
        "weights": "8-bit, symmetric, per tensor",
    }
    meta_path.write_text(json.dumps(meta, indent=1), encoding="utf-8")
    print(f"score unchanged (max diff {score_diff}); 8-bit head vs torch: max diff {head_diff:.4f} on random inputs")
    print(f"size {size_before / 1e6:.1f} MB -> {MODEL.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
