import json
from pathlib import Path

import cv2
import numpy as np
from fastapi.testclient import TestClient

from alcove_layout.main import app

client = TestClient(app)
PRODUCTS = json.loads((Path(__file__).parents[3] / "packages/core/data/products.json").read_text())
DOOR = {"id": "door", "x": 3300, "y": 2700, "width": 900, "depth": 900}


def room(width, depth, keep_clear=()):
    outline = [{"x": x, "y": y} for x, y in [(0, 0), (width, 0), (width, depth), (0, depth)]]
    return {"outline": outline, "height": 2400, "keepClear": list(keep_clear)}


def solve(room, budget):
    response = client.post("/optimise", json={"room": room, "products": PRODUCTS, "budgetPence": budget})
    assert response.status_code == 200, response.text
    return response.json()["placements"]


def box(placement):
    size = next(p["size"] for p in PRODUCTS if p["id"] == placement["productId"])
    w, d = size["width"], size["depth"]
    if placement["rotation"] == 90:
        w, d = d, w
    return placement["x"] - w // 2, placement["y"] - d // 2, w, d


def test_respects_budget_walls_door_and_overlaps():
    placements = solve(room(4200, 3600, [DOOR]), 400_000)
    assert len(placements) == 4
    boxes = [box(p) for p in placements]
    for x, y, w, d in boxes:
        assert x >= 0 and y >= 0 and x + w <= 4200 and y + d <= 3600
    boxes.append((DOOR["x"], DOOR["y"], DOOR["width"], DOOR["depth"]))
    for i, (ax, ay, aw, ad) in enumerate(boxes):
        for bx, by, bw, bd in boxes[i + 1 :]:
            assert ax + aw <= bx or bx + bw <= ax or ay + ad <= by or by + bd <= ay


def test_budget_limits_choice():
    budget = 60_000
    affordable = [p for p in PRODUCTS if p["pricePence"] <= budget]
    # Two pieces cost more than this, so it has to choose the one that fills the most floor.
    best = max(affordable, key=lambda p: p["size"]["width"] * p["size"]["depth"])
    assert [p["productId"] for p in solve(room(4200, 3600), budget)] == [best["id"]]


def test_nothing_fits_in_a_cupboard():
    assert solve(room(500, 500), 1_000_000) == []


def test_rejects_rooms_it_cannot_handle():
    shape = room(4200, 3600)
    shape["outline"][2]["x"] = 3000
    response = client.post("/optimise", json={"room": shape, "products": PRODUCTS, "budgetPence": 1})
    assert response.status_code == 422


def test_finds_walls_in_a_drawn_plan():
    plan = np.full((400, 500), 255, np.uint8)
    cv2.rectangle(plan, (50, 50), (450, 350), 0, 6)
    _, png = cv2.imencode(".png", plan)
    walls = client.post("/floor-plan/walls", files={"image": png.tobytes()}).json()
    assert any(abs(w["y1"] - w["y2"]) < 5 and abs(w["x1"] - w["x2"]) > 300 for w in walls)
    assert any(abs(w["x1"] - w["x2"]) < 5 and abs(w["y1"] - w["y2"]) > 200 for w in walls)


def test_rejects_a_file_that_is_not_an_image():
    assert client.post("/floor-plan/walls", files={"image": b"nope"}).status_code == 422
