"""
The door to the hallway: a frame that stays, and a leaf that swings outward in the game. Used by room.py.
Closed, it is nearly flush with the wall, because trash bounces off the flat wall around it.
"""
from common import SETTINGS, game
from mathutils import Matrix
from shapes import Boxes, drop_faces, join, metric_uv, tube

BACK = SETTINGS["room"]["back"]
(X0, X1), TOP = SETTINGS["door"]["x"], SETTINGS["door"]["height"]
WALL_DEPTH = 0.12
# The leaf: its room side, its sunken panels and its hallway side. It turns around its left edge there.
FACE, SUNK, REAR = BACK + 0.012, BACK + 0.003, BACK - 0.028
HINGE = (X0, 0, REAR)


def frame(mats):
    """Trim on the wall around the opening, the inside of the opening, and a threshold."""
    wood = Boxes()
    wide, thin, out, outer = 0.055, 0.02, BACK + 0.016, BACK - WALL_DEPTH
    for x0, x1, y0, y1 in ((X0 - wide, X0, 0, TOP + wide), (X1, X1 + wide, 0, TOP + wide), (X0, X1, TOP, TOP + wide)):
        wood.add(x0, x1, y0, y1, BACK, out)
    for x0, x1, y0, y1 in ((X0 - thin, X0, 0, TOP), (X1, X1 + thin, 0, TOP), (X0, X1, TOP, TOP + thin), (X0, X1, 0, 0.006)):
        wood.add(x0, x1, y0, y1, outer, BACK)

    def inside_wall(c, n):
        """Only what faces the room or the opening can be seen."""
        if n[2] < -0.9:
            return True
        if c[2] > BACK - 0.001:
            return False
        return n[2] > 0.9 or c[0] < X0 - 0.001 or c[0] > X1 + 0.001 or c[1] > TOP + 0.001 or c[1] < 0.001

    made = wood.build("frame", [mats["door-wood"]])
    drop_faces(made, inside_wall)
    metric_uv(made, 0.9, grain="y")
    return made


def leaf(mats):
    """Stiles and rails around sunken panels, with a lock and a handle."""
    wood = Boxes()
    # The player looks almost straight into the gap on the right. Any wider and it shows daylight.
    stile, a, b = 0.11, X0 + 0.004, X1 - 0.0015
    middle = (a + b) / 2
    rails = [(0.008, 0.2), (0.86, 1.02), (TOP - 0.13, TOP - 0.004)]
    wood.add(a, b, 0.008, TOP - 0.004, REAR, SUNK)
    wood.add(a, a + stile, 0.008, TOP - 0.004, SUNK, FACE)
    wood.add(b - stile, b, 0.008, TOP - 0.004, SUNK, FACE)
    for y0, y1 in rails:
        wood.add(a + stile, b - stile, y0, y1, SUNK, FACE)
    for y0, y1 in ((rails[0][1], rails[1][0]), (rails[1][1], rails[2][0])):
        wood.add(middle - 0.045, middle + 0.045, y0, y1, SUNK, FACE)
        for c, d in ((a + stile, middle - 0.045), (middle + 0.045, b - stile)):
            wood.add(c + 0.028, d - 0.028, y0 + 0.028, y1 - 0.028, SUNK, FACE - 0.002)
    made = wood.build("leaf", [mats["door-wood"]])
    # The hallway side never turns towards the player.
    drop_faces(made, lambda c, n: n[2] < -0.9 or n[1] < -0.9 and c[1] < 0.01)
    metric_uv(made, 0.9, grain="y")
    plate = Boxes()
    x = b - stile / 2
    plate.add(x - 0.018, x + 0.018, 0.88, 1.08, FACE, FACE + 0.004)
    lock = plate.build("lock", [mats["steel"]])
    lever = tube("lever", mats["steel"], [(x, 1.02, FACE), (x, 1.02, FACE + 0.03), (x - 0.02, 1.02, FACE + 0.034), (x - 0.1, 1.018, FACE + 0.034)], 0.007)
    for part in (lock, lever):
        metric_uv(part)
    return [made, lock, lever]


def build(mats, clothes):
    """The moving part with everything on it, as one object whose origin is the hinge."""
    made = join("door", [*leaf(mats), clothes])
    hinge = game(*HINGE)
    # Joined objects keep the place of the first one, so start from the room itself.
    made.data.transform(Matrix.Translation(hinge).inverted() @ made.matrix_world)
    made.matrix_world = Matrix.Translation(hinge)
    return made
