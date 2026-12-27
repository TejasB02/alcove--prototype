"""First pass at reading a floor-plan image: find long straight dark lines."""
import cv2
import numpy as np

from .models import Wall


def find_walls(image_bytes: bytes) -> list[Wall]:
    image = cv2.imdecode(np.frombuffer(image_bytes, np.uint8), cv2.IMREAD_GRAYSCALE)
    if image is None:
        raise ValueError("Not a readable image.")
    _, dark = cv2.threshold(image, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
    shortest = min(image.shape) // 10
    lines = cv2.HoughLinesP(dark, 1, np.pi / 180, threshold=80, minLineLength=shortest, maxLineGap=10)
    if lines is None:
        return []
    return [Wall(x1=a, y1=b, x2=c, y2=d) for a, b, c, d in lines.reshape(-1, 4).tolist()]
