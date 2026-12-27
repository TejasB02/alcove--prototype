"""Choose which pieces to buy and where they go, within budget and without overlaps."""
from ortools.sat.python import cp_model

from .models import LayoutRequest, Placement, Room

TIME_LIMIT_SECONDS = 2


class UnsupportedRoom(ValueError):
    pass


def _rectangle(room: Room) -> tuple[int, int, int, int]:
    xs = sorted({p.x for p in room.outline})
    ys = sorted({p.y for p in room.outline})
    corners = {(p.x, p.y) for p in room.outline}
    if len(room.outline) != 4 or len(xs) != 2 or len(ys) != 2 or len(corners) != 4:
        raise UnsupportedRoom("The optimiser only handles rectangular rooms so far.")
    return xs[0], ys[0], xs[1], ys[1]


def optimise(request: LayoutRequest) -> list[Placement]:
    left, top, right, bottom = _rectangle(request.room)
    model = cp_model.CpModel()
    x_intervals, y_intervals, options = [], [], []

    for area in request.room.keep_clear:
        x_intervals.append(model.new_fixed_size_interval_var(area.x, area.width, f"{area.id}_x"))
        y_intervals.append(model.new_fixed_size_interval_var(area.y, area.depth, f"{area.id}_y"))

    for product in request.products:
        if product.size.height > request.room.height:
            continue
        turns = []
        for rotation in (0, 90):
            width, depth = product.size.width, product.size.depth
            if rotation == 90:
                width, depth = depth, width
            if width > right - left or depth > bottom - top:
                continue
            name = f"{product.id}_{rotation}"
            used = model.new_bool_var(name)
            x = model.new_int_var(left, right - width, f"{name}_x")
            y = model.new_int_var(top, bottom - depth, f"{name}_y")
            x_intervals.append(model.new_optional_fixed_size_interval_var(x, width, used, f"{name}_xi"))
            y_intervals.append(model.new_optional_fixed_size_interval_var(y, depth, used, f"{name}_yi"))
            turns.append(used)
            options.append((used, x, y, width, depth, rotation, product))
        model.add_at_most_one(turns)

    model.add_no_overlap_2d(x_intervals, y_intervals)
    model.add(sum(o[0] * o[6].price_pence for o in options) <= request.budget_pence)
    # Placeholder goal: fill as much floor as the budget allows. Style scores replace this later.
    model.maximize(sum(o[0] * (o[3] * o[4]) for o in options))

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = TIME_LIMIT_SECONDS
    status = solver.solve(model)
    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return []
    return [
        Placement(
            id=product.id,
            product_id=product.id,
            x=solver.value(x) + width // 2,
            y=solver.value(y) + depth // 2,
            rotation=rotation,
        )
        for used, x, y, width, depth, rotation, product in options
        if solver.value(used)
    ]
