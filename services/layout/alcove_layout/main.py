from fastapi import FastAPI, HTTPException, UploadFile

from .models import LayoutRequest, LayoutResponse, Wall
from .optimiser import UnsupportedRoom, optimise
from .vision import find_walls

MAX_IMAGE_BYTES = 10_000_000

app = FastAPI(title="Alcove+ layout service")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/optimise")
def optimise_layout(request: LayoutRequest) -> LayoutResponse:
    try:
        return LayoutResponse(placements=optimise(request))
    except UnsupportedRoom as error:
        raise HTTPException(422, str(error)) from error


@app.post("/floor-plan/walls")
def floor_plan_walls(image: UploadFile) -> list[Wall]:
    data = image.file.read(MAX_IMAGE_BYTES + 1)
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(413, "Image is larger than 10 MB.")
    try:
        return find_walls(data)
    except ValueError as error:
        raise HTTPException(422, str(error)) from error
