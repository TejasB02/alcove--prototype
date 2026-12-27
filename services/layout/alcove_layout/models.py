"""Mirrors packages/core/src/types.ts. Lengths are whole millimetres."""
from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class Model(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class Point(Model):
    x: int
    y: int


class Size(Model):
    width: int = Field(gt=0)
    depth: int = Field(gt=0)
    height: int = Field(gt=0)


class Product(Model):
    id: str
    price_pence: int = Field(ge=0)
    size: Size


class KeepClear(Model):
    id: str
    x: int
    y: int
    width: int = Field(gt=0)
    depth: int = Field(gt=0)


class Room(Model):
    outline: list[Point] = Field(min_length=4)
    height: int = Field(gt=0)
    keep_clear: list[KeepClear] = []


class LayoutRequest(Model):
    room: Room
    products: list[Product] = Field(max_length=50)
    budget_pence: int = Field(ge=0)


class Placement(Model):
    id: str
    product_id: str
    x: int
    y: int
    rotation: int


class LayoutResponse(Model):
    placements: list[Placement]


class Wall(Model):
    """A line found in a floor-plan image, in pixels."""

    x1: int
    y1: int
    x2: int
    y2: int
